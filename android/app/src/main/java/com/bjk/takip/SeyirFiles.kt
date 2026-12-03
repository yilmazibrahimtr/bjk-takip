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
import java.io.File
import java.util.concurrent.Executors

/** Receives an archive only from the bundled main frame and saves to a user-selected URI. */
internal class SeyirFiles(private val activity: Activity) {
    companion object {
        const val REQUEST_SAVE = 4715
        private const val ORIGIN = "https://appassets.androidplatform.net"
        private const val MAX_SIZE = 512L * 1024 * 1024
        private const val CHUNK_SIZE = 256 * 1024
        private val NAME = Regex("TAMGA-SEYIR-[0-9TZ-]{10,40}\\.tamgaseyir")
    }

    private val io = Executors.newSingleThreadExecutor()
    private var stage: File? = null
    private var expected = 0L
    private var written = 0L
    private var pickerReply: JavaScriptReplyProxy? = null

    fun attach(web: WebView) {
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) return
        WebViewCompat.addWebMessageListener(web, "TamgaSeyirFiles", setOf(ORIGIN)) { _, message, origin, main, reply ->
            if (!main || origin.toString().trimEnd('/') != ORIGIN || message.type != WebMessageCompat.TYPE_STRING) {
                return@addWebMessageListener
            }
            val data = message.data ?: return@addWebMessageListener
            io.execute { receive(data, reply) }
        }
    }

    private fun talk(reply: JavaScriptReplyProxy, message: String) {
        activity.runOnUiThread { if (!activity.isDestroyed) reply.postMessage(message) }
    }

    private fun clear() {
        stage?.delete()
        stage = null
        expected = 0
        written = 0
    }

    private fun receive(data: String, reply: JavaScriptReplyProxy) {
        if (pickerReply != null) {
            talk(reply, "error:Önce açık dosya seçiciyi kapatın.")
            return
        }
        try {
            when {
                data.startsWith("begin:") -> {
                    clear()
                    expected = data.substringAfter(':').toLong()
                    require(expected in 1..MAX_SIZE)
                    val dir = File(activity.cacheDir, "seyir-export").apply { mkdirs() }
                    dir.listFiles()?.filter { it.lastModified() < System.currentTimeMillis() - 24 * 60 * 60 * 1000 }
                        ?.forEach { it.delete() }
                    stage = File.createTempFile("archive-", ".tmp", dir)
                    talk(reply, "ok")
                }
                data.startsWith("part:") -> {
                    require(data.length <= 5 + (CHUNK_SIZE + 2) / 3 * 4)
                    val bytes = Base64.decode(data.substringAfter(':'), Base64.NO_WRAP)
                    val file = checkNotNull(stage)
                    require(bytes.isNotEmpty() && bytes.size <= CHUNK_SIZE && written + bytes.size <= expected)
                    file.appendBytes(bytes)
                    written += bytes.size
                    talk(reply, "ok")
                }
                data.startsWith("save:") -> {
                    val name = data.substringAfter(':')
                    require(NAME.matches(name) && stage != null && written == expected)
                    pickerReply = reply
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
                data == "reset" -> clear()
            }
        } catch (_: Exception) {
            clear()
            talk(reply, "error:Yedek hazırlanamadı. Cihazda boş alan olduğunu kontrol edin.")
        }
    }

    fun onSaveResult(resultCode: Int, uri: Uri?) {
        io.execute {
            val target = uri?.takeIf { resultCode == Activity.RESULT_OK && it.scheme == "content" }
            finish(target, if (resultCode == Activity.RESULT_OK && target == null) "error:Kaydetme konumu açılamadı." else "cancel")
        }
    }

    private fun finish(uri: Uri?, noDestination: String) {
        val reply = pickerReply ?: return
        val result = try {
            if (uri == null) noDestination
            else {
                val file = checkNotNull(stage)
                val output = checkNotNull(activity.contentResolver.openOutputStream(uri, "w"))
                output.use { file.inputStream().use { input -> input.copyTo(it) } }
                "ok"
            }
        } catch (_: Exception) {
            if (uri != null) runCatching { DocumentsContract.deleteDocument(activity.contentResolver, uri) }
            "error:Yedek seçilen konuma yazılamadı."
        } finally {
            pickerReply = null
            clear()
        }
        talk(reply, result)
    }

    fun close() {
        io.execute { clear() }
        io.shutdown()
    }
}
