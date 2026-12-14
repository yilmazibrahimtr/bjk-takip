package com.bjk.takip

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.view.View
import android.widget.RemoteViews

/**
 * 2.36 · TAMGA yığını. Launcher'ın kendi widget yığını yoksa TAMGA widget'ları tek widget içinde üst üste durur;
 * alttaki ‹ › ile (ya da ada dokunarak) geçilir. Her sayfa asıl widget'ın görünümüdür; içteki düğmeler (ay, filtre,
 * dal seçimi) yığının kimliğiyle çalışır ve yığını yeniler. Seçim widget başına `WidgetPrefs` "sayfalar", açık sayfa "sayfa".
 */
object Yigin {
    data class Sayfa(val key: String, val ad: String)

    val HEPSI = listOf(
        Sayfa("program", "Program"), Sayfa("hizli", "BÖRÜ"), Sayfa("defterdar", "Defterdar"), Sayfa("garaj", "Garaj"),
        Sayfa("saatler", "Çift saat"), Sayfa("mac", "Maç günü"), Sayfa("fatura", "Fatura"), Sayfa("lig", "Lig merkezi"),
        Sayfa("elcilik", "Elçilik programı"), Sayfa("son-tarihler", "Son tarihler"),
        Sayfa("enler", "Sezonun enleri"), Sayfa("odeme", "Düzenli ödemeler"), Sayfa("fikstur", "Fikstür"),
    )
    const val DAR = "hizli,defterdar,garaj,saatler"
    const val GENIS = "program,lig,enler,odeme,fikstur"
    const val NAV = 22

    fun dar(width: Int) = width in 1 until 170

    fun cozumle(s: String): List<Sayfa> =
        s.split(',').map { it.trim() }.distinct().mapNotNull { k -> HEPSI.firstOrNull { it.key == k } }

    fun secili(ctx: Context, id: Int, dar: Boolean): List<Sayfa> =
        cozumle(WidgetPrefs.get(ctx, id, "sayfalar", "")).ifEmpty { cozumle(if (dar) DAR else GENIS) }

    fun icinde(ctx: Context, id: Int): Boolean =
        id != AppWidgetManager.INVALID_APPWIDGET_ID &&
            id in AppWidgetManager.getInstance(ctx).getAppWidgetIds(ComponentName(ctx, YiginWidget::class.java))

    fun yenile(ctx: Context, id: Int) = YiginWidget().guncelle(ctx, AppWidgetManager.getInstance(ctx), id)

    fun hepsiniYenile(ctx: Context) {
        val mgr = AppWidgetManager.getInstance(ctx)
        val ids = mgr.getAppWidgetIds(ComponentName(ctx, YiginWidget::class.java))
        if (ids.isNotEmpty()) YiginWidget().onUpdate(ctx, mgr, ids)
    }
}

class YiginWidget : AppWidgetProvider() {
    private val action = "com.tamga.otag.action.YIGIN_WIDGET"

    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
        for (id in ids) guncelle(context, manager, id)
        // 2.37: yığında Çift saat varsa hava durumu arka planda yenilenir
        if (ids.any { id -> WidgetPrefs.get(context, id, "sayfalar", Yigin.DAR).contains("saatler") }) runCatching { Hava.planla(context) }
    }

    override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, id: Int, options: Bundle) =
        guncelle(context, manager, id)

    override fun onDeleted(context: Context, ids: IntArray) = TamgaWidgetData.deleteMonthStates(context, ids)

    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != action) { super.onReceive(context, intent); return }
        val id = intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID)
        if (!Yigin.icinde(context, id)) return
        val manager = AppWidgetManager.getInstance(context)
        val (width, _) = boyut(manager, id)
        val sayfalar = Yigin.secili(context, id, Yigin.dar(width))
        val n = WidgetPrefs.get(context, id, "sayfa", "0").toIntOrNull() ?: 0
        val adim = if (intent.getStringExtra("yon") == "geri") -1 else 1
        WidgetPrefs.put(context, id, mapOf("sayfa" to (n + adim).mod(sayfalar.size).toString()))
        guncelle(context, manager, id)
    }

    /** Genişlik ve yükseklik (dp, dikey tutuş); bilinmiyorsa 2×2 varsayılır. */
    private fun boyut(manager: AppWidgetManager, id: Int): Pair<Int, Int> {
        val o = manager.getAppWidgetOptions(id)
        val w = o?.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0)?.takeIf { it > 0 } ?: 150
        val h = o?.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 0)?.takeIf { it > 0 }
            ?: o?.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 0)?.takeIf { it > 0 } ?: 150
        return w to h
    }

    fun guncelle(context: Context, manager: AppWidgetManager, id: Int) {
        val (width, height) = boyut(manager, id)
        manager.updateAppWidget(id, views(context, id, width, height))
    }

    internal fun views(context: Context, id: Int, width: Int, height: Int): RemoteViews {
        val sayfalar = Yigin.secili(context, id, Yigin.dar(width))
        val n = (WidgetPrefs.get(context, id, "sayfa", "0").toIntOrNull() ?: 0).mod(sayfalar.size)
        val sayfa = sayfalar[n]
        val coklu = sayfalar.size > 1
        val icYukseklik = (height - if (coklu) Yigin.NAV else 0).coerceAtLeast(60)
        val ic = runCatching { sayfaViews(context, sayfa.key, id, width, icYukseklik) }.getOrElse {
            RemoteViews(context.packageName, R.layout.widget_yigin_hata)
        }
        return RemoteViews(context.packageName, R.layout.widget_yigin).apply {
            removeAllViews(R.id.yg_sayfa)
            addView(R.id.yg_sayfa, ic)
            setViewVisibility(R.id.yg_nav, if (coklu) View.VISIBLE else View.GONE)
            setTextViewText(R.id.yg_ad, sayfa.ad + "  ·  " + (n + 1) + "/" + sayfalar.size)
            setContentDescription(R.id.yg_ad, sayfa.ad + ", " + (n + 1) + ". sayfa, " + sayfalar.size + " sayfa; sonrakine geçmek için dokunun")
            gecis(context, R.id.yg_onceki, id, "geri", 0)
            gecis(context, R.id.yg_sonraki, id, "ileri", 1)
            gecis(context, R.id.yg_ad, id, "ileri", 2)
        }
    }

    private fun RemoteViews.gecis(context: Context, view: Int, id: Int, yon: String, n: Int) {
        val i = Intent(context, YiginWidget::class.java).setAction(action)
            .setData(Uri.parse("tamga-widget://yigin/$id/$yon"))
            .putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id).putExtra("yon", yon)
        setOnClickPendingIntent(view, PendingIntent.getBroadcast(context, 7800 + (id % 1000) * 3 + n, i,
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT))
    }

    private fun sayfaViews(context: Context, key: String, id: Int, width: Int, height: Int): RemoteViews {
        val data = TamgaWidgetData.get(context)
        val hidden = TamgaWidgetData.isPrivate(context)
        val tamga: TamgaHomeWidget? = when (key) {
            "program" -> BugunWidget(); "hizli" -> HizliWidget(); "defterdar" -> DefterdarWidget()
            "garaj" -> GarajSaglikWidget(); "saatler" -> SaatlerWidget(); "mac" -> MacGunuWidget(); "fatura" -> FaturaWidget()
            "elcilik" -> ElcilikProgramWidget(); "son-tarihler" -> SonTarihlerWidget()
            else -> null
        }
        if (tamga != null) return tamga.viewsForSize(context, data, hidden, width, height, id)
        val liste: ListWidget = when (key) {
            "lig" -> LigWidget(); "enler" -> LeadersWidget(); "odeme" -> OdemeWidget(); else -> FixtureWidget()
        }
        return liste.views(context, id, width, height)
    }
}
