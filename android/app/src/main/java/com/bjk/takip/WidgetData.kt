package com.bjk.takip

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import org.json.JSONObject
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.text.Normalizer
import java.util.Locale

/** widget.json ve resim önbelleği. */
object WidgetData {
    private val tr = Locale("tr", "TR")

    fun json(ctx: Context): JSONObject? {
        val raw = ctx.getSharedPreferences("bjk", Context.MODE_PRIVATE).getString("widget", null) ?: return null
        return try { JSONObject(raw) } catch (e: Exception) { null }
    }

    fun norm(s: String?): String {
        if (s == null) return ""
        val n = Normalizer.normalize(s.lowercase(tr), Normalizer.Form.NFD).replace(Regex("\\p{Mn}+"), "").replace("ı", "i")
        return n.replace(Regex("[^a-z0-9]"), "")
    }

    // Göreli yollar Pages'e göre çözülür. (Eskiden uygulamanın iç adresine ekleniyordu; o adres
    // indirilemediği için oyuncu fotoğrafları ve göreli logolar widget'ta hiç görünmüyordu.)
    fun absUrl(p: String): String = if (p.startsWith("http")) p else Config.PAGES + p.trimStart('/')

    private fun file(ctx: Context, url: String): File {
        val dir = File(ctx.filesDir, "img"); dir.mkdirs()
        return File(dir, Integer.toHexString(url.hashCode()) + ".img")
    }

    private val ALIAS = mapOf("olympiakos" to "olympiacos", "marsilya" to "marseille", "ofigirit" to "oficrete",
        "kizilyildiz" to "crvenazvezda", "lyon" to "olympiquelyonnais", "munih" to "bayernmunich", "bayernmunih" to "bayernmunich")

    /** Takım adına göre logo yolu (widget.json → logos). */
    fun logoPath(j: JSONObject?, team: String?, sport: String = "futbol"): String? {
        val logos = j?.optJSONObject(if (sport == "basketbol") "logosB" else "logos") ?: return null
        val k = norm(team)
        if (k.isEmpty()) return null
        if (logos.has(k)) return logos.optString(k)
        if (k.contains("besiktas") && logos.has("besiktas")) return logos.optString("besiktas")
        // Türkçe yazılan kulüp adları (lig dosyaları) → logo kataloğundaki ad
        ALIAS[k]?.let { if (logos.has(it)) return logos.optString(it) }
        if (k.length >= 5) { val it = logos.keys(); while (it.hasNext()) { val key = it.next(); if (key.endsWith(k)) return logos.optString(key) } }
        val first = norm(team?.split(" ")?.firstOrNull { it.length >= 4 })
        if (first.length >= 4) { val it = logos.keys(); while (it.hasNext()) { val key = it.next(); if (key.startsWith(first)) return logos.optString(key) } }
        return null
    }

    fun bitmap(ctx: Context, path: String?): Bitmap? {
        if (path.isNullOrEmpty()) return null
        val f = file(ctx, absUrl(path))
        val bytes: ByteArray = try {
            when {
                f.exists() && f.length() > 0 -> f.readBytes()
                // İndirilmemişse APK içindeki kopya (docs/ derlemede assets'e kopyalanır): çevrimdışı da görünür.
                !path.startsWith("http") -> ctx.assets.open(path.trimStart('/')).use { it.readBytes() }
                else -> return null
            }
        } catch (e: Exception) { return null }
        return try {
            val o = BitmapFactory.Options().apply { inJustDecodeBounds = true }
            BitmapFactory.decodeByteArray(bytes, 0, bytes.size, o)
            var s = 1; while (o.outWidth / (s * 2) >= 96) s *= 2
            BitmapFactory.decodeByteArray(bytes, 0, bytes.size, BitmapFactory.Options().apply { inSampleSize = s })
        } catch (e: Exception) { null }
    }

    /** Eksik resimleri indirir (yalnızca bir kez). */
    fun downloadImages(ctx: Context, j: JSONObject) {
        val urls = HashSet<String>()
        for (key in listOf("logos", "logosB")) j.optJSONObject(key)?.let { l -> val it = l.keys(); while (it.hasNext()) urls.add(absUrl(l.optString(it.next()))) }
        for (sp in listOf("futbol", "basketbol")) {
            val lead = j.optJSONObject(sp)?.optJSONObject("leaders") ?: continue
            val it = lead.keys()
            while (it.hasNext()) {
                val rows = lead.optJSONObject(it.next())?.optJSONArray("rows") ?: continue
                for (i in 0 until rows.length()) { val p = rows.optJSONObject(i)?.optString("photo") ?: ""; if (p.isNotEmpty() && p != "null") urls.add(absUrl(p)) }
            }
        }
        // 2.17: uygulamanın hesapladığı liderlerdeki oyuncu fotoğrafları
        TamgaWidgetData.get(ctx).optJSONObject("liderler")?.let { l ->
            for (sp in listOf("futbol", "basketbol")) {
                val tablo = l.optJSONObject(sp)?.optJSONObject("tablo") ?: continue
                for (k in tablo.keys()) { val kats = tablo.optJSONObject(k) ?: continue
                    for (c in kats.keys()) { val rows = kats.optJSONArray(c) ?: continue
                        for (i in 0 until rows.length()) { val p = rows.optJSONObject(i)?.optString("foto").orEmpty(); if (p.isNotEmpty()) urls.add(absUrl(p)) } } }
            }
        }
        for (u in urls) {
            val f = file(ctx, u)
            if (f.exists() && f.length() > 0) continue
            try {
                val c = URL(u).openConnection() as HttpURLConnection
                c.connectTimeout = 10000; c.readTimeout = 15000
                if (c.responseCode == 200) c.inputStream.use { inp -> f.outputStream().use { inp.copyTo(it) } }
                c.disconnect()
            } catch (e: Exception) { }
        }
    }
}
