package com.bjk.takip

import android.app.Activity
import android.app.Instrumentation
import android.appwidget.AppWidgetHost
import android.appwidget.AppWidgetHostView
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.os.Bundle
import android.view.View
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ListView
import android.widget.TextView
import android.widget.RemoteViews
import org.json.JSONObject
import java.time.LocalDate
import java.time.ZoneId
import java.time.YearMonth

/** Inflate and measure real RemoteViews on Android without requiring a Samsung launcher. */
class WidgetSmoke : Instrumentation() {
    override fun onCreate(arguments: Bundle?) {
        super.onCreate(arguments)
        start()
    }

    override fun onStart() {
        try {
            runOnMainSync { verifyProviderMetadata(); verifyWidgets(); verifyStandaloneWidgets() }
            verifyBesiktasClicks()
            verifyOdemeLists()
            finish(Activity.RESULT_OK, Bundle().apply { putString("stream", "\nWIDGET_SMOKE_OK\n") })
        } catch (error: Throwable) {
            finish(Activity.RESULT_CANCELED, Bundle().apply { putString("stream", "\n" + error.stackTraceToString()) })
        }
    }


    // 2.68: One UI / Smart Launcher yigin uyumu. Yigin, yalnizca ayni alana sigabilen
    // (boyutlandirilabilen) widget'lari kabul eder; butun saglayicilarda standart hucre
    // boyutu, genis resize araligi, home_screen kategorisi, onizleme ve aciklama olmali.
    // Configure ekrani olanlar configuration_optional olmali ki yigina ayarsiz eklenebilsin.
    private fun verifyProviderMetadata() {
        val manager = AppWidgetManager.getInstance(targetContext)
        val providers = manager.installedProviders.filter { it.provider.packageName == targetContext.packageName }
        check(providers.size == 18) { "tek widget sayisi 18 olmali: " + providers.size }
        check(providers.none { it.provider.className.contains("Yigin") || it.provider.className.contains("MerkezWidget") }) { "yigin/merkez saglayici kaldi" }
        val density = targetContext.resources.displayMetrics.density // alanlar px
        for (info in providers) {
            val cls = info.provider.className.substringAfterLast('.')
            check(info.widgetCategory and android.appwidget.AppWidgetProviderInfo.WIDGET_CATEGORY_HOME_SCREEN != 0) { "$cls home_screen degil" }
            check(info.resizeMode and android.appwidget.AppWidgetProviderInfo.RESIZE_HORIZONTAL != 0) { "$cls yatay resize yok" }
            check(info.resizeMode and android.appwidget.AppWidgetProviderInfo.RESIZE_VERTICAL != 0) { "$cls dikey resize yok" }
            check(info.targetCellWidth in 1..4 && info.targetCellHeight in 1..4) { "$cls hucre boyutu standart degil: ${info.targetCellWidth}x${info.targetCellHeight}" }
            check(kotlin.math.abs(info.minWidth - (70 * info.targetCellWidth - 30) * density) <= 1f) { "$cls minWidth hucreyle uyumsuz: " + info.minWidth }
            check(kotlin.math.abs(info.minHeight - (70 * info.targetCellHeight - 30) * density) <= 1f) { "$cls minHeight hucreyle uyumsuz: " + info.minHeight }
            check(info.minResizeWidth <= (110 * density).toInt() + 1) { "$cls minResizeWidth yigin alanina sigmaz: " + info.minResizeWidth }
            check(info.minResizeHeight <= (40 * density).toInt() + 1) { "$cls minResizeHeight yigin alanina sigmaz: " + info.minResizeHeight }
            check(info.previewLayout != 0) { "$cls previewLayout yok" }
            check(info.descriptionRes != 0) { "$cls description yok" }
            if (info.configure != null) {
                check(info.widgetFeatures and android.appwidget.AppWidgetProviderInfo.WIDGET_FEATURE_CONFIGURATION_OPTIONAL != 0) { "$cls configure zorunlu, yigina ayarsiz eklenemez" }
            }
        }
    }

    // 2.61: Puan durumu, Programlar ve Sezonun enleri bağımsız sağlayıcı olarak seçim ekranında;
    // puan durumu bütün takımları kaydırılabilir listede gösterir.
    private fun verifyStandaloneWidgets() {
        val manager = AppWidgetManager.getInstance(targetContext)
        val providers = manager.installedProviders.filter { it.provider.packageName == targetContext.packageName }
        val byClass = providers.associateBy { it.provider.className.substringAfterLast('.') }
        for ((cls, label) in listOf("TableWidget" to "Puan durumu", "BugunWidget" to "Programlar", "LeadersWidget" to "Sezonun enleri", "HizliWidget" to "BÖRÜ", "DefterdarWidget" to "Defterdar", "GarajSaglikWidget" to "Garaj", "SaatlerWidget" to "Çift saat", "MacGunuWidget" to "Maç günü", "FaturaWidget" to "Fatura", "LigWidget" to "Lig merkezi", "FixtureWidget" to "Fikstür", "ElcilikProgramWidget" to "Elçilik", "SonTarihlerWidget" to "Son tarihler")) {
            val info = byClass[cls] ?: error("bağımsız sağlayıcı yok: $cls")
            check(info.loadLabel(targetContext.packageManager).contains(label)) { "$cls etiketi: " + info.loadLabel(targetContext.packageManager) }
            check(info.minWidth > 0 && info.minHeight > 0) { "$cls boyutu yok" }
        }
        val rows = org.json.JSONArray()
        for (i in 1..18) rows.put(JSONObject().put("pos", i)
            .put("team", when (i) { 3 -> "Beşiktaş"; 18 -> "Çok Uzun İsimli Anadolu Spor Kulübü"; else -> "Takım $i" })
            .put("p", 10).put("w", 5).put("d", 2).put("l", 3).put("f", 20).put("a", 10).put("pts", 40 - i))
        val tableJson = JSONObject().put("futbol", JSONObject().put("season", "2026-27")
            .put("tables", org.json.JSONArray().put(JSONObject().put("name", "Süper Lig").put("rows", rows))))
        val table = TableWidget()
        check(table.scrollRows)
        val built = table.build(targetContext, 0, tableJson)
        // 2.62: başlık satırı + 18 takım; istatistikler takım satırında sütunlar hâlinde.
        check(built.third.size == 19) { "puan durumu bütün takımları göstermiyor: " + built.third.size }
        check(built.third.first().header && built.third.first().cells == listOf("O", "G", "B", "M", "Av", "P"))
        check(built.third[1].title == "Takım 1" && built.third.last().title.startsWith("Çok Uzun"))
        check(built.third[3].highlight && built.third[3].cells == listOf("10", "5", "2", "3", "+10", "37"))
        val puanSatir = mount(table.rowView(targetContext, built.third[3]), 285, 30)
        check(puanSatir.findViewById<TextView>(R.id.puan_team).text.toString() == "Beşiktaş")
        check(puanSatir.findViewById<TextView>(R.id.puan_p).text.toString() == "37")
        val leaders = mount(LeadersWidget().views(targetContext, 0, 285, 220), 285, 220, collection = true)
        check(leaders.findViewById<TextView>(R.id.head).text.isNotBlank()) { "sezonun enleri başlıksız" }
        val programlar = mount(BugunWidget().viewsForSize(targetContext, JSONObject(), false, 285, 300, 0), 285, 300)
        check(programlar.findViewById<View>(R.id.ay_etkinlikler) != null) { "programlar görünümü yok" }
    }

    private fun verifyFollowups() {
        val now = java.time.LocalDate.of(2026, 12, 14).atTime(10, 0).atZone(Program.zone)
        val data = JSONObject("""
            {"ayRandevu":[
              {"title":"Geçmiş","date":"2026-12-14","time":"09:00","kat":"atase"},
              {"title":"Tamamlandı","date":"2026-12-14","time":"11:00","kat":"atase","done":true},
              {"title":"İş görüşmesi","date":"2026-12-14","time":"10:15","kat":"atase","place":"Deneme yeri","route":"ajanda/takvim?gun=2026-12-14&randevu=4"},
              {"title":"Kişisel randevu","date":"2026-12-14","time":"10:10","kat":"sahsi"},
              {"title":"Ziyaret","date":"2026-12-15","time":"10:30","kat":"elcilik"}
            ],"tarihler":{"rows":[
              {"title":"Belge süresi","date":"2026-12-13","route":"kasa/belgeler?kayit=deneme"},
              {"title":"Araç bakımı","date":"2026-12-15","route":"arac/bakim"},
              {"title":"Çok sonra","date":"2027-03-01","route":"ajanda/uyarilar"}
            ]}}
        """)
        val job = ElcilikProgramWidget()
        val work = mount(job.schedule(targetContext, data, false, 184, now), 250, 184)
        val workRows = work.findViewById<LinearLayout>(R.id.takip_rows)
        check(workRows.childCount == 2)
        check(workRows.getChildAt(0).findViewById<TextView>(R.id.takip_row_title).text.toString() == "İş görüşmesi")
        check(workRows.getChildAt(0).findViewById<TextView>(R.id.takip_row_detail).text.toString() == "Deneme yeri")
        clickable(workRows.getChildAt(0), R.id.takip_card)
        screenshot(work, "elcilik-programi")
        val hidden = mount(job.schedule(targetContext, data, true, 100, now), 170, 100)
        check(hidden.findViewById<TextView>(R.id.takip_row_title).text.toString() == "İş randevusu")
        check(hidden.findViewById<TextView>(R.id.takip_row_detail).text.toString() == "Elçilik programı")
        val deadlines = SonTarihlerWidget()
        val due = mount(deadlines.dates(targetContext, data, false, 184, now.toLocalDate()), 250, 184)
        check(due.findViewById<LinearLayout>(R.id.takip_rows).childCount == 2)
        check(due.findViewById<TextView>(R.id.takip_row_date).text.toString().contains("1 gün geçti"))
        clickable(due, R.id.takip_header, R.id.takip_card)
        screenshot(due, "son-tarihler")
        val hiddenDue = mount(deadlines.dates(targetContext, data, true, 100, now.toLocalDate()), 170, 100)
        check(hiddenDue.findViewById<TextView>(R.id.takip_row_title).text.toString() == "Son tarih")
        val empty = mount(deadlines.dates(targetContext, JSONObject(), false, 100, now.toLocalDate()), 170, 100)
        clickable(empty, R.id.takip_empty)
    }

    private fun verifyGarageTripDistance() {
        val directory = java.nio.file.Files.createTempDirectory(targetContext.cacheDir.toPath(), "garage-drive").toFile()
        val context = object : android.content.ContextWrapper(targetContext) {
            override fun getFilesDir(): java.io.File = directory
        }
        try {
            val start = System.currentTimeMillis()
            val sample = listOf(doubleArrayOf(0.0, 0.0, 0.0, 0.0), doubleArrayOf(0.0, 0.01, 0.0, 10.0))
            val car = JSONObject().put("arac", JSONObject().put("capaKm", 1000).put("capaT", start - 1))
            val garage = GarajSaglikWidget()
            fun odometer() = mount(garage.viewsForSize(context, car, false, 250, 150, 0), 250, 150)
                .findViewById<TextView>(R.id.g_km).text.toString()
            check(odometer() == "1.000 km")
            val meters = TripStore.segmentMeters(sample[0], sample[1])
            check(TripStore.displayKm(meters) == 1.1)
            check(TripStore.save(context, start, start + 60000, sample, meters, 8.4))
            check(!TripStore.save(context, start, start + 60000, sample))
            val saved = TripStore.all(context)
            check(saved.length() == 1)
            check(saved.getJSONObject(0).getDouble("fuelL100") == 8.4)
            check(saved.getJSONObject(0).getDouble("km") == TripStore.displayKm(meters))
            check(odometer() == "1.001 km")
            car.getJSONObject("arac").put("capaKm", 1001).put("capaT", start + 60000)
            check(odometer() == "1.001 km")
        } finally {
            directory.deleteRecursively()
        }
    }


    private fun verifyWidgets() {
        verifyGarageTripDistance()
        verifyFixtureResults()
        verifyUnifiedWidgets()
        verifyBesiktasWrap()
        verifyBesiktasCards()
        verifyFollowups()
        val today = LocalDate.now(ZoneId.of("Asia/Seoul"))
        val day = today.toString()
        val previous = today.withDayOfMonth(1).minusMonths(1).toString()
        val following = today.withDayOfMonth(1).plusMonths(1).toString()
        val data = JSONObject("""
            {
              "gun":"$day", "onay":3,
              "arac":{"ad":"Deneme aracı","capaKm":1200,"yakit":"Son yakıt bugün"},
              "saglik":{"adim":4200,"date":"$day","uyku":"7 sa uyku"},
              "abonelik":{"title":"Deneme aboneliği","date":"$day","status":"upcoming"},
              "futbol":{"title":"Deneme takımı","date":"$day"},
              "basketbol":{"title":"Basketbol rakibi","date":"$day"},
              "ayRandevu":[
                {"date":"$day","kind":"embassy","title":"Deneme randevusu"},
                {"date":"$day","kind":"appointment","title":"Kişisel görüşme"},
                {"date":"$previous","kind":"appointment","title":"Önceki ay"},
                {"date":"$following","kind":"appointment","title":"Sonraki ay"}
              ],
              "aySpor":[
                {"date":"$day","kind":"football","title":"Futbol maçı"},
                {"date":"$day","kind":"basketball","title":"Basketbol maçı"}
              ]
            }
        """)
        val month = widget(BugunWidget(), data, 280, 440)
        check(month.findViewById<LinearLayout>(R.id.ay_gunler).childCount >= 5)
        val large = month.findViewById<LinearLayout>(R.id.ay_etkinlikler)
        // 2.14: proaktif kart yer kapladığı için 4x4'te en az 3 kayıt görünür.
        check(large.childCount >= 3)
        check(month.findViewById<LinearLayout>(R.id.ay_filters).childCount + month.findViewById<LinearLayout>(R.id.ay_filters2).childCount == Program.CHIPS.size)
        // 2.35: dar Program widget'ında kategori düğmeleri iki sıraya bölünür
        val darAy = mount(BugunWidget().monthViews(targetContext, data, false, 440, 0, MonthWidgetState(), 180), 180, 440)
        check(darAy.findViewById<LinearLayout>(R.id.ay_filters).childCount + darAy.findViewById<LinearLayout>(R.id.ay_filters2).childCount == Program.CHIPS.size)
        check(darAy.findViewById<View>(R.id.ay_filters2).visibility == View.VISIBLE)
        clickable(month, R.id.ay_onceki, R.id.ay_sonraki, R.id.chip, R.id.ay_baglam)
        check(month.findViewById<TextView>(R.id.ay_baglam_ust).text.startsWith("Bugün"))
        verifyMonthControls(data, YearMonth.from(today))
        verifyProactive()
        verifyBill()
        // 2.16: uzun başlık kesilmeden ikinci satıra geçer.
        val uzun = JSONObject().put("ayRandevu", org.json.JSONArray().put(JSONObject().put("date", day).put("kat", "birlikte")
            .put("title", "Büyükelçi ile Kore Ulusal Polis Teşkilatı yıl sonu resepsiyonu ve çalışma yemeği")))
        val wrapped = mount(BugunWidget().monthViews(targetContext, uzun, false, 440, 77, MonthWidgetState(), 280), 280, 440)
        // 2.32: başlık 3 satıra kadar iner
        check(wrapped.findViewById<TextView>(R.id.ay_ad).lineCount in 2..3) { "lineCount=" + wrapped.findViewById<TextView>(R.id.ay_ad).lineCount }
        check(large.getChildAt(0).findViewById<View>(R.id.ay_kayit).hasOnClickListeners())
        val smallMonth = widget(BugunWidget(), data, 220, 120)
        check(smallMonth.findViewById<LinearLayout>(R.id.ay_etkinlikler).childCount < large.childCount)
        val hidden = widget(BugunWidget(), data, 280, 440, true)
        check(hidden.findViewById<TextView>(R.id.ay_ad).text.toString() == "Randevu")

        val garage = widget(GarajSaglikWidget(), data, 240, 110)
        check(garage.findViewById<TextView>(R.id.g_km).text.endsWith(" km"))
        clickable(garage, R.id.g_arac, R.id.g_saglik, R.id.g_yenile)
        val hc = JSONObject("{\"gun\":[{\"tarih\":\"$day\",\"adim\":5123}],\"uyku\":[{\"bas\":0,\"bit\":27000000,\"evre\":{\"uyanik\":10}}]}")
        val health = WidgetYenileActivity.saglik(hc, today)
        check(health.optLong("adim") == 5123L && health.optString("uyku") == "7 sa 20 dk uyku") { health.toString() }
        val finance = widget(DefterdarWidget(), data, 240, 110)
        check(finance.findViewById<TextView>(R.id.d_count).text.toString() == "3")
        clickable(finance, R.id.d_onay, R.id.d_duzenli)
        val quick = widget(HizliWidget(), data, 240, 120)
        clickable(quick, R.id.h_s0, R.id.h_s1, R.id.h_s3, R.id.h_s4)
        clickable(widget(HizliWidget(), data, 120, 54), R.id.h_k0, R.id.h_k1)
        // 2.30: seçim çözümleme ve iki satıra dağılım
        check(HizliEylem.cozumle("").map { it.key } == listOf("kamera", "dosya", "yazi", "onay"))
        check(HizliEylem.cozumle("radar,yok,radar,garaj").map { it.key } == listOf("radar", "garaj"))
        check(HizliEylem.cozumle(HizliEylem.HEPSI.joinToString(",") { it.key }).size == 6)
        check(HizliEylem.dagilim(1) == (1 to 0) && HizliEylem.dagilim(4) == (2 to 2) && HizliEylem.dagilim(5) == (3 to 2) && HizliEylem.dagilim(6) == (3 to 3))
        val matches = widget(MacGunuWidget(), data, 240, 110)
        check(matches.findViewById<TextView>(R.id.m_f_ad).text.toString() == "Deneme takımı")
        check(matches.findViewById<android.widget.ImageView>(R.id.m_f_ikon).drawable != null)
        clickable(matches, R.id.m_f, R.id.m_b)
        clickable(widget(SaatlerWidget(), data, 180, 112), R.id.tw_root)
        // 2.35: 2×2 widget yığını için dar düzenler
        fun dar(p: TamgaHomeWidget, w: Int = 110, h: Int = 110) = mount(p.viewsForSize(targetContext, data, false, w, h, 0), w, h)
        val dQuick = dar(HizliWidget())
        clickable(dQuick, R.id.h_s0, R.id.h_s1, R.id.h_s3, R.id.h_s4)
        check(dQuick.findViewById<View>(R.id.h_s2).visibility == View.GONE && dQuick.findViewById<View>(R.id.h_s5).visibility == View.GONE)
        val dSaat = dar(SaatlerWidget())
        clickable(dSaat, R.id.tw_root)
        check(dSaat.findViewById<View>(R.id.s_seul) != null && dSaat.findViewById<View>(R.id.s_ankara) != null)
        val dFin = dar(DefterdarWidget())
        check(dFin.findViewById<TextView>(R.id.d_count).text.toString() == "3")
        check(dFin.findViewById<View>(R.id.d_duzenli).visibility == View.GONE)
        clickable(dFin, R.id.d_onay)
        val dGaraj = dar(GarajSaglikWidget())
        check(dGaraj.findViewById<View>(R.id.g_saglik).visibility == View.GONE)
        check(dGaraj.findViewById<TextView>(R.id.g_yakit).text.toString().contains("adım"))
        clickable(dGaraj, R.id.g_arac)
        // 2.69: yığın yok; her içerik tek widget (sağlayıcı listesi verifyProviderMetadata'da).
        // 2.37: çift saatte hava durumu
        check(Hava.simge(0, false) == "☀" && Hava.simge(0, true) == "☾" && Hava.simge(63, false) == "☔")
        val havaJson = JSONObject("""{"current":{"temperature_2m":3.4,"weather_code":0,"is_day":1},"daily":{"temperature_2m_min":[-1.2],"temperature_2m_max":[6.6]}}""")
        val cozulen = Hava.cozumle(havaJson)
        check(cozulen.optInt("d") == 3 && cozulen.optInt("min") == -1 && cozulen.optInt("max") == 7)
        Hava.kaydet(targetContext, JSONObject().put("t", System.currentTimeMillis()).put("seul", cozulen).put("ank", cozulen))
        check(Hava.ozet(targetContext, "seul") == "☀ 3°  ·  -1° / 7°") { Hava.ozet(targetContext, "seul") }
        check(Hava.ozet(targetContext, "seul", System.currentTimeMillis() + Hava.ESKI + 1) == "Hava güncel değil")
        val saatGenis = widget(SaatlerWidget(), data, 250, 120)
        check(saatGenis.findViewById<TextView>(R.id.s_ank_hava).text.toString().startsWith("☀ 3°"))
        val saatDar = dar(SaatlerWidget())
        check(saatDar.findViewById<TextView>(R.id.s_seul_hava).text.toString() == "☀ 3°")
        // Günlük pano: hava, günlük kur değişimi ve Kore saatine göre iki günlük program.
        val kur = Kur.cozumle(JSONObject("""{"rates":{"USD":1,"KRW":1400.0,"TRY":40.0}}""")) ?: error("kur çözülmedi")
        check(kur.first == 1400.0 && kur.second == 35.0 && kur.third == 40.0)
        Kur.kaydet(targetContext, kur)
        check(Kur.satirlar(targetContext).map { it.deger.substringBefore(" ") } == listOf("1.400", "35,00", "40,00")) { Kur.satirlar(targetContext).toString() }
        // 2.47: ertesi gün kur artınca yeşil ▲, düşünce kırmızı ▼
        Kur.kaydet(targetContext, Triple(1420.0, 34.0, 41.0), System.currentTimeMillis() + 86_400_000L)
        val yonlu = Kur.satirlar(targetContext, System.currentTimeMillis() + 86_400_000L)
        check(yonlu.map { it.yon } == listOf(1, -1, 1) && yonlu[0].deger.endsWith("▲") && yonlu[1].deger.endsWith("▼")) { yonlu.toString() }
        val bugun = java.time.LocalDate.now(Program.zone)
        val gunVeri = JSONObject().put("ayRandevu", org.json.JSONArray()
            .put(JSONObject().put("title", "Öğleden sonra toplantı").put("date", bugun.toString()).put("time", "14:00").put("end", "15:00").put("kat", "atase").put("place", "Deneme salonu"))
            .put(JSONObject().put("title", "Sabah ziyareti").put("date", bugun.toString()).put("time", "09:30").put("kat", "elcilik"))
            .put(JSONObject().put("title", "Yarın").put("date", bugun.plusDays(1).toString()).put("time", "10:00").put("kat", "sahsi"))
            .put(JSONObject().put("title", "İki gün sonra").put("date", bugun.plusDays(2).toString())))
        val gunlukBasliklar = GunlukWidget().bugunKayitlari(gunVeri, bugun, bugun.atTime(8, 0).atZone(Program.zone)).map { it.optString("title") }
        check(gunlukBasliklar == listOf("Sabah ziyareti", "Öğleden sonra toplantı", "Yarın")) { gunlukBasliklar.toString() }
        // 2.61: bitiş saati geçen bugünkü programlar listeden düşer, yarınki kalır.
        val bitenSonra = GunlukWidget().bugunKayitlari(gunVeri, bugun, bugun.atTime(16, 0).atZone(Program.zone)).map { it.optString("title") }
        check(bitenSonra == listOf("Yarın")) { bitenSonra.toString() }
        // Pano görünümü gerçek saate bağlı olmasın diye kayıtlar yarına taşınır.
        val panoVeri = JSONObject().put("ayRandevu", org.json.JSONArray()
            .put(JSONObject().put("title", "Öğleden sonra toplantı").put("date", bugun.plusDays(1).toString()).put("time", "14:00").put("end", "15:00").put("kat", "atase").put("place", "Deneme salonu"))
            .put(JSONObject().put("title", "Sabah ziyareti").put("date", bugun.plusDays(1).toString()).put("time", "09:30").put("kat", "elcilik"))
            .put(JSONObject().put("title", "Yarın").put("date", bugun.plusDays(1).toString()).put("time", "10:00").put("kat", "sahsi")))
        val daily = GunlukWidget()
        check(daily.saatBoyu(320) == 25f && daily.saatBoyu(180) < 25f)
        fun mountDaily(data: JSONObject, width: Int, height: Int, hidden: Boolean = false) =
            mount(daily.viewsForSize(targetContext, data, hidden, width, height, 0), width, height, collection = true)
        val pano = mountDaily(panoVeri, 320, 420)
        val liste = pano.findViewById<ListView>(R.id.g_liste)
        check(liste.adapter.count == 5) { "pano programı ve gün başlıkları eksik" }
        fun satir(parent: ListView, position: Int) = parent.adapter.getView(position, null, parent)
        check(pano.findViewById<TextView>(R.id.g_k1_v).text.toString().startsWith("1.4"))
        check(pano.findViewById<TextView>(R.id.g_seul_hava).text.toString() == "☀ 3°")
        check(pano.findViewById<TextView>(R.id.g_ank_minmax).text.toString() == "↓ -1°  ↑ 7°") { pano.findViewById<TextView>(R.id.g_ank_minmax).text.toString() }
        check(pano.findViewById<TextView>(R.id.g_k1_v).currentTextColor == targetContext.getColor(R.color.tw_artis))
        check(pano.findViewById<TextView>(R.id.g_k2_v).currentTextColor == targetContext.getColor(R.color.tw_azalis))
        check(pano.findViewById<TextView>(R.id.g_k1_delta).text.toString() == "+20,0 · +1,43%")
        check(pano.findViewById<TextView>(R.id.g_k2_delta).text.toString() == "−1,00 · −2,86%")
        fun checkRateCards(view: View) {
            val cards = listOf(R.id.g_k1_card, R.id.g_k2_card, R.id.g_k3_card).map { view.findViewById<View>(it) }
            check(cards.maxOf { it.width } - cards.minOf { it.width } <= 1)
            check(cards.map { it.height }.distinct().size == 1)
            for (id in listOf(R.id.g_k1_delta, R.id.g_k2_delta, R.id.g_k3_delta)) {
                val text = view.findViewById<TextView>(id)
                check(text.layout.lineCount == 1 && text.paint.measureText(text.text.toString()) <= text.width + 1) {
                    "Kur farkı karta sığmadı: ${text.text}"
                }
            }
        }
        checkRateCards(pano)
        // 2.47: dar panoda saat küçülür, hava alt satıra iner; yazı kesilmez
        val panoDar = mountDaily(panoVeri, 180, 420)
        check(panoDar.findViewById<View>(R.id.g_seul_hava).visibility == View.GONE)
        check(panoDar.findViewById<TextView>(R.id.g_seul_minmax).text.toString() == "☀ 3°\n↓-1° ↑7°")
        checkRateCards(panoDar)
        for (s in listOf(R.id.g_seul_saat, R.id.g_ank_saat, R.id.g_seul_minmax, R.id.g_ank_minmax)) {
            val t = panoDar.findViewById<TextView>(s)
            check(t.layout == null || (0 until t.layout.lineCount).none { t.layout.getEllipsisCount(it) > 0 }) { "dar panoda yazı kesildi: ${t.text}" }
            check(t.paint.measureText(t.text.toString().substringBefore("\n")) <= t.width + 1) { "dar panoda sığmadı: ${t.text}" }
        }
        // 2.61: biten kayıt widget'tan düşer
        val simdi = java.time.ZonedDateTime.now(Program.zone)
        check(Program.bitti(JSONObject().put("date", simdi.toLocalDate().minusDays(1).toString()), simdi))
        check(!Program.bitti(JSONObject().put("date", simdi.toLocalDate().plusDays(1).toString()).put("time", "00:10"), simdi))
        check(Program.bitti(JSONObject().put("date", "2027-03-10").put("time", "09:00").put("end", "10:00"), java.time.ZonedDateTime.of(2027, 3, 10, 10, 5, 0, 0, Program.zone)))
        check(!Program.bitti(JSONObject().put("date", "2027-03-10").put("time", "09:00"), java.time.ZonedDateTime.of(2027, 3, 10, 9, 30, 0, 0, Program.zone)))
        check(Program.bitti(JSONObject().put("date", "2027-03-10").put("done", true), java.time.ZonedDateTime.of(2027, 3, 10, 8, 0, 0, 0, Program.zone)))
        val bittiVeri = JSONObject().put("ayRandevu", org.json.JSONArray().put(JSONObject().put("title", "Dünkü ziyaret").put("date", simdi.toLocalDate().toString()).put("done", true).put("kat", "elcilik")))
        val bittiListe = mountDaily(bittiVeri, 320, 420).findViewById<ListView>(R.id.g_liste)
        check(bittiListe.adapter.count == 2) { "biten kayıt pano listesinde kaldı: " + bittiListe.adapter.count }
        check(satir(liste, 0).findViewById<TextView>(R.id.g_gun_baslik).text.startsWith("Bugün"))
        check(satir(liste, 1).findViewById<TextView>(R.id.g_gun_baslik).text.startsWith("Yarın"))
        check(satir(liste, 2).findViewById<TextView>(R.id.ay_zaman).text.toString() == "09:30")
        check(satir(liste, 3).findViewById<TextView>(R.id.ay_zaman).text.toString() == "10:00")
        check(satir(liste, 4).findViewById<TextView>(R.id.ay_zaman).text.toString() == "14:00–15:00")
        val densePano = mountDaily(panoVeri, 320, 225)
        val shortList = densePano.findViewById<ListView>(R.id.g_liste)
        check(shortList.adapter.count == liste.adapter.count)
        check(shortList.canScrollVertically(1)) { "Kısa Bugün widget’ında kalan program kaydırılamıyor" }
        check(liste.childCount > shortList.childCount) { "Widget uzadığında daha fazla program görünmeli" }
        clickable(pano, R.id.tw_root, R.id.g_bugun)
        val panoGizli = mountDaily(panoVeri, 320, 420, hidden = true)
        check(satir(panoGizli.findViewById(R.id.g_liste), 2).findViewById<TextView>(R.id.ay_ad).text.toString() == "Randevu")
        screenshot(pano, "bugun-program")
        screenshot(panoDar, "bugun-program-dar")
        // geniş widget dar düzene geçmez
        check(mount(DefterdarWidget().viewsForSize(targetContext, data, false, 250, 110, 0), 250, 110).findViewById<View>(R.id.d_duzenli).visibility == View.VISIBLE)

        // Large 4x4-sized variants must inflate and keep independent tap targets.
        val largeGarage = widget(GarajSaglikWidget(), data, 280, 245)
        check(largeGarage.findViewById<View>(R.id.tw_hero).height > 0)
        check(largeGarage.findViewById<TextView>(R.id.g_km).text.endsWith(" km"))
        check(largeGarage.findViewById<TextView>(R.id.g_hero_name).text.toString() == "Deneme aracı")
        check(largeGarage.findViewById<android.widget.ImageView>(R.id.g_hero_art).drawable != null)
        clickable(largeGarage, R.id.tw_hero, R.id.g_arac, R.id.g_saglik)

        val largeFinance = widget(DefterdarWidget(), data, 280, 245)
        check(largeFinance.findViewById<View>(R.id.tw_hero).height > 0)
        check(largeFinance.findViewById<TextView>(R.id.d_count).text.toString() == "3")
        clickable(largeFinance, R.id.tw_hero, R.id.d_onay, R.id.d_duzenli)

        val largeMatch = widget(MacGunuWidget(), data, 280, 245)
        check(largeMatch.findViewById<View>(R.id.tw_hero).height > 0)
        check(largeMatch.findViewById<TextView>(R.id.m_f_ad).text.toString() == "Deneme takımı")
        clickable(largeMatch, R.id.tw_hero, R.id.m_f, R.id.m_b)

        // Validate 2x2 / 4x2 / 4x4 heights across narrow and wide launchers.
        for (height in listOf(100, 110, 125, 188, 190, 245, 320)) {
            for (width in listOf(165, 240, 320)) {
                val car = widget(GarajSaglikWidget(), data, width, height)
                val money = widget(DefterdarWidget(), data, width, height)
                val sport = widget(MacGunuWidget(), data, width, height)
                val largeMode = height >= 190
                check((car.findViewById<View>(R.id.tw_hero) != null) == largeMode)
                check((money.findViewById<View>(R.id.tw_hero) != null) == largeMode)
                check((sport.findViewById<View>(R.id.tw_hero) != null) == largeMode)
                clickable(car, R.id.g_arac, R.id.g_saglik, R.id.g_yenile)
                clickable(money, R.id.d_onay, R.id.d_duzenli)
                clickable(sport, R.id.m_f, R.id.m_b)
                if (largeMode) {
                    clickable(car, R.id.tw_hero)
                    clickable(money, R.id.tw_hero)
                    clickable(sport, R.id.tw_hero)
                }
            }
        }
        // Privacy mode must not reveal odometer or next-payment names.
        val privateGarage = widget(GarajSaglikWidget(), data, 280, 245, true)
        check(privateGarage.findViewById<TextView>(R.id.g_km).text.toString() == "Garajı aç")
        check(privateGarage.findViewById<TextView>(R.id.g_hero_name).text.toString() == "GARAJ")
        val privateFinance = widget(DefterdarWidget(), data, 280, 245, true)
        check(privateFinance.findViewById<TextView>(R.id.d_next).text.toString() == "Düzenli ödemeler")

        // Compact widgets must not unexpectedly inflate the large-only hero.
        check(garage.findViewById<View>(R.id.tw_hero) == null)
        check(finance.findViewById<View>(R.id.tw_hero) == null)
        check(matches.findViewById<View>(R.id.tw_hero) == null)
    }

    private fun verifyMonthControls(data: JSONObject, current: YearMonth) {
        val provider = BugunWidget()
        val initial = MonthWidgetState()
        val prev = initial.after("prev", current)
        val next = initial.after("next", current)
        check(prev.month == current.minusMonths(1))
        check(next.month == current.plusMonths(1))
        check(prev.after("next", current) == initial)
        val onlySports = MonthWidgetState(filters = Program.SPOR)
        val onlyEmbassy = MonthWidgetState(filters = Program.GOREV)
        val onlyPersonal = MonthWidgetState(filters = Program.AILE)
        check(!initial.after("k:spor", current).showsChip("spor"))
        check(initial.after("k:spor", current).after("k:spor", current) == initial)
        check(MonthWidgetState(filters = 0).after("all", current) == initial)
        val states = listOf(prev to "Önceki ay", next to "Sonraki ay", onlyEmbassy to "Deneme randevusu", onlyPersonal to "Kişisel görüşme")
        for ((state, expected) in states) {
            val view = mount(provider.monthViews(targetContext, data, false, 440, 74, state), 280, 440)
            check(view.findViewById<TextView>(R.id.ay_ad).text.toString() == expected)
            check(view.findViewById<LinearLayout>(R.id.ay_etkinlikler).childCount == 1)
        }
        val sports = mount(provider.monthViews(targetContext, data, false, 440, 74, onlySports), 280, 440)
        check(sports.findViewById<LinearLayout>(R.id.ay_etkinlikler).childCount == 2)
        val none = mount(provider.monthViews(targetContext, data, false, 440, 74, onlySports.after("k:spor", current)), 280, 440)
        check(none.findViewById<TextView>(R.id.ay_ozet).text.toString().startsWith("Tüm filtreler kapalı"))

        TamgaWidgetData.saveMonthState(targetContext, 74, prev)
        TamgaWidgetData.saveMonthState(targetContext, 75, onlySports)
        check(TamgaWidgetData.monthState(targetContext, 74) == prev)
        check(TamgaWidgetData.monthState(targetContext, 75) == onlySports)
        TamgaWidgetData.deleteMonthStates(targetContext, intArrayOf(74, 75))
        check(TamgaWidgetData.monthState(targetContext, 74) == initial)
        // 2.13'ten kalan üç düğmeli seçim yeni düğmelere çevrilir.
        targetContext.getSharedPreferences("tamga_widget", 0).edit().putInt("filters:76", 4).commit()
        check(TamgaWidgetData.monthState(targetContext, 76).filters == Program.SPOR)
        TamgaWidgetData.deleteMonthStates(targetContext, intArrayOf(76))
        check(Program.fromLegacy(7) == Program.ALL)
    }

    private fun verifyBill() {
        // 2.19: docs/duzenli-liste.test.mjs ile aynı örnek, aynı sonuç
        val item = JSONObject("{\"gecmis\":[{\"ay\":\"2026-09\",\"tutar\":100000},{\"ay\":\"2026-10\",\"tutar\":80000}]," +
            "\"icerik\":[{\"ad\":\"A\",\"tutar\":30000,\"ay\":\"2026-11\"}],\"taksit\":{\"aylik\":20000,\"bitis\":\"2027-06\"}}")
        val f = FaturaWidget.hesapla(item, LocalDate.of(2026, 12, 13))!!
        check(f.son == 80000L && f.ort == 90000L && f.tarife == 60000L && f.tahmin == 110000L && f.kalan == 7) { f.toString() }
        val data = JSONObject().put("duzenli", org.json.JSONArray().put(item.put("id", "tel").put("ad", "Telefon").put("tarife", "T").put("kaynak", "Kart").put("gun", 12)))
        val bill = mount(FaturaWidget().viewsForId(targetContext, data, false, 120, 91), 300, 130)
        check(bill.findViewById<TextView>(R.id.f_tutar).text.toString().startsWith("80")) { bill.findViewById<TextView>(R.id.f_tutar).text.toString() }
        check(bill.findViewById<TextView>(R.id.f_taksit).text.toString().contains("7 ay kaldı"))
        // 2.20: 24 aylık taahhüt (tutarsız), dönem ve abonelik filtresi — duzenli-liste.test.mjs ile aynı örnek
        val tel = JSONObject("{\"gecmis\":[{\"ay\":\"2026-02\",\"tutar\":100000},{\"ay\":\"2026-11\",\"tutar\":140000},{\"ay\":\"2026-10\",\"tutar\":90000}]," +
            "\"icerik\":[{\"ad\":\"A\",\"tutar\":30000,\"ay\":\"2026-11\"}],\"taksit\":{\"baslangic\":\"2026-02\",\"bitis\":\"2028-01\"}}")
        val g = FaturaWidget.hesapla(tel, LocalDate.of(2026, 12, 13))!!
        check(g.toplamAy == 24 && g.kalan == 14 && g.gecen == 10 && g.taksit == 0L && g.ort == 110000L) { g.toString() }
        check(FaturaWidget.hesapla(tel, LocalDate.of(2026, 12, 13), 2)!!.ort == 115000L)
        check(FaturaWidget.hesapla(tel, LocalDate.of(2026, 12, 13), 0, true)!!.son == 110000L)
        val odeme = OdemeWidget()
        check(odeme.kaynakGrup("Woori hesabı · otomatik transfer") == "Woori" && odeme.kaynakGrup("SKT faturası · Google Play") == "SKT faturası" && odeme.kaynakGrup("") == "Diğer")
        // 2.31: satır sayısı yazı uzunluğu ve widget boyutuna göre
        val kisa = Row(title = "Beşiktaş", value = "34")
        val uzun = Row(title = "Green Park Apartmanı · yönetim gideri (관리비) Woori", sub = "Woori hesabı · otomatik transfer · 6 gün", value = "217.000 ₩", pos = "20")
        check(odeme.satirYuksekligi(uzun, 200) > odeme.satirYuksekligi(uzun, 600)) { "dar ekranda iki satır" }
        check(odeme.kacSatir(List(8) { kisa }, 300, 250, true) == 8) { "kısa satırlar 8'i de sığar" }
        check(odeme.kacSatir(List(8) { uzun }, 250, 250, true) in 2..4) { odeme.kacSatir(List(8) { uzun }, 250, 250, true).toString() }
        check(odeme.kacSatir(emptyList(), 250, 250, true) == 0 && odeme.kacSatir(List(3) { kisa }, 0, 0, false) == 3)
        check(odeme.alcak(140, true) && !odeme.alcak(200, true) && !odeme.alcak(140, false) && !odeme.alcak(0, true))
        check(odeme.kacSatir(List(8) { kisa }, 300, 140, true) >= 2) { "4×2'de en az iki satır" }
        // 2.28: üç ödeme sınıfı (docs/duzenli-liste.js sinifOf ile aynı)
        check(odeme.sinif(JSONObject().put("tur", "kart")) == "kart" && odeme.sinif(JSONObject().put("tur", "abonelik")) == "dijital" &&
            odeme.sinif(JSONObject().put("tur", "sigorta")) == "ev" && odeme.sinif(JSONObject().put("tur", "ev")) == "ev" &&
            odeme.sinif(JSONObject().put("tur", "ev").put("sinif", "dijital")) == "dijital")
        val ilk = JSONObject().put("gun", "son").put("ilk", "2027-01-06")
        check(odeme.gunu(ilk, java.time.YearMonth.of(2026, 12)) == null && odeme.gunu(JSONObject().put("gun", 31), java.time.YearMonth.of(2027, 2)) == LocalDate.of(2027, 2, 28))
    }

    private fun verifyProactive() {
        val zone = ZoneId.of("Asia/Seoul")
        val now = java.time.ZonedDateTime.of(2027, 3, 10, 12, 0, 0, 0, zone)
        val data = JSONObject().put("onay", 2).put("onayTur", JSONObject().put("Harcama", 2))
            .put("ayRandevu", org.json.JSONArray().put(JSONObject().put("date", "2027-03-10").put("time", "14:00")
                .put("title", "Resepsiyon").put("kat", "birlikte").put("kind", "embassy")))
        val card = Program.baglam(data, now, false)!!
        check(card.ust == "14:00 · Resepsiyon") { card.ust }
        // 2.47: widget'ta yola çıkış saati yazılmaz
        check(!card.alt.contains("çıkış") && card.alt.endsWith("kaldı")) { card.alt }
        check(card.icon == R.drawable.tw_kat_birlikte)
        val reminders = Program.hatirlatmalar(data, now, false)
        check(reminders.size == 1 && reminders[0].at == now.withHour(13).withMinute(30)) { reminders.toString() }
        val empty = JSONObject().put("onay", 2).put("onayTur", JSONObject().put("Harcama", 2))
        check(Program.baglam(empty, now, false)!!.alt == "2 harcama")
        check(Program.vergiSonGun(LocalDate.of(2027, 4, 1)) == LocalDate.of(2027, 4, 15))
        check(Program.vergiSonGun(LocalDate.of(2026, 12, 30)) == null)
        check(Program.vergiSonGun(LocalDate.of(2027, 3, 1)) == null)
    }

    /** Beşiktaş odak widget'larında dar boyda başlık, alt yazı ve filtreler çok satırlıdır (2.70 kart etiketleri). */
    /** 2.69: Merkez/yığın yok; her içerik tek bağımsız sağlayıcı. */
    private fun verifyUnifiedWidgets() {
        val names= listOf("GunlukWidget","BugunWidget","HizliWidget","DefterdarWidget",
            "OdemeWidget","FaturaWidget","GarajSaglikWidget","SaglikWidget","SaatlerWidget",
            "ElcilikProgramWidget","SonTarihlerWidget","MacGunuWidget","FixtureWidget",
            "TableWidget","LeadersWidget","LigWidget","BesiktasTakimWidget","BesiktasOyuncuWidget")
        check(names.size == 18)
        for(name in names) {
            check(Class.forName("com.bjk.takip."+name)!=null)
        }
        val data=JSONObject().put("saglik",JSONObject().put("date",
            LocalDate.now(ZoneId.of("Asia/Seoul")).toString()).put("adim",8000).put("uyku","7 sa"))
            .put("ilacAdet",2)
        val health=mount(SaglikOdakWidget().buildViews(targetContext,data,false,175),180,175)
        check(health.findViewById<TextView>(R.id.sg_steps).text.toString().contains("8.000"))
        check(health.findViewById<TextView>(R.id.sg_meds).text.toString()=="2 kayıt")
        check(health.findViewById<TextView>(R.id.sg_sleep).text.toString()=="7 sa")
        val stale=JSONObject().put("saglik",JSONObject().put("date","2026-12-01").put("adim",9000))
        val staleView=mount(SaglikWidget().buildViews(targetContext,stale,false,175),285,175)
        check(staleView.findViewById<TextView>(R.id.sg_date).text.toString().contains("Veri eski"))
        check(staleView.findViewById<TextView>(R.id.sg_steps).text.toString()=="— adım")
        val emptyView=mount(SaglikWidget().buildViews(targetContext,JSONObject(),false,175),285,175)
        check(emptyView.findViewById<TextView>(R.id.sg_date).text.toString().contains("Veri yok"))
    }


    private fun verifyBesiktasWrap() {
        val title = "Uluslararası Turnuva ve Uzun Oyuncu Adı"
        val views = RemoteViews(targetContext.packageName, R.layout.widget_bjk_odak)
        views.setTextViewText(R.id.bjk_selection, title)
        val text = mount(views, 180, 175).findViewById<TextView>(R.id.bjk_selection)
        check(text.maxLines >= 2 && text.text.toString() == title)
    }

    private fun verifyBesiktasCards() {
        val team = BesiktasTakimWidget()
        val player = BesiktasOyuncuWidget()
        val data = JSONObject("""
            {"maclar":[{"d":"2026-12-14","r":"Deneme takımı","sc":"3-0","o":"Süper Lig",
                         "s":{"g":3,"y":0,"pos":64,"xg":2.35,"xga":0.76,"su":15,"si":6,"net":4},
                         "vs":{"g":0,"y":3,"pos":36,"xg":0.76,"xga":2.35,"su":22,"si":6,"net":1}},
                       {"d":"2026-12-07","r":"Önceki rakip","sc":"1-1","o":"Avrupa Ligi",
                         "s":{"g":1,"y":1,"pos":52,"su":5,"si":1}}],
             "oyuncular":[
               {"n":"Deneme Kalecisi","pos":"GK","ms":[{"i":0,"s":{"dk":90,"ilk11":1,"clean":1,"concede":0,"save":6,"pi":40,"pas":50}}]},
               {"n":"Yedek Forvet","pos":"ST","ms":[{"i":0,"s":{"dk":12,"ilk11":0,"g":1}}]},
               {"n":"Deneme Bek Oyuncusu","pos":"RB","no":41,"ms":[{"i":0,"s":{"dk":90,"ilk11":1,"g":0,"clean":4,"crossOk":3,"cross":4,"duelWin":6,"duel":10}},
                                                        {"i":1,"s":{"dk":60,"ilk11":0,"g":1,"crossOk":0,"cross":2}}]},
               {"n":"Avrupa Beki","pos":"LB","ms":[{"i":0,"s":{"dk":20,"ilk11":0}},{"i":1,"s":{"dk":90,"ilk11":1,"g":0}}]}
             ]}
        """)
        fun view(provider: BesiktasOdakWidget, id: Int, h: Int, d: JSONObject = data, w: Int = 250) =
            mount(provider.views(targetContext, id, w, h, d), w, h, collection = true)
        fun rendered(root: View): List<View> {
            val list = root.findViewById<ListView>(R.id.bjk_stats)
            return (0 until list.adapter.count).map { list.adapter.getView(it, null, list) }
        }
        fun seasonValues(root: View): Map<String, String> {
            val cells = listOf(
                R.id.bjk_stat_label to R.id.bjk_stat_number,
                R.id.bjk_c1l to R.id.bjk_c1v,
                R.id.bjk_c2l to R.id.bjk_c2v,
                R.id.bjk_c3l to R.id.bjk_c3v
            )
            return rendered(root).flatMap { row ->
                cells.mapNotNull { (labelId, valueId) ->
                    val label = row.findViewById<TextView>(labelId)?.text?.toString().orEmpty()
                    val value = row.findViewById<TextView>(valueId)?.text?.toString().orEmpty()
                    if (label.isBlank()) null else label to value
                }
            }.toMap()
        }

        val teamSeason = view(team, 901, 260)
        val totals = seasonValues(teamSeason)
        check(totals["Maç sayısı"] == "2")
        check(totals["Galibiyet"] == "1")
        check(totals["Topa sahip olma"] == "58%")
        check(totals["Şut isabeti"] == "35%")
        check(totals["90 dk başı şut"] == "10")
        val compact = view(team, 901, 200)
        check(compact.findViewById<ListView>(R.id.bjk_stats).canScrollVertically(1))
        check(seasonValues(compact) == totals)
        clickable(teamSeason, R.id.bjk_sport, R.id.bjk_scope, R.id.bjk_mode)
        screenshot(teamSeason, "besiktas-takim-sezon")

        WidgetPrefs.put(targetContext, 902, mapOf("bjkodak.takim.mode" to "mac"))
        val teamMatch = view(team, 902, 290)
        check(teamMatch.findViewById<TextView>(R.id.bjk_selection).text.toString().endsWith(" vs"))
        check(!teamMatch.findViewById<TextView>(R.id.bjk_selection).text.contains("Deneme"))
        check(teamMatch.findViewById<TextView>(R.id.bjk_ozet).text.toString() == "3–0")
        check(seasonValues(teamMatch)["Topa sahip olma"] == "64%")
        clickable(teamMatch, R.id.bjk_prev, R.id.bjk_next)
        screenshot(teamMatch, "besiktas-takim-mac")

        val keeper = view(player, 903, 210, w = 180)
        val keeperValues = seasonValues(keeper)
        check(keeperValues["Gol yemediği maç"] == "1")
                check("Penaltı kurtarışı" !in keeperValues)
        check("Orta isabeti" !in keeperValues)
        clickable(keeper, R.id.bjk_prev, R.id.bjk_next, R.id.bjk_position)
        check(keeper.findViewById<TextView>(R.id.bjk_position).text.toString() == "All")
        screenshot(keeper, "besiktas-oyuncu-dar")

        WidgetPrefs.put(targetContext, 904, mapOf("bjkodak.oyuncu.position" to "RB"))
        val back = view(player, 904, 275)
        val backValues = seasonValues(back)
        check(back.findViewById<TextView>(R.id.bjk_selection).text.toString() == "Deneme Bek Oyuncusu · 41")
        check(back.findViewById<TextView>(R.id.bjk_header).text.toString() == "● RB")
        check(back.findViewById<TextView>(R.id.bjk_pos9).text.toString() == "ST")
        // 2.75: gezinme okları üstte, büyük fotoğraf altında.
        check(back.findViewById<View>(R.id.bjk_prev).top < back.findViewById<View>(R.id.bjk_logo).top)
        check(back.findViewById<View>(R.id.bjk_logo).height >= 80)
        check(back.findViewById<TextView>(R.id.bjk_pos3).text.toString() == "LB")
        check(backValues["Dakika"] == "150")
        check(backValues["Gol"] == "1")
        check(backValues["Orta isabeti"] == "50%")
        check(backValues.keys.none { it.startsWith("Gol yemeden") || it.startsWith("Kurtarış") || it.startsWith("Performans") })
        screenshot(back, "besiktas-oyuncu-tam-liste")

        WidgetPrefs.put(targetContext, 905, mapOf("bjkodak.oyuncu.player" to "1", "bjkodak.oyuncu.mode" to "mac"))
        val backMatch = view(player, 905, 260)
        val backMatchValues = seasonValues(backMatch)
        check(backMatchValues["Gol"] == "0" && backMatchValues["Dakika"] == "90")
        check(backMatch.findViewById<View>(R.id.bjk_compare).visibility == View.GONE)
        screenshot(backMatch, "besiktas-oyuncu-mac")

        val basketball = JSONObject("""{"maclar":[{"d":"2026-12-14","r":"A","sc":"90-80","o":"BSL",
            "s":{"g":90,"y":80,"oreb":10,"dreb":25,"two":20,"twoTry":40}}],"oyuncular":[]}""")
        WidgetPrefs.put(targetContext, 906, mapOf("bjkodak.takim.sport" to "b"))
        val basketballTeam = view(team, 906, 275, basketball)
        val basket = seasonValues(basketballTeam)
        check(basket["MB hücum ribaundu"] == "10" && basket["2 sayı isabet yüzdesi"] == "50%")
        check("Faul" !in basket)
        screenshot(basketballTeam, "besiktas-takim-tam-liste")
        val basketPlayerData = JSONObject("""{"maclar":[{"d":"2026-12-14","r":"A","sc":"90-80","o":"EuroLeague","s":{"g":90,"y":80}}],
            "oyuncular":[{"n":"Deneme Pivot","pos":"Center (5)","no":41,"ms":[{"i":0,"s":{"dk":20,"ilk5":1,"g":8,"reb":5}}]},
            {"n":"Yedek Gard","pos":"Point Guard (1)","ms":[{"i":0,"s":{"dk":5,"ilk5":0,"g":2}}]}]}""")
        WidgetPrefs.put(targetContext, 907, mapOf("bjkodak.oyuncu.sport" to "b"))
        val basketPlayer = view(player, 907, 275, basketPlayerData)
        check(basketPlayer.findViewById<TextView>(R.id.bjk_selection).text.toString() == "Deneme Pivot · 41")
        check(basketPlayer.findViewById<TextView>(R.id.bjk_header).text.toString() == "● C")
        check(basketPlayer.findViewById<TextView>(R.id.bjk_pos5).text.toString() == "C")
        screenshot(basketPlayer, "besiktas-oyuncu-basketbol")

        // 2.73: hiç ilk 11 çıkmamış oyuncu geçişte görünmez; turnuva ölçütü kapsam içindedir.
        WidgetPrefs.put(targetContext, 908, mapOf("bjkodak.oyuncu.player" to "1"))
        val second = view(player, 908, 275)
        check(second.findViewById<TextView>(R.id.bjk_selection).text.toString() == "Deneme Bek Oyuncusu · 41") {
            "Yedek Forvet (ilk 11 yok) atlanmalıydı: " + second.findViewById<TextView>(R.id.bjk_selection).text
        }
        WidgetPrefs.put(targetContext, 909, mapOf("bjkodak.oyuncu.scope" to "lig", "bjkodak.oyuncu.position" to "RB", "bjkodak.oyuncu.player" to "1"))
        val ligBek = view(player, 909, 275)
        check(ligBek.findViewById<TextView>(R.id.bjk_selection).text.toString() == "Deneme Bek Oyuncusu · 41") {
            "Süper Lig'de ilk 11 çıkmamış Avrupa Beki görünmemeliydi: " + ligBek.findViewById<TextView>(R.id.bjk_selection).text
        }
        WidgetPrefs.put(targetContext, 910, mapOf("bjkodak.oyuncu.scope" to "kupa"))
        val kupa = view(player, 910, 275)
        check(kupa.findViewById<TextView>(R.id.bjk_empty).visibility == View.VISIBLE)
        screenshot(second, "besiktas-oyuncu-ilk11-filtresi")
        // 2.75: AMD'de ilk 11 çıkan oyuncu olmasa da filtre All'a düşmez, seçili kalır.
        WidgetPrefs.put(targetContext, 911, mapOf("bjkodak.oyuncu.position" to "AMD"))
        val amd = view(player, 911, 275)
        check(amd.findViewById<TextView>(R.id.bjk_pos6).text.toString() == "AMD")
        check(amd.findViewById<TextView>(R.id.bjk_selection).text.toString() == "AMD oyuncusu yok") {
            "AMD seçili kalmalıydı: " + amd.findViewById<TextView>(R.id.bjk_selection).text
        }
        check(amd.findViewById<TextView>(R.id.bjk_empty).visibility == View.VISIBLE)
        check(amd.findViewById<TextView>(R.id.bjk_empty).text.contains("AMD"))
        screenshot(amd, "besiktas-oyuncu-amd-bos")
        // 2.75: basketbol maç kipinde de başlık tarih + vs sade düzeninde.
        WidgetPrefs.put(targetContext, 912, mapOf("bjkodak.takim.sport" to "b", "bjkodak.takim.mode" to "mac"))
        val basketMatch = view(team, 912, 275, basketball)
        check(basketMatch.findViewById<TextView>(R.id.bjk_selection).text.toString().endsWith(" vs"))
        check(basketMatch.findViewById<TextView>(R.id.bjk_ozet).text.toString() == "90–80")
        // 2.75: mevki bazlı özel sıralama widget'ta da uygulanır.
        WidgetPrefs.put(targetContext, 913, mapOf("bjkodak.oyuncu.position" to "RB"))
        val siraliData = JSONObject(data.toString()).put("sira",
            JSONObject().put("RB", org.json.JSONArray(listOf("Gol", "Maç sayısı"))))
        val sirali = view(player, 913, 275, siraliData)
        val etiketler = rendered(sirali).flatMap { row ->
            listOf(R.id.bjk_stat_label, R.id.bjk_c1l, R.id.bjk_c2l, R.id.bjk_c3l)
                .mapNotNull { row.findViewById<TextView>(it)?.text?.toString()?.takeIf { t -> t.isNotBlank() } }
        }
        check(etiketler.take(2) == listOf("Gol", "Maç sayısı")) { "Özel sıra uygulanmalıydı: $etiketler" }
        screenshot(sirali, "besiktas-oyuncu-ozel-sira")
    }
    private fun verifyBesiktasClicks() {
        val context = targetContext
        val manager = AppWidgetManager.getInstance(context)
        val host = AppWidgetHost(context, 25455)
        val player = BesiktasOyuncuWidget()
        val snapshot = JSONObject("""
            {"bjk":{"f":{"maclar":[{"d":"2026-12-15","r":"Deneme","o":"Süper Lig","sc":"1-0","s":{"g":1,"y":0}}],
            "oyuncular":[{"n":"A Kaleci","pos":"GK","ms":[{"i":0,"s":{"dk":90,"ilk11":1}}]},
                         {"n":"B Bek","pos":"RB","ms":[{"i":0,"s":{"dk":90,"ilk11":1}}]},
                         {"n":"C Bek","pos":"LB","ms":[{"i":0,"s":{"dk":89,"ilk11":1}}]},
                         {"n":"D Bek","pos":"RB","ms":[{"i":0,"s":{"dk":88,"ilk11":1}}]}]},
            "b":{"maclar":[],"oyuncular":[]}}}
        """)
        val standalone = host.allocateAppWidgetId()
        val center = host.allocateAppWidgetId()
        try {
            uiAutomation.adoptShellPermissionIdentity(android.Manifest.permission.BIND_APPWIDGET)
            try {
                check(manager.bindAppWidgetIdIfAllowed(standalone, ComponentName(context, BesiktasOyuncuWidget::class.java)))
                check(manager.bindAppWidgetIdIfAllowed(center, ComponentName(context, BesiktasOyuncuWidget::class.java)))
            } finally {
                uiAutomation.dropShellPermissionIdentity()
            }
            runOnMainSync { TamgaWidgetData.put(context, snapshot.toString()) }

            fun tap(id: Int, button: Int) {
                runOnMainSync {
                    val views = player.views(context, id, 250, 260)
                    val view = mount(views, 250, 260, collection = true)
                    check(view.findViewById<View>(R.id.bjk_root).hasOnClickListeners().not())
                    check(view.findViewById<View>(R.id.bjk_open).hasOnClickListeners())
                    check(view.findViewById<View>(button).performClick()) { "Widget düğmesine dokunulamadı: $button" }
                }
            }

            fun expect(id: Int, key: String, value: String) {
                repeat(60) {
                    if (WidgetPrefs.get(context, id, "bjkodak.oyuncu.$key", "") == value) return
                    Thread.sleep(50)
                }
                error("Widget dokunması işlenmedi: $key → $value")
            }

            for (id in listOf(standalone, center)) {
                tap(id, R.id.bjk_pos1)
                expect(id, "position", "GK")
                tap(id, R.id.bjk_pos4)
                expect(id, "position", "RB")
                tap(id, R.id.bjk_selection)
                expect(id, "player", "1")
                tap(id, R.id.bjk_prev)
                expect(id, "player", "0")
                tap(id, R.id.bjk_scope1)
                expect(id, "scope", "lig")
                tap(id, R.id.bjk_mode)
                expect(id, "mode", "mac")
                tap(id, R.id.bjk_sport2)
                expect(id, "sport", "b")
            }
        } finally {
            host.deleteAppWidgetId(standalone)
            host.deleteAppWidgetId(center)
        }
    }

    private fun verifyFixtureResults() {
        val scores = org.json.JSONArray()
        repeat(12) { index ->
            scores.put(JSONObject().put("date", "2026-11-" + (index + 1).toString().padStart(2, '0'))
                .put("rival", "Rakip ${index + 1}").put("score", "2-1").put("org", "Süper Lig"))
        }
        val upcoming = JSONObject().put("date", java.time.OffsetDateTime.now().plusDays(1).toString())
            .put("rival", "Sıradaki rakip").put("league", "Süper Lig").put("venue", "Deneme Stadyumu")
        val data = JSONObject().put("futbol", JSONObject().put("next", org.json.JSONArray().put(upcoming)).put("results", scores))
        val fixture = FixtureWidget()
        val rows = fixture.build(targetContext, 985, data).third
        check(fixture.scrollRows)
        check(rows.filter { it.header }.map { it.title } == listOf("Sıradaki maçlar", "Tamamlanan maçlar"))
        check(rows.count { it.value == "2-1" } == 12 && rows.last().title.startsWith("Rakip 1 "))
        check(rows[1].sub?.contains("Deneme Stadyumu") == true)
        val today = LocalDate.now(Program.zone).toString()
        val games = JSONObject()
            .put("futbol", JSONObject().put("title", "Futbol").put("date", today).put("venue", "Deneme Stadyumu"))
            .put("basketbol", JSONObject().put("title", "Basketbol").put("date", today).put("home", false))
        val view = widget(MacGunuWidget(), games, 290, 245)
        check(view.findViewById<TextView>(R.id.m_f_yer).text.toString() == "Deneme Stadyumu")
        check(view.findViewById<TextView>(R.id.m_b_yer).text.toString() == "Deplasman")
        screenshot(view, "siradaki-maclar-yer")
    }

    private fun verifyOdemeLists() {
        val context = targetContext
        val provider = OdemeWidget()
        val manager = AppWidgetManager.getInstance(context)
        val host = AppWidgetHost(context, 25456)
        val fixtures = org.json.JSONArray()
        for ((type, count) in listOf("ev" to 7, "kart" to 5)) {
            repeat(count) { index ->
                fixtures.put(JSONObject().put("ad", if (type == "ev" && index == 0)
                        "Elektrik faturası ve ortak gider katılım payı ödemesi" else if (type == "ev") "Fatura ${index + 1}" else "Kart ${index + 1}")
                    .put("sinif", type).put("gun", index + 1)
                    .put("kaynak", if (type == "ev" && index == 0) "Shinhan Card otomatik ödeme talimatı ile" else "Deneme")
                    .put("ort", 20000).put("tutar", "₩20.000").put("simge", type))
            }
        }
        val direct = host.allocateAppWidgetId()
        val center = host.allocateAppWidgetId()
        try {
            uiAutomation.adoptShellPermissionIdentity(android.Manifest.permission.BIND_APPWIDGET)
            try {
                check(manager.bindAppWidgetIdIfAllowed(direct, ComponentName(context, OdemeWidget::class.java)))
                check(manager.bindAppWidgetIdIfAllowed(center, ComponentName(context, OdemeWidget::class.java)))
            } finally {
                uiAutomation.dropShellPermissionIdentity()
            }
            runOnMainSync {
                TamgaWidgetData.put(context, JSONObject().put("duzenli", fixtures).toString())
                WidgetPrefs.put(context, center, mapOf("sayfa" to "1"))
                val tallHome = mount(provider.views(context, direct, 285, 520), 285, 520, collection = true)
                val homeList = tallHome.findViewById<ListView>(R.id.collection_rows)
                check(homeList.adapter.count == 7 && homeList.childCount == 7)
                val homeHeight = homeList.getChildAt(0).height
                check(homeHeight > 0 && (0 until 7).all { homeList.getChildAt(it).height == homeHeight })
                // 2.58: satır 48dp; iki satırlı başlık ve alt yazı kesilmeden sığar.
                val density = context.resources.displayMetrics.density
                check(kotlin.math.abs(homeHeight - 48 * density) <= density)
                val firstRow = homeList.getChildAt(0)
                val titleView = firstRow.findViewById<android.widget.TextView>(R.id.r0_title)
                val subView = firstRow.findViewById<android.widget.TextView>(R.id.r0_sub)
                check(titleView.lineCount == 2 && subView.lineCount == 2)
                check(titleView.bottom <= firstRow.height && subView.bottom <= firstRow.height)
                val short = mount(provider.views(context, direct, 285, 190), 285, 190, collection = true)
                val shortList = short.findViewById<ListView>(R.id.collection_rows)
                check(shortList.adapter.count == 7 && shortList.canScrollVertically(1))
                screenshot(tallHome, "duzenli-odemeler-ev")
                screenshot(short, "duzenli-odemeler-kisa")
            }

            for (id in listOf(direct, center)) {
                runOnMainSync {
                    val views = provider.views(context, id, 285, 520)
                    val mounted = mount(views, 285, 520, collection = true)
                    check(mounted.findViewById<View>(R.id.ctrl_spor).performClick())
                }
                val deadline = android.os.SystemClock.elapsedRealtime() + 3_000
                while (WidgetPrefs.get(context, id, "sinif", "") != "kart" && android.os.SystemClock.elapsedRealtime() < deadline) {
                    Thread.sleep(50)
                }
                check(WidgetPrefs.get(context, id, "sinif", "") == "kart")
            }

            runOnMainSync {
                val tallCard = mount(provider.views(context, direct, 285, 520), 285, 520, collection = true)
                val cardList = tallCard.findViewById<ListView>(R.id.collection_rows)
                check(cardList.adapter.count == 5 && cardList.childCount == 5)
                val rowHeight = cardList.getChildAt(0).height
                check(rowHeight > 0 && (0 until 5).all {
                    val child = cardList.getChildAt(it)
                    child.height == rowHeight && child.top == it * rowHeight
                })
                val house = mount(provider.views(context, 850, 285, 520), 285, 520, collection = true)
                    .findViewById<ListView>(R.id.collection_rows)
                check(rowHeight == house.getChildAt(0).height)
                check(cardList.height - cardList.getChildAt(4).bottom >= rowHeight * 2)
                screenshot(tallCard, "duzenli-odemeler-kart")
                WidgetPrefs.put(context, direct, mapOf("sinif" to "hepsi"))
                val all = mount(provider.views(context, direct, 285, 190), 285, 190, collection = true)
                    .findViewById<ListView>(R.id.collection_rows)
                check(all.adapter.count == 12 && all.canScrollVertically(1))
            }
        } finally {
            host.deleteAppWidgetId(direct)
            host.deleteAppWidgetId(center)
        }
    }

    private fun screenshot(view: View, name: String) {
        check(view.width > 0 && view.height > 0)
        val bitmap = android.graphics.Bitmap.createBitmap(view.width, view.height, android.graphics.Bitmap.Config.ARGB_8888)
        try {
            view.draw(android.graphics.Canvas(bitmap))
            targetContext.openFileOutput("$name.png", android.content.Context.MODE_PRIVATE).use {
                check(bitmap.compress(android.graphics.Bitmap.CompressFormat.PNG, 100, it))
            }
        } finally {
            bitmap.recycle()
        }
    }

    private fun widget(provider: TamgaHomeWidget, data: JSONObject, w: Int, h: Int, hidden: Boolean = false): View =
        mount(provider.buildViews(targetContext, data, hidden, h), w, h)

    private fun mount(views: RemoteViews, w: Int, h: Int, collection: Boolean = false): View {
        val frame = if (collection) AppWidgetHostView(targetContext) else FrameLayout(targetContext)
        val view = views.apply(targetContext, frame)
        frame.addView(view)
        val density = targetContext.resources.displayMetrics.density // alanlar px
        val width = (w * density).toInt()
        val height = (h * density).toInt()
        frame.measure(View.MeasureSpec.makeMeasureSpec(width, View.MeasureSpec.EXACTLY),
            View.MeasureSpec.makeMeasureSpec(height, View.MeasureSpec.EXACTLY))
        frame.layout(0, 0, width, height)
        return view
    }

    private fun clickable(root: View, vararg ids: Int) {
        for (id in ids) {
            val view = root.findViewById<View>(id)
            check(view.hasOnClickListeners() && view.width > 0 && view.height > 0) {
                "Widget action is unavailable: " + root.resources.getResourceEntryName(id)
            }
        }
    }
}
