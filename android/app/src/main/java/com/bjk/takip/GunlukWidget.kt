package com.bjk.takip

import android.appwidget.AppWidgetManager
import android.content.Context
import android.widget.RemoteViews
import org.json.JSONObject
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale

/**
 * 2.46 · Günlük pano: üstte Seul ve Ankara (2.47) saati + hava (HavaWorker), altında üç kur (Kur), en altta yalnız bugünün
 * programı (Program widget'ıyla aynı satır biçimi, `widget_gunluk_kayit` ile daha büyük yazı). Gizli kipte randevu adı yazılmaz.
 */
class GunlukWidget : TamgaHomeWidget() {
    private val seul = ZoneId.of("Asia/Seoul")
    private val tr = Locale.forLanguageTag("tr-TR")

    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
        super.onUpdate(context, manager, ids)
        runCatching { Hava.planla(context) }
    }

    /** Günlük pano: Kore tarihine göre bugün ve yarın. Türkiye'deki geç saat maçları ertesi Kore gününe taşınabilir. */
    internal fun bugunKayitlari(data: JSONObject, bugun: LocalDate = LocalDate.now(seul)): List<JSONObject> =
        listOf("ayRandevu", "aySpor").flatMap { key ->
            val a = data.optJSONArray(key)
            (0 until (a?.length() ?: 0)).mapNotNull { a?.optJSONObject(it) }
        }.filter { it.optString("date") == bugun.toString() || it.optString("date") == bugun.plusDays(1).toString() }
            .sortedWith(compareBy({ it.optString("date") }, { it.optString("time").ifEmpty { "99" } }, { it.optString("title") }))

    override fun buildViews(context: Context, data: JSONObject, hidden: Boolean, height: Int): RemoteViews =
        pano(context, data, hidden, 0, height)

    // 2.47: genişlik bilinir; dar panoda saat yazısı küçülür, hava iki satıra iner (yazılar bölünmez, yarım kalmaz)
    override fun viewsForSize(context: Context, data: JSONObject, hidden: Boolean, width: Int, height: Int, id: Int): RemoteViews =
        pano(context, data, hidden, width, height)

    /** Saat kartının iç genişliği (dp): pano dolgusu 20, aradaki boşluk 6, kart dolgusu 20. Genişlik bilinmiyorsa 4×4 varsayılır. */
    internal fun kartIci(width: Int) = (if (width > 0) width else 300) / 2 - 33

    /** "HH:mm" (dar, kalın) yaklaşık 2,4 em, payla 2,6; kartın içine sığan en büyük boy (20–30sp). */
    internal fun saatBoyu(width: Int) = (kartIci(width) / 2.6f).coerceIn(20f, 30f)

    /** Dar kartta hava üst satırda şehir adını sıkıştırmasın diye alt satıra iner. */
    internal fun havaAltta(width: Int) = kartIci(width) < 92

    internal fun pano(context: Context, data: JSONObject, hidden: Boolean, width: Int, height: Int): RemoteViews {
        val bugun = LocalDate.now(seul)
        val kayitlar = bugunKayitlari(data, bugun)
        return RemoteViews(context.packageName, R.layout.widget_gunluk).apply {
            link(context, R.id.tw_root, 7700, "otag")
            link(context, R.id.g_bugun, 7701, "ajanda/takvim?gun=$bugun")
            // Saatler ve hava: geniş kartta "☀ 3°" üst satırda, "↓ -1°  ↑ 7°" saatin altında; dar kartta ikisi de altta, iki satır
            val altta = havaAltta(width)
            for ((sehir, ids) in listOf("seul" to intArrayOf(R.id.g_seul_hava, R.id.g_seul_minmax, R.id.g_seul_saat),
                    "ank" to intArrayOf(R.id.g_ank_hava, R.id.g_ank_minmax, R.id.g_ank_saat))) {
                val (hava, minmax, saat) = ids
                val ozet = Hava.ozet(context, sehir)
                val veriYok = ozet.startsWith("Hava")
                val anlik = if (veriYok) "" else ozet.substringBefore("  ·")
                val aralik = ozet.substringAfter("  ·  ", "").split(" / ").takeIf { it.size == 2 }?.let { if (altta) "↓${it[0]} ↑${it[1]}" else "↓ ${it[0]}  ↑ ${it[1]}" } ?: ""
                setTextViewTextSize(saat, android.util.TypedValue.COMPLEX_UNIT_SP, saatBoyu(width))
                text(hava, if (altta) "" else anlik)
                visible(hava, !altta && anlik.isNotEmpty())
                text(minmax, when {
                    veriYok -> ozet
                    altta -> listOf(anlik, aralik).filter { it.isNotEmpty() }.joinToString("\n")
                    else -> aralik
                })
            }
            // Kurlar: artış yeşil, azalış kırmızı; dar panoda değer biraz küçülür
            val kurBoyu = if (width in 1 until 250) 13f else 15f
            for ((i, satir) in Kur.satirlar(context).withIndex()) {
                val (ad, deger) = listOf(R.id.g_k1_ad to R.id.g_k1_v, R.id.g_k2_ad to R.id.g_k2_v, R.id.g_k3_ad to R.id.g_k3_v)[i]
                val farkId=listOf(R.id.g_k1_delta,R.id.g_k2_delta,R.id.g_k3_delta)[i]
                text(ad, satir.ad); text(deger, satir.deger)
                text(farkId, satir.degisim)
                setTextColor(farkId, context.getColor(when (satir.yon) { 1 -> R.color.tw_artis; -1 -> R.color.tw_azalis; else -> R.color.tw_text }))
                setTextViewTextSize(deger, android.util.TypedValue.COMPLEX_UNIT_SP, kurBoyu)
                setTextColor(deger, context.getColor(when (satir.yon) { 1 -> R.color.tw_artis; -1 -> R.color.tw_azalis; else -> R.color.tw_text }))
                setContentDescription(deger, satir.deger + when (satir.yon) { 1 -> ", arttı"; -1 -> ", azaldı"; else -> "" })
            }
            link(context, R.id.g_kurlar, 7702, "gundem")
            // Bugün
            text(R.id.g_baslik, "Bugün + Yarın · " + bugun.format(DateTimeFormatter.ofPattern("d MMM", tr)))
            removeAllViews(R.id.g_liste)
            // Üst bölüm ≈ 196dp; kayıt ≈ 74dp (iki satırlı başlıkta +20, yer yoksa −17)
            var alan = height - 215
            var gosterilen = 0
            for ((i, e) in kayitlar.withIndex()) {
                val spor = e.optString("kind") in listOf("football", "basketball")
                val baslik = if (hidden && !spor) "Randevu" else e.optString("title")
                val yerVar = if (spor) e.optString("venue").isNotEmpty() else !hidden && e.optString("place").isNotEmpty()
                val h = 64 + (if (baslik.length > 32) 18 else 0) - (if (yerVar) 0 else 15)
                if (gosterilen > 0 && h > alan) break
                if (gosterilen == 0 && alan < 40) break
                alan -= h
                val satir = programSatiri(context, e, hidden, 7710 + i, R.layout.widget_gunluk_kayit)
                // Bugün ve yarının etkinliklerini açık gün etiketiyle ayır; program saatleri Kore saatidir.
                val saat = e.optString("time")
                val gunEtiketi = if(e.optString("date") == bugun.toString()) "BUGÜN" else "YARIN"
                satir.setTextViewText(R.id.ay_zaman, gunEtiketi + " · " + (if (saat.isEmpty()) "Gün boyu" else "🕒 " + saat + e.optString("end").let { if (it.isNotEmpty() && !spor) "–$it" else "" }))
                addView(R.id.g_liste, satir)
                gosterilen++
            }
            text(R.id.g_sayi, when {
                kayitlar.isEmpty() -> ""
                gosterilen < kayitlar.size -> "$gosterilen / ${kayitlar.size} · +${kayitlar.size - gosterilen}"
                else -> "${kayitlar.size} program"
            })
            visible(R.id.g_bos, gosterilen == 0)
            text(R.id.g_bos, when {
                kayitlar.isNotEmpty() -> "Bugün ve yarın ${kayitlar.size} program var; widget'ı büyüt veya dokun."
                data.has("ayRandevu") || data.has("aySpor") -> "Bugün için program yok."
                else -> "Programı almak için TAMGA'yı bir kez aç."
            })
        }
    }
}
