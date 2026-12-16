package com.bjk.takip

import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import androidx.work.Constraints
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.Worker
import androidx.work.WorkerParameters
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.TimeUnit
import kotlin.math.roundToInt

/**
 * 2.37 · Çift saat widget'ının hava durumu. Open-Meteo (API anahtarı gerektirmez); yalnız Seul ve Ankara (2.47; önce İstanbul)
 * şehir merkezlerinin koordinatı gönderilir, kişisel konum gönderilmez. Saatte bir arka planda yenilenir;
 * sonuç `tamga_widget` tercihlerinde `hava:v1` olarak saklanır.
 */
object Hava {
    data class Sehir(val key: String, val lat: Double, val lon: Double, val tz: String)
    val SEHIRLER = listOf(Sehir("seul", 37.5665, 126.978, "Asia/Seoul"), Sehir("ank", 39.9334, 32.8597, "Europe/Istanbul"))
    private const val ANAHTAR = "hava:v1"
    const val TAZE = 40 * 60_000L
    const val ESKI = 6 * 3600_000L

    private fun prefs(ctx: Context) = ctx.getSharedPreferences("tamga_widget", Context.MODE_PRIVATE)

    fun kayit(ctx: Context): JSONObject? = runCatching { JSONObject(prefs(ctx).getString(ANAHTAR, null) ?: return null) }.getOrNull()

    fun kaydet(ctx: Context, j: JSONObject) = prefs(ctx).edit().putString(ANAHTAR, j.toString()).apply()

    /** WMO hava kodu → simge (uygulamadaki hava şeridiyle aynı eşleme). */
    fun simge(kod: Int, gece: Boolean): String = when {
        kod == 0 -> if (gece) "☾" else "☀"
        kod == 1 || kod == 2 -> if (gece) "☾" else "⛅"
        kod == 3 -> "☁"
        kod == 45 || kod == 48 -> "〰"
        kod in 51..57 -> "☂"
        kod in 61..67 || kod in 80..82 -> "☔"
        kod in 71..77 || kod == 85 || kod == 86 -> "❄"
        kod >= 95 -> "⚡"
        else -> "·"
    }

    /** "☀ 3°  ·  1° / 7°" ya da veri yoksa/çok eskiyse kısa bilgi. */
    fun ozet(ctx: Context, sehir: String, now: Long = System.currentTimeMillis()): String {
        val j = kayit(ctx) ?: return "Hava bekleniyor"
        if (now - j.optLong("t") > ESKI) return "Hava güncel değil"
        val s = j.optJSONObject(sehir) ?: return "Hava bekleniyor"
        val ana = simge(s.optInt("kod", -1), s.optBoolean("gece")) + " " + s.optInt("d") + "°"
        return if (s.has("min") && s.has("max")) ana + "  ·  " + s.optInt("min") + "° / " + s.optInt("max") + "°" else ana
    }

    fun cozumle(h: JSONObject): JSONObject {
        val c = h.getJSONObject("current")
        val d = h.optJSONObject("daily")
        return JSONObject()
            .put("d", c.getDouble("temperature_2m").roundToInt())
            .put("kod", c.optInt("weather_code", -1))
            .put("gece", c.optInt("is_day", 1) == 0)
            .apply {
                d?.optJSONArray("temperature_2m_min")?.optDouble(0)?.takeIf { !it.isNaN() }?.let { put("min", it.roundToInt()) }
                d?.optJSONArray("temperature_2m_max")?.optDouble(0)?.takeIf { !it.isNaN() }?.let { put("max", it.roundToInt()) }
            }
    }

    private val net = Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()

    /** Periyodik işi kurar; veri eskiyse hemen bir kez çeker. */
    fun planla(ctx: Context) {
        val wm = WorkManager.getInstance(ctx)
        wm.enqueueUniquePeriodicWork("tamga-hava", ExistingPeriodicWorkPolicy.KEEP,
            PeriodicWorkRequestBuilder<HavaWorker>(1, TimeUnit.HOURS).setConstraints(net).build())
        val k = kayit(ctx)
        val t = k?.optLong("t") ?: 0L
        // 2.47: şehir listesi değiştiyse (İstanbul → Ankara) eski kayıt beklenmeden yenilenir
        if (System.currentTimeMillis() - t > TAZE || SEHIRLER.any { k?.has(it.key) != true })
            wm.enqueueUniqueWork("tamga-hava-simdi", ExistingWorkPolicy.KEEP, OneTimeWorkRequestBuilder<HavaWorker>().setConstraints(net).build())
    }

    fun widgetlariYenile(ctx: Context) {
        val mgr = AppWidgetManager.getInstance(ctx)
        val ids = mgr.getAppWidgetIds(ComponentName(ctx, SaatlerWidget::class.java))
        if (ids.isNotEmpty()) SaatlerWidget().onUpdate(ctx, mgr, ids)
        val gunluk = mgr.getAppWidgetIds(ComponentName(ctx, GunlukWidget::class.java))
        if (gunluk.isNotEmpty()) GunlukWidget().onUpdate(ctx, mgr, gunluk)
        Yigin.hepsiniYenile(ctx)
    }
}

class HavaWorker(ctx: Context, params: WorkerParameters) : Worker(ctx, params) {
    override fun doWork(): Result = try {
        val sonuc = JSONObject().put("t", System.currentTimeMillis())
        for (s in Hava.SEHIRLER) {
            val url = "https://api.open-meteo.com/v1/forecast?latitude=${s.lat}&longitude=${s.lon}" +
                "&current=temperature_2m,weather_code,is_day&daily=temperature_2m_max,temperature_2m_min&forecast_days=1&timezone=" +
                java.net.URLEncoder.encode(s.tz, "UTF-8")
            val conn = URL(url).openConnection() as HttpURLConnection
            conn.connectTimeout = 15000; conn.readTimeout = 20000; conn.useCaches = false
            val text = try { conn.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() } } finally { conn.disconnect() }
            sonuc.put(s.key, Hava.cozumle(JSONObject(text)))
        }
        Hava.kaydet(applicationContext, sonuc)
        // 2.46: kurlar (Günlük pano) — anahtarsız open.er-api.com; alınamazsa hava yine kaydedilir
        runCatching { Kur.cek(applicationContext) }
        Hava.widgetlariYenile(applicationContext)
        Result.success()
    } catch (e: Exception) {
        Result.retry()
    }
}

/**
 * 2.46 · Günlük pano kurları: 1 $ → ₩, 1 ₺ → ₩, 1 $ → ₺. Kaynak open.er-api.com (USD tabanlı, günlük, anahtarsız).
 * Kayıt `tamga_widget` › `kur:v1` {t, gun, usdKrw, tryKrw, usdTry, once: önceki günün değerleri}. Yön oku önceki güne göre.
 */
object Kur {
    private const val ANAHTAR = "kur:v1"
    private fun prefs(ctx: Context) = ctx.getSharedPreferences("tamga_widget", Context.MODE_PRIVATE)
    fun kayit(ctx: Context): JSONObject? = runCatching { JSONObject(prefs(ctx).getString(ANAHTAR, null) ?: return null) }.getOrNull()

    /** API yanıtından (rates.KRW, rates.TRY) üç kur. */
    fun cozumle(j: JSONObject): Triple<Double, Double, Double>? {
        val r = j.optJSONObject("rates") ?: return null
        val krw = r.optDouble("KRW", Double.NaN); val tr = r.optDouble("TRY", Double.NaN)
        if (!(krw > 0) || !(tr > 0)) return null
        return Triple(krw, krw / tr, tr)
    }

    /** Yeni değerleri yazar; gün değiştiyse eski değerler `once` olur (yön oku için). */
    fun kaydet(ctx: Context, k: Triple<Double, Double, Double>, simdi: Long = System.currentTimeMillis()) {
        val gun = java.time.Instant.ofEpochMilli(simdi).atZone(java.time.ZoneId.of("Asia/Seoul")).toLocalDate().toString()
        val eski = kayit(ctx)
        val once = when {
            eski == null -> null
            eski.optString("gun") != gun -> JSONObject().put("usdKrw", eski.optDouble("usdKrw")).put("tryKrw", eski.optDouble("tryKrw")).put("usdTry", eski.optDouble("usdTry"))
            else -> eski.optJSONObject("once")
        }
        prefs(ctx).edit().putString(ANAHTAR, JSONObject().put("t", simdi).put("gun", gun)
            .put("usdKrw", k.first).put("tryKrw", k.second).put("usdTry", k.third).apply { if (once != null) put("once", once) }.toString()).apply()
    }

    fun cek(ctx: Context) {
        val conn = URL("https://open.er-api.com/v6/latest/USD").openConnection() as HttpURLConnection
        conn.connectTimeout = 15000; conn.readTimeout = 20000; conn.useCaches = false
        val text = try { conn.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() } } finally { conn.disconnect() }
        cozumle(JSONObject(text))?.let { kaydet(ctx, it) }
    }

    data class Satir(val ad: String, val deger: String, val yon: Int, val degisim: String)

    /** Pano satırı: ("1 $ → ₩", "1.452 ▲", +1) — yön: +1 artış, −1 azalış, 0 değişmedi/bilinmiyor. Veri yoksa ya da 2 günden eskiyse tire. */
    fun satirlar(ctx: Context, now: Long = System.currentTimeMillis()): List<Satir> {
        val j = kayit(ctx)?.takeIf { now - it.optLong("t") < 48 * 3600_000L }
        val tr = java.util.Locale.forLanguageTag("tr-TR")
        fun bicim(v: Double, ondalik: Int) = java.text.NumberFormat.getNumberInstance(tr).apply { minimumFractionDigits = ondalik; maximumFractionDigits = ondalik }.format(v)
        return listOf(Triple("1 $ → ₩", "usdKrw", 0), Triple("1 ₺ → ₩", "tryKrw", 2), Triple("1 $ → ₺", "usdTry", 2)).map { (ad, k, o) ->
            val v = j?.optDouble(k, Double.NaN) ?: Double.NaN
            val e = j?.optJSONObject("once")?.optDouble(k, Double.NaN) ?: Double.NaN
            val yon = if (v.isNaN() || e.isNaN() || v == e) 0 else if (v > e) 1 else -1
            val fark = if (v.isFinite() && e.isFinite() && e > 0) v - e else Double.NaN
            val yuzde = if (fark.isFinite() && e > 0) fark / e * 100.0 else Double.NaN
            fun isaret(n: Double, digit: Int) = (if (n > 0) "+" else if (n < 0) "−" else "") + bicim(kotlin.math.abs(n), digit)
            val degisim = if (fark.isFinite()) isaret(fark, if (o == 0) 1 else o) + " · " + isaret(yuzde, 2) + "%" else "Günlük değişim yok"
            Satir(ad, if (v.isNaN()) "—" else bicim(v, o) + when (yon) { 1 -> " ▲"; -1 -> " ▼"; else -> "" }, yon, degisim)
        }
    }
}
