package com.bjk.takip

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.provider.DocumentsContract
import android.util.Base64
import android.webkit.WebView
import androidx.webkit.JavaScriptReplyProxy
import androidx.webkit.WebMessageCompat
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import java.io.ByteArrayOutputStream
import java.io.File
import java.util.concurrent.Executors

/** Explicit file exports from the private archive. Decrypted bytes only live in memory before export. */
internal class PersonalFiles(private val activity: Activity) {
    companion object {
        const val REQUEST_SAVE = 4716
        private const val ORIGIN = "https://appassets.androidplatform.net"
        private const val MAX_SIZE = 10 * 1024 * 1024
        private const val MAX_BACKUP = 64 * 1024 * 1024
        private const val CHUNK_SIZE = 256 * 1024
        private val BACKUP_NAME = Regex("TAMGA-YEREL-[0-9TZ-]{10,40}\\.tamgayerel")
    }

    private val io = Executors.newSingleThreadExecutor()
    private var bytes: ByteArrayOutputStream? = null
    private var sealedBackup: File? = null
    private var expected = 0
    private var written = 0
    private var picker: JavaScriptReplyProxy? = null

    fun attach(web: WebView) {
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) return
        WebViewCompat.addWebMessageListener(web, "TamgaLocalFiles", setOf(ORIGIN)) { _, message, origin, main, reply ->
            if (!main || origin.toString().trimEnd('/') != ORIGIN || message.type != WebMessageCompat.TYPE_STRING) {
                return@addWebMessageListener
            }
            message.data?.let { data -> io.execute { receive(data, reply) } }
        }
    }

    private fun reply(to: JavaScriptReplyProxy, message: String) {
        activity.runOnUiThread { if (!activity.isDestroyed) to.postMessage(message) }
    }

    private fun reset() {
        bytes = null
        sealedBackup?.delete()
        sealedBackup = null
        expected = 0
        written = 0
        picker = null
    }

    private fun receive(message: String, to: JavaScriptReplyProxy) {
        if (picker != null) {
            reply(to, "error:Önce açık dosya seçiciyi kapat.")
            return
        }
        try {
            when {
                message.startsWith("begin:") || message.startsWith("backup:") -> {
                    reset()
                    val size = message.substringAfter(':').toInt()
                    val backup = message.startsWith("backup:")
                    val limit = if (backup) MAX_BACKUP else MAX_SIZE
                    require(size in 1..limit)
                    expected = size
                    if (backup) {
                        val dir = File(activity.cacheDir, "tamga-encrypted-exports").apply { mkdirs() }
                        dir.listFiles()?.filter { it.lastModified() < System.currentTimeMillis() - 86400000L }?.forEach { it.delete() }
                        sealedBackup = File.createTempFile("encrypted-", ".tmp", dir)
                    } else bytes = ByteArrayOutputStream(size)
                    reply(to, "ok")
                }
                message.startsWith("part:") -> {
                    require(message.length <= 5 + (CHUNK_SIZE + 2) / 3 * 4)
                    val part = Base64.decode(message.substringAfter(':'), Base64.NO_WRAP)
                    require(part.size in 1..CHUNK_SIZE && written + part.size <= expected)
                    val backup = sealedBackup
                    if (backup != null) backup.appendBytes(part) else checkNotNull(bytes).write(part)
                    written += part.size
                    reply(to, "ok")
                }
                message.startsWith("save:") -> {
                    val name = message.substringAfter(':').trim()
                    require(name.length in 1..180 && name !in listOf(".", "..") && name.none { it.isISOControl() || it == '/' || it == '\\' })
                    require(expected > 0 && written == expected)
                    require((sealedBackup != null) == BACKUP_NAME.matches(name))
                    picker = to
                    activity.runOnUiThread {
                        try {
                            val intent = Intent(Intent.ACTION_CREATE_DOCUMENT).apply {
                                addCategory(Intent.CATEGORY_OPENABLE)
                                type = "application/octet-stream"
                                putExtra(Intent.EXTRA_TITLE, name)
                            }
                            activity.startActivityForResult(intent, REQUEST_SAVE)
                        } catch (_: Exception) {
                            io.execute { finish(null, "error:Dosya kaydetme ekranı açılamadı.") }
                        }
                    }
                }
                message == "reset" -> reset()
            }
        } catch (_: Exception) {
            reset()
            reply(to, "error:Dosya kaydetmeye hazırlanamadı.")
        }
    }

    fun onSaveResult(resultCode: Int, uri: Uri?) {
        io.execute {
            val target = uri?.takeIf { resultCode == Activity.RESULT_OK && it.scheme == "content" }
            finish(target, if (resultCode == Activity.RESULT_OK) "error:Kaydetme konumu açılamadı." else "cancel")
        }
    }

    private fun finish(uri: Uri?, noDestination: String) {
        val to = picker ?: return
        val result = try {
            if (uri == null) noDestination
            else {
                val output = checkNotNull(activity.contentResolver.openOutputStream(uri, "w"))
                output.use { target ->
                    val backup = sealedBackup
                    if (backup != null) backup.inputStream().use { source -> source.copyTo(target) }
                    else checkNotNull(bytes).writeTo(target)
                }
                "ok"
            }
        } catch (_: Exception) {
            if (uri != null) runCatching { DocumentsContract.deleteDocument(activity.contentResolver, uri) }
            "error:Dosya seçilen konuma yazılamadı."
        } finally {
            reset()
        }
        reply(to, result)
    }

    fun close() {
        io.execute { reset() }
        io.shutdown()
    }
}
