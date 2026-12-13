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
    private val cache = HashMap<String, Bitmap?>()
    fun bitmap(ctx: Context, pkgs: List<String>, px: Int = 96): Bitmap? {
        for (p in pkgs) {
            val b = synchronized(cache) { cache.getOrPut(p) { load(ctx, p, px) } }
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
 * Üstte: tür filtresi (Tümü / Abonelikler / Ev ve faturalar / Sigorta / Kart) · ‹ ay ›.
 */
class OdemeWidget : ListWidget() {
    override val needsWidgetJson = false
    override val imageDp = 28f
    override val labelCmd = "yaklasan"

    /** Hesap/kart grubu: "Woori hesabı · otomatik" → "Woori", "SKT faturası · Google Play" → "SKT faturası". */
    internal fun kaynakGrup(k: String): String {
        val bas = k.substringBefore(" ·").trim()
        return when {
            bas.isEmpty() -> "Diğer"
            bas.startsWith("Woori", true) -> "Woori"
            else -> bas
        }
    }
    private fun kaynaklar(ctx: Context): List<String> =
        listOf("hepsi") + items(ctx).filter { it.optString("durum") != "iptal" }.map { kaynakGrup(it.optString("kaynak")) }.distinct().sorted()
    private val zone = ZoneId.of("Asia/Seoul")
    private val turler = listOf("hepsi" to "Tümü", "abonelik" to "Abonelikler", "ev" to "Ev ve faturalar", "sigorta" to "Sigorta", "kart" to "Kart borcu")
    private val tr = Locale.forLanguageTag("tr-TR")

    private fun items(ctx: Context): List<JSONObject> {
        val a: JSONArray = TamgaWidgetData.get(ctx).optJSONArray("duzenli") ?: return emptyList()
        return (0 until a.length()).mapNotNull { a.optJSONObject(it) }
    }
    private fun ay(ctx: Context, id: Int): YearMonth =
        YearMonth.now(zone).plusMonths((WidgetPrefs.get(ctx, id, "ay", "0").toIntOrNull() ?: 0).toLong())

    /** O aydaki ödeme günü; "son" ayın son günü, 31 kısa ayda sona kayar. İlk ödemeden önceyse null. */
    internal fun gunu(item: JSONObject, ym: YearMonth): LocalDate? {
        val g = item.opt("gun")
        val day = if (g == "son") ym.lengthOfMonth() else (g as? Number)?.toInt()?.coerceIn(1, ym.lengthOfMonth()) ?: return null
        val d = ym.atDay(day)
        val ilk = item.optString("ilk").takeIf { it.length == 10 }?.let { runCatching { LocalDate.parse(it) }.getOrNull() }
        return if (ilk != null && d.isBefore(ilk) && YearMonth.from(ilk) != ym) null else if (ilk != null && d.isBefore(ilk)) ilk else d
    }

    override fun controls(ctx: Context, id: Int, j: JSONObject): Ctl {
        val tur = WidgetPrefs.get(ctx, id, "tur", "hepsi")
        val ym = ay(ctx, id)
        val toplam = satirlar(ctx, id).filter { it.second.optString("icinde").isEmpty() && it.second.optString("tur") != "kart" }.sumOf { it.second.optLong("ort") }
        val ayAdi = ym.month.getDisplayName(TextStyle.FULL, tr).replaceFirstChar { it.titlecase(tr) }
        val kaynak = WidgetPrefs.get(ctx, id, "kaynak", "hepsi")
        val yaklasan = WidgetPrefs.get(ctx, id, "yaklasan", "0") == "1"
        return Ctl(turler.firstOrNull { it.first == tur }?.second ?: "Tümü",
            "$ayAdi ${ym.year} · ${kisa(toplam)}" + if (yaklasan) " · yaklaşanlar" else "",
            if (kaynak == "hepsi") "Tüm hesaplar" else kaynak)
    }
    private fun kisa(v: Long) = when {
        v >= 1_000_000 -> String.format(tr, "%.2f M ₩", v / 1_000_000.0)
        v >= 1_000 -> String.format(tr, "%,d ₩", v).replace(',', '.')
        else -> "$v ₩"
    }
    override fun command(ctx: Context, id: Int, j: JSONObject, cmd: String) {
        when (cmd) {
            "sport" -> WidgetPrefs.put(ctx, id, mapOf("tur" to cycle(turler.map { it.first }, WidgetPrefs.get(ctx, id, "tur", "hepsi"), 1)))
            "tur" -> WidgetPrefs.put(ctx, id, mapOf("kaynak" to cycle(kaynaklar(ctx), WidgetPrefs.get(ctx, id, "kaynak", "hepsi"), 1)))
            "yaklasan" -> WidgetPrefs.put(ctx, id, mapOf("yaklasan" to if (WidgetPrefs.get(ctx, id, "yaklasan", "0") == "1") "0" else "1"))
            else -> {
                val cur = WidgetPrefs.get(ctx, id, "ay", "0").toIntOrNull() ?: 0
                WidgetPrefs.put(ctx, id, mapOf("ay" to (cur + if (cmd == "prev") -1 else 1).coerceIn(-1, 11).toString()))
            }
        }
    }
    override fun openHash(ctx: Context, id: Int) = "finans/duzenli"
    override fun headBitmap(ctx: Context, j: JSONObject): Bitmap? = null

    private fun satirlar(ctx: Context, id: Int): List<Pair<LocalDate, JSONObject>> {
        val tur = WidgetPrefs.get(ctx, id, "tur", "hepsi")
        val kaynak = WidgetPrefs.get(ctx, id, "kaynak", "hepsi")
        val yaklasan = WidgetPrefs.get(ctx, id, "yaklasan", "0") == "1"
        val ym = ay(ctx, id)
        val today = LocalDate.now(zone)
        return items(ctx).filter { it.optString("durum") != "iptal" && (tur == "hepsi" || it.optString("tur") == tur) &&
                (kaynak == "hepsi" || kaynakGrup(it.optString("kaynak")) == kaynak) }
            .mapNotNull { i -> gunu(i, ym)?.let { it to i } }
            .filter { !yaklasan || !it.first.isBefore(today) }
    }

    override fun build(ctx: Context, id: Int, j: JSONObject): Triple<String, String, List<Row>> {
        val list = items(ctx)
        if (list.isEmpty()) return Triple("Düzenli ödemeler", "", listOf(Row(title = "Listeyi DEFTERDAR › Düzenli ödemeler’den ekleyin, sonra TAMGA’yı arşiv açıkken bir kez açın")))
        val today = LocalDate.now(zone)
        val rows = satirlar(ctx, id)
        // Bu ay: önce yaklaşanlar, sonra geçenler. Diğer aylar: gün sırası.
        val sirali = rows.sortedWith(compareBy({ it.first.isBefore(today) }, { it.first }))
        val kalan = rows.filter { !it.first.isBefore(today) && it.second.optString("icinde").isEmpty() && it.second.optString("tur") != "kart" }.sumOf { it.second.optLong("ort") }
        val out = sirali.take(8).map { (d, i) ->
            val gecti = d.isBefore(today)
            val k = java.time.temporal.ChronoUnit.DAYS.between(today, d)
            val when_ = when { gecti -> "✓ geçti"; k == 0L -> "bugün"; k == 1L -> "yarın"; k <= 7 -> "$k gün"; else -> "" }
            val sub = listOf(when_, i.optString("kaynak"), i.optString("gunNot")).filter { it.isNotBlank() }.joinToString(" · ")
            val pk = i.optJSONArray("paket")?.let { a -> (0 until a.length()).map { a.optString(it) } } ?: emptyList()
            Row(pos = d.dayOfMonth.toString(), title = i.optString("ad"), sub = sub, value = i.optString("tutar"),
                highlight = !gecti && k <= 3, bmp = UygulamaSimge.bitmap(ctx, pk), iconRes = simge(i.optString("simge")))
        }
        return Triple("Düzenli ödemeler", if (kalan > 0 && YearMonth.from(today) == ay(ctx, id)) "kalan ${kisa(kalan)}" else "", out)
    }

    private fun simge(s: String) = when (s) {
        "ev" -> R.drawable.tw_odeme_ev; "apartman" -> R.drawable.tw_odeme_apartman; "gaz" -> R.drawable.tw_odeme_gaz
        "internet" -> R.drawable.tw_odeme_internet; "sigorta" -> R.drawable.tw_odeme_sigorta; "kart" -> R.drawable.tw_odeme_kart
        else -> R.drawable.tw_odeme_abonelik
    }
}
