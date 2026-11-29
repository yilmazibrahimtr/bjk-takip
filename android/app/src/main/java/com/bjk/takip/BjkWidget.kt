package com.bjk.takip

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.content.Intent
import android.widget.RemoteViews
import org.json.JSONArray
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Locale
import java.util.TimeZone

class BjkWidget : AppWidgetProvider() {
    override fun onUpdate(ctx: Context, mgr: AppWidgetManager, ids: IntArray) {
        for (id in ids) render(ctx, mgr, id)
        WidgetWorker.schedule(ctx)
        WidgetWorker.runNow(ctx)
    }

    companion object {
        private val tr = Locale("tr", "TR")

        fun render(ctx: Context, mgr: AppWidgetManager, id: Int) {
            val v = RemoteViews(ctx.packageName, R.layout.widget)
            val prefs = ctx.getSharedPreferences("bjk", Context.MODE_PRIVATE)
            val raw = prefs.getString("widget", null)
            if (raw == null) {
                v.setTextViewText(R.id.f_table, "Veri bekleniyor… İnternet bağlantısını kontrol edin.")
            } else {
                try {
                    val j = JSONObject(raw)
                    j.optJSONObject("futbol")?.let { f ->
                        v.setTextViewText(R.id.f_head, "Futbol · " + f.optString("season"))
                        v.setTextViewText(R.id.f_table, tableLine(f.optJSONArray("tables")?.optJSONObject(0), true))
                        v.setTextViewText(R.id.f_next, nextOrLast(f))
                        val l = f.optJSONObject("leaders")
                        v.setTextViewText(R.id.f_lead, "Gol: " + top(l?.optJSONObject("gol")?.optJSONArray("rows")) + "   Asist: " + top(l?.optJSONObject("asist")?.optJSONArray("rows")))
                    }
                    j.optJSONObject("basketbol")?.let { b ->
                        v.setTextViewText(R.id.b_head, "Basketbol · " + b.optString("season"))
                        val ts = b.optJSONArray("tables")
                        val line = (0 until (ts?.length() ?: 0)).joinToString("   ") { tableLine(ts!!.optJSONObject(it), false) }
                        v.setTextViewText(R.id.b_table, line.ifEmpty { "Puan durumu yok" })
                        v.setTextViewText(R.id.b_next, nextOrLast(b))
                        val l = b.optJSONObject("leaders")
                        v.setTextViewText(R.id.b_lead, "Sayı: " + top(l?.optJSONObject("sayi")?.optJSONArray("rows")) + "   Rib: " + top(l?.optJSONObject("ribaund")?.optJSONArray("rows")))
                    }
                    val t = prefs.getLong("fetched", 0L)
                    if (t > 0) v.setTextViewText(R.id.updated, "Güncellendi " + SimpleDateFormat("d MMM HH:mm", tr).format(t))
                } catch (e: Exception) {
                    v.setTextViewText(R.id.f_table, "Veri okunamadı")
                }
            }
            val open = Intent(ctx, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            val pi = PendingIntent.getActivity(ctx, 0, open, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
            v.setOnClickPendingIntent(R.id.root, pi)
            mgr.updateAppWidget(id, v)
        }

        private fun shortName(n: String): String {
            val s = n.replace(Regex("(?i)\\s*(trendyol|uefa|lig aşaması)"), "").trim()
            return when {
                s.contains("Süper Lig", true) && s.contains("Basketbol", true) -> "BSL"
                s.contains("Süper Lig", true) -> "SL"
                s.contains("Avrupa Ligi", true) -> "UEL"
                s.contains("EuroLeague", true) || s.contains("Euroleague", true) -> "EL"
                else -> s.take(12)
            }
        }

        private fun tableLine(t: JSONObject?, football: Boolean): String {
            if (t == null) return "Puan durumu yok"
            val rows = t.optJSONArray("rows") ?: return "Puan durumu yok"
            for (i in 0 until rows.length()) {
                val r = rows.getJSONObject(i)
                if (r.optBoolean("me")) {
                    val pts = if (r.isNull("pts")) "" else " · " + r.optInt("pts") + " P"
                    val rec = if (football) "${r.optInt("w")}G ${r.optInt("d")}B ${r.optInt("l")}M" else "${r.optInt("w")}-${r.optInt("l")}"
                    return "${shortName(t.optString("name"))} ${r.optInt("pos")}.$pts ($rec)"
                }
            }
            return shortName(t.optString("name"))
        }

        private fun nextOrLast(o: JSONObject): String {
            val next = o.optJSONArray("next")
            if (next != null && next.length() > 0) {
                val n = next.getJSONObject(0)
                return "Sıradaki: " + n.optString("rival") + (if (n.optBoolean("home")) " (İç)" else " (Dep)") + " · " + fmtDate(n.optString("date"))
            }
            val l = o.optJSONArray("results")?.optJSONObject(0) ?: return "Fikstür bilgisi yok"
            return "Son maç: " + l.optString("rival") + " " + l.optString("score") + " " + l.optString("res")
        }

        private fun fmtDate(iso: String): String = try {
            val p = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss", Locale.US).apply { timeZone = TimeZone.getTimeZone("UTC") }
            val d = p.parse(iso.take(19))
            SimpleDateFormat("d MMM EEE HH:mm", tr).apply { timeZone = TimeZone.getTimeZone("Europe/Istanbul") }.format(d!!)
        } catch (e: Exception) { iso.take(10) }

        private fun top(a: JSONArray?): String {
            if (a == null || a.length() == 0) return "–"
            val o = a.getJSONObject(0)
            val name = o.optString("name").split(" ").let { if (it.size > 1) it.last() else it[0] }
            return name.lowercase(tr).replaceFirstChar { it.titlecase(tr) } + " " + o.optInt("v")
        }
    }
}
