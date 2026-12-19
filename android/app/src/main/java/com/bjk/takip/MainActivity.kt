package com.bjk.takip

import android.annotation.SuppressLint
import android.Manifest
import android.app.Activity
import android.bluetooth.BluetoothManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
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
import android.webkit.WebChromeClient
import android.webkit.ValueCallback
import android.webkit.WebResourceResponse
import androidx.webkit.WebViewAssetLoader
import androidx.core.view.WindowCompat
import com.google.android.gms.auth.api.identity.AuthorizationRequest
import com.google.android.gms.auth.api.identity.AuthorizationResult
import com.google.android.gms.auth.api.identity.Identity
import com.google.android.gms.common.api.Scope
import org.json.JSONObject
import com.google.mlkit.genai.common.FeatureStatus
import com.google.mlkit.genai.prompt.Generation
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.launch
import kotlinx.coroutines.cancel
import kotlinx.coroutines.withContext
import java.util.ArrayDeque
import java.util.UUID
import java.util.concurrent.atomic.AtomicReference
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import androidx.core.content.ContextCompat
import androidx.core.content.FileProvider

class MainActivity : Activity() {
    private lateinit var web: WebView
    private val tripChangedReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) { aiJs("bjkTripStatusChanged") }
    }
    private val RC_AUTH = 4711
    private val RC_PHOTO = 4712
    private val RC_DOC = 4713
    private val RC_WEB_FILE = 4714
    private val RC_WEB_CAMERA = 4715
    private val RC_BORU_DOCUMENT = 4716
    private val RC_BORU_CAMERA = 4717
    private var boruDocument: Pair<String, String>? = null
    private var boruCamFile: File? = null
    private var cameraUri: Uri? = null
    private var webFileCallback: ValueCallback<Array<Uri>>? = null
    private lateinit var seyirFiles: SeyirFiles
    private var personalFiles: PersonalFiles? = null
    private var ulak: UlakWebBridge? = null
    private val sharedText = AtomicReference("")
    private val sharedFile = AtomicReference<SharedCapture?>(null)
    private val shareError = AtomicReference("")
    private var shareGeneration = 0
    private val pendingActions = ArrayDeque<ShellLaunchGuard.PendingAction>()
    private var webPageReady = false
    private var pageGeneration = 0
    private var actionRunning = false
    private var receiverRegistered = false
    private var launchExtrasConsumed = false
    private val sheetsScope = Scope("https://www.googleapis.com/auth/spreadsheets")
    private val scopes = listOf(sheetsScope, Scope("https://www.googleapis.com/auth/drive"))
    private val gmailScope = Scope(UlakGmail.SCOPE)

    /** Web sayfasının çağırdığı köprü: window.Android */
    // BÖRÜ: cihaz içi Gemini Nano (ML Kit GenAI Prompt API). Veri cihazdan çıkmaz.
    private val aiScope = CoroutineScope(SupervisorJob() + Dispatchers.Main)
    private val aiModel by lazy { Generation.getClient() }
    private fun aiJs(fn: String, vararg args: String) {
        val a = args.joinToString(",") { JSONObject.quote(it) }
        runOnUiThread { if (::web.isInitialized) web.evaluateJavascript("window.$fn && window.$fn($a)", null) }
    }

    // Shared across Fold activity recreation, never stores route or user data.
    private companion object {
        val delivered = linkedSetOf<String>()
        fun claimOnce(id: String): Boolean = synchronized(delivered) {
            if (!delivered.add(id)) return@synchronized false
            if (delivered.size > 256) delivered.remove(delivered.first())
            true
        }
    }
    @Volatile private var activeDelivery: String? = null

    inner class Bridge {
        @JavascriptInterface
        fun claimWidgetDelivery(id: String): Boolean =
            activeDelivery == id && claimOnce(id)

        // DEFTERDAR fiş alıcı (kamera / dosya); WebView dosya seçicisinden bağımsız
        @JavascriptInterface
        fun setWidgetData(json: String) { try { TamgaWidgetData.put(this@MainActivity, json) } catch (_: Exception) { } }
        @JavascriptInterface
        fun setWidgetPrivacy(hidden: Boolean) { runOnUiThread { TamgaWidgetData.setPrivacy(this@MainActivity, hidden) } }
        // SERENCEBEY Haberler: yalnız izinli RSS akışları okunur (CORS engeli köprüyle aşılmaz,
        // akışlar yayıncıların herkese açık RSS'leridir). Sonuç bjkHaberAkisi ile JS'e döner.
        @JavascriptInterface
        fun haberAkisi(id: String, url: String) {
            val izinli = setOf("news.google.com", "www.sabah.com.tr", "www.fotomac.com.tr", "www.hurriyet.com.tr")
            aiScope.launch {
                val sonuc = withContext(Dispatchers.IO) {
                    try {
                        val u = URL(url)
                        require(u.protocol == "https" && u.host in izinli)
                        val baglanti = u.openConnection() as HttpURLConnection
                        baglanti.connectTimeout = 8000
                        baglanti.readTimeout = 8000
                        baglanti.setRequestProperty("User-Agent", "TAMGA/2.58 (RSS okuyucu)")
                        baglanti.setRequestProperty("Accept", "application/rss+xml, application/xml, text/xml")
                        baglanti.inputStream.use { girdi ->
                            val tampon = ByteArray(16_384)
                            val cikti = java.io.ByteArrayOutputStream()
                            while (cikti.size() < 700_000) {
                                val okunan = girdi.read(tampon, 0, minOf(tampon.size, 700_000 - cikti.size()))
                                if (okunan < 0) break
                                cikti.write(tampon, 0, okunan)
                            }
                            String(cikti.toByteArray(), Charsets.UTF_8)
                        }
                    } catch (_: Throwable) { "" }
                }
                aiJs("bjkHaberAkisi", JSONObject().put("id", id).put("xml", sonuc).toString())
            }
        }
        @JavascriptInterface
        fun setAppearance(light: Boolean) { runOnUiThread { applyAppearance(light) } }
        @JavascriptInterface
        fun takeSharedText(): String = sharedText.getAndSet("")
        @JavascriptInterface
        fun sharedFileInfo(): String {
            val error = shareError.getAndSet("")
            if (error.isNotEmpty()) return JSONObject().put("error", error).toString()
            return sharedFile.get()?.info() ?: "null"
        }
        @JavascriptInterface
        fun readSharedFile(id: String, offset: Int, count: Int): String =
            sharedFile.get()?.takeIf { it.id == id }?.chunk(offset, count).orEmpty()
        @JavascriptInterface
        fun discardSharedFile(id: String) {
            val file = sharedFile.get()?.takeIf { it.id == id } ?: return
            sharedFile.compareAndSet(file, null)
        }
        @JavascriptInterface
        fun pickReceipt(mode: String, tag: String) { runOnUiThread { try { FisAlici.start(this@MainActivity, mode, tag) } catch (e: Exception) { aiJs("bjkFisHata", if (mode == "camera") "Kamera açılamadı" else "Dosya seçici açılamadı") } } }
        @JavascriptInterface
        fun receiptCount(): Int = FisAlici.count(this@MainActivity)
        @JavascriptInterface
        fun takeReceipts(): String = try { FisAlici.take(this@MainActivity) } catch (_: Throwable) { "[]" }
        // SAĞLIK › Aktivite ve uyku (Health Connect; Samsung Health verisi buradan gelir)
        @JavascriptInterface
        fun healthStatus() {
            aiScope.launch { val r = try { HealthBridge.status(this@MainActivity).toString() } catch (e: Throwable) { JSONObject().put("sdk", "yok").put("hata", e.message ?: "").toString() }; aiJs("bjkHealthStatus", r) }
        }
        @JavascriptInterface
        fun healthRequest() {
            runOnUiThread {
                when (HealthBridge.sdk(this@MainActivity)) {
                    "hazir" -> try { startActivityForResult(HealthBridge.requestIntent(this@MainActivity), HealthBridge.RC_HEALTH) } catch (e: Exception) { healthOpenPermissions() }
                    else -> try { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse("market://details?id=com.google.android.apps.healthdata"))) } catch (_: Exception) { }
                }
            }
        }
        @JavascriptInterface
        fun healthRead(days: Int) {
            aiScope.launch { try { aiJs("bjkHealthData", HealthBridge.read(this@MainActivity, days.coerceIn(1, 90)).toString()) } catch (e: Throwable) { aiJs("bjkHealthError", e.message ?: "Okunamadı") } }
        }
        @JavascriptInterface
        fun healthOpenPermissions() {
            runOnUiThread {
                val tries = listOf(
                    Intent("android.health.connect.action.MANAGE_HEALTH_PERMISSIONS").putExtra(Intent.EXTRA_PACKAGE_NAME, packageName),
                    Intent("android.health.connect.action.HEALTH_HOME_SETTINGS"),
                    Intent("androidx.health.ACTION_HEALTH_CONNECT_SETTINGS"),
                    Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:com.google.android.apps.healthdata")))
                for (i in tries) { try { startActivity(i); return@runOnUiThread } catch (_: Exception) { } }
                aiJs("bjkHealthError", "Health Connect ayarları açılamadı")
            }
        }
        @JavascriptInterface
        fun healthOpenSettings() {
            runOnUiThread { try { startActivity(Intent("android.health.connect.action.HEALTH_HOME_SETTINGS")) } catch (_: Exception) { try { startActivity(Intent("androidx.health.ACTION_HEALTH_CONNECT_SETTINGS")) } catch (_: Exception) { } } }
        }
        @JavascriptInterface
        fun aiStatus() {
            aiScope.launch {
                val st = try {
                    when (aiModel.checkStatus()) {
                        FeatureStatus.AVAILABLE -> "hazir"
                        FeatureStatus.DOWNLOADABLE -> "indirilebilir"
                        FeatureStatus.DOWNLOADING -> "iniyor"
                        else -> "yok"
                    }
                } catch (e: Throwable) { "yok" }
                aiJs("bjkAiStatus", st)
            }
        }
        @JavascriptInterface
        fun aiDownload() {
            aiScope.launch {
                try { aiModel.download().collect { } ; aiJs("bjkAiStatus", "hazir") }
                catch (e: Throwable) { aiJs("bjkAiStatus", "yok", e.message ?: "indirilemedi") }
            }
        }
        @JavascriptInterface
        fun aiPrompt(id: String, prompt: String) {
            aiScope.launch {
                try {
                    val r = aiModel.generateContent(prompt)
                    aiJs("bjkAiResult", id, r.candidates.firstOrNull()?.text ?: "", "")
                } catch (e: Throwable) { aiJs("bjkAiResult", id, "", e.message ?: "BÖRÜ yanıt veremedi") }
            }
        }

        @JavascriptInterface
        fun boruPickDocument(id: String, receipt: Boolean) {
            runOnUiThread {
                if (boruDocument != null) {
                    aiJs("bjkBoruDocument", id, "", "Bir belge zaten okunuyor.")
                    return@runOnUiThread
                }
                boruDocument = id to (if (receipt) "receipt" else "document")
                try {
                    startActivityForResult(BoruDocument.picker(receipt), RC_BORU_DOCUMENT)
                } catch (_: Exception) {
                    boruDocument = null
                    aiJs("bjkBoruDocument", id, "", "Dosya seçici açılamadı.")
                }
            }
        }

        /** BÖRÜ: paylaş menüsünden gelen fotoğraf/PDF telefonda okunur. */
        @JavascriptInterface
        fun boruOcrShared(id: String, sharedId: String) {
            val file = sharedFile.get()?.takeIf { it.id == sharedId }
            if (file == null) { aiJs("bjkBoruDocument", id, "", "Paylaşılan dosya bulunamadı; yeniden paylaş."); return }
            aiScope.launch {
                try {
                    val text = withContext(Dispatchers.IO) { file.recognize(this@MainActivity) }
                    aiJs("bjkBoruDocument", id, text, if (text.isBlank()) "Belgede okunabilir metin bulunamadı." else "")
                } catch (error: IllegalArgumentException) {
                    aiJs("bjkBoruDocument", id, "", error.message?.takeIf { it.startsWith("PDF en fazla") } ?: "Belge okunamadı.")
                } catch (_: Exception) {
                    aiJs("bjkBoruDocument", id, "", "Belge okunamadı. Daha net bir fotoğraf veya farklı bir dosya deneyebilirsin.")
                }
            }
        }

        /** 2.19 Düzenli ödemeler: telefonda kurulu uygulamanın simgesi (PNG data URL), kurulu değilse boş. */
        @JavascriptInterface
        fun appIcon(pkg: String): String {
            if (!Regex("^[A-Za-z][\\w.]{2,100}$").matches(pkg)) return ""
            val b = UygulamaSimge.bitmap(this@MainActivity, listOf(pkg), 96) ?: return ""
            val out = java.io.ByteArrayOutputStream(); b.compress(android.graphics.Bitmap.CompressFormat.PNG, 100, out)
            return "data:image/png;base64," + android.util.Base64.encodeToString(out.toByteArray(), android.util.Base64.NO_WRAP)
        }

        /** Ana ekranda görünen uygulamalar (ad + paket), düzenli ödemeye simge seçmek için. */
        @JavascriptInterface
        fun launcherApps(): String = try {
            val pm = packageManager
            val list = pm.queryIntentActivities(Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER), 0)
                .map { it.activityInfo.packageName to it.loadLabel(pm).toString() }.distinctBy { it.first }.sortedBy { it.second.lowercase() }
            org.json.JSONArray(list.map { org.json.JSONObject().put("p", it.first).put("l", it.second) }).toString()
        } catch (e: Exception) { "[]" }

        /** Onay anı: kısa dokunsal geri bildirim (izin gerektirmez). */
        @JavascriptInterface
        fun haptic() {
            runOnUiThread {
                if (::web.isInitialized) web.performHapticFeedback(
                    if (Build.VERSION.SDK_INT >= 30) android.view.HapticFeedbackConstants.CONFIRM else android.view.HapticFeedbackConstants.LONG_PRESS
                )
            }
        }

        /** BÖRÜ motoru: fotoğraf/PDF cihazda okunur, Excel/CSV/metin ham olarak web tarafına verilir. */
        @JavascriptInterface
        fun boruPickAny(id: String) {
            runOnUiThread {
                if (boruDocument != null) { aiJs("bjkBoruDocument", id, "", "Bir belge zaten okunuyor."); return@runOnUiThread }
                boruDocument = id to "any"
                try { startActivityForResult(BoruDocument.pickerAny(), RC_BORU_DOCUMENT) }
                catch (_: Exception) { boruDocument = null; aiJs("bjkBoruDocument", id, "", "Dosya seçici açılamadı.") }
            }
        }

        @JavascriptInterface
        fun boruCamera(id: String) {
            runOnUiThread {
                if (boruDocument != null) { aiJs("bjkBoruDocument", id, "", "Bir belge zaten okunuyor."); return@runOnUiThread }
                try {
                    val dir = File(cacheDir, "fis").apply { mkdirs() }
                    val file = File(dir, "boru-" + System.currentTimeMillis() + "-" + UUID.randomUUID().toString().take(8) + ".jpg")
                    val uri = FileProvider.getUriForFile(this@MainActivity, packageName + ".files", file)
                    val cam = Intent(android.provider.MediaStore.ACTION_IMAGE_CAPTURE).apply {
                        putExtra(android.provider.MediaStore.EXTRA_OUTPUT, uri)
                        addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION or Intent.FLAG_GRANT_READ_URI_PERMISSION)
                    }
                    boruDocument = id to "camera"
                    boruCamFile = file
                    startActivityForResult(cam, RC_BORU_CAMERA)
                } catch (_: Exception) {
                    boruDocument = null; boruCamFile = null
                    aiJs("bjkBoruDocument", id, "", "Kamera açılamadı.")
                }
            }
        }

        @JavascriptInterface
        fun requestToken() { runOnUiThread { authorize() } }

        @JavascriptInterface
        fun requestTokenSilently(requestId: String) { runOnUiThread { authorizeApprovalQueue(requestId) } }

        @JavascriptInterface
        fun isApp(): Boolean = true

        // ---- araç / yolculuk ----
        @JavascriptInterface
        fun getTrips(): String = TripStore.all(this@MainActivity).toString()

        @JavascriptInterface
        fun getTripStatus(): String {
            val p = getSharedPreferences("bjk", Context.MODE_PRIVATE)
            val progress = TripService.progress
            return JSONObject()
                .put("fine", has(Manifest.permission.ACCESS_FINE_LOCATION))
                .put("background", Build.VERSION.SDK_INT < 29 || has(Manifest.permission.ACCESS_BACKGROUND_LOCATION))
                .put("bluetooth", Build.VERSION.SDK_INT < 31 || has(Manifest.permission.BLUETOOTH_CONNECT))
                .put("notify", Build.VERSION.SDK_INT < 33 || has(Manifest.permission.POST_NOTIFICATIONS))
                .put("carName", p.getString("carName", "")).put("carAddr", p.getString("carAddr", ""))
                .put("recording", progress != null)
                .put("km", progress?.let { TripStore.displayKm(it.meters) })
                .put("fuelL100", progress?.fuelL100).toString()
        }

        @JavascriptInterface
        fun setTripFuelRate(rate: Double) { runOnUiThread { TripService.supplyFuelRate(rate) } }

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
        fun pickCarPhotos() {
            runOnUiThread {
                val i = Intent(Intent.ACTION_GET_CONTENT).setType("image/*").addCategory(Intent.CATEGORY_OPENABLE).putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
                try { startActivityForResult(Intent.createChooser(i, "Araç fotoğrafı seç"), RC_PHOTO) } catch (_: Exception) { }
            }
        }

        @JavascriptInterface
        fun getCarPhotos(): String {
            val arr = JSONArray()
            photoDir().listFiles()?.filter { it.name.endsWith(".jpg") }?.sortedBy { it.name }?.forEach {
                arr.put(JSONObject().put("id", it.name).put("src", "data:image/jpeg;base64," + android.util.Base64.encodeToString(it.readBytes(), android.util.Base64.NO_WRAP)))
            }
            return arr.toString()
        }

        @JavascriptInterface
        fun deleteCarPhoto(id: String) { if (id.matches(Regex("\\d+(?:-[a-f0-9]{8})?\\.jpg"))) java.io.File(photoDir(), id).delete() }

        @JavascriptInterface
        fun openVault() { runOnUiThread { startActivity(Intent(this@MainActivity, VaultActivity::class.java)) } }

        @JavascriptInterface
        fun pickDocument() {
            runOnUiThread {
                val i = Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*")
                try { startActivityForResult(i, RC_DOC) } catch (_: Exception) { }
            }
        }

        @JavascriptInterface
        fun deleteTrips() { try { java.io.File(filesDir, "trips.json").delete() } catch (_: Exception) { } }
    }

    private fun applyAppearance(light: Boolean) {
        val color = if (light) 0xFFF1F3F9.toInt() else 0xFF101113.toInt()
        window.statusBarColor = color
        window.navigationBarColor = color
        WindowCompat.getInsetsController(window, window.decorView).apply {
            isAppearanceLightStatusBars = light
            isAppearanceLightNavigationBars = light
        }
        if (::web.isInitialized) web.setBackgroundColor(color)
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
        wakeQueue()
        ulak?.refresh()
        if (packageName == "com.tamga.otag") TamgaWidgetData.updateAll(this)
        if (::web.isInitialized) web.evaluateJavascript("window.bjkTripStatusChanged && window.bjkTripStatusChanged()", null)
    }

    private fun authorizeApprovalQueue(requestId: String) {
        val required = listOf(sheetsScope)
        val req = AuthorizationRequest.builder().setRequestedScopes(required)
            .setOptOutIncludingGrantedScopes(true).build()
        Identity.getAuthorizationClient(this).authorize(req)
            .addOnSuccessListener { result ->
                val token = if (result.hasResolution()) "" else googleDataToken(result, required).orEmpty()
                aiJs("bjkOnSilentToken", requestId, token)
            }
            .addOnFailureListener { aiJs("bjkOnSilentToken", requestId, "") }
    }

    private fun authorize() {
        val req = AuthorizationRequest.builder().setRequestedScopes(scopes)
            .setOptOutIncludingGrantedScopes(true).build()
        Identity.getAuthorizationClient(this).authorize(req)
            .addOnSuccessListener { res ->
                if (res.hasResolution()) {
                    try {
                        startIntentSenderForResult(res.pendingIntent!!.intentSender, RC_AUTH, null, 0, 0, 0, null)
                    } catch (e: Exception) { deliverError("Google girişi açılamadı: " + e.message) }
                } else deliver(res)
            }
            .addOnFailureListener { e -> deliverError(authErrorText(e)) }
    }

    private fun deliver(res: AuthorizationResult) {
        val t = googleDataToken(res, scopes)
        if (t.isNullOrEmpty()) deliverError("Google erişim izni alınamadı")
        else web.evaluateJavascript("window.bjkOnToken && window.bjkOnToken(" + JSONObject.quote(t) + ")", null)
    }

    private fun googleDataToken(result: AuthorizationResult, required: List<Scope>): String? {
        val granted = result.grantedScopes.orEmpty()
        if (gmailScope.scopeUri in granted || !required.all { it.scopeUri in granted }) return null
        return result.accessToken
    }

    /** Google hata kodunu ve olası nedenini Türkçe açıklar (kod 10: paket/imza Google Cloud'da tanımlı değil). */
    private fun authErrorText(e: Exception): String {
        val code = (e as? com.google.android.gms.common.api.ApiException)?.statusCode
        val why = when (code) {
            10 -> "Google Cloud'da bu paket ($packageName) ve uygulama imzası (SHA-1) için Android OAuth istemcisi tanımlı değil."
            7 -> "İnternet bağlantısı yok ya da zayıf."
            16, 12501 -> "Giriş iptal edildi."
            8 -> "Google Play hizmetlerinde geçici bir sorun var; biraz sonra tekrar dene."
            else -> e.message ?: "Bilinmeyen hata."
        }
        return "Google girişi tamamlanamadı" + (if (code != null) " (kod $code)" else "") + ": " + why
    }

    private fun deliverError(msg: String) {
        web.evaluateJavascript("window.bjkOnTokenError && window.bjkOnTokenError(" + JSONObject.quote(msg) + ")", null)
    }

    @Deprecated("Deprecated in Java")
    private fun photoDir() = java.io.File(filesDir, "car").apply { mkdirs() }

    private fun savePhotos(data: Intent?) {
        val uris = ArrayList<Uri>()
        data?.clipData?.let { c -> for (i in 0 until c.itemCount) uris.add(c.getItemAt(i).uri) }
        if (uris.isEmpty()) data?.data?.let { uris.add(it) }
        Thread {
            for (u in uris) try {
                val o = android.graphics.BitmapFactory.Options().apply { inJustDecodeBounds = true }
                contentResolver.openInputStream(u)?.use { android.graphics.BitmapFactory.decodeStream(it, null, o) }
                var sample = 1; while (maxOf(o.outWidth, o.outHeight) / (sample * 2) >= 1400) sample *= 2
                var bmp = contentResolver.openInputStream(u)?.use { android.graphics.BitmapFactory.decodeStream(it, null, android.graphics.BitmapFactory.Options().apply { inSampleSize = sample }) } ?: continue
                try {
                    // EXIF yönünü uygula
                    val rot = try { contentResolver.openInputStream(u)?.use { androidx.exifinterface.media.ExifInterface(it).rotationDegrees } ?: 0 } catch (_: Exception) { 0 }
                    if (rot != 0) {
                        val m = android.graphics.Matrix(); m.postRotate(rot.toFloat())
                        val rotated = android.graphics.Bitmap.createBitmap(bmp, 0, 0, bmp.width, bmp.height, m, true)
                        if (rotated !== bmp) { bmp.recycle(); bmp = rotated }
                    }
                    val sc = 1400.0 / maxOf(bmp.width, bmp.height)
                    if (sc < 1) {
                        val scaled = android.graphics.Bitmap.createScaledBitmap(bmp, (bmp.width * sc).toInt(), (bmp.height * sc).toInt(), true)
                        if (scaled !== bmp) { bmp.recycle(); bmp = scaled }
                    }
                    java.io.File(photoDir(), "${System.currentTimeMillis()}-${UUID.randomUUID().toString().take(8)}.jpg").outputStream().use { bmp.compress(android.graphics.Bitmap.CompressFormat.JPEG, 82, it) }
                } finally {
                    if (!bmp.isRecycled) bmp.recycle()
                }
            } catch (_: Exception) { }
            runOnUiThread { web.evaluateJavascript("window.bjkCarPhotosChanged && window.bjkCarPhotosChanged()", null) }
        }.start()
    }

    private fun sendDoc(u: Uri) {
        Thread {
            try {
                var name = "belge"; var size = -1L
                contentResolver.query(u, null, null, null, null)?.use { c ->
                    if (c.moveToFirst()) {
                        val ni = c.getColumnIndex(android.provider.OpenableColumns.DISPLAY_NAME); if (ni >= 0) name = c.getString(ni) ?: name
                        val si = c.getColumnIndex(android.provider.OpenableColumns.SIZE); if (si >= 0) size = c.getLong(si)
                    }
                }
                if (size > 25L * 1024 * 1024) { runOnUiThread { web.evaluateJavascript("window.bjkDocError && window.bjkDocError('Dosya 25 MB\\'tan büyük')", null) }; return@Thread }
                val mime = contentResolver.getType(u) ?: "application/octet-stream"
                val b = contentResolver.openInputStream(u)?.use { it.readBytes() } ?: return@Thread
                val b64 = android.util.Base64.encodeToString(b, android.util.Base64.NO_WRAP)
                runOnUiThread { web.evaluateJavascript("window.bjkDocPicked && window.bjkDocPicked(" + JSONObject.quote(name) + "," + JSONObject.quote(mime) + "," + JSONObject.quote(b64) + ")", null) }
            } catch (e: Exception) { runOnUiThread { web.evaluateJavascript("window.bjkDocError && window.bjkDocError('Dosya okunamadı')", null) } }
        }.start()
    }

    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode == RC_BORU_CAMERA) {
            val (id, _) = boruDocument ?: return
            val file = boruCamFile
            boruCamFile = null
            if (resultCode != RESULT_OK || file == null || !file.exists() || file.length() == 0L) {
                boruDocument = null
                file?.delete()
                aiJs("bjkBoruDocument", id, "", "")
                return
            }
            aiScope.launch {
                try {
                    val text = withContext(Dispatchers.IO) { BoruDocument.recognize(this@MainActivity, Uri.fromFile(file), false, "image/jpeg") }
                    aiJs("bjkBoruDocument", id, text, if (text.isBlank()) "Fotoğrafta okunabilir metin bulunamadı." else "")
                } catch (_: Exception) {
                    aiJs("bjkBoruDocument", id, "", "Fotoğraf okunamadı. Belgeyi düz ve aydınlık bir yerde yeniden çek.")
                } finally { boruDocument = null; file.delete() }
            }
            return
        }
        if (requestCode == RC_BORU_DOCUMENT) {
            val (id, mode) = boruDocument ?: return
            val receipt = mode == "receipt"
            val uri = data?.data
            if (resultCode != RESULT_OK || uri == null) {
                boruDocument = null
                aiJs("bjkBoruDocument", id, "", "")
                return
            }
            aiScope.launch {
                try {
                    val mime = BoruDocument.mimeOf(this@MainActivity, uri)
                    if (mode == "any" && !BoruDocument.needsOcr(mime)) {
                        val name = BoruDocument.displayName(this@MainActivity, uri)
                        val raw = withContext(Dispatchers.IO) { BoruDocument.readRaw(this@MainActivity, uri, mime) }
                        aiJs("bjkBoruDosya", id, name, mime, raw, "")
                        return@launch
                    }
                    val text = withContext(Dispatchers.IO) { BoruDocument.recognize(this@MainActivity, uri, receipt) }
                    aiJs("bjkBoruDocument", id, text, if (text.isBlank()) "Belgede okunabilir metin bulunamadı." else "")
                } catch (error: IllegalArgumentException) {
                    aiJs("bjkBoruDocument", id, "", error.message.orEmpty().takeIf {
                        it.startsWith("PDF en fazla") || it.startsWith("Fiş için") || it.startsWith("Fotoğraf, PDF") || it.startsWith("Tablo dosyası")
                    } ?: "Belge okunamadı.")
                } catch (_: Exception) {
                    aiJs("bjkBoruDocument", id, "", "Belge okunamadı. Daha net bir fotoğraf veya farklı bir dosya deneyebilirsin.")
                } finally { boruDocument = null }
            }
            return
        }
        if (requestCode == HealthBridge.RC_HEALTH) { aiJs("bjkHealthDondu"); Bridge().healthStatus(); return }
        if (requestCode == FisAlici.RC_CAM || requestCode == FisAlici.RC_FILE) {
            if (resultCode != RESULT_OK) { FisAlici.result(this, requestCode, resultCode, data); aiJs("bjkFisIptal"); return }
            aiJs("bjkFisHazirlaniyor")
            Thread { val n = try { FisAlici.result(this, requestCode, resultCode, data) } catch (_: Throwable) { 0 }; if (n > 0) aiJs("bjkFisHazir") else aiJs("bjkFisHata", "Seçilen dosya okunamadı") }.start()
            return
        }
        if (requestCode == SeyirFiles.REQUEST_SAVE) {
            seyirFiles.onSaveResult(resultCode, data?.data)
            return
        }
        if (requestCode == PersonalFiles.REQUEST_SAVE) {
            personalFiles?.onSaveResult(resultCode, data?.data)
            return
        }
        if (requestCode == RC_WEB_CAMERA) {
            webFileCallback?.onReceiveValue(if (resultCode == RESULT_OK && cameraUri != null) arrayOf(cameraUri!!) else null)
            webFileCallback = null
            cameraUri = null
            return
        }
        if (requestCode == RC_WEB_FILE) {
            val selected = if (resultCode == RESULT_OK) {
                val items = ArrayList<Uri>()
                data?.clipData?.let { clips ->
                    for (i in 0 until clips.itemCount) items.add(clips.getItemAt(i).uri)
                }
                data?.data?.let { if (!items.contains(it)) items.add(it) }
                items.filter { it.scheme == "content" }.distinct().toTypedArray().takeIf { it.isNotEmpty() }
            } else null
            webFileCallback?.onReceiveValue(selected)
            webFileCallback = null
            return
        }
        if (requestCode == RC_PHOTO) { if (resultCode == RESULT_OK) savePhotos(data); return }
        if (requestCode == RC_DOC) { if (resultCode == RESULT_OK) data?.data?.let { sendDoc(it) }; return }
        if (requestCode != RC_AUTH) return
        if (resultCode != RESULT_OK && data == null) { deliverError("Google girişi iptal edildi."); return }
        try {
            val res = Identity.getAuthorizationClient(this).getAuthorizationResultFromIntent(data)
            deliver(res)
        } catch (e: Exception) { deliverError(authErrorText(e)) }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        web = WebView(this)
        ContextCompat.registerReceiver(this, tripChangedReceiver, IntentFilter(TripService.CHANGED), ContextCompat.RECEIVER_NOT_EXPORTED)
        receiverRegistered = true
        seyirFiles = SeyirFiles(this).also { it.attach(web) }
        if (packageName == "com.tamga.otag") {
            personalFiles = PersonalFiles(this).also { it.attach(web) }
            ulak = UlakWebBridge(this).also { it.attach(web) }
        }
        setContentView(web)
        web.setBackgroundColor(0xFF0B0B0B.toInt())
        web.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            cacheMode = WebSettings.LOAD_DEFAULT
            mediaPlaybackRequiresUserGesture = true
        }
        web.webChromeClient = object : WebChromeClient() {
            override fun onShowFileChooser(
                webView: WebView?,
                filePathCallback: ValueCallback<Array<Uri>>?,
                fileChooserParams: FileChooserParams?
            ): Boolean {
                webFileCallback?.onReceiveValue(null)
                webFileCallback = filePathCallback
                val types = fileChooserParams?.acceptTypes.orEmpty().flatMap { it.split(",") }.map { it.trim() }.filter { it.isNotEmpty() }
                // Fiş/ekstre ve belge fotoğrafı: yalnız görsel + PDF kabul eden alanlar (kamera ya da çoklu seçim)
                if (types.contains("application/pdf") && types.all { it.startsWith("image/") || it == "application/pdf" }) {
                    return try {
                        if (fileChooserParams?.isCaptureEnabled == true) {
                            val dir = java.io.File(cacheDir, "fis").apply { mkdirs() }
                            val file = java.io.File(dir, "fis-" + System.currentTimeMillis() + "-" + UUID.randomUUID().toString().take(8) + ".jpg")
                            cameraUri = androidx.core.content.FileProvider.getUriForFile(this@MainActivity, "$packageName.files", file)
                            val cam = Intent(android.provider.MediaStore.ACTION_IMAGE_CAPTURE).apply {
                                putExtra(android.provider.MediaStore.EXTRA_OUTPUT, cameraUri)
                                addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION or Intent.FLAG_GRANT_READ_URI_PERMISSION)
                            }
                            startActivityForResult(cam, RC_WEB_CAMERA)
                        } else {
                            val pick = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                                type = "*/*"
                                addCategory(Intent.CATEGORY_OPENABLE)
                                putExtra(Intent.EXTRA_MIME_TYPES, arrayOf("image/*", "application/pdf"))
                                putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
                            }
                            startActivityForResult(pick, RC_WEB_FILE)
                        }
                        true
                    } catch (_: Exception) {
                        webFileCallback?.onReceiveValue(null)
                        webFileCallback = null
                        true
                    }
                }
                return try {
                    val archive = fileChooserParams?.acceptTypes.orEmpty().any {
                        it.contains("application/") || it.contains(".tamgaseyir") || it.contains(".json")
                    }
                    val intent = Intent(if (archive) Intent.ACTION_OPEN_DOCUMENT else Intent.ACTION_GET_CONTENT).apply {
                        type = if (archive) "*/*" else "image/*"
                        addCategory(Intent.CATEGORY_OPENABLE)
                        putExtra(Intent.EXTRA_ALLOW_MULTIPLE, !archive && fileChooserParams?.mode == FileChooserParams.MODE_OPEN_MULTIPLE)
                    }
                    val picker = if (archive) intent else Intent.createChooser(intent, "Seyahat fotoğraflarını seç")
                    startActivityForResult(picker, RC_WEB_FILE)
                    true
                } catch (_: Exception) {
                    webFileCallback?.onReceiveValue(null)
                    webFileCallback = null
                    true
                }
            }
        }
        web.addJavascriptInterface(Bridge(), "Android")
        val assetLoader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()
        web.webViewClient = object : WebViewClient() {
            override fun onPageStarted(view: WebView, url: String?, favicon: android.graphics.Bitmap?) {
                super.onPageStarted(view, url, favicon)
                pageGeneration++
                activeDelivery = null
                retryProbe()
                webPageReady = false
                actionRunning = false
            }

            override fun onPageFinished(view: WebView, url: String?) {
                super.onPageFinished(view, url)
                if (url?.substringBefore('#') == Config.SITE && view.url?.substringBefore('#') == Config.SITE) {
                    wakeQueue()
                }
            }
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? {
                return assetLoader.shouldInterceptRequest(request.url)
            }
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val url = request.url
                if (url.scheme == "https" && url.authority == Uri.parse(Config.SITE).authority &&
                    url.path?.startsWith("/assets/") == true) return false
                if (!request.isForMainFrame) return true
                // intent:// bağlantıları (Naver Map, Kakao Map): uygulama yoksa web adresine düşer
                if (url.scheme == "intent") {
                    try {
                        val it = Intent.parseUri(url.toString(), Intent.URI_INTENT_SCHEME)
                        it.addCategory(Intent.CATEGORY_BROWSABLE); it.component = null; it.selector = null
                        if (it.`package` == packageName) return true
                        try { startActivity(it) } catch (_: android.content.ActivityNotFoundException) {
                            val fb = it.getStringExtra("browser_fallback_url")
                            if (fb != null && (fb.startsWith("https://") || fb.startsWith("http://"))) startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(fb)))
                        }
                    } catch (_: Exception) { }
                    return true
                }
                // Dış bağlantılar ilgili uygulamada / tarayıcıda açılır
                try { startActivity(Intent(Intent.ACTION_VIEW, url)) } catch (_: Exception) { }
                return true
            }
        }
        val share = intent?.action == Intent.ACTION_SEND
        var start: String? = null
        if (savedInstanceState != null) {
            launchExtrasConsumed = savedInstanceState.getBoolean("launchExtrasConsumed", false)
            ShellLaunchGuard.deserializeQueue(savedInstanceState.getString("pendingActions"))
                .forEach { pendingActions.addLast(it) }
            ShellLaunchGuard.consumeExtras(intent)
        } else if (!share && !launchExtrasConsumed) {
            val authorized = ShellLaunchGuard.isAuthorizedInternalIntent(this, intent)
            if (authorized) {
                if (intent?.getBooleanExtra("startTrip", false) == true) try { TripService.start(this) } catch (_: Exception) { }
                widgetEylem(intent)
                start = intent?.getStringExtra("hash")?.takeIf { ShellLaunchGuard.isSafeRoute(it) }
            }
            ShellLaunchGuard.consumeExtras(intent)
            launchExtrasConsumed = true
        }
        val preview = packageName == "com.tamga.otag.seyirpreview"
        if (savedInstanceState != null) {
            if (web.restoreState(savedInstanceState) == null) {
                web.loadUrl(if (preview) Config.SITE.substringBeforeLast('/') + "/seyir.html" else Config.SITE)
            }
        } else if (preview) {
            web.loadUrl(Config.SITE.substringBeforeLast('/') + "/seyir.html")
        } else {
            web.loadUrl(Config.SITE + (if (start != null) "#$start" else ""))
        }
        if (!preview) {
            WidgetWorker.schedule(this)
            WidgetWorker.runNow(this)
            if (share && savedInstanceState == null && packageName == "com.tamga.otag") intent?.let(::paylasim)
        }
    }

    override fun onNewIntent(intent: Intent?) {
        super.onNewIntent(intent)
        if (intent != null) setIntent(intent)
        if (intent?.action == Intent.ACTION_SEND) {
            if (packageName == "com.tamga.otag") paylasim(intent)
            return
        }
        val authorized = ShellLaunchGuard.isAuthorizedInternalIntent(this, intent)
        val rawHash = intent?.getStringExtra("hash")
        val shouldStartTrip = intent?.getBooleanExtra("startTrip", false) == true
        if (!authorized) {
            ShellLaunchGuard.consumeExtras(intent)
            return
        }
        if (shouldStartTrip) try { TripService.start(this) } catch (_: Exception) { }
        widgetEylem(intent)
        val h = rawHash?.takeIf { ShellLaunchGuard.isSafeRoute(it) }
        ShellLaunchGuard.consumeExtras(intent)
        launchExtrasConsumed = true
        if (h != null) {
            // onCreate owns the initial URL. A later route has only one delivery path.
            enqueueAction(ShellLaunchGuard.PendingAction(ShellLaunchGuard.KIND_HASH, h))
        }
        if (webPageReady) flushPendingActions() else wakeQueue()
    }

    private fun paylasim(incoming: Intent) {
        val type = incoming.type.orEmpty()
        val generation = ++shareGeneration
        sharedText.set("")
        sharedFile.set(null)
        shareError.set("")
        val hasStream = incoming.hasExtra(Intent.EXTRA_STREAM)
        if (type == "text/plain" && !hasStream) {
            val text = runCatching { incoming.getCharSequenceExtra(Intent.EXTRA_TEXT)?.toString()?.trim() }.getOrNull().orEmpty()
            if (text.isNotEmpty()) {
                sharedText.set(text.take(2048))
                aiJs("bjkSharedTextReady")
            }
            return
        }
        if (type != "application/pdf" && !type.startsWith("image/") && type != SharedCapture.XLSX && type !in SharedCapture.TEXT_TYPES) return
        aiScope.launch {
            val result = withContext(Dispatchers.IO) {
                runCatching { SharedCapture.read(this@MainActivity, incoming, type) }
            }
            if (generation != shareGeneration) return@launch
            result.fold(
                { sharedFile.set(it) },
                { shareError.set((it as? SharedCapture.Rejected)?.message ?: "Paylaşılan dosya okunamadı.") }
            )
            aiJs("bjkShareFileReady")
        }
    }

    /** Hızlı eylem widget'ı: sabit gecikme yerine WebView hazır olunca tekil tüketilen pendingActions kuyruğuna alınır. */
    private fun widgetEylem(i: Intent?) {
        if (i == null) return
        if (i.getBooleanExtra("fisKamera", false)) {
            i.removeExtra("fisKamera")
            enqueueAction(ShellLaunchGuard.PendingAction(ShellLaunchGuard.KIND_FIS_KAMERA, ""))
        }
        val e = i.getStringExtra("eylem")
        i.removeExtra("eylem")
        if (ShellLaunchGuard.isAllowedAction(e)) {
            enqueueAction(ShellLaunchGuard.PendingAction(ShellLaunchGuard.KIND_EYLEM, e!!))
        }
    }

    private fun enqueueAction(action: ShellLaunchGuard.PendingAction) {
        if (pendingActions.any { it.kind == action.kind && it.value == action.value }) return
        pendingActions.addLast(action)
    }

    private var attempts = 0
    private val probe = android.os.Handler(android.os.Looper.getMainLooper()) {
        checkPage()
        true
    }

    private fun wakeQueue() {
        attempts = 0
        probe.removeMessages(1)
        checkPage()
    }

    private fun retryProbe() {
        if (pendingActions.isEmpty() || probe.hasMessages(1) || isDestroyed || isFinishing) return
        if (attempts >= 15) {
            android.widget.Toast.makeText(this, "Widget bekliyor. Uygulamaya tekrar dönün.", android.widget.Toast.LENGTH_SHORT).show()
            return
        }
        val wait = minOf(1000L, 50L shl attempts++)
        probe.sendEmptyMessageDelayed(1, wait)
    }

    private fun checkPage() {
        if (!::web.isInitialized || pendingActions.isEmpty() || actionRunning ||
            isDestroyed || isFinishing || packageName == "com.tamga.otag.seyirpreview") return
        if (web.url?.substringBefore('#') != Config.SITE) {
            retryProbe()
            return
        }
        val generation = pageGeneration
        web.evaluateJavascript("document.readyState === 'complete'") { ready ->
            if (generation != pageGeneration || isDestroyed || isFinishing) return@evaluateJavascript
            if (ready == "true" && web.url?.substringBefore('#') == Config.SITE) {
                webPageReady = true
                flushPendingActions()
            } else retryProbe()
        }
    }

    private fun flushPendingActions() {
        if (!::web.isInitialized || !webPageReady || actionRunning ||
            web.url?.substringBefore('#') != Config.SITE || isFinishing || isDestroyed) return
        val action = pendingActions.firstOrNull() ?: return
        if (action.kind == ShellLaunchGuard.KIND_FIS_KAMERA) {
            pendingActions.removeFirst()
            if (claimOnce(action.delivery)) try { FisAlici.start(this, "camera", "") } catch (_: Exception) { }
            flushPendingActions()
            return
        }
        val arg = JSONObject.quote(action.value)
        val ticket = JSONObject.quote(action.delivery)
        val script = when (action.kind) {
            ShellLaunchGuard.KIND_EYLEM ->
                "(function(){if(typeof window.bjkEylem!=='function')return false;if(!window.Android.claimWidgetDelivery($ticket))return true;window.bjkEylem($arg);return true;})()"
            ShellLaunchGuard.KIND_HASH ->
                "(function(){if(typeof window.bjkNavigate!=='function')return false;if(!window.Android.claimWidgetDelivery($ticket))return true;window.bjkNavigate($arg);return true;})()"
            else -> return
        }
        val generation = pageGeneration
        actionRunning = true
        activeDelivery = action.delivery
        web.evaluateJavascript(script) { result ->
            if (generation != pageGeneration || isDestroyed) return@evaluateJavascript
            actionRunning = false
            if (result == "true" && pendingActions.firstOrNull() == action) {
                pendingActions.removeFirst()
                activeDelivery = null
                attempts = 0
                flushPendingActions()
            } else if (result == "false") retryProbe()
            else android.widget.Toast.makeText(this, "Widget eylemi doğrulanamadı", android.widget.Toast.LENGTH_SHORT).show()
        }
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        outState.putBoolean("launchExtrasConsumed", launchExtrasConsumed)
        outState.putString("pendingActions", ShellLaunchGuard.serializeQueue(pendingActions))
        web.saveState(outState)
    }

    override fun onDestroy() {
        probe.removeMessages(1)
        activeDelivery = null
        if (receiverRegistered) {
            try { unregisterReceiver(tripChangedReceiver) } catch (_: Exception) { }
            receiverRegistered = false
        }
        webFileCallback?.onReceiveValue(null)
        webFileCallback = null
        aiScope.cancel()
        if (::seyirFiles.isInitialized) seyirFiles.close()
        personalFiles?.close()
        ulak?.close()
        if (::web.isInitialized) {
            web.stopLoading()
            web.destroy()
        }
        super.onDestroy()
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        web.evaluateJavascript("Boolean(window.TAMGA?.hub?.closeActions())") { closed ->
            if (closed != "true") {
                if (web.canGoBack()) web.goBack() else super.onBackPressed()
            }
        }
    }
}
