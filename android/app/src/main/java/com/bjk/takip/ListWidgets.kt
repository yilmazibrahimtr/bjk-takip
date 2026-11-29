package com.bjk.takip

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.content.Intent
import android.view.View
import android.widget.RemoteViews
import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Locale
import java.util.TimeZone

/** Ortak satır: sıra no, resim, başlık, alt satır, değer, sonuç rozeti. */
data class Row(
    val pos: String? = null, val img: String? = null, val title: String, val sub: String? = null,
    val value: String? = null, val badge: String? = null, val highlight: Boolean = false
)

object Fmt {
    private val tr = Locale("tr", "TR")
    fun date(iso: String?, withTime: Boolean): String {
        if (iso.isNullOrEmpty()) return ""
        return try {
            if (iso.length <= 10) {
                val d = SimpleDateFormat("yyyy-MM-dd", Locale.US).parse(iso)
                SimpleDateFormat("d MMM", tr).format(d!!)
            } else {
                val p = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss", Locale.US).apply { timeZone = TimeZone.getTimeZone("UTC") }
                val d = p.parse(iso.take(19))
                SimpleDateFormat(if (withTime) "d MMM EEE HH:mm" else "d MMM", tr).apply { timeZone = TimeZone.getTimeZone("Europe/Istanbul") }.format(d!!)
            }
        } catch (e: Exception) { iso.take(10) }
    }
    fun num(d: Double): String = if (d == Math.floor(d)) d.toLong().toString() else String.format(tr, "%.2f", d).trimEnd('0').trimEnd(',')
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

abstract class ListWidget : AppWidgetProvider() {
    abstract fun build(ctx: Context, id: Int, j: JSONObject): Triple<String, String, List<Row>>
    open fun openHash(ctx: Context, id: Int): String = "f-maclar"

    override fun onUpdate(ctx: Context, mgr: AppWidgetManager, ids: IntArray) {
        for (id in ids) render(ctx, mgr, id)
        WidgetWorker.schedule(ctx)
        WidgetWorker.runNow(ctx)
    }

    fun render(ctx: Context, mgr: AppWidgetManager, id: Int) {
        val v = RemoteViews(ctx.packageName, R.layout.widget_list)
        val j = WidgetData.json(ctx)
        if (j == null) {
            v.setTextViewText(R.id.head, "Kafkas Kartalı")
            v.setViewVisibility(R.id.empty, View.VISIBLE)
            v.setTextViewText(R.id.empty, "Veri indiriliyor… İnternet bağlantısını kontrol edin.")
        } else {
            val (title, right, rows) = try { build(ctx, id, j) } catch (e: Exception) { Triple("Kafkas Kartalı", "", listOf(Row(title = "Veri okunamadı"))) }
            v.setTextViewText(R.id.head, title)
            v.setTextViewText(R.id.head_right, right)
            val bjk = WidgetData.bitmap(ctx, WidgetData.logoPath(j, "Beşiktaş"))
            if (bjk != null) { v.setImageViewBitmap(R.id.head_img, bjk); v.setViewVisibility(R.id.head_img, View.VISIBLE) }
            v.setViewVisibility(R.id.empty, if (rows.isEmpty()) View.VISIBLE else View.GONE)
            if (rows.isEmpty()) v.setTextViewText(R.id.empty, "Gösterilecek bilgi yok")
            for (i in 0 until 8) {
                val r = rows.getOrNull(i)
                v.setViewVisibility(ROW[i], if (r == null) View.GONE else View.VISIBLE)
                if (r == null) continue
                v.setInt(ROW[i], "setBackgroundColor", if (r.highlight) 0x33FFFFFF else 0x00000000)
                v.setViewVisibility(POS[i], if (r.pos == null) View.GONE else View.VISIBLE)
                if (r.pos != null) v.setTextViewText(POS[i], r.pos)
                val bmp = WidgetData.bitmap(ctx, r.img)
                if (bmp != null) { v.setImageViewBitmap(IMG[i], bmp); v.setViewVisibility(IMG[i], View.VISIBLE) }
                else v.setViewVisibility(IMG[i], if (r.img != null) View.INVISIBLE else View.GONE)
                v.setTextViewText(TITLE[i], r.title)
                v.setViewVisibility(SUB[i], if (r.sub.isNullOrEmpty()) View.GONE else View.VISIBLE)
                if (!r.sub.isNullOrEmpty()) v.setTextViewText(SUB[i], r.sub)
                v.setTextViewText(VAL[i], r.value ?: "")
                if (r.badge.isNullOrEmpty()) v.setViewVisibility(BADGE[i], View.GONE) else {
                    v.setViewVisibility(BADGE[i], View.VISIBLE)
                    v.setTextViewText(BADGE[i], r.badge)
                    v.setInt(BADGE[i], "setBackgroundColor", when (r.badge) { "G" -> 0xFF2E9E5E.toInt(); "M" -> 0xFFD7141E.toInt(); else -> 0xFF7A7A74.toInt() })
                }
            }
        }
        val open = Intent(ctx, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK).putExtra("hash", openHash(ctx, id))
        v.setOnClickPendingIntent(R.id.root, PendingIntent.getActivity(ctx, id, open, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE))
        mgr.updateAppWidget(id, v)
    }

    companion object {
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

/** Fikstür: sıradaki maçlar + son sonuçlar. Ayar: dal (futbol/basketbol/ikisi), kapsam (tümü/lig/avrupa). */
class FixtureWidget : ListWidget() {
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
            for (n in arr(b.optJSONArray("next")).filter { ok(it.optString("league")) }.take(if (sports.size > 1) 1 else 2)) {
                val place = if (n.optBoolean("home")) "İç saha" else "Deplasman"
                next.add(n.optString("date") to Row(img = WidgetData.logoPath(j, n.optString("rival"), sp) ?: "", title = tag + n.optString("rival"),
                    sub = listOf(Fmt.date(n.optString("date"), true), n.optString("league"), n.optString("venue").ifEmpty { place }).filter { it.isNotEmpty() }.joinToString(" · "),
                    value = if (n.optBoolean("home")) "İç" else "Dep", highlight = true))
            }
            for (r in arr(b.optJSONArray("results")).filter { ok(it.optString("org")) }.take(6)) {
                res.add(r.optString("date") to Row(img = WidgetData.logoPath(j, r.optString("rival"), sp) ?: "", title = tag + r.optString("rival") + if (r.optBoolean("home")) " (İç)" else " (Dep)",
                    sub = listOf(Fmt.date(r.optString("date"), false), r.optString("org"), r.optString("round")).filter { it.isNotEmpty() }.joinToString(" · "),
                    value = r.optString("score"), badge = r.optString("res")))
            }
        }
        next.sortBy { it.first }; res.sortByDescending { it.first }
        val rows = next.map { it.second } + res.map { it.second }
        val scopeName = when (scope) { "lig" -> " · Lig"; "avrupa" -> " · Avrupa"; else -> "" }
        return Triple("Fikstür · " + Fmt.sport(sport) + scopeName, if (next.isEmpty()) "sıradaki maç bilgisi yok" else "", rows.take(8))
    }
}

/** Puan durumu. Ayar: dal + tablo sırası. */
class TableWidget : ListWidget() {
    override fun openHash(ctx: Context, id: Int) = if (WidgetPrefs.get(ctx, id, "sport", "futbol") == "basketbol") "b-puan" else "f-puan"
    override fun build(ctx: Context, id: Int, j: JSONObject): Triple<String, String, List<Row>> {
        val sport = WidgetPrefs.get(ctx, id, "sport", "futbol")
        val tables = arr(j.optJSONObject(sport)?.optJSONArray("tables"))
        if (tables.isEmpty()) return Triple("Puan durumu · " + Fmt.sport(sport), "", emptyList())
        val t = tables[minOf(WidgetPrefs.get(ctx, id, "table", "0").toIntOrNull() ?: 0, tables.size - 1)]
        val rows = arr(t.optJSONArray("rows"))
        val me = rows.indexOfFirst { WidgetData.norm(it.optString("team")).contains("besiktas") }
        val from = maxOf(0, minOf(me - 3, rows.size - 8))
        val out = rows.drop(from).take(8).map { r ->
            val w = r.optInt("w"); val l = r.optInt("l"); val p = r.optInt("p")
            val f = r.optInt("f"); val a = r.optInt("a"); val av = f - a
            val hasPts = !r.isNull("pts")
            Row(pos = r.optInt("pos").toString(), img = WidgetData.logoPath(j, r.optString("team"), sport) ?: "", title = r.optString("team"),
                sub = "O $p · " + (if (sport == "futbol") "G $w B ${r.optInt("d")} M $l" else "G $w M $l") + " · Av " + (if (av > 0) "+$av" else "$av"),
                value = if (hasPts) r.optInt("pts").toString() else "$w-$l", highlight = WidgetData.norm(r.optString("team")).contains("besiktas"))
        }
        return Triple(t.optString("name"), j.optJSONObject(sport)?.optString("season") ?: "", out)
    }
}

/** Sezonun enleri. Ayar: dal + kategori. */
class LeadersWidget : ListWidget() {
    override fun openHash(ctx: Context, id: Int) = if (WidgetPrefs.get(ctx, id, "sport", "futbol") == "basketbol") "b-kadro" else "f-kadro"
    override fun build(ctx: Context, id: Int, j: JSONObject): Triple<String, String, List<Row>> {
        val sport = WidgetPrefs.get(ctx, id, "sport", "futbol")
        val cat = WidgetPrefs.get(ctx, id, "cat", if (sport == "futbol") "gol" else "sayi")
        val board = j.optJSONObject(sport)?.optJSONObject("leaders")?.optJSONObject(cat)
            ?: return Triple("Sezonun enleri", "", emptyList())
        val rows = arr(board.optJSONArray("rows")).mapIndexed { i, r ->
            val avg = if (r.isNull("avg")) null else r.optDouble("avg")
            val sub = listOfNotNull(avg?.let { (if (sport == "futbol") "maç başı " else "ort. ") + Fmt.num(it) }, if (r.optInt("n") > 0) "${r.optInt("n")} maç" else null).joinToString(" · ")
            val photo = r.optString("photo"); val img = if (photo.isNotEmpty() && photo != "null") photo else ""
            Row(pos = (i + 1).toString(), img = img, title = r.optString("name"), sub = sub, value = Fmt.num(r.optDouble("v")), highlight = i == 0)
        }
        return Triple(board.optString("label") + " · " + Fmt.sport(sport), j.optJSONObject(sport)?.optString("season") ?: "", rows)
    }
}
