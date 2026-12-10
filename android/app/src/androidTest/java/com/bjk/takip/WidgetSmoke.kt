package com.bjk.takip

import android.app.Activity
import android.app.Instrumentation
import android.os.Bundle
import android.view.View
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import org.json.JSONObject
import java.time.LocalDate
import java.time.ZoneId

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
        val day = LocalDate.now(ZoneId.of("Asia/Seoul")).toString()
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
                {"date":"$day","kind":"appointment","title":"Kişisel görüşme"}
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
    }

    private fun widget(provider: TamgaHomeWidget, data: JSONObject, w: Int, h: Int, hidden: Boolean = false): View {
        val frame = FrameLayout(targetContext)
        val view = provider.buildViews(targetContext, data, hidden, h).apply(targetContext, frame)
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
