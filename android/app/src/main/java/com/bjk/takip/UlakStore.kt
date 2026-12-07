package com.bjk.takip

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.util.AtomicFile
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.asStateFlow
import org.json.JSONArray
import org.json.JSONException
import org.json.JSONObject
import java.io.File
import java.io.IOException

internal enum class UlakNotificationSource(val label: String) {
    WHATSAPP("WhatsApp"),
    KAKAO("KakaoTalk");

    companion object {
        fun of(packageName: String): UlakNotificationSource? = when (packageName) {
            "com.whatsapp", "com.whatsapp.w4b" -> WHATSAPP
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

    fun captureEnabled(source: UlakNotificationSource): Boolean = captureStarted(source) > 0L
    fun captureStarted(source: UlakNotificationSource): Long = synchronized(lock) {
        settings().optJSONObject("capture")?.optLong(source.name) ?: 0L
    }

    fun setCaptureEnabled(source: UlakNotificationSource, enabled: Boolean): Boolean = updateSettings { prefs ->
        val capture = prefs.optJSONObject("capture") ?: JSONObject().also { prefs.put("capture", it) }
        if (enabled) {
            if (capture.optLong(source.name) == 0L) capture.put(source.name, System.currentTimeMillis())
        } else {
            capture.remove(source.name)
        }
    }

    fun biometricEnabled(): Boolean = synchronized(lock) { settings().optBoolean("biometric", true) }
    fun setBiometricEnabled(enabled: Boolean): Boolean = updateSettings { it.put("biometric", enabled) }
    fun gmailEnabled(): Boolean = synchronized(lock) { settings().optBoolean("gmail", false) }
    fun setGmailEnabled(enabled: Boolean): Boolean = updateSettings { it.put("gmail", enabled) }
    fun region(): String? = synchronized(lock) { settings().optString("region").takeIf(::validRegion) }
    fun setRegion(region: String?): Boolean = updateSettings {
        if (region != null && validRegion(region)) it.put("region", region) else it.remove("region")
    }

    fun favorites(): List<UlakContact> = synchronized(lock) { favorites(settings()) }
    fun setFavorite(contact: UlakContact, saved: Boolean): Boolean = updateSettings {
        val entries = favorites(it).filterNot { existing -> contactKey(existing) == contactKey(contact) }
        val updated = if (saved) listOf(contact) + entries.take(MAX_FAVORITES - 1) else entries
        it.put("favorites", JSONArray().apply { updated.forEach { entry -> put(encode(entry)) } })
    }

    fun messages(): List<UlakNotificationMessage> = synchronized(lock) {
        val state = loadJournal()
        prune(state, System.currentTimeMillis()).messages
    }

    fun unreadCount(): Int = messages().count { it.unread }

    fun setDeviceUnread(source: String, count: Int): Boolean {
        val limit = when (source) {
            "sms" -> 200
            "gmail" -> 50
            else -> return false
        }
        return updateSettings { prefs ->
            val device = prefs.optJSONObject("deviceUnread") ?: JSONObject().also { prefs.put("deviceUnread", it) }
            device.put(source, count.coerceIn(0, limit))
        }
    }

    fun badgeCount(): Int = synchronized(lock) {
        val prefs = settings()
        val counters = prefs.optJSONObject("deviceUnread")
        val smsAllowed = app.checkSelfPermission(Manifest.permission.READ_SMS) == PackageManager.PERMISSION_GRANTED
        val sms = if (smsAllowed) counters?.optInt("sms", 0)?.coerceIn(0, 200) ?: 0 else 0
        val gmail = if (prefs.optBoolean("gmail")) counters?.optInt("gmail", 0)?.coerceIn(0, 50) ?: 0 else 0
        unreadCount() + sms + gmail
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

    fun append(incoming: List<UlakNotificationMessage>): Unit = synchronized(lock) {
        val now = System.currentTimeMillis()
        val state = prune(loadJournal(), now)
        val prefs = settings().optJSONObject("capture")
        val additions = incoming.filter { row ->
            val start = prefs?.optLong(row.source.name) ?: 0L
            start > 0L && row.time >= start && row.time > state.deletedAt && row.time <= now &&
                UlakNotificationSource.of(row.packageName) == row.source
        }
        if (additions.isEmpty()) return@synchronized
        val merged = withinLimit((state.messages + additions).distinctBy { it.id }, now)
        if (merged != state.messages) saveJournal(state.copy(messages = merged))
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
        .put("notificationKey", message.notificationKey).put("conversation", message.conversation)
        .put("sender", message.sender).put("text", message.text).put("time", message.time).put("unread", message.unread)

    private fun decodeMessage(raw: JSONObject): UlakNotificationMessage? {
        val pkg = raw.optString("package")
        val source = UlakNotificationSource.of(pkg) ?: return null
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

        fun notificationAvailabilityChanged() = synchronized(lock) {
            generation.value += 1
        }

        private fun validRegion(region: String): Boolean = region == "KR" || region == "TR"
    }
}
