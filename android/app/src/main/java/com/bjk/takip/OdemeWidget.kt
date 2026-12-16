package com.bjk.takip

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.drawable.BitmapDrawable
import android.graphics.drawable.Drawable
import org.json.JSONArray
import org.json.JSONObject
import java.time.LocalDate
import java.time.YearMonth
import java.time.ZoneId
import java.time.format.TextStyle
import java.util.Locale

/** Telefonda kurulu uygulamanın kendi simgesi (marka simgesi çizilmez; uygulama kurulu değilse null). */
internal object UygulamaSimge {
    private val cache = HashMap<Pair<String, Int>, Bitmap?>()
    fun bitmap(ctx: Context, pkgs: List<String>, px: Int = 96): Bitmap? {
        for (p in pkgs) {
            val b = synchronized(cache) { cache.getOrPut(p to px) { load(ctx, p, px) } }
            if (b != null) return b
        }
        return null
    }
    private fun load(ctx: Context, pkg: String, px: Int): Bitmap? = try {
        toBitmap(ctx.packageManager.getApplicationIcon(pkg), px)
    } catch (e: Exception) { null }
    fun toBitmap(d: Drawable, px: Int): Bitmap {
        if (d is BitmapDrawable && d.bitmap != null) return Bitmap.createScaledBitmap(d.bitmap, px, px, true)
        val b = Bitmap.createBitmap(px, px, Bitmap.Config.ARGB_8888)
        val c = Canvas(b); d.setBounds(0, 0, px, px); d.draw(c); return b
    }
}

/**
 * 2.19 · Düzenli ödemeler widget'ı. Veri: uygulama şifreli arşivdeki "Düzenli ödeme listesi"ni açıkken
 * widget önbelleğine ("duzenli") yazar. Satırda telefondaki uygulamanın simgesi, yoksa TAMGA'nın 3B simgesi.
 * 2.28: üç ödeme sınıfı (Ev ve faturalar · Kart ödemeleri · Dijital hizmetler, JS `sinifOf` ile aynı kural).
 * Üstte: sınıf düğmesi · ‹ ay ›. Satır: ayın günü · ad · kanal/kart · tutar; gün sırasına göre.
 */
class OdemeWidget : ListWidget() {
    override val needsWidgetJson = false
    override val imageDp = 28f
    override val scrollRows = true

    /** Hesap/kart grubu: "Woori hesabı · otomatik" → "Woori", "SKT faturası · Google Play" → "SKT faturası". */
    internal fun kaynakGrup(k: String): String {
        val bas = k.substringBefore(" ·").trim()
        return when {
            bas.isEmpty() -> "Diğer"
            bas.startsWith("Woori", true) -> "Woori"
            else -> bas
        }
    }
    /** Ödeme sınıfı: kart → kart, abonelik → dijital, diğer her şey (kira, aidat, faturalar, sigorta) → ev. */
    internal fun sinif(item: JSONObject): String = item.optString("sinif").ifBlank {
        when (item.optString("tur")) { "kart" -> "kart"; "abonelik" -> "dijital"; else -> "ev" }
    }
    private val zone = ZoneId.of("Asia/Seoul")
    internal val siniflar = listOf("ev" to "Ev ve faturalar", "kart" to "Kart ödemeleri", "dijital" to "Dijital hizmetler", "hepsi" to "Tümü")
    private val tr = Locale.forLanguageTag("tr-TR")

    private fun items(ctx: Context): List<JSONObject> {
        val a: JSONArray = TamgaWidgetData.get(ctx).optJSONArray("duzenli") ?: return emptyList()
        return (0 until a.length()).mapNotNull { a.optJSONObject(it) }
    }
    private fun ay(ctx: Context, id: Int): YearMonth =
        YearMonth.now(zone).plusMonths((WidgetPrefs.get(ctx, id, "ay", "0").toIntOrNull() ?: 0).toLong())
    private fun secili(ctx: Context, id: Int) = WidgetPrefs.get(ctx, id, "sinif", "ev").takeIf { s -> siniflar.any { it.first == s } } ?: "ev"

    /** O aydaki ödeme günü; "son" ayın son günü, 31 kısa ayda sona kayar. İlk ödemeden önceyse null. */
    internal fun gunu(item: JSONObject, ym: YearMonth): LocalDate? {
        val g = item.opt("gun")
        val day = if (g == "son") ym.lengthOfMonth() else (g as? Number)?.toInt()?.coerceIn(1, ym.lengthOfMonth()) ?: return null
        val d = ym.atDay(day)
        val ilk = item.optString("ilk").takeIf { it.length == 10 }?.let { runCatching { LocalDate.parse(it) }.getOrNull() }
        return if (ilk != null && d.isBefore(ilk) && YearMonth.from(ilk) != ym) null else if (ilk != null && d.isBefore(ilk)) ilk else d
    }

    override fun controls(ctx: Context, id: Int, j: JSONObject): Ctl {
        val ym = ay(ctx, id)
        // Tümü: kart borçları zaten harcamaların toplamı olduğu için sayılmaz (çift sayım olmasın)
        val toplam = satirlar(ctx, id).filter { sayilir(ctx, id, it.second) }.sumOf { it.second.optLong("ort") }
        val ayAdi = ym.month.getDisplayName(TextStyle.FULL, tr).replaceFirstChar { it.titlecase(tr) }
        return Ctl(siniflar.first { it.first == secili(ctx, id) }.second, "$ayAdi ${ym.year} · ${kisa(toplam)}")
    }
    private fun kisa(v: Long) = when {
        v >= 1_000_000 -> String.format(tr, "%.2f M ₩", v / 1_000_000.0)
        v >= 1_000 -> String.format(tr, "%,d ₩", v).replace(',', '.')
        else -> "$v ₩"
    }
    override fun command(ctx: Context, id: Int, j: JSONObject, cmd: String) {
        when (cmd) {
            "sport" -> WidgetPrefs.put(ctx, id, mapOf("sinif" to cycle(siniflar.map { it.first }, secili(ctx, id), 1)))
            else -> {
                val cur = WidgetPrefs.get(ctx, id, "ay", "0").toIntOrNull() ?: 0
                WidgetPrefs.put(ctx, id, mapOf("ay" to (cur + if (cmd == "prev") -1 else 1).coerceIn(-1, 11).toString()))
            }
        }
    }
    override fun openHash(ctx: Context, id: Int) = "finans/duzenli"
    override fun headBitmap(ctx: Context, j: JSONObject): Bitmap? = null

    private fun sayilir(ctx: Context, id: Int, i: JSONObject) = i.optString("icinde").isEmpty() && (secili(ctx, id) != "hepsi" || sinif(i) != "kart")
    private fun satirlar(ctx: Context, id: Int): List<Pair<LocalDate, JSONObject>> {
        val c = secili(ctx, id)
        val ym = ay(ctx, id)
        return items(ctx).filter { it.optString("durum") != "iptal" && (c == "hepsi" || sinif(it) == c) }
            .mapNotNull { i -> gunu(i, ym)?.let { it to i } }
    }

    override fun build(ctx: Context, id: Int, j: JSONObject): Triple<String, String, List<Row>> {
        val list = items(ctx)
        if (list.isEmpty()) return Triple("Düzenli ödemeler", "", listOf(Row(title = "Listeyi DEFTERDAR › Düzenli ödemeler’den ekleyin, sonra TAMGA’yı arşiv açıkken bir kez açın")))
        val today = LocalDate.now(zone)
        val rows = satirlar(ctx, id).sortedWith(compareBy({ it.first }, { it.second.optString("ad") }))
        val buAy = YearMonth.from(today) == ay(ctx, id)
        val kalan = rows.filter { !it.first.isBefore(today) && sayilir(ctx, id, it.second) }.sumOf { it.second.optLong("ort") }
        // Bu ay: geçenler sona; liste ayın günü sırasıyla okunur
        val sirali = if (buAy) rows.sortedBy { it.first.isBefore(today) } else rows
        val out = sirali.map { (d, i) ->
            val gecti = d.isBefore(today)
            val k = java.time.temporal.ChronoUnit.DAYS.between(today, d)
            val ne = when { gecti -> "✓ ödendi"; k == 0L -> "bugün"; k == 1L -> "yarın"; k <= 7 -> "$k gün"; else -> "" }
            val sub = listOf(i.optString("kaynak").ifBlank { "kanal belirtilmedi" }, ne).filter { it.isNotBlank() }.joinToString(" · ")
            val pk = i.optJSONArray("paket")?.let { a -> (0 until a.length()).map { a.optString(it) } } ?: emptyList()
            Row(pos = d.dayOfMonth.toString(), title = i.optString("ad"), sub = sub, value = i.optString("tutar"),
                highlight = !gecti && k <= 3, bmp = if (sirali.size <= 50) UygulamaSimge.bitmap(ctx, pk, 42) else null,
                iconRes = simge(i.optString("simge")))
        }.ifEmpty { listOf(Row(title = "Bu sınıfta bu ay ödeme yok")) }
        val baslik = siniflar.first { it.first == secili(ctx, id) }.second.let { if (it == "Tümü") "Düzenli ödemeler" else it }
        return Triple(baslik, if (kalan > 0 && buAy) "kalan ${kisa(kalan)}" else "", out)
    }

    private fun simge(s: String) = when (s) {
        "ev" -> R.drawable.tw_odeme_ev; "apartman" -> R.drawable.tw_odeme_apartman; "gaz" -> R.drawable.tw_odeme_gaz
        "internet" -> R.drawable.tw_odeme_internet; "sigorta" -> R.drawable.tw_odeme_sigorta; "kart" -> R.drawable.tw_odeme_kart
        else -> R.drawable.tw_odeme_abonelik
    }
}
