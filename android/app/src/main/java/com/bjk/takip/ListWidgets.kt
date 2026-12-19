package com.bjk.takip

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.util.TypedValue
import android.view.View
import android.widget.RemoteViews
import android.widget.RemoteViewsService
import org.json.JSONArray
import org.json.JSONObject
import java.time.LocalDate
import java.time.OffsetDateTime
import java.time.format.DateTimeFormatter
import java.util.Locale

/** Ortak satır: sıra no, resim, başlık, alt satır, değer, sonuç rozeti. */
data class Row(
    val pos: String? = null, val img: String? = null, val title: String, val sub: String? = null,
    val value: String? = null, val badge: String? = null, val highlight: Boolean = false,
    /** 2.19: hazır simge (telefondaki uygulamanın simgesi) ya da TAMGA çizimi; img'den önce gelir. */
    val bmp: android.graphics.Bitmap? = null, val iconRes: Int? = null,
    /** 2.62: puan durumu sütunları (O, G, B, M, Av, P); doluysa tablo satırı çizilir. */
    val cells: List<String>? = null, val header: Boolean = false,
    /** 2.74: ikinci takım logosu (maç satırlarında Beşiktaş) ve alt satır yazı boyu. */
    val img2: String? = null, val subSize: Float? = null
)

object Fmt {
    private val tr = Locale("tr", "TR")
    private val matchDay = DateTimeFormatter.ofPattern("d MMM", tr)
    private val matchTime = DateTimeFormatter.ofPattern("d MMM EEE HH:mm 'KST'", tr)
    fun date(iso: String?, withTime: Boolean): String {
        if (iso.isNullOrEmpty()) return ""
        return try {
            if (iso.length <= 10) {
                LocalDate.parse(iso).format(matchDay)
            } else {
                val date = OffsetDateTime.parse(iso).atZoneSameInstant(Program.zone)
                date.format(if (withTime) matchTime else matchDay)
            }
        } catch (e: Exception) { iso.take(10) }
    }
    fun num(d: Double): String = if (d == Math.floor(d)) d.toLong().toString() else String.format(tr, "%.2f", d).trimEnd('0').trimEnd(',')
    /** 2.62: widget verisi 48 saatten eskiyse başlıkta küçük tazelik notu. */
    fun staleNote(updated: String?): String {
        if (updated.isNullOrEmpty()) return ""
        return try {
            val t = OffsetDateTime.parse(updated)
            if (t.isBefore(OffsetDateTime.now().minusHours(48))) "veri eski · " + t.atZoneSameInstant(Program.zone).format(matchDay) else ""
        } catch (e: Exception) { "" }
    }
    fun sport(s: String) = if (s == "basketbol") "Basketbol" else if (s == "ikisi") "Futbol + Basketbol" else "Futbol"
    fun isEurope(s: String?): Boolean { val x = (s ?: "").lowercase(tr); return listOf("avrupa", "uefa", "europa", "konferans", "şampiyonlar", "champions", "euro").any { x.contains(it) } }
    fun isLeague(s: String?): Boolean { val x = (s ?: "").lowercase(tr); return x.contains("süper lig") || x.contains("super lig") || x == "bsl" || x.contains("basketbol süper") }
}

object WidgetPrefs {
    fun get(ctx: Context, id: Int, key: String, def: String): String = ctx.getSharedPreferences("bjk_w", Context.MODE_PRIVATE).getString("$id.$key", def) ?: def
    fun put(ctx: Context, id: Int, map: Map<String, String>) {
        val e = ctx.getSharedPreferences("bjk_w", Context.MODE_PRIVATE).edit()
        for ((k, v) in map) e.putString("$id.$k", v)
        e.apply()
    }
}

/** Widget üstündeki filtre çubuğu: dal düğmesi + ‹ seçim ›. */
data class Ctl(val spor: String, val label: String, val tur: String? = null)

abstract class ListWidget : AppWidgetProvider() {
    abstract fun build(ctx: Context, id: Int, j: JSONObject): Triple<String, String, List<Row>>
    open fun openHash(ctx: Context, id: Int): String = "f-maclar"
    /** Ana ekranda filtre çubuğu; null ise gösterilmez. */
    open fun controls(ctx: Context, id: Int, j: JSONObject): Ctl? = null
    /** "sport" | "prev" | "next" dokunuşu. Seçim WidgetPrefs'e (widget başına) yazılır. */
    open fun command(ctx: Context, id: Int, j: JSONObject, cmd: String) {}
    open val imageDp = 24f
    /** widget.json olmadan da çalışan widget'lar (ör. Düzenli ödemeler) false döner. */
    open val needsWidgetJson = true
    /** Ortadaki etikete dokunuş komutu (varsayılan: sonraki seçim). */
    open val labelCmd = "next"
    open val scrollRows = false
    /** Widget'ın dikey boyu ve genişliği (dp, dikey tutuşta); bilinmiyorsa 0. */
    private fun boyut(mgr: AppWidgetManager, id: Int): Pair<Int, Int> = mgr.getAppWidgetOptions(id)?.let {
        it.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0) to it.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0) } ?: (0 to 0)

    /** 2.31: Satırlarda başlık ve alt yazı en çok iki satır (widget_list.xml). Genişliğe sığmayan yazı ikinci satıra iner;
     *  satırlar yüksekliği eşit paylaştığı için en yüksek satıra göre widget'a sığan en çok satır seçilir. */
    internal fun kacSatir(rows: List<Row>, wDp: Int, hDp: Int, ctrl: Boolean): Int {
        if (rows.isEmpty()) return 0
        val w = if (wDp > 0) wDp else 250
        val alan = (if (hDp > 0) hDp else 250) - (if (ctrl) (if (alcak(hDp, ctrl)) 54 else 80) else 44)
        for (k in minOf(8, rows.size) downTo 1) {
            if (k * rows.take(k).maxOf { satirYuksekligi(it, w) } <= alan) return k
        }
        return 1
    }
    /** 2.35 · 4×2 (alçak) widget'ta başlık satırı gizlenir; seçim çubuğu neyin gösterildiğini zaten söyler. */
    internal fun alcak(hDp: Int, ctrl: Boolean) = ctrl && hDp in 1 until 170
    internal fun satirYuksekligi(r: Row, w: Int): Float {
        var metin = w - 20f
        if (r.pos != null) metin -= 28f
        if (r.img != null || r.bmp != null || r.iconRes != null) metin -= imageDp + 8f
        if (!r.value.isNullOrEmpty()) metin -= 6f + genislik(r.value, 15f)
        if (!r.badge.isNullOrEmpty()) metin -= 26f
        metin = metin.coerceAtLeast(40f)
        val bas = if (genislik(r.title, 13f) > metin) 2 else 1
        val alt = if (r.sub.isNullOrEmpty()) 0 else if (genislik(r.sub, 10.5f) > metin) 2 else 1
        return 4f + bas * 15.5f + alt * 12.5f
    }
    /** Yaklaşık yazı genişliği (dp): Hangul/CJK tam kare, büyük harf biraz geniş. */
    private fun genislik(s: String?, sp: Float): Float = (s ?: "").sumOf { c ->
        val k = c.code
        when { k in 0x1100..0x11FF || k in 0x3130..0x318F || k in 0xAC00..0xD7AF || k in 0x4E00..0x9FFF -> 1.0; c.isUpperCase() || c.isDigit() -> 0.62; else -> 0.53 }
    }.toFloat() * sp
    open fun headBitmap(ctx: Context, j: JSONObject): android.graphics.Bitmap? = WidgetData.bitmap(ctx, WidgetData.logoPath(j, "Beşiktaş"))

    override fun onReceive(ctx: Context, intent: Intent) {
        if (intent.action != ACTION) { super.onReceive(ctx, intent); return }
        val id = intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID)
        val mgr = AppWidgetManager.getInstance(ctx)
        if (id !in mgr.getAppWidgetIds(android.content.ComponentName(ctx, javaClass))) return
        val j = WidgetData.json(ctx) ?: if (needsWidgetJson) return else JSONObject()
        command(ctx, id, j, intent.getStringExtra("cmd").orEmpty())
        render(ctx, mgr, id)
    }

    private fun RemoteViews.cmd(ctx: Context, view: Int, id: Int, cmd: String, n: Int) {
        val i = Intent(ctx, this@ListWidget.javaClass).setAction(ACTION)
            .setData(Uri.parse("bjk-widget://list/$id/$cmd")).putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id).putExtra("cmd", cmd)
        setOnClickPendingIntent(view, PendingIntent.getBroadcast(ctx, id * 5 + n, i, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE))
    }

    override fun onAppWidgetOptionsChanged(ctx: Context, mgr: AppWidgetManager, id: Int, opts: android.os.Bundle?) {
        render(ctx, mgr, id)
    }

    override fun onUpdate(ctx: Context, mgr: AppWidgetManager, ids: IntArray) {
        for (id in ids) render(ctx, mgr, id)
        WidgetWorker.schedule(ctx)
        WidgetWorker.runNow(ctx)
    }

    fun render(ctx: Context, mgr: AppWidgetManager, id: Int) {
        val (gen, yuk) = boyut(mgr, id)
        mgr.updateAppWidget(id, views(ctx, id, gen, yuk))
        if (scrollRows) refreshLegacyRows(mgr, id)
    }

    private fun RemoteViews.bindRow(ctx: Context, i: Int, r: Row) {
        setViewVisibility(ROW[i], View.VISIBLE)
        setInt(ROW[i], "setBackgroundColor", if (r.highlight) 0x33FFFFFF else 0x00000000)
        setViewVisibility(POS[i], if (r.pos == null) View.GONE else View.VISIBLE)
        if (r.pos != null) setTextViewText(POS[i], r.pos)
        if (Build.VERSION.SDK_INT >= 31) {
            setViewLayoutWidth(IMG[i], imageDp, TypedValue.COMPLEX_UNIT_DIP)
            setViewLayoutHeight(IMG[i], imageDp, TypedValue.COMPLEX_UNIT_DIP)
        }
        if (r.bmp == null && r.iconRes != null) {
            setImageViewResource(IMG[i], r.iconRes)
            setViewVisibility(IMG[i], View.VISIBLE)
        } else {
            val original = r.bmp ?: WidgetData.bitmap(ctx, r.img)
            val bmp = if (scrollRows && original != null && maxOf(original.width, original.height) > 42) {
                val scale = 42.0 / maxOf(original.width, original.height)
                android.graphics.Bitmap.createScaledBitmap(original, (original.width * scale).toInt().coerceAtLeast(1),
                    (original.height * scale).toInt().coerceAtLeast(1), true)
            } else original
            if (bmp != null) {
                setImageViewBitmap(IMG[i], bmp)
                setViewVisibility(IMG[i], View.VISIBLE)
            } else setViewVisibility(IMG[i], if (r.img != null) View.INVISIBLE else View.GONE)
        }
        setTextViewText(TITLE[i], r.title)
        if (r.subSize != null) setTextViewTextSize(SUB[i], TypedValue.COMPLEX_UNIT_SP, r.subSize)
        setViewVisibility(SUB[i], if (r.sub.isNullOrEmpty()) View.GONE else View.VISIBLE)
        if (!r.sub.isNullOrEmpty()) setTextViewText(SUB[i], r.sub)
        setTextViewText(VAL[i], r.value.orEmpty())
        if (r.badge.isNullOrEmpty()) setViewVisibility(BADGE[i], View.GONE) else {
            setViewVisibility(BADGE[i], View.VISIBLE)
            setTextViewText(BADGE[i], r.badge)
            setInt(BADGE[i], "setBackgroundColor", when (r.badge) { "G" -> 0xFF2E9E5E.toInt(); "M" -> 0xFFD7141E.toInt(); else -> 0xFF7A7A74.toInt() })
        }
    }

    internal open fun rowView(ctx: Context, row: Row) = RemoteViews(ctx.packageName, R.layout.widget_list_kayit).apply {
        bindRow(ctx, 0, row)
        val ikinci = WidgetData.bitmap(ctx, row.img2)
        if (ikinci != null) { setImageViewBitmap(R.id.r0_img2, ikinci); setViewVisibility(R.id.r0_img2, View.VISIBLE) }
        if (row.header) {
            setInt(R.id.row0, "setBackgroundColor", 0x22D8BA86)
            setTextColor(R.id.r0_title, 0xFFD8BA86.toInt())
        }
        setOnClickFillInIntent(R.id.row0, Intent())
    }

    /** 2.36: görünüm ayrı kurulur; TAMGA yığını aynı görünümü kendi içine yerleştirir. */
    internal fun views(ctx: Context, id: Int, gen: Int, yuk: Int): RemoteViews {
        val v = RemoteViews(ctx.packageName, R.layout.widget_list)
        val open = ShellLaunchGuard.stampInternalIntent(ctx, Intent(ctx, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
            .setData(Uri.Builder().scheme("tamga-widget").authority("list-open").appendPath(id.toString())
                .appendQueryParameter("route", openHash(ctx, id)).build()).putExtra("hash", openHash(ctx, id)))
        val openPending = PendingIntent.getActivity(ctx, id, open, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        val j = WidgetData.json(ctx) ?: if (needsWidgetJson) null else JSONObject()
        if (j == null) {
            v.setTextViewText(R.id.head, "Kafkas Kartalı")
            v.setViewVisibility(R.id.empty, View.VISIBLE)
            v.setTextViewText(R.id.empty, "Veri indiriliyor… İnternet bağlantısını kontrol edin.")
        } else {
            val (title, right0, tum) = try { build(ctx, id, j) } catch (e: Exception) { Triple("Kafkas Kartalı", "", listOf(Row(title = "Veri okunamadı"))) }
            val ctl = try { controls(ctx, id, j) } catch (e: Exception) { null }
            val ctlVar = ctl != null
            val sinir = if (scrollRows) tum.size else kacSatir(tum, gen, yuk, ctlVar)
            val rows = tum.take(sinir)
            val stale = if (needsWidgetJson) Fmt.staleNote(j.optString("updated")) else ""
            val right = listOf(right0, if (tum.size > sinir) "+${tum.size - sinir}" else "", stale)
                .filter { it.isNotBlank() }.joinToString(" · ")
            v.setViewVisibility(R.id.head_row, if (alcak(yuk, ctlVar)) View.GONE else View.VISIBLE)
            v.setTextViewText(R.id.head, title)
            v.setTextViewText(R.id.head_right, right)
            val bjk = try { headBitmap(ctx, j) } catch (e: Exception) { null }
            if (bjk != null) { v.setImageViewBitmap(R.id.head_img, bjk); v.setViewVisibility(R.id.head_img, View.VISIBLE) }
            v.setViewVisibility(R.id.ctrl, if (ctl == null) View.GONE else View.VISIBLE)
            if (ctl != null) {
                v.setTextViewText(R.id.ctrl_spor, ctl.spor)
                v.setTextViewText(R.id.ctrl_label, ctl.label)
                v.setViewVisibility(R.id.ctrl_tur, if (ctl.tur == null) View.GONE else View.VISIBLE)
                if (ctl.tur != null) { v.setTextViewText(R.id.ctrl_tur, ctl.tur); v.cmd(ctx, R.id.ctrl_tur, id, "tur", 4) }
                v.cmd(ctx, R.id.ctrl_spor, id, "sport", 0)
                v.cmd(ctx, R.id.ctrl_prev, id, "prev", 1)
                v.cmd(ctx, R.id.ctrl_label, id, labelCmd, 2)
                v.cmd(ctx, R.id.ctrl_next, id, "next", 3)
            }
            v.setViewVisibility(R.id.empty, if (rows.isEmpty()) View.VISIBLE else View.GONE)
            if (rows.isEmpty()) v.setTextViewText(R.id.empty, "Gösterilecek bilgi yok")
            if (scrollRows) {
                v.setViewVisibility(R.id.collection_rows, if (rows.isEmpty()) View.GONE else View.VISIBLE)
                v.setPendingIntentTemplate(R.id.collection_rows, openPending)
                if (Build.VERSION.SDK_INT >= 31) {
                    val items = RemoteViews.RemoteCollectionItems.Builder().setViewTypeCount(1)
                    rows.forEachIndexed { index, row -> items.addItem(index.toLong(), rowView(ctx, row)) }
                    v.setRemoteAdapter(R.id.collection_rows, items.build())
                } else v.setRemoteAdapter(R.id.collection_rows, Intent(ctx, ListeService::class.java)
                    .setData(Uri.parse("tamga-widget://liste/${javaClass.simpleName}/$id"))
                    .putExtra("sinif", javaClass.name))
            } else for (i in ROW.indices) {
                val row = rows.getOrNull(i)
                if (row == null) v.setViewVisibility(ROW[i], View.GONE) else v.bindRow(ctx, i, row)
            }
        }
        v.setOnClickPendingIntent(R.id.root, openPending)
        return v
    }

    companion object {
        const val ACTION = "com.tamga.otag.action.LIST_WIDGET"
        @Suppress("DEPRECATION")
        internal fun refreshLegacyRows(manager: AppWidgetManager, id: Int) {
            if (Build.VERSION.SDK_INT < 31) manager.notifyAppWidgetViewDataChanged(id, R.id.collection_rows)
        }
        fun spor(s: String) = when (s) { "basketbol" -> "🏀 Basketbol"; "ikisi" -> "⚽🏀 İkisi"; else -> "⚽ Futbol" }
        fun <T> cycle(list: List<T>, cur: T, step: Int): T = if (list.isEmpty()) cur else list[((list.indexOf(cur).coerceAtLeast(0) + step) % list.size + list.size) % list.size]
        val ROW = intArrayOf(R.id.row0, R.id.row1, R.id.row2, R.id.row3, R.id.row4, R.id.row5, R.id.row6, R.id.row7)
        val POS = intArrayOf(R.id.r0_pos, R.id.r1_pos, R.id.r2_pos, R.id.r3_pos, R.id.r4_pos, R.id.r5_pos, R.id.r6_pos, R.id.r7_pos)
        val IMG = intArrayOf(R.id.r0_img, R.id.r1_img, R.id.r2_img, R.id.r3_img, R.id.r4_img, R.id.r5_img, R.id.r6_img, R.id.r7_img)
        val TITLE = intArrayOf(R.id.r0_title, R.id.r1_title, R.id.r2_title, R.id.r3_title, R.id.r4_title, R.id.r5_title, R.id.r6_title, R.id.r7_title)
        val SUB = intArrayOf(R.id.r0_sub, R.id.r1_sub, R.id.r2_sub, R.id.r3_sub, R.id.r4_sub, R.id.r5_sub, R.id.r6_sub, R.id.r7_sub)
        val VAL = intArrayOf(R.id.r0_val, R.id.r1_val, R.id.r2_val, R.id.r3_val, R.id.r4_val, R.id.r5_val, R.id.r6_val, R.id.r7_val)
        val BADGE = intArrayOf(R.id.r0_badge, R.id.r1_badge, R.id.r2_badge, R.id.r3_badge, R.id.r4_badge, R.id.r5_badge, R.id.r6_badge, R.id.r7_badge)

        fun arr(a: JSONArray?): List<JSONObject> { val out = ArrayList<JSONObject>(); if (a != null) for (i in 0 until a.length()) a.optJSONObject(i)?.let { out.add(it) }; return out }
    }
}

class ListeService : RemoteViewsService() {
    override fun onGetViewFactory(intent: Intent): RemoteViewsFactory = object : RemoteViewsFactory {
        private val provider: ListWidget = runCatching {
            Class.forName(intent.getStringExtra("sinif").orEmpty()).getDeclaredConstructor().newInstance() as ListWidget
        }.getOrDefault(OdemeWidget())
        private val id = intent.data?.lastPathSegment?.toIntOrNull() ?: 0
        private var rows = emptyList<Row>()
        override fun onCreate() = onDataSetChanged()
        override fun onDataSetChanged() {
            val j = WidgetData.json(applicationContext) ?: if (provider.needsWidgetJson) JSONObject() else JSONObject()
            rows = runCatching { provider.build(applicationContext, id, j).third }.getOrDefault(emptyList())
        }
        override fun onDestroy() { rows = emptyList() }
        override fun getCount() = rows.size
        override fun getViewAt(position: Int): RemoteViews =
            rows.getOrNull(position)?.let { provider.rowView(applicationContext, it) }
                ?: provider.rowView(applicationContext, Row(title = ""))
        override fun getLoadingView(): RemoteViews? = null
        override fun getViewTypeCount() = 1
        override fun getItemId(position: Int) = position.toLong()
        override fun hasStableIds() = false
    }
}

/** Fikstür: sıradaki maçlar + son sonuçlar. Ayar: dal (futbol/basketbol/ikisi), kapsam (tümü/lig/avrupa). */
class FixtureWidget : ListWidget() {
    override val scrollRows = true
    private val scopes = listOf("tumu" to "Tüm maçlar", "lig" to "Yalnız lig", "avrupa" to "Yalnız Avrupa")
    override fun controls(ctx: Context, id: Int, j: JSONObject): Ctl {
        val scope = WidgetPrefs.get(ctx, id, "scope", "tumu")
        return Ctl(spor(WidgetPrefs.get(ctx, id, "sport", "futbol")), scopes.firstOrNull { it.first == scope }?.second ?: "Tüm maçlar")
    }
    override fun command(ctx: Context, id: Int, j: JSONObject, cmd: String) {
        if (cmd == "sport") WidgetPrefs.put(ctx, id, mapOf("sport" to cycle(listOf("futbol", "basketbol", "ikisi"), WidgetPrefs.get(ctx, id, "sport", "futbol"), 1)))
        else WidgetPrefs.put(ctx, id, mapOf("scope" to cycle(scopes.map { it.first }, WidgetPrefs.get(ctx, id, "scope", "tumu"), if (cmd == "prev") -1 else 1)))
    }
    override fun openHash(ctx: Context, id: Int) = if (WidgetPrefs.get(ctx, id, "sport", "futbol") == "basketbol") "b-fikstur" else "f-fikstur"
    override fun build(ctx: Context, id: Int, j: JSONObject): Triple<String, String, List<Row>> {
        val sport = WidgetPrefs.get(ctx, id, "sport", "futbol")
        val scope = WidgetPrefs.get(ctx, id, "scope", "tumu")
        val sports = if (sport == "ikisi") listOf("futbol", "basketbol") else listOf(sport)
        fun ok(org: String?) = when (scope) { "lig" -> Fmt.isLeague(org); "avrupa" -> Fmt.isEurope(org); else -> true }
        val next = ArrayList<Pair<String, Row>>(); val res = ArrayList<Pair<String, Row>>()
        for (sp in sports) {
            val b = j.optJSONObject(sp) ?: continue
            val tag = if (sports.size > 1) (if (sp == "futbol") "⚽ " else "🏀 ") else ""
            // Geçmiş tarihli 'sıradaki' kayıtlar kaydırılabilir listeye girmez.
            val now = java.time.Instant.now()
            for (n in arr(b.optJSONArray("next")).filter { ok(it.optString("league")) }
                .filter {
                    val date = it.optString("date")
                    runCatching { OffsetDateTime.parse(date).toInstant() >= now }.getOrElse {
                        runCatching { LocalDate.parse(date) >= LocalDate.now(Program.zone) }.getOrDefault(false)
                    }
                }) {
                val home = n.optBoolean("home")
                val place = if (home) "İç saha" else "Deplasman"
                next.add(n.optString("date") to Row(img = WidgetData.logoPath(j, n.optString("rival"), sp) ?: "",
                    img2 = WidgetData.logoPath(j, "Beşiktaş", sp), subSize = 8.5f,
                    title = tag + if (home) "Beşiktaş – " + n.optString("rival") else n.optString("rival") + " – Beşiktaş",
                    sub = listOf(Fmt.date(n.optString("date"), true), n.optString("league"), n.optString("venue").ifBlank { place }).filter { it.isNotEmpty() }.joinToString(" · "),
                    value = if (home) "İç" else "Dep", highlight = true))
            }
            for (r in arr(b.optJSONArray("results")).filter { ok(it.optString("org")) }) {
                val home = r.optBoolean("home")
                res.add(r.optString("date") to Row(img = WidgetData.logoPath(j, r.optString("rival"), sp) ?: "",
                    img2 = WidgetData.logoPath(j, "Beşiktaş", sp), subSize = 8.5f,
                    title = tag + if (home) "Beşiktaş – " + r.optString("rival") else r.optString("rival") + " – Beşiktaş",
                    sub = listOf(Fmt.date(r.optString("date"), false), r.optString("org"), r.optString("round"), if (home) "İç saha" else "Deplasman").filter { it.isNotEmpty() }.joinToString(" · "),
                    value = r.optString("score"), badge = r.optString("res")))
            }
        }
        next.sortBy { it.first }; res.sortByDescending { it.first }
        val rows = listOf(Row(title = "Sıradaki maçlar", header = true)) +
            next.map { it.second }.ifEmpty { listOf(Row(title = "Sıradaki maç bilgisi yok")) } +
            Row(title = "Tamamlanan maçlar", header = true) +
            res.map { it.second }.ifEmpty { listOf(Row(title = "Sonuç bulunamadı")) }
        return Triple("Fikstür", "", rows)
    }
}

/** Puan durumu. Ayar: dal + tablo sırası. */
class TableWidget : ListWidget() {
    // 2.61: bütün takımlar kaydırılabilir listede. 2.62: sütunlu tablo satırı.
    override val scrollRows = true
    override val imageDp = 18f
    override fun controls(ctx: Context, id: Int, j: JSONObject): Ctl {
        val sport = WidgetPrefs.get(ctx, id, "sport", "futbol")
        val tables = arr(j.optJSONObject(sport)?.optJSONArray("tables"))
        val t = tables.getOrNull(minOf(WidgetPrefs.get(ctx, id, "table", "0").toIntOrNull() ?: 0, tables.size - 1).coerceAtLeast(0))
        return Ctl(spor(sport), t?.optString("name") ?: "Tablo yok")
    }
    override fun command(ctx: Context, id: Int, j: JSONObject, cmd: String) {
        val sport = WidgetPrefs.get(ctx, id, "sport", "futbol")
        if (cmd == "sport") { WidgetPrefs.put(ctx, id, mapOf("sport" to if (sport == "futbol") "basketbol" else "futbol", "table" to "0")); return }
        val n = arr(j.optJSONObject(sport)?.optJSONArray("tables")).size
        if (n == 0) return
        val cur = (WidgetPrefs.get(ctx, id, "table", "0").toIntOrNull() ?: 0).coerceIn(0, n - 1)
        WidgetPrefs.put(ctx, id, mapOf("table" to (((cur + if (cmd == "prev") -1 else 1) % n + n) % n).toString()))
    }
    override fun openHash(ctx: Context, id: Int) = if (WidgetPrefs.get(ctx, id, "sport", "futbol") == "basketbol") "b-puan" else "f-puan"
    override fun build(ctx: Context, id: Int, j: JSONObject): Triple<String, String, List<Row>> {
        val sport = WidgetPrefs.get(ctx, id, "sport", "futbol")
        val tables = arr(j.optJSONObject(sport)?.optJSONArray("tables"))
        if (tables.isEmpty()) return Triple("Puan durumu · " + Fmt.sport(sport), "", emptyList())
        val t = tables[minOf(WidgetPrefs.get(ctx, id, "table", "0").toIntOrNull() ?: 0, tables.size - 1)]
        val rows = arr(t.optJSONArray("rows"))
        val head = Row(pos = "#", title = "Takım", cells = listOf("O", "G", "B", "M", "Av", "P"), header = true)
        val out = rows.map { r ->
            val w = r.optInt("w"); val l = r.optInt("l"); val p = r.optInt("p")
            val f = r.optInt("f"); val a = r.optInt("a"); val av = f - a
            val hasPts = !r.isNull("pts")
            Row(pos = r.optInt("pos").toString(), img = WidgetData.logoPath(j, r.optString("team"), sport) ?: "", title = r.optString("team"),
                cells = listOf(p.toString(), w.toString(), if (sport == "futbol") r.optInt("d").toString() else "–", l.toString(),
                    if (av > 0) "+$av" else "$av", if (hasPts) r.optInt("pts").toString() else "$w-$l"),
                highlight = WidgetData.norm(r.optString("team")).contains("besiktas"))
        }
        return Triple(t.optString("name"), j.optJSONObject(sport)?.optString("season") ?: "", listOf(head) + out)
    }

    /** 2.62: sütunlar arası ayırıcılı, alçak tablo satırı; Beşiktaş satırı bordo-altın vurgulu. */
    override fun rowView(ctx: Context, row: Row): RemoteViews {
        val cells = row.cells ?: return super.rowView(ctx, row)
        return RemoteViews(ctx.packageName, R.layout.widget_puan_kayit).apply {
            setInt(R.id.puan_row, "setBackgroundColor", when {
                row.header -> 0x22D8BA86
                row.highlight -> 0x40A52A3C
                else -> 0x00000000
            })
            setTextViewText(R.id.puan_pos, row.pos.orEmpty())
            setTextViewText(R.id.puan_team, row.title)
            val bmp = if (row.header) null else WidgetData.bitmap(ctx, row.img)
            if (bmp != null) { setImageViewBitmap(R.id.puan_img, bmp); setViewVisibility(R.id.puan_img, View.VISIBLE) }
            else setViewVisibility(R.id.puan_img, View.INVISIBLE)
            val ids = intArrayOf(R.id.puan_o, R.id.puan_g, R.id.puan_b, R.id.puan_m, R.id.puan_av, R.id.puan_p)
            ids.forEachIndexed { i, view -> setTextViewText(view, cells.getOrElse(i) { "" }) }
            setOnClickFillInIntent(R.id.puan_row, Intent())
        }
    }
}

/**
 * Sezonun enleri. 2.17: uygulama maç maç veriden turnuvaya göre ve ortalamalı liderleri hesaplayıp
 * TAMGA widget önbelleğine ("liderler") yazar; widget onu kullanır. Yoksa eski widget.json tablosu.
 * Üstte: dal · turnuva (Tüm kulvarlar / tek tek) · ‹ kategori ›. Seçim widget başına saklanır.
 */
class LeadersWidget : ListWidget() {
    override val imageDp = 32f
    private fun tamga(ctx: Context, sport: String): JSONObject? = TamgaWidgetData.get(ctx).optJSONObject("liderler")?.optJSONObject(sport)
    private fun pairs(a: JSONArray?): List<Pair<String, String>> =
        (0 until (a?.length() ?: 0)).mapNotNull { a!!.optJSONArray(it)?.let { p -> p.optString(0) to p.optString(1) } }
    private fun legacyCats(j: JSONObject, sport: String): List<String> =
        j.optJSONObject(sport)?.optJSONObject("leaders")?.keys()?.asSequence()?.toList() ?: emptyList()
    private fun cats(ctx: Context, j: JSONObject, sport: String): List<Pair<String, String>> = tamga(ctx, sport)?.let { pairs(it.optJSONArray("kat")) }
        ?: legacyCats(j, sport).map { it to (j.optJSONObject(sport)?.optJSONObject("leaders")?.optJSONObject(it)?.optString("label") ?: it) }
    private fun scopes(ctx: Context, sport: String) = tamga(ctx, sport)?.let { pairs(it.optJSONArray("kapsam")) } ?: emptyList()
    private fun cat(ctx: Context, id: Int, j: JSONObject, sport: String): String {
        val list = cats(ctx, j, sport).map { it.first }
        val saved = WidgetPrefs.get(ctx, id, "cat", if (sport == "futbol") "gol" else "sayi")
        return if (saved in list || list.isEmpty()) saved else list.first()
    }
    private fun scope(ctx: Context, id: Int, sport: String): String {
        val list = scopes(ctx, sport).map { it.first }
        val saved = WidgetPrefs.get(ctx, id, "tur", "tum")
        return if (saved in list || list.isEmpty()) saved else list.first()
    }
    override fun controls(ctx: Context, id: Int, j: JSONObject): Ctl {
        val sport = WidgetPrefs.get(ctx, id, "sport", "futbol")
        val c = cat(ctx, id, j, sport)
        val list = cats(ctx, j, sport)
        val label = list.firstOrNull { it.first == c }?.second ?: "Kategori"
        val sc = scopes(ctx, sport)
        val tur = if (sc.isEmpty()) null else sc.firstOrNull { it.first == scope(ctx, id, sport) }?.second?.let { if (it == "Tüm kulvarlar") "Tümü" else it }
        return Ctl(spor(sport), if (list.size > 1) "$label  ${list.indexOfFirst { it.first == c } + 1}/${list.size}" else label, tur)
    }
    override fun command(ctx: Context, id: Int, j: JSONObject, cmd: String) {
        val sport = WidgetPrefs.get(ctx, id, "sport", "futbol")
        when (cmd) {
            "sport" -> {
                val other = if (sport == "futbol") "basketbol" else "futbol"
                WidgetPrefs.put(ctx, id, mapOf("sport" to other, "cat" to (cats(ctx, j, other).firstOrNull()?.first ?: ""), "tur" to "tum"))
            }
            "tur" -> WidgetPrefs.put(ctx, id, mapOf("tur" to cycle(scopes(ctx, sport).map { it.first }, scope(ctx, id, sport), 1)))
            else -> WidgetPrefs.put(ctx, id, mapOf("cat" to cycle(cats(ctx, j, sport).map { it.first }, cat(ctx, id, j, sport), if (cmd == "prev") -1 else 1)))
        }
    }
    override fun openHash(ctx: Context, id: Int) = if (WidgetPrefs.get(ctx, id, "sport", "futbol") == "basketbol") "b-kadro" else "f-kadro"
    override fun build(ctx: Context, id: Int, j: JSONObject): Triple<String, String, List<Row>> {
        val sport = WidgetPrefs.get(ctx, id, "sport", "futbol")
        val secili = cat(ctx, id, j, sport)
        val t = tamga(ctx, sport)
        if (t != null) {
            val rows = arr(t.optJSONObject("tablo")?.optJSONObject(scope(ctx, id, sport))?.optJSONArray(secili)).mapIndexed { i, r ->
                Row(pos = (i + 1).toString(), img = r.optString("foto"), title = r.optString("ad"), sub = r.optString("alt"),
                    value = r.optString("v"), highlight = i == 0)
            }
            return Triple("Sezonun enleri", t.optString("sezon"), rows)
        }
        val board = j.optJSONObject(sport)?.optJSONObject("leaders")?.optJSONObject(secili)
            ?: return Triple("Sezonun enleri", "", emptyList())
        val rows = arr(board.optJSONArray("rows")).mapIndexed { i, r ->
            val avg = if (r.isNull("avg")) null else r.optDouble("avg")
            val sub = listOfNotNull(avg?.let { (if (sport == "futbol") "maç başı " else "ort. ") + Fmt.num(it) }, if (r.optInt("n") > 0) "${r.optInt("n")} maç" else null).joinToString(" · ")
            val photo = r.optString("photo"); val img = if (photo.isNotEmpty() && photo != "null") photo else ""
            Row(pos = (i + 1).toString(), img = img, title = r.optString("name"), sub = sub, value = Fmt.num(r.optDouble("v")), highlight = i == 0)
        }
        return Triple("Sezonun enleri", j.optJSONObject(sport)?.optString("season") ?: "", rows)
    }
}

/**
 * 2.18 · Lig merkezi: lig ve kupadaki bütün takımlar ve oyuncular (Süper Lig, Avrupa Ligi, EuroLeague, BSL).
 * Uygulama lig dosyalarından ilk 8'i hesaplayıp önbelleğe ("lig") yazar; Beşiktaş ilk 8'de değilse sırasıyla eklenir.
 * Üstte: dal · turnuva · ‹ kategori › (oyuncu ve "Takım ·" tabloları). Satırda takım logosu.
 */
class LigWidget : ListWidget() {
    override val imageDp = 26f
    private fun veri(ctx: Context, sport: String): JSONObject? = TamgaWidgetData.get(ctx).optJSONObject("lig")?.optJSONObject(sport)
    private fun pairs(a: JSONArray?): List<Pair<String, String>> =
        (0 until (a?.length() ?: 0)).mapNotNull { a!!.optJSONArray(it)?.let { p -> p.optString(0) to p.optString(1) } }
    private fun scopes(ctx: Context, sport: String) = pairs(veri(ctx, sport)?.optJSONArray("kapsam"))
    private fun scope(ctx: Context, id: Int, sport: String): String {
        val list = scopes(ctx, sport).map { it.first }
        val saved = WidgetPrefs.get(ctx, id, "lig", "")
        return if (saved in list || list.isEmpty()) saved else list.first()
    }
    private fun cats(ctx: Context, id: Int, sport: String) = pairs(veri(ctx, sport)?.optJSONObject("kat")?.optJSONArray(scope(ctx, id, sport)))
    private fun cat(ctx: Context, id: Int, sport: String): String {
        val list = cats(ctx, id, sport).map { it.first }
        val saved = WidgetPrefs.get(ctx, id, "lkat", "")
        return if (saved in list || list.isEmpty()) saved else list.first()
    }
    override fun controls(ctx: Context, id: Int, j: JSONObject): Ctl {
        val sport = WidgetPrefs.get(ctx, id, "sport", "futbol")
        val list = cats(ctx, id, sport); val c = cat(ctx, id, sport)
        val label = list.firstOrNull { it.first == c }?.second ?: "Veri bekleniyor"
        val tur = scopes(ctx, sport).firstOrNull { it.first == scope(ctx, id, sport) }?.second
        return Ctl(spor(sport), if (list.size > 1) "$label  ${list.indexOfFirst { it.first == c } + 1}/${list.size}" else label, tur)
    }
    override fun command(ctx: Context, id: Int, j: JSONObject, cmd: String) {
        val sport = WidgetPrefs.get(ctx, id, "sport", "futbol")
        when (cmd) {
            "sport" -> WidgetPrefs.put(ctx, id, mapOf("sport" to if (sport == "futbol") "basketbol" else "futbol", "lig" to "", "lkat" to ""))
            "tur" -> {
                // Turnuva değişince aynı kategori (ör. Gol) o turnuvada da varsa korunur.
                val keep = cat(ctx, id, sport)
                WidgetPrefs.put(ctx, id, mapOf("lig" to cycle(scopes(ctx, sport).map { it.first }, scope(ctx, id, sport), 1)))
                if (cats(ctx, id, sport).none { it.first == keep }) WidgetPrefs.put(ctx, id, mapOf("lkat" to ""))
            }
            else -> WidgetPrefs.put(ctx, id, mapOf("lkat" to cycle(cats(ctx, id, sport).map { it.first }, cat(ctx, id, sport), if (cmd == "prev") -1 else 1)))
        }
    }
    override fun openHash(ctx: Context, id: Int) = if (WidgetPrefs.get(ctx, id, "sport", "futbol") == "basketbol") "b-puan" else "f-puan"
    override fun build(ctx: Context, id: Int, j: JSONObject): Triple<String, String, List<Row>> {
        val sport = WidgetPrefs.get(ctx, id, "sport", "futbol")
        val d = veri(ctx, sport) ?: return Triple("Lig merkezi", "", listOf(Row(title = "Lig verisi için TAMGA’yı bir kez açın")))
        val sc = scope(ctx, id, sport)
        val rows = arr(d.optJSONObject("tablo")?.optJSONObject(sc)?.optJSONArray(cat(ctx, id, sport))).map { r ->
            val team = r.optString("takim")
            Row(pos = r.optInt("s").takeIf { it > 0 }?.toString(), img = WidgetData.logoPath(j, team, sport) ?: "",
                title = r.optString("ad"), sub = r.optString("alt"), value = r.optString("v"), highlight = r.optBoolean("bjk"))
        }
        val note = d.optJSONObject("not")?.optString(sc).orEmpty()
        val hafta = Regex("(\\d+)\\.\\s*(hafta|maç günü)", RegexOption.IGNORE_CASE).find(note)?.value.orEmpty()
        return Triple("Lig merkezi", hafta, rows)
    }
}
