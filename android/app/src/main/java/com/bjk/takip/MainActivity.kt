package com.bjk.takip

import android.annotation.SuppressLint
import android.Manifest
import android.app.Activity
import android.bluetooth.BluetoothManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.provider.Settings
import org.json.JSONArray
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

        // ---- araç / yolculuk ----
        @JavascriptInterface
        fun getTrips(): String = TripStore.all(this@MainActivity).toString()

        @JavascriptInterface
        fun getTripStatus(): String {
            val p = getSharedPreferences("bjk", Context.MODE_PRIVATE)
            return JSONObject()
                .put("fine", has(Manifest.permission.ACCESS_FINE_LOCATION))
                .put("background", Build.VERSION.SDK_INT < 29 || has(Manifest.permission.ACCESS_BACKGROUND_LOCATION))
                .put("bluetooth", Build.VERSION.SDK_INT < 31 || has(Manifest.permission.BLUETOOTH_CONNECT))
                .put("notify", Build.VERSION.SDK_INT < 33 || has(Manifest.permission.POST_NOTIFICATIONS))
                .put("carName", p.getString("carName", "")).put("carAddr", p.getString("carAddr", ""))
                .put("recording", TripService.running).toString()
        }

        @JavascriptInterface
        fun requestTripPermissions() { runOnUiThread { askPermissions() } }

        @JavascriptInterface
        fun listBtDevices(): String {
            val arr = JSONArray()
            try {
                val bm = getSystemService(BluetoothManager::class.java)
                for (d in bm.adapter?.bondedDevices ?: emptySet()) arr.put(JSONObject().put("name", d.name ?: d.address).put("addr", d.address))
            } catch (e: SecurityException) { }
            return arr.toString()
        }

        @JavascriptInterface
        fun setCar(addr: String, name: String) {
            getSharedPreferences("bjk", Context.MODE_PRIVATE).edit().putString("carAddr", addr).putString("carName", name).apply()
        }

        @JavascriptInterface
        fun startTrip() { runOnUiThread { try { TripService.start(this@MainActivity) } catch (_: Exception) { } } }

        @JavascriptInterface
        fun stopTrip() { runOnUiThread { TripService.stop(this@MainActivity) } }

        @JavascriptInterface
        fun deleteTrips() { try { java.io.File(filesDir, "trips.json").delete() } catch (_: Exception) { } }
    }

    private fun has(p: String) = checkSelfPermission(p) == PackageManager.PERMISSION_GRANTED

    private fun askPermissions() {
        val need = ArrayList<String>()
        if (!has(Manifest.permission.ACCESS_FINE_LOCATION)) { need.add(Manifest.permission.ACCESS_FINE_LOCATION); need.add(Manifest.permission.ACCESS_COARSE_LOCATION) }
        if (Build.VERSION.SDK_INT >= 31 && !has(Manifest.permission.BLUETOOTH_CONNECT)) need.add(Manifest.permission.BLUETOOTH_CONNECT)
        if (Build.VERSION.SDK_INT >= 33 && !has(Manifest.permission.POST_NOTIFICATIONS)) need.add(Manifest.permission.POST_NOTIFICATIONS)
        if (need.isNotEmpty()) { requestPermissions(need.toTypedArray(), 77); return }
        if (Build.VERSION.SDK_INT >= 29 && !has(Manifest.permission.ACCESS_BACKGROUND_LOCATION)) {
            if (Build.VERSION.SDK_INT >= 30) {
                // Android 11+: "Her zaman izin ver" ayarı uygulama ayarlarından seçilir
                try { startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$packageName"))) } catch (_: Exception) { }
            } else requestPermissions(arrayOf(Manifest.permission.ACCESS_BACKGROUND_LOCATION), 78)
        }
    }

    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        web.evaluateJavascript("window.bjkTripStatusChanged && window.bjkTripStatusChanged()", null)
    }

    override fun onResume() {
        super.onResume()
        if (::web.isInitialized) web.evaluateJavascript("window.bjkTripStatusChanged && window.bjkTripStatusChanged()", null)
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
                if (url.host != null && (url.host!!.endsWith("tile.openstreetmap.org") || url.host!!.endsWith("unpkg.com") || url.host!!.endsWith("cdnjs.cloudflare.com"))) return false
                // Dış bağlantılar (Naver Map vb.) ilgili uygulamada / tarayıcıda açılır
                try { startActivity(Intent(Intent.ACTION_VIEW, url)) } catch (_: Exception) { }
                return true
            }
        }
        if (intent?.getBooleanExtra("startTrip", false) == true) try { TripService.start(this) } catch (_: Exception) { }
        val start = intent?.getStringExtra("hash")
        if (savedInstanceState != null) web.restoreState(savedInstanceState)
        else web.loadUrl(Config.SITE + (if (start != null) "#$start" else ""))
        WidgetWorker.schedule(this)
        WidgetWorker.runNow(this)
    }

    override fun onNewIntent(intent: Intent?) {
        super.onNewIntent(intent)
        if (intent?.getBooleanExtra("startTrip", false) == true) try { TripService.start(this) } catch (_: Exception) { }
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
