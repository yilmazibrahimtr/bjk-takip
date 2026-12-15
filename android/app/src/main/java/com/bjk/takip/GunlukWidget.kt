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
 * 2.46 · Günlük pano: üstte Seul ve İstanbul saati + hava (HavaWorker), altında üç kur (Kur), en altta yalnız bugünün
 * programı (Program widget'ıyla aynı satır biçimi, `widget_gunluk_kayit` ile daha büyük yazı). Gizli kipte randevu adı yazılmaz.
 */
class GunlukWidget : TamgaHomeWidget() {
    private val seul = ZoneId.of("Asia/Seoul")
    private val tr = Locale.forLanguageTag("tr-TR")

    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
        super.onUpdate(context, manager, ids)
        runCatching { Hava.planla(context) }
    }

    /** Bugünün kayıtları: ayRandevu + aySpor içinden bugün tarihli olanlar, saate göre. */
    internal fun bugunKayitlari(data: JSONObject, bugun: LocalDate = LocalDate.now(seul)): List<JSONObject> =
        listOf("ayRandevu", "aySpor").flatMap { key ->
            val a = data.optJSONArray(key)
            (0 until (a?.length() ?: 0)).mapNotNull { a?.optJSONObject(it) }
        }.filter { it.optString("date") == bugun.toString() }
            .sortedWith(compareBy({ it.optString("time").ifEmpty { "99" } }, { it.optString("title") }))

    override fun buildViews(context: Context, data: JSONObject, hidden: Boolean, height: Int): RemoteViews {
        val bugun = LocalDate.now(seul)
        val kayitlar = bugunKayitlari(data, bugun)
        return RemoteViews(context.packageName, R.layout.widget_gunluk).apply {
            link(context, R.id.tw_root, 7700, "otag")
            link(context, R.id.g_bugun, 7701, "ajanda/takvim?gun=$bugun")
            // Saatler ve hava: "☀ 3°" üst satırda, "-1° / 7°" saatin altında
            for ((sehir, hava, minmax) in listOf(Triple("seul", R.id.g_seul_hava, R.id.g_seul_minmax), Triple("ist", R.id.g_ist_hava, R.id.g_ist_minmax))) {
                val ozet = Hava.ozet(context, sehir)
                val veriYok = ozet.startsWith("Hava")
                text(hava, if (veriYok) "" else ozet.substringBefore("  ·"))
                text(minmax, if (veriYok) ozet else ozet.substringAfter("  ·  ", "").let { if (it.isEmpty()) "" else "En düşük / yüksek  $it" })
            }
            // Kurlar
            for ((i, satir) in Kur.satirlar(context).withIndex()) {
                val (ad, deger) = listOf(R.id.g_k1_ad to R.id.g_k1_v, R.id.g_k2_ad to R.id.g_k2_v, R.id.g_k3_ad to R.id.g_k3_v)[i]
                text(ad, satir.first); text(deger, satir.second)
            }
            link(context, R.id.g_kurlar, 7702, "gundem")
            // Bugün
            text(R.id.g_baslik, "Bugün · " + bugun.format(DateTimeFormatter.ofPattern("d MMMM EEEE", tr)))
            removeAllViews(R.id.g_liste)
            // Üst bölüm ≈ 196dp; kayıt ≈ 74dp (iki satırlı başlıkta +20, yer yoksa −17)
            var alan = height - 196
            var gosterilen = 0
            for ((i, e) in kayitlar.withIndex()) {
                val spor = e.optString("kind") in listOf("football", "basketball")
                val baslik = if (hidden && !spor) "Randevu" else e.optString("title")
                val yerVar = if (spor) e.optString("venue").isNotEmpty() else !hidden && e.optString("place").isNotEmpty()
                val h = 74 + (if (baslik.length > 30) 20 else 0) - (if (yerVar) 0 else 17)
                if (gosterilen > 0 && h > alan) break
                if (gosterilen == 0 && alan < 40) break
                alan -= h
                val satir = programSatiri(context, e, hidden, 7710 + i, R.layout.widget_gunluk_kayit)
                // Bugün olduğu için tarih yazılmaz; yalnız saat (bitiş varsa aralık)
                val saat = e.optString("time")
                satir.setTextViewText(R.id.ay_zaman, if (saat.isEmpty()) "🕒 Gün boyu" else "🕒 " + saat + e.optString("end").let { if (it.isNotEmpty() && !spor) "–$it" else "" })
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
                kayitlar.isNotEmpty() -> "Bugün ${kayitlar.size} program var; görmek için widget'ı büyüt ya da dokun."
                data.has("ayRandevu") || data.has("aySpor") -> "Bugün için program yok."
                else -> "Programı almak için TAMGA'yı bir kez aç."
            })
        }
    }
}
