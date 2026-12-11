package com.bjk.takip

import android.app.Activity
import android.app.Instrumentation
import android.os.Bundle
import android.view.View
import android.widget.FrameLayout
import android.widget.LinearLayout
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
            runOnMainSync { verifyWidgets() }
            finish(Activity.RESULT_OK, Bundle().apply { putString("stream", "\nWIDGET_SMOKE_OK · 6 providers\n") })
        } catch (error: Throwable) {
            finish(Activity.RESULT_CANCELED, Bundle().apply { putString("stream", "\n" + error.stackTraceToString()) })
        }
    }

    private fun verifyWidgets() {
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
        check(large.childCount == 4)
        clickable(month, R.id.ay_onceki, R.id.ay_sonraki, R.id.ay_kisisel, R.id.ay_buyukelcilik, R.id.ay_spor)
        verifyMonthControls(data, YearMonth.from(today))
        check(large.getChildAt(0).findViewById<View>(R.id.ay_kayit).hasOnClickListeners())
        val smallMonth = widget(BugunWidget(), data, 220, 120)
        check(smallMonth.findViewById<LinearLayout>(R.id.ay_etkinlikler).childCount < large.childCount)
        val hidden = widget(BugunWidget(), data, 280, 440, true)
        check(hidden.findViewById<TextView>(R.id.ay_ad).text.toString() == "Randevu")

        val garage = widget(GarajSaglikWidget(), data, 240, 110)
        check(garage.findViewById<TextView>(R.id.g_km).text.endsWith(" km"))
        clickable(garage, R.id.g_arac, R.id.g_saglik)
        val finance = widget(DefterdarWidget(), data, 240, 110)
        check(finance.findViewById<TextView>(R.id.d_count).text.toString() == "3")
        clickable(finance, R.id.d_onay, R.id.d_duzenli)
        val quick = widget(HizliWidget(), data, 240, 120)
        clickable(quick, R.id.h_fis, R.id.h_harcama, R.id.h_randevu, R.id.h_gorev)
        clickable(widget(HizliWidget(), data, 120, 54), R.id.h_fis, R.id.h_harcama)
        val matches = widget(MacGunuWidget(), data, 240, 110)
        check(matches.findViewById<TextView>(R.id.m_f_ad).text.toString() == "Deneme takımı")
        clickable(matches, R.id.m_f, R.id.m_b)
        clickable(widget(SaatlerWidget(), data, 180, 112), R.id.tw_root)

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
                clickable(car, R.id.g_arac, R.id.g_saglik)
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
        val onlySports = initial.after("personal", current).after("embassy", current)
        val onlyEmbassy = initial.after("personal", current).after("sports", current)
        val onlyPersonal = initial.after("embassy", current).after("sports", current)
        val states = listOf(prev to "Önceki ay", next to "Sonraki ay", onlyEmbassy to "Deneme randevusu", onlyPersonal to "Kişisel görüşme")
        for ((state, expected) in states) {
            val view = mount(provider.monthViews(targetContext, data, false, 440, 74, state), 280, 440)
            check(view.findViewById<TextView>(R.id.ay_ad).text.toString() == expected)
            check(view.findViewById<LinearLayout>(R.id.ay_etkinlikler).childCount == 1)
        }
        val sports = mount(provider.monthViews(targetContext, data, false, 440, 74, onlySports), 280, 440)
        check(sports.findViewById<LinearLayout>(R.id.ay_etkinlikler).childCount == 2)
        val none = mount(provider.monthViews(targetContext, data, false, 440, 74, onlySports.after("sports", current)), 280, 440)
        check(none.findViewById<TextView>(R.id.ay_ozet).text.toString() == "Tüm filtreler kapalı")

        TamgaWidgetData.saveMonthState(targetContext, 74, prev)
        TamgaWidgetData.saveMonthState(targetContext, 75, onlySports)
        check(TamgaWidgetData.monthState(targetContext, 74) == prev)
        check(TamgaWidgetData.monthState(targetContext, 75) == onlySports)
        TamgaWidgetData.deleteMonthStates(targetContext, intArrayOf(74, 75))
        check(TamgaWidgetData.monthState(targetContext, 74) == initial)
    }

    private fun widget(provider: TamgaHomeWidget, data: JSONObject, w: Int, h: Int, hidden: Boolean = false): View =
        mount(provider.buildViews(targetContext, data, hidden, h), w, h)

    private fun mount(views: RemoteViews, w: Int, h: Int): View {
        val frame = FrameLayout(targetContext)
        val view = views.apply(targetContext, frame)
        frame.addView(view)
        val density = targetContext.resources.displayMetrics.density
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
