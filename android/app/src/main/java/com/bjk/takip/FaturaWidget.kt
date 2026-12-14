package com.bjk.takip

import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.net.Uri
import android.app.PendingIntent
import android.widget.RemoteViews
import org.json.JSONObject
import java.time.LocalDate
import java.time.ZoneId

/**
 * 2.19 · Telefon faturası ve cihaz taksiti (4×2, obsidyen + altın).
 * Veri: Düzenli ödeme listesinde fatura geçmişi olan kayıt (ör. SKT). Kişisel tutarlar yalnız telefonda,
 * widget önbelleğindeki "duzenli" listesinden okunur; kodda veri yoktur.
 * Gösterir: son fatura + ortalamadan fark, mini geçmiş grafiği, sonraki fatura dağılımı
 * (tarife ve diğer · cihaz taksiti · abonelikler), taksitin bitişine kalan ay.
 */
class FaturaWidget : TamgaHomeWidget() {
    private val action = "com.tamga.otag.action.FATURA_WIDGET"
    private val gold = Color.parseColor("#C4A459")
    private val zone = ZoneId.of("Asia/Seoul")
    private val pencereler = listOf(0, 3, 6, 12)
    private val aylar = listOf("Oca", "Şub", "Mar", "Nis", "May", "Haz", "Tem", "Ağu", "Eyl", "Eki", "Kas", "Ara")

    data class Fatura(val son: Long, val sonAy: String, val ort: Long, val abone: Long, val taksit: Long,
                      val tarife: Long, val tahmin: Long, val kalan: Int?, val gecmis: List<Long>,
                      val toplamAy: Int? = null, val gecen: Int? = null)

    companion object {
        private fun ayFark(a: String, b: String) = (b.take(4).toInt() - a.take(4).toInt()) * 12 + (b.substring(5, 7).toInt() - a.substring(5, 7).toInt())

        /** docs/duzenli-liste.js fatura() ile aynı hesap. pencere: son N ay (0 = tümü); aboneHaric: fatura içi abonelikler düşülür. */
        internal fun hesapla(item: JSONObject, bugun: LocalDate, pencere: Int = 0, aboneHaric: Boolean = false): Fatura? {
            val g = item.optJSONArray("gecmis") ?: return null
            val icerik = item.optJSONArray("icerik")
            val kalemler = (0 until (icerik?.length() ?: 0)).mapNotNull { icerik!!.optJSONObject(it) }
            fun aboneAy(a: String) = kalemler.filter { k -> k.optString("ay").let { it.isEmpty() || it <= a } && k.optString("son").let { it.isEmpty() || a <= it } }.sumOf { it.optLong("tutar") }
            val tum = (0 until g.length()).mapNotNull { g.optJSONObject(it) }.sortedBy { it.optString("ay") }
                .map { it.optString("ay") to if (aboneHaric) (it.optLong("tutar") - aboneAy(it.optString("ay"))).coerceAtLeast(0) else it.optLong("tutar") }
            if (tum.isEmpty()) return null
            val ay = if (pencere > 0) tum.takeLast(pencere) else tum
            val (sonAy, son) = ay.last()
            // Sıradaki fatura ayı: bu ayın ödeme günü geçtiyse gelecek ay (taşınan aboneliklerin `son` ayı için)
            val gun = item.optString("gun").let { if (it == "son") 31 else it.toIntOrNull() ?: 31 }
            val gelecek = if (bugun.dayOfMonth > gun) bugun.plusMonths(1) else bugun
            val abone = if (aboneHaric) 0L else aboneAy("%04d-%02d".format(gelecek.year, gelecek.monthValue))
            val sondaAbone = if (aboneHaric) 0L else aboneAy(sonAy)
            val t = item.optJSONObject("taksit")
            val taksit = t?.optLong("aylik", 0L) ?: 0L
            val baz = (son - sondaAbone).coerceAtLeast(0)
            val bu = "%04d-%02d".format(bugun.year, bugun.monthValue)
            val bitis = t?.optString("bitis")?.takeIf { it.length == 7 }
            val kalan = bitis?.let { (ayFark(bu, it) + 1).coerceAtLeast(0) }
            val toplamAy = t?.optString("baslangic")?.takeIf { it.length == 7 && bitis != null }?.let { ayFark(it, bitis!!) + 1 }
            return Fatura(son, sonAy, ay.sumOf { it.second } / ay.size, abone, taksit, (baz - taksit).coerceAtLeast(0), baz + abone, kalan,
                ay.map { it.second }, toplamAy, toplamAy?.let { tt -> minOf(tt, tt - (kalan ?: 0)) })
        }
    }

    private fun faturalar(data: JSONObject): List<JSONObject> {
        val a = data.optJSONArray("duzenli") ?: return emptyList()
        return (0 until a.length()).mapNotNull { a.optJSONObject(it) }
            .filter { it.optString("durum") != "iptal" && (it.optJSONArray("gecmis")?.length() ?: 0) > 0 }
    }

    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != action) { super.onReceive(context, intent); return }
        val id = intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID)
        val manager = AppWidgetManager.getInstance(context)
        val yiginda = Yigin.icinde(context, id)
        if (!yiginda && id !in manager.getAppWidgetIds(ComponentName(context, FaturaWidget::class.java))) return
        val list = faturalar(TamgaWidgetData.get(context))
        val prefs = context.getSharedPreferences("tamga_widget", Context.MODE_PRIVATE)
        when (intent.getStringExtra("cmd")) {
            "donem" -> prefs.edit().putInt("fdonem:$id", pencereler[(pencereler.indexOf(prefs.getInt("fdonem:$id", 0)).coerceAtLeast(0) + 1) % pencereler.size]).apply()
            "abone" -> prefs.edit().putBoolean("fabone:$id", !prefs.getBoolean("fabone:$id", false)).apply()
            else -> if (list.size > 1) {
                val cur = list.indexOfFirst { it.optString("id") == prefs.getString("fatura:$id", "") }.coerceAtLeast(0)
                prefs.edit().putString("fatura:$id", list[(cur + 1) % list.size].optString("id")).apply()
            }
        }
        if (yiginda) Yigin.yenile(context, id) else onUpdate(context, manager, intArrayOf(id))
    }

    override fun viewsForId(context: Context, data: JSONObject, hidden: Boolean, height: Int, id: Int): RemoteViews {
        val list = faturalar(data)
        val secili = context.getSharedPreferences("tamga_widget", Context.MODE_PRIVATE).getString("fatura:$id", "")
        val item = list.firstOrNull { it.optString("id") == secili } ?: list.firstOrNull()
        val prefs = context.getSharedPreferences("tamga_widget", Context.MODE_PRIVATE)
        val pencere = prefs.getInt("fdonem:$id", 0)
        val haric = prefs.getBoolean("fabone:$id", false)
        val views = render(context, item, hidden, pencere, haric)
        fun cmd(view: Int, c: String, n: Int) {
            val i = Intent(context, FaturaWidget::class.java).setAction(action)
                .setData(Uri.parse("tamga-widget://fatura/$id/$c")).putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id).putExtra("cmd", c)
            views.setOnClickPendingIntent(view, PendingIntent.getBroadcast(context, 7700 + (id % 1000) * 4 + n, i,
                PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT))
        }
        cmd(R.id.f_donem, "donem", 0); cmd(R.id.f_abone, "abone", 1)
        views.setViewVisibility(R.id.f_sec, if (list.size > 1) android.view.View.VISIBLE else android.view.View.GONE)
        if (list.size > 1) { views.setTextViewText(R.id.f_sec, "Fatura ${list.indexOf(item) + 1}/${list.size} ▸"); cmd(R.id.f_sec, "sec", 2); cmd(R.id.f_baslik, "sec", 3) }
        return views
    }

    override fun buildViews(context: Context, data: JSONObject, hidden: Boolean, height: Int): RemoteViews =
        render(context, faturalar(data).firstOrNull(), hidden)

    private fun ayAdi(a: String) = if (a.length == 7) aylar[a.substring(5).toInt() - 1] + " " + a.take(4) else a
    private fun para(v: Long) = number(v) + " ₩"

    private fun render(context: Context, item: JSONObject?, hidden: Boolean, pencere: Int = 0, haric: Boolean = false): RemoteViews = RemoteViews(context.packageName, R.layout.widget_fatura).apply {
        link(context, R.id.f_root, 7290, "finans/duzenli")
        val bugun = LocalDate.now(zone)
        val f = item?.let { hesapla(it, bugun, pencere, haric) }
        text(R.id.f_donem, (if (pencere == 0) "Tüm aylar" else "Son $pencere ay") + " ▾")
        text(R.id.f_abone, if (haric) "Abonelik hariç" else "Abonelik dahil")
        if (item == null || f == null) {
            setImageViewResource(R.id.f_simge, R.drawable.tw_odeme_internet)
            text(R.id.f_baslik, "Telefon faturası")
            text(R.id.f_gun, "")
            text(R.id.f_tutar, "—")
            text(R.id.f_fark, "DEFTERDAR › Düzenli ödemeler’e fatura geçmişi ekleyin")
            text(R.id.f_cubuk_etiket, "")
            text(R.id.f_taksit, "")
            return@apply
        }
        val pk = item.optJSONArray("paket")?.let { a -> (0 until a.length()).map { a.optString(it) } } ?: emptyList()
        val app = UygulamaSimge.bitmap(context, pk, 64)
        if (app != null) setImageViewBitmap(R.id.f_simge, app) else setImageViewResource(R.id.f_simge, R.drawable.tw_odeme_internet)
        val ad = item.optString("ad").substringBefore(" · ").ifBlank { "Telefon faturası" }
        text(R.id.f_baslik, listOf(ad, item.optString("tarife")).filter { it.isNotBlank() }.joinToString(" · "))
        val gun = item.opt("gun").let { if (it == "son") "ay sonu" else "$it" }
        text(R.id.f_gun, listOf(item.optString("kaynak"), item.optString("gunNot").ifBlank { gun }).filter { it.isNotBlank() }.joinToString(" · "))
        if (hidden) {
            text(R.id.f_tutar, "•••")
            text(R.id.f_fark, "Gizlilik açık")
            text(R.id.f_cubuk_etiket, ""); text(R.id.f_taksit, "")
            return@apply
        }
        text(R.id.f_tutar, para(f.son))
        val fark = f.son - f.ort
        val yuzde = if (f.ort > 0) Math.round(fark * 100.0 / f.ort) else 0
        text(R.id.f_fark, "${ayAdi(f.sonAy)} · ${if (pencere == 0) "${f.gecmis.size} ay" else "son ${f.gecmis.size} ay"} ort. ${para(f.ort)} · ${if (fark >= 0) "+" else "−"}${number(kotlin.math.abs(fark))} (${if (yuzde >= 0) "+" else "−"}%${kotlin.math.abs(yuzde)})")
        setTextColor(R.id.f_fark, if (fark <= 0) Color.parseColor("#7FC79A") else Color.parseColor("#E08A7A"))
        setImageViewBitmap(R.id.f_spark, spark(f.gecmis))
        setImageViewBitmap(R.id.f_cubuk, cubuk(listOf(f.tarife to gold, f.taksit to Color.parseColor("#7D6A3A"), f.abone to Color.parseColor("#6C8FE0"))))
        val parcalar = listOfNotNull("Tarife+diğer ${number(f.tarife)}", if (f.taksit > 0) "Taksit ${number(f.taksit)}" else null,
            if (f.abone > 0) "Abonelik ${number(f.abone)}" else null)
        text(R.id.f_cubuk_etiket, parcalar.joinToString(" · ") + if (f.abone > 0 && f.tahmin != f.son) "  →  sonraki ~${para(f.tahmin)}" else "")
        val t = item.optJSONObject("taksit")
        text(R.id.f_taksit, if (t == null) "Taahhüt / cihaz taksiti girilmedi · dokunup ekleyin"
            else listOfNotNull(
                t.optString("ad").ifBlank { if (f.taksit > 0) "Cihaz taksiti" else "Taahhüt" } + if (f.taksit > 0) " ${para(f.taksit)}/ay" else "",
                f.toplamAy?.let { "${f.gecen}/$it ay" },
                if ((f.kalan ?: 0) <= 0) "bitti" else "${f.kalan} ay kaldı",
                "bitiş ${ayAdi(t.optString("bitis"))}").joinToString(" · "))
    }

    /** Dağılım çubuğu: yuvarlak uçlu, oranlı parçalar. */
    private fun cubuk(parts: List<Pair<Long, Int>>): Bitmap {
        val w = 600; val h = 18
        val b = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888); val c = Canvas(b)
        val p = Paint(Paint.ANTI_ALIAS_FLAG)
        val clip = Path().apply { addRoundRect(RectF(0f, 0f, w.toFloat(), h.toFloat()), h / 2f, h / 2f, Path.Direction.CW) }
        c.clipPath(clip)
        p.color = Color.parseColor("#26C4A459"); c.drawRect(0f, 0f, w.toFloat(), h.toFloat(), p)
        val toplam = parts.sumOf { it.first }.coerceAtLeast(1)
        var x = 0f
        for ((v, color) in parts) {
            if (v <= 0) continue
            val wPart = w * v.toFloat() / toplam
            p.color = color; c.drawRect(x, 0f, x + wPart, h.toFloat(), p)
            x += wPart
            p.color = Color.parseColor("#0D0E10"); c.drawRect(x - 1.5f, 0f, x + 1.5f, h.toFloat(), p)
        }
        return b
    }

    /** Son ayların mini çizgi grafiği; son nokta vurgulu. */
    private fun spark(values: List<Long>): Bitmap {
        val w = 234; val h = 90
        val b = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888); val c = Canvas(b)
        if (values.size < 2) return b
        val min = values.min().toFloat(); val max = values.max().toFloat().coerceAtLeast(min + 1)
        val pad = 8f
        fun pt(i: Int) = Pair(pad + i * (w - 2 * pad) / (values.size - 1), h - pad - (values[i] - min) / (max - min) * (h - 2 * pad))
        val path = Path(); values.indices.forEach { i -> val (x, y) = pt(i); if (i == 0) path.moveTo(x, y) else path.lineTo(x, y) }
        val fill = Path(path).apply { lineTo(w - pad, h.toFloat()); lineTo(pad, h.toFloat()); close() }
        val p = Paint(Paint.ANTI_ALIAS_FLAG)
        p.color = Color.parseColor("#22C4A459"); p.style = Paint.Style.FILL; c.drawPath(fill, p)
        p.color = gold; p.style = Paint.Style.STROKE; p.strokeWidth = 4f; p.strokeJoin = Paint.Join.ROUND; c.drawPath(path, p)
        val avg = values.average().toFloat(); val ay = h - pad - (avg - min) / (max - min) * (h - 2 * pad)
        p.color = Color.parseColor("#55F3EEE2"); p.strokeWidth = 2f; p.pathEffect = android.graphics.DashPathEffect(floatArrayOf(6f, 6f), 0f)
        c.drawLine(pad, ay, w - pad, ay, p); p.pathEffect = null
        val (lx, ly) = pt(values.size - 1)
        p.style = Paint.Style.FILL; p.color = Color.parseColor("#F3EEE2"); c.drawCircle(lx, ly, 6f, p)
        return b
    }
}
