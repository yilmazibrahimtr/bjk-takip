package com.bjk.takip

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.webkit.JavascriptInterface
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import com.google.android.gms.auth.api.identity.AuthorizationRequest
import com.google.android.gms.auth.api.identity.AuthorizationResult
import com.google.android.gms.auth.api.identity.Identity
import com.google.android.gms.common.api.Scope
import org.json.JSONObject

class MainActivity : Activity() {
    private lateinit var web: WebView
    private val RC_AUTH = 4711
    private val scopes = listOf(Scope("https://www.googleapis.com/auth/spreadsheets"))

    /** Web sayfasının çağırdığı köprü: window.Android */
    inner class Bridge {
        @JavascriptInterface
        fun requestToken() { runOnUiThread { authorize() } }

        @JavascriptInterface
        fun isApp(): Boolean = true
    }

    private fun authorize() {
        val req = AuthorizationRequest.builder().setRequestedScopes(scopes).build()
        Identity.getAuthorizationClient(this).authorize(req)
            .addOnSuccessListener { res ->
                if (res.hasResolution()) {
                    try {
                        startIntentSenderForResult(res.pendingIntent!!.intentSender, RC_AUTH, null, 0, 0, 0, null)
                    } catch (e: Exception) { deliverError("Google girişi açılamadı: " + e.message) }
                } else deliver(res)
            }
            .addOnFailureListener { e -> deliverError("Google girişi başarısız: " + (e.message ?: "")) }
    }

    private fun deliver(res: AuthorizationResult) {
        val t = res.accessToken
        if (t.isNullOrEmpty()) deliverError("Google erişim izni alınamadı")
        else web.evaluateJavascript("window.bjkOnToken && window.bjkOnToken(" + JSONObject.quote(t) + ")", null)
    }

    private fun deliverError(msg: String) {
        web.evaluateJavascript("window.bjkOnTokenError && window.bjkOnTokenError(" + JSONObject.quote(msg) + ")", null)
    }

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode != RC_AUTH) return
        try {
            val res = Identity.getAuthorizationClient(this).getAuthorizationResultFromIntent(data)
            deliver(res)
        } catch (e: Exception) { deliverError("Giriş iptal edildi ya da başarısız oldu") }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        web = WebView(this)
        setContentView(web)
        web.setBackgroundColor(0xFF0B0B0B.toInt())
        web.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            cacheMode = WebSettings.LOAD_DEFAULT
            mediaPlaybackRequiresUserGesture = true
        }
        web.addJavascriptInterface(Bridge(), "Android")
        web.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val url = request.url
                if (url.host == Uri.parse(Config.SITE).host) return false
                // Dış bağlantılar (Naver Map vb.) ilgili uygulamada / tarayıcıda açılır
                try { startActivity(Intent(Intent.ACTION_VIEW, url)) } catch (_: Exception) { }
                return true
            }
        }
        val start = intent?.getStringExtra("hash")
        if (savedInstanceState != null) web.restoreState(savedInstanceState)
        else web.loadUrl(Config.SITE + (if (start != null) "#$start" else ""))
        WidgetWorker.schedule(this)
        WidgetWorker.runNow(this)
    }

    override fun onNewIntent(intent: Intent?) {
        super.onNewIntent(intent)
        val h = intent?.getStringExtra("hash") ?: return
        web.evaluateJavascript("location.hash='$h'", null)
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        web.saveState(outState)
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        if (web.canGoBack()) web.goBack() else super.onBackPressed()
    }
}
