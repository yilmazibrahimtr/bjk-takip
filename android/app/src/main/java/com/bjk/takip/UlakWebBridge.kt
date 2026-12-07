package com.bjk.takip

import android.app.Activity
import android.content.Intent
import android.webkit.WebView
import androidx.webkit.JavaScriptReplyProxy
import androidx.webkit.WebMessageCompat
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject

/** Only the bundled main frame may open ULAK. Replies never contain contact or message data. */
internal class UlakWebBridge(private val activity: Activity) {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private var reply: JavaScriptReplyProxy? = null
    private var update: Job? = null

    fun attach(web: WebView) {
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) return
        WebViewCompat.addWebMessageListener(web, "TamgaUlak", setOf(ORIGIN)) { _, message, origin, main, response ->
            if (!main || origin.toString().trimEnd('/') != ORIGIN || message.type != WebMessageCompat.TYPE_STRING ||
                activity.isFinishing || activity.isDestroyed) return@addWebMessageListener
            val data = message.data?.takeIf { it.length <= 512 } ?: return@addWebMessageListener
            val request = try { JSONObject(data) } catch (_: Exception) { return@addWebMessageListener }
            when (request.optString("action")) {
                "unread" -> { reply = response; refresh() }
                "open" -> {
                    val tab = request.optString("tab")
                    if (tab !in tabs) return@addWebMessageListener
                    val launch = Intent(activity, UlakActivity::class.java)
                        .putExtra("tab", tab)
                        .putExtra("dark", request.optBoolean("dark", true))
                    if (tab == "aramalar") launch.putExtra("query", request.optString("query").take(100))
                    activity.startActivity(launch)
                }
            }
        }
        scope.launch { UlakStore.changes.collect { refresh() } }
    }

    fun refresh() {
        val channel = reply ?: return
        update?.cancel()
        update = scope.launch {
            val count = withContext(Dispatchers.IO) { UlakStore(activity).badgeCount() }
            if (channel == reply && !activity.isFinishing && !activity.isDestroyed) channel.postMessage(count.toString())
        }
    }

    fun close() {
        reply = null
        scope.cancel()
    }

    companion object {
        private const val ORIGIN = "https://appassets.androidplatform.net"
        private val tabs = setOf("gelen", "aramalar", "ayarlar")
    }
}
