package com.bjk.takip

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.media.ThumbnailUtils
import android.net.Uri
import android.util.AtomicFile
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.Worker
import androidx.work.WorkerParameters
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject
import java.io.File
import java.io.IOException
import java.security.MessageDigest
import java.util.UUID
import java.util.concurrent.TimeUnit

internal enum class UlakNotificationSource(val label: String) {
    WHATSAPP("WhatsApp"),
    SMS("SMS"),
    KAKAO("KakaoTalk");

    companion object {
        fun of(packageName: String): UlakNotificationSource? = when (packageName) {
            "com.whatsapp", "com.whatsapp.w4b" -> WHATSAPP
            "com.samsung.android.messaging", "com.google.android.apps.messaging" -> SMS
            "com.kakao.talk" -> KAKAO
            else -> null
        }
    }
}

internal data class UlakNotificationMessage(
    val id: String,
    val conversationId: String,
    val source: UlakNotificationSource,
    val packageName: String,
    val notificationKey: String,
    val conversation: String,
    val sender: String,
    val text: String,
    val time: Long,
    val unread: Boolean,
)

internal class UlakStore(context: Context) {
    private data class Journal(val deletedAt: Long = 0, val messages: List<UlakNotificationMessage> = emptyList())
    private val app = context.applicationContext
    private val folder = File(app.noBackupFilesDir, "ulak")
    private val settings = AtomicFile(File(folder, "settings.json"))
    private val journal = AtomicFile(File(folder, "notifications.json"))
    private val key = folder.absolutePath

    fun biometricEnabled(): Boolean = synchronized(lock) { settings().optBoolean("biometric", true) }
    fun setBiometricEnabled(enabled: Boolean): Boolean = updateSettings { it.put("biometric", enabled) }
    fun gmailEnabled(): Boolean = synchronized(lock) { settings().optBoolean("gmail", false) }
    fun setGmailEnabled(enabled: Boolean): Boolean = updateSettings { it.put("gmail", enabled) }
    fun region(): String? = synchronized(lock) { settings().optString("region").takeIf(::validRegion) }
    fun setRegion(region: String?): Boolean = updateSettings {
        if (region != null && validRegion(region)) it.put("region", region) else it.remove("region")
    }

    fun favorites(): List<UlakContact> = synchronized(lock) { favorites(settings()) }
    fun setFavorite(contact: UlakContact, saved: Boolean): Boolean = synchronized(lock) {
        val old = favorites(settings())
        val entries = old.filterNot { contactKey(it) == contactKey(contact) }
        val updated = if (saved) listOf(contact) + entries.take(MAX_FAVORITES - 1) else entries
        if (!updateSettings { it.put("favorites", JSONArray().apply { updated.forEach { entry -> put(encode(entry)) } }) }) return@synchronized false
        val kept = updated.map(::contactKey).toSet()
        old.filterNot { contactKey(it) in kept }.forEach { photoFile(it).delete() }
        true
    }

    private fun photoFile(contact: UlakContact): AtomicFile {
        val key = contactKey(contact)
        return AtomicFile(File(folder, "photo-" + digest(key.first + "\u0000" + key.second) + ".jpg"))
    }

    fun photo(contact: UlakContact): Bitmap? = try {
        photoFile(contact).openRead().use { BitmapFactory.decodeStream(it) }
    } catch (_: IOException) { null }

    fun setPhoto(contact: UlakContact, uri: Uri): Boolean {
        val options = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        val resolver = app.contentResolver
        resolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, options) }
        if (options.outWidth <= 0 || options.outHeight <= 0) return false
        options.inJustDecodeBounds = false
        options.inSampleSize = Integer.highestOneBit((maxOf(options.outWidth, options.outHeight) / 512).coerceAtLeast(1))
        val decoded = resolver.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, options) } ?: return false
        val cropped = ThumbnailUtils.extractThumbnail(decoded, 256, 256, ThumbnailUtils.OPTIONS_RECYCLE_INPUT) ?: return false
        try {
            return synchronized(lock) {
                if (favorites(settings()).none { contactKey(it) == contactKey(contact) }) return@synchronized false
                val file = photoFile(contact)
                val stream = try { file.startWrite() } catch (_: IOException) { return@synchronized false }
                try {
                    if (!cropped.compress(Bitmap.CompressFormat.JPEG, 88, stream)) throw IOException()
                    file.finishWrite(stream)
                    true
                } catch (_: IOException) {
                    file.failWrite(stream)
                    false
                }
            }
        } finally { cropped.recycle() }
    }

    fun addSharedMessage(source: UlakNotificationSource, sender: String, body: String): Boolean {
        val text = body.trim().take(2_000)
        if (text.isEmpty()) return false
        val title = sender.trim().take(160).ifBlank { source.label }
        val now = System.currentTimeMillis()
        val row = UlakNotificationMessage(
            digest(UUID.randomUUID().toString()), digest("shared:" + source.name + ":" + title),
            source, "", "", title, title, text, now, true,
        )
        val saved = synchronized(lock) {
            val state = loadJournal()
            saveJournal(state.copy(messages = withinLimit(listOf(row) + state.messages, now)))
        }
        if (saved) {
            WorkManager.getInstance(app).enqueueUniquePeriodicWork("ulak-retention",
                ExistingPeriodicWorkPolicy.KEEP, PeriodicWorkRequestBuilder<UlakRetentionWorker>(6, TimeUnit.HOURS).build())
        }
        return saved
    }

    fun messages(): List<UlakNotificationMessage> = synchronized(lock) {
        val state = loadJournal()
        prune(state, System.currentTimeMillis()).messages
    }

    fun unreadCount(): Int = messages().count { it.unread }

    fun setGmailUnread(count: Int): Boolean = updateSettings { prefs ->
        val device = prefs.optJSONObject("deviceUnread") ?: JSONObject().also { prefs.put("deviceUnread", it) }
        device.remove("sms")
        device.put("gmail", count.coerceIn(0, 50))
    }

    fun badgeCount(): Int = synchronized(lock) {
        val prefs = settings()
        val counters = prefs.optJSONObject("deviceUnread")
        val gmail = if (prefs.optBoolean("gmail")) counters?.optInt("gmail", 0)?.coerceIn(0, 50) ?: 0 else 0
        unreadCount() + gmail
    }

    fun markConversationRead(conversationId: String): Boolean = synchronized(lock) {
        val now = System.currentTimeMillis()
        val state = prune(loadJournal(), now)
        val updated = state.messages.map { if (it.conversationId == conversationId && it.unread) it.copy(unread = false) else it }
        updated == state.messages || saveJournal(state.copy(messages = updated))
    }

    fun clearMessages(): Boolean = synchronized(lock) {
        saveJournal(Journal(deletedAt = System.currentTimeMillis()))
    }

    fun purge(): Boolean = synchronized(lock) {
        val state = loadJournal()
        val kept = withinLimit(state.messages, System.currentTimeMillis())
        kept == state.messages || saveJournal(state.copy(messages = kept))
    }

    private fun prune(state: Journal, now: Long): Journal {
        val kept = withinLimit(state.messages, now)
        if (kept == state.messages) return state
        return state.copy(messages = kept).also { saveJournal(it) }
    }

    private fun withinLimit(rows: List<UlakNotificationMessage>, now: Long): List<UlakNotificationMessage> =
        rows.asSequence().filter { it.time > now - RETENTION_MS }.sortedByDescending { it.time }.take(MAX_MESSAGES).toList()

    private fun updateSettings(operation: (JSONObject) -> Unit): Boolean = synchronized(lock) {
        val current = settings().toString()
        val copy = JSONObject(current)
        operation(copy)
        if (copy.toString() == current) return@synchronized true
        if (!write(settings, copy)) return@synchronized false
        settingCache[key] = copy
        generation.value += 1
        true
    }

    private fun settings(): JSONObject = settingCache.getOrPut(key) { read(settings) }

    private fun loadJournal(): Journal = journalCache.getOrPut(key) {
        val objectValue = read(journal)
        val list = arrayRows(objectValue.optJSONArray("messages"), MAX_MESSAGES, ::decodeMessage)
        Journal(objectValue.optLong("deletedAt"), list)
    }

    private fun saveJournal(state: Journal): Boolean {
        val serial = JSONObject().put("deletedAt", state.deletedAt).put("messages",
            JSONArray().apply { state.messages.forEach { put(encode(it)) } })
        if (!write(journal, serial)) return false
        journalCache[key] = state
        generation.value += 1
        return true
    }

    private fun read(file: AtomicFile): JSONObject = try {
        JSONObject(file.readFully().toString(Charsets.UTF_8))
    } catch (_: IOException) { JSONObject() }
      catch (_: JSONException) { JSONObject() }

    private fun write(file: AtomicFile, value: JSONObject): Boolean {
        if (!folder.isDirectory && !folder.mkdirs() && !folder.isDirectory) return false
        val stream = try { file.startWrite() } catch (_: IOException) { return false }
        return try {
            stream.write(value.toString().toByteArray(Charsets.UTF_8))
            file.finishWrite(stream)
            true
        } catch (_: IOException) {
            file.failWrite(stream)
            false
        }
    }

    private fun favorites(prefs: JSONObject): List<UlakContact> =
        arrayRows(prefs.optJSONArray("favorites"), MAX_FAVORITES, ::decodeContact)

    private fun <T> arrayRows(list: JSONArray?, limit: Int, decode: (JSONObject) -> T?): List<T> {
        if (list == null) return emptyList()
        return (0 until minOf(list.length(), limit)).mapNotNull { list.optJSONObject(it)?.let(decode) }
    }

    private fun contactKey(contact: UlakContact): Pair<String, String> =
        contact.lookupKey to (contact.normalized ?: contact.number)

    private fun encode(contact: UlakContact): JSONObject = JSONObject()
        .put("id", contact.id).put("contactId", contact.contactId).put("lookupKey", contact.lookupKey.take(1_024))
        .put("name", contact.name.take(180)).put("number", contact.number.take(100)).put("normalized", contact.normalized?.take(100))

    private fun decodeContact(raw: JSONObject): UlakContact? {
        val number = raw.optString("number").take(100).takeIf { it.isNotBlank() } ?: return null
        return UlakContact(raw.optLong("id"), raw.optLong("contactId"), raw.optString("lookupKey").take(1_024),
            raw.optString("name").take(180), number, raw.optString("normalized").takeIf { it.isNotBlank() }?.take(100))
    }

    private fun encode(message: UlakNotificationMessage): JSONObject = JSONObject()
        .put("id", message.id).put("conversationId", message.conversationId).put("package", message.packageName)
        .put("source", message.source.name).put("notificationKey", message.notificationKey).put("conversation", message.conversation)
        .put("sender", message.sender).put("text", message.text).put("time", message.time).put("unread", message.unread)

    private fun decodeMessage(raw: JSONObject): UlakNotificationMessage? {
        val pkg = raw.optString("package")
        val source = if (pkg.isEmpty()) UlakNotificationSource.entries.firstOrNull { it.name == raw.optString("source") }
            else UlakNotificationSource.of(pkg)
        if (source == null) return null
        val id = raw.optString("id").takeIf(messageKey::matches) ?: return null
        val conversationId = raw.optString("conversationId").takeIf(messageKey::matches) ?: return null
        return UlakNotificationMessage(id, conversationId, source, pkg, raw.optString("notificationKey").take(1_024),
            raw.optString("conversation").take(160), raw.optString("sender").take(160), raw.optString("text").take(2_000),
            raw.optLong("time"), raw.optBoolean("unread"))
    }

    companion object {
        private const val RETENTION_MS = 30L * 24 * 60 * 60 * 1_000
        private const val MAX_MESSAGES = 1_500
        private const val MAX_FAVORITES = 200
        private val messageKey = Regex("[0-9a-f]{64}")
        private val lock = Any()
        private val settingCache = mutableMapOf<String, JSONObject>()
        private val journalCache = mutableMapOf<String, Journal>()
        private val generation = MutableStateFlow(0L)
        val changes = generation.asStateFlow()

        private fun digest(value: String): String =
            MessageDigest.getInstance("SHA-256").digest(value.toByteArray(Charsets.UTF_8)).joinToString("") { "%02x".format(it) }

        private fun validRegion(region: String): Boolean = region == "KR" || region == "TR"
    }
}

internal class UlakRetentionWorker(context: Context, params: WorkerParameters) : Worker(context, params) {
    override fun doWork(): Result = if (UlakStore(applicationContext).purge()) Result.success() else Result.retry()
}
