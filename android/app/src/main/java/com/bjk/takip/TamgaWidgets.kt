package com.bjk.takip

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.view.View
import android.widget.RemoteViews
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone

/**
 * TAMGA ana ekran widget'ları: Bugün, Garaj ve sağlık, Hızlı eylem.
 * Veriler uygulama açıkken JS tarafından gönderilen anlık görüntüden (yalnızca telefonda, SharedPreferences) okunur;
 * araç kilometresi her güncellemede son gösterge/yakıt okumasının üzerine telefondaki yolculuk kayıtları eklenerek hesaplanır.
 */
object TamgaWidgetData {
    private const val P = "tamga_widget"
    fun get(c: Context): JSONObject = try { JSONObject(c.getSharedPreferences(P, Context.MODE_PRIVATE).getString("snap", "{}") ?: "{}") } catch (_: Exception) { JSONObject() }
    fun isPrivate(c: Context): Boolean = c.getSharedPreferences(P, Context.MODE_PRIVATE).getBoolean("private_preview", false)
    fun setPrivacy(c: Context, hidden: Boolean) {
        if (isPrivate(c) == hidden) return
        c.getSharedPreferences(P, Context.MODE_PRIVATE).edit().putBoolean("private_preview", hidden).apply()
        updateAll(c)
    }
    fun put(c: Context, json: String) {
        val cur = get(c); val inc = try { JSONObject(json) } catch (_: Exception) { return }
        inc.keys().forEach { cur.put(it, inc.get(it)) }
        cur.put("upd", System.currentTimeMillis())
        c.getSharedPreferences(P, Context.MODE_PRIVATE).edit().putString("snap", cur.toString()).apply()
        updateAll(c)
    }
    fun updateAll(c: Context) {
        val m = AppWidgetManager.getInstance(c)
        for (cls in listOf(BugunWidget::class.java, GarajSaglikWidget::class.java, HizliWidget::class.java)) {
            val ids = m.getAppWidgetIds(ComponentName(c, cls)); if (ids.isEmpty()) continue
            c.sendBroadcast(Intent(c, cls).setAction(AppWidgetManager.ACTION_APPWIDGET_UPDATE).putExtra(AppWidgetManager.EXTRA_APPWIDGET_IDS, ids))
        }
    }
    fun open(c: Context, req: Int, hash: String, extra: (Intent) -> Unit = {}): PendingIntent {
        val i = Intent(c, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP).putExtra("hash", hash)
        extra(i)
        return PendingIntent.getActivity(c, req, i, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
    }
    fun guncel(o: JSONObject): String {
        val t = o.optLong("upd", 0L); if (t == 0L) return ""
        val f = SimpleDateFormat("d MMM HH:mm", Locale("tr")).apply { timeZone = TimeZone.getTimeZone("Asia/Seoul") }
        return "güncellendi " + f.format(Date(t))
    }
    fun sayi(v: Double, dig: Int = 0): String = String.format(Locale("tr"), "%,." + dig + "f", v).replace(',', 'x').replace('.', ',').replace('x', '.')
}

class BugunWidget : AppWidgetProvider() {
    override fun onUpdate(c: Context, m: AppWidgetManager, ids: IntArray) {
        val o = TamgaWidgetData.get(c)
        val hidden = TamgaWidgetData.isPrivate(c)
        val tarih = SimpleDateFormat("d MMMM EEEE", Locale("tr")).apply { timeZone = TimeZone.getTimeZone("Asia/Seoul") }.format(Date()).uppercase(Locale("tr"))
        for (id in ids) {
            val v = RemoteViews(c.packageName, R.layout.widget_bugun)
            v.setTextViewText(R.id.b_tarih, tarih)
            val a = o.optJSONObject("ajanda")
            if (a != null) {
                v.setTextViewText(R.id.b_ajanda_s, ("SIRADAKİ · " + a.optString("ne")).uppercase(Locale("tr")))
                v.setTextViewText(R.id.b_ajanda, if (hidden) "Yaklaşan kayıt var" else a.optString("baslik"))
            } else v.setTextViewText(R.id.b_ajanda, if (o.has("upd")) "Yaklaşan kayıt yok" else "Uygulamayı bir kez aç")
            val il = o.optJSONArray("ilac")
            when {
                hidden && il != null && il.length() > 0 -> {
                    v.setTextViewText(R.id.b_ilac, "${il.length()} ilaç hatırlatması")
                    v.setViewVisibility(R.id.b_ilac_k, View.VISIBLE)
                }
                il != null && il.length() > 0 -> {
                    val sb = StringBuilder(); for (i in 0 until minOf(il.length(), 4)) { val x = il.getJSONObject(i); if (i > 0) sb.append('\n'); sb.append(x.optString("saat", "—")).append("  ").append(x.optString("ad")) }
                    v.setTextViewText(R.id.b_ilac, sb.toString()); v.setViewVisibility(R.id.b_ilac_k, View.VISIBLE)
                }
                o.optBoolean("ilacKilitli") -> { v.setTextViewText(R.id.b_ilac, "Arşiv kilitli · ilaçları görmek için TAMGA’yı aç"); v.setViewVisibility(R.id.b_ilac_k, View.VISIBLE) }
                else -> v.setViewVisibility(R.id.b_ilac_k, View.GONE)
            }
            v.setTextViewText(R.id.b_upd, TamgaWidgetData.guncel(o))
            v.setOnClickPendingIntent(R.id.tw_root, TamgaWidgetData.open(c, 7101, "otag"))
            v.setOnClickPendingIntent(R.id.b_ajanda_k, TamgaWidgetData.open(c, 7102, a?.optString("rota")?.takeIf { it.isNotEmpty() } ?: "ajanda"))
            v.setOnClickPendingIntent(R.id.b_ilac_k, TamgaWidgetData.open(c, 7103, "saglik/program"))
            m.updateAppWidget(id, v)
        }
    }
}

class GarajSaglikWidget : AppWidgetProvider() {
    override fun onUpdate(c: Context, m: AppWidgetManager, ids: IntArray) {
        val o = TamgaWidgetData.get(c)
        val hidden = TamgaWidgetData.isPrivate(c)
        val ar = o.optJSONObject("arac"); val sg = o.optJSONObject("saglik")
        var km = ""
        if (ar != null && ar.optDouble("capaKm", 0.0) > 0) {
            val t0 = ar.optLong("capaT", 0L); var ek = 0.0
            val T = TripStore.all(c); for (i in 0 until T.length()) { val t = T.optJSONObject(i) ?: continue; if (t.optLong("start") >= t0) ek += t.optDouble("km", 0.0) }
            km = TamgaWidgetData.sayi(ar.optDouble("capaKm") + ek)
        }
        for (id in ids) {
            val v = RemoteViews(c.packageName, R.layout.widget_garaj)
            v.setTextViewText(R.id.g_ad, ("GARAJ" + (ar?.optString("ad")?.takeIf { it.isNotEmpty() }?.let { " · $it" } ?: "")).uppercase(Locale("tr")))
            v.setTextViewText(R.id.g_km, km.ifEmpty { "—" })
            v.setTextViewText(R.id.g_yakit, if (hidden) "Yakıt ayrıntıları gizli" else ar?.optString("yakit")?.takeIf { it.isNotEmpty() } ?: "Son yakıt kaydı yok")
            if (hidden) {
                v.setTextViewText(R.id.g_adim, "—")
                v.setTextViewText(R.id.g_uyku, "—")
                v.setTextViewText(R.id.g_uyku_s, "Sağlık ayrıntıları gizli")
            } else if (sg != null) {
                v.setTextViewText(R.id.g_adim, if (sg.has("adim")) TamgaWidgetData.sayi(sg.optDouble("adim")) else "—")
                v.setTextViewText(R.id.g_uyku, sg.optString("uyku", "—").ifEmpty { "—" })
                v.setTextViewText(R.id.g_uyku_s, sg.optString("uykuNot", "son uyku").ifEmpty { "son uyku" })
            }
            v.setTextViewText(R.id.g_upd, TamgaWidgetData.guncel(o))
            v.setOnClickPendingIntent(R.id.g_arac, TamgaWidgetData.open(c, 7201, "arac"))
            v.setOnClickPendingIntent(R.id.g_saglik, TamgaWidgetData.open(c, 7202, "saglik/aktivite"))
            v.setOnClickPendingIntent(R.id.tw_root, TamgaWidgetData.open(c, 7203, "arac"))
            m.updateAppWidget(id, v)
        }
    }
}

class HizliWidget : AppWidgetProvider() {
    override fun onUpdate(c: Context, m: AppWidgetManager, ids: IntArray) {
        for (id in ids) {
            val v = RemoteViews(c.packageName, R.layout.widget_hizli)
            v.setOnClickPendingIntent(R.id.h_fis, TamgaWidgetData.open(c, 7301, "finans/fisler") { it.putExtra("fisKamera", true) })
            v.setOnClickPendingIntent(R.id.h_harcama, TamgaWidgetData.open(c, 7302, "finans/harcamalar") { it.putExtra("eylem", "form-exp") })
            m.updateAppWidget(id, v)
        }
    }
}
