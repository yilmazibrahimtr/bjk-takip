package com.bjk.takip

import android.appwidget.AppWidgetManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.widget.RemoteViews
import android.widget.RemoteViewsService
import org.json.JSONObject
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale

/**
 * Seul ve Ankara saatleri, günlük kur farkı ve Seul saatine göre kaydırılabilir iki günlük program.
 */
class GunlukWidget : TamgaHomeWidget() {
    private val seul = ZoneId.of("Asia/Seoul")
    private val tr = Locale.forLanguageTag("tr-TR")

    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
        super.onUpdate(context, manager, ids)
        refreshLegacyCollection(manager, ids)
        runCatching { Hava.planla(context) }
    }

    /** Günlük pano: Kore tarihine göre bugün ve yarın. Türkiye'deki geç saat maçları ertesi Kore gününe taşınabilir. */
    internal fun bugunKayitlari(data: JSONObject, bugun: LocalDate = LocalDate.now(seul),
                                 simdi: java.time.ZonedDateTime = java.time.ZonedDateTime.now(seul)): List<JSONObject> =
        listOf("ayRandevu", "aySpor").flatMap { key ->
            val a = data.optJSONArray(key)
            (0 until (a?.length() ?: 0)).mapNotNull { a?.optJSONObject(it) }
        }.filter { it.optString("date") == bugun.toString() || it.optString("date") == bugun.plusDays(1).toString() }
            // 2.61: bugünün biten programı (bitiş saati; yoksa başlangıç +1 sa, maçta +2 sa) listeden düşer.
            .filter { it.optString("date") != bugun.toString() || !Program.bitti(it, simdi) }
            .sortedWith(compareBy({ it.optString("date") }, { it.optString("time").ifEmpty { "99" } }, { it.optString("title") }))

    override fun buildViews(context: Context, data: JSONObject, hidden: Boolean, height: Int): RemoteViews =
        pano(context, data, hidden, 0, height, 0)

    // 2.47: genişlik bilinir; dar panoda saat yazısı küçülür, hava iki satıra iner (yazılar bölünmez, yarım kalmaz)
    override fun viewsForSize(context: Context, data: JSONObject, hidden: Boolean, width: Int, height: Int, id: Int): RemoteViews =
        pano(context, data, hidden, width, height, id)

    /** Saat kartının iç genişliği (dp): pano dolgusu 20, aradaki boşluk 6, kart dolgusu 20. Genişlik bilinmiyorsa 4×4 varsayılır. */
    internal fun kartIci(width: Int) = (if (width > 0) width else 300) / 2 - 33

    /** "HH:mm" için kart genişliği sınırı. Üst sınır program listesine yer ayırır. */
    internal fun saatBoyu(width: Int) = (kartIci(width) / 2.9f).coerceIn(18f, 25f)

    /** Dar kartta hava üst satırda şehir adını sıkıştırmasın diye alt satıra iner. */
    internal fun havaAltta(width: Int) = kartIci(width) < 92

    internal fun programRows(context: Context, events: List<JSONObject>, hidden: Boolean, today: LocalDate): List<RemoteViews> =
        listOf(today to "Bugün", today.plusDays(1) to "Yarın").flatMap { (date, title) ->
            val day = events.filter { it.optString("date") == date.toString() }
            val heading = RemoteViews(context.packageName, R.layout.widget_gunluk_gun).apply {
                text(R.id.g_gun_baslik, title + " · " + date.format(DateTimeFormatter.ofPattern("d MMM", tr)))
                text(R.id.g_gun_adet, if (day.isEmpty()) "Kayıt yok" else "${day.size} kayıt")
                setOnClickFillInIntent(R.id.g_gun, Intent().putExtra("hash", "ajanda/takvim?gun=$date"))
            }
            listOf(heading) + day.map { event ->
                programSatiri(context, event, hidden, 0, R.layout.widget_gunluk_kayit, collection = true).apply {
                    when (event.optString("kind")) {
                        "football" -> setImageViewResource(R.id.ay_simge, R.drawable.tw_kat_futbol)
                        "basketball" -> setImageViewResource(R.id.ay_simge, R.drawable.tw_kat_basketbol)
                    }
                    val time = event.optString("time").takeIf { it.isNotBlank() } ?: "Gün boyu"
                    val end = event.optString("end").takeIf {
                        it.isNotBlank() && event.optString("kind") !in setOf("football", "basketball")
                    }
                    text(R.id.ay_zaman, if (end == null) time else "$time–$end")
                }
            }
        }

    private fun pano(context: Context, data: JSONObject, hidden: Boolean, width: Int, height: Int, id: Int): RemoteViews {
        val bugun = LocalDate.now(seul)
        val kayitlar = bugunKayitlari(data, bugun)
        return RemoteViews(context.packageName, R.layout.widget_gunluk).apply {
            link(context, R.id.tw_root, 7700, "otag")
            link(context, R.id.g_bugun, 7701, "ajanda/takvim?gun=$bugun")
            // Saatler ve hava: geniş kartta "☀ 3°" üst satırda, "↓ -1°  ↑ 7°" saatin altında; dar kartta ikisi de altta, iki satır
            val altta = havaAltta(width)
            val compact = height in 1 until 220
            for ((sehir, ids) in listOf("seul" to intArrayOf(R.id.g_seul_hava, R.id.g_seul_minmax, R.id.g_seul_saat),
                    "ank" to intArrayOf(R.id.g_ank_hava, R.id.g_ank_minmax, R.id.g_ank_saat))) {
                val (hava, minmax, saat) = ids
                val ozet = Hava.ozet(context, sehir)
                val veriYok = ozet.startsWith("Hava")
                val anlik = if (veriYok) "" else ozet.substringBefore("  ·")
                val aralik = ozet.substringAfter("  ·  ", "").split(" / ").takeIf { it.size == 2 }?.let { if (altta) "↓${it[0]} ↑${it[1]}" else "↓ ${it[0]}  ↑ ${it[1]}" } ?: ""
                setTextViewTextSize(saat, android.util.TypedValue.COMPLEX_UNIT_SP,
                    if (compact) saatBoyu(width).coerceAtMost(20f) else saatBoyu(width))
                text(hava, if (altta) "" else anlik)
                visible(hava, !altta && anlik.isNotEmpty())
                text(minmax, when {
                    veriYok -> ozet
                    compact -> anlik
                    altta -> listOf(anlik, aralik).filter { it.isNotEmpty() }.joinToString("\n")
                    else -> aralik
                })
                visible(minmax, !compact || altta || veriYok)
            }
            // Kurlar: artış yeşil, azalış kırmızı; dar panoda değer biraz küçülür
            val kurBoyu = if (width in 1 until 250) 13f else 15f
            for ((i, satir) in Kur.satirlar(context).withIndex()) {
                val (ad, deger) = listOf(R.id.g_k1_ad to R.id.g_k1_v, R.id.g_k2_ad to R.id.g_k2_v, R.id.g_k3_ad to R.id.g_k3_v)[i]
                val farkId=listOf(R.id.g_k1_delta,R.id.g_k2_delta,R.id.g_k3_delta)[i]
                text(ad, satir.ad); text(deger, satir.deger)
                val change = if (width in 1..240) satir.degisim.replace(" · ", "·") else satir.degisim
                text(farkId, if (satir.yon == 0 && satir.degisim == "Günlük değişim yok") "Fark verisi yok" else change)
                setTextColor(farkId, context.getColor(when (satir.yon) { 1 -> R.color.tw_artis; -1 -> R.color.tw_azalis; else -> R.color.tw_text }))
                setTextViewTextSize(deger, android.util.TypedValue.COMPLEX_UNIT_SP, kurBoyu)
                setTextColor(deger, context.getColor(when (satir.yon) { 1 -> R.color.tw_artis; -1 -> R.color.tw_azalis; else -> R.color.tw_text }))
                setContentDescription(deger, satir.deger + when (satir.yon) { 1 -> ", arttı"; -1 -> ", azaldı"; else -> "" })
            }
            link(context, R.id.g_kurlar, 7702, "gundem")
            text(R.id.g_baslik, "Bugün ve yarın")
            text(R.id.g_sayi, "${kayitlar.size} kayıt")
            val loaded = data.has("ayRandevu") || data.has("aySpor")
            visible(R.id.g_liste, loaded)
            visible(R.id.g_bos, !loaded)
            if (loaded) {
                val open = ShellLaunchGuard.stampInternalIntent(context, Intent(context, MainActivity::class.java)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
                    .setData(Uri.parse("tamga-widget://gunluk/$id")))
                val flags = PendingIntent.FLAG_UPDATE_CURRENT or
                    (if (Build.VERSION.SDK_INT >= 31) PendingIntent.FLAG_MUTABLE else 0)
                setPendingIntentTemplate(R.id.g_liste, PendingIntent.getActivity(context, 7703, open, flags))
                if (Build.VERSION.SDK_INT >= 31) {
                    val items = RemoteViews.RemoteCollectionItems.Builder().setViewTypeCount(2)
                    programRows(context, kayitlar, hidden, bugun).forEachIndexed { index, row -> items.addItem(index.toLong(), row) }
                    setRemoteAdapter(R.id.g_liste, items.build())
                } else {
                    setRemoteAdapter(R.id.g_liste, Intent(context, GunlukProgramService::class.java)
                        .setData(Uri.parse("tamga-widget://gunluk-program/$id")))
                }
            }
        }
    }

    companion object {
        @Suppress("DEPRECATION")
        fun refreshLegacyCollection(manager: AppWidgetManager, ids: IntArray) {
            if (Build.VERSION.SDK_INT < 31) manager.notifyAppWidgetViewDataChanged(ids, R.id.g_liste)
        }
    }
}

class GunlukProgramService : RemoteViewsService() {
    override fun onGetViewFactory(intent: Intent): RemoteViewsFactory = object : RemoteViewsFactory {
        private var rows = emptyList<RemoteViews>()
        override fun onCreate() = onDataSetChanged()
        override fun onDataSetChanged() {
            val context = applicationContext
            val today = LocalDate.now(ZoneId.of("Asia/Seoul"))
            val widget = GunlukWidget()
            val events = widget.bugunKayitlari(TamgaWidgetData.get(context), today)
            rows = widget.programRows(context, events, TamgaWidgetData.isPrivate(context), today)
        }
        override fun onDestroy() { rows = emptyList() }
        override fun getCount() = rows.size
        override fun getViewAt(position: Int): RemoteViews? = rows.getOrNull(position)
        override fun getLoadingView(): RemoteViews? = null
        override fun getViewTypeCount() = 2
        override fun getItemId(position: Int) = position.toLong()
        override fun hasStableIds() = false
    }
}
