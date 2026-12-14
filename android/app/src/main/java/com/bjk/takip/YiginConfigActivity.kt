package com.bjk.takip

import android.app.Activity
import android.appwidget.AppWidgetManager
import android.content.Intent
import android.graphics.Typeface
import android.os.Bundle
import android.widget.Button
import android.widget.CheckBox
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView

/**
 * 2.36 · TAMGA yığını ayar ekranı: yığında hangi widget'ların hangi sırayla duracağı.
 * Widget konurken ve basılı tutup "Ayarlar" ile açılır. İşaretleme sırası sayfa sırasıdır.
 */
class YiginConfigActivity : Activity() {
    private var widgetId = AppWidgetManager.INVALID_APPWIDGET_ID
    private val secim = mutableListOf<String>()
    private val kutular = mutableMapOf<String, CheckBox>()
    private lateinit var durum: TextView

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setResult(RESULT_CANCELED)
        widgetId = intent?.extras?.getInt(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID)
            ?: AppWidgetManager.INVALID_APPWIDGET_ID
        if (widgetId == AppWidgetManager.INVALID_APPWIDGET_ID) { finish(); return }
        title = "TAMGA yığını"
        val genislik = AppWidgetManager.getInstance(this).getAppWidgetOptions(widgetId)
            ?.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 0) ?: 0
        secim += Yigin.secili(this, widgetId, Yigin.dar(genislik).let { if (genislik == 0) true else it }).map { it.key }
        val dp = resources.displayMetrics.density
        val pad = (16 * dp).toInt()
        val body = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(pad, pad, pad, pad) }
        fun label(t: String, bold: Boolean = false) = TextView(this).apply {
            text = t; textSize = if (bold) 17f else 14f; if (bold) setTypeface(typeface, Typeface.BOLD)
            setPadding(0, (8 * dp).toInt(), 0, (6 * dp).toInt())
        }
        body.addView(label("TAMGA yığını", true))
        body.addView(label("Yığında duracak widget'ları seçin. İşaretleme sırası sayfa sırasıdır. Widget'ın altındaki ‹ › ile ya da ortadaki ada dokunarak sayfalar arasında geçilir. " +
            "2×2 için BÖRÜ, Defterdar, Garaj ve Çift saat; 4×2 için Program ve liste widget'ları en iyi sonucu verir."))
        durum = label("")
        body.addView(durum)
        for (s in Yigin.HEPSI) {
            val kutu = CheckBox(this)
            kutular[s.key] = kutu
            body.addView(kutu)
        }
        dinle()
        fun hazir(ad: String, liste: String) = Button(this).apply {
            text = ad
            setOnClickListener { secim.clear(); secim += liste.split(','); dinle(); yenile() }
        }
        body.addView(hazir("2×2 hazır seçim", Yigin.DAR))
        body.addView(hazir("4×2 hazır seçim", Yigin.GENIS))
        body.addView(Button(this).apply {
            text = "Kaydet"
            setOnClickListener {
                if (secim.isEmpty()) { durum.text = "En az bir widget seçin."; return@setOnClickListener }
                WidgetPrefs.put(this@YiginConfigActivity, widgetId, mapOf("sayfalar" to secim.joinToString(","), "sayfa" to "0"))
                Yigin.yenile(this@YiginConfigActivity, widgetId)
                setResult(RESULT_OK, Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId))
                finish()
            }
        })
        yenile()
        setContentView(ScrollView(this).apply { addView(body) })
    }

    private fun dinle() {
        for (s in Yigin.HEPSI) kutular[s.key]?.apply {
            setOnCheckedChangeListener(null)
            isChecked = s.key in secim
            setOnCheckedChangeListener { _, acik ->
                if (acik) { if (s.key !in secim) secim += s.key } else secim -= s.key
                yenile()
            }
        }
    }

    /** Kutu yazılarında sıra numarası: "2 · Defterdar". */
    private fun yenile() {
        for (s in Yigin.HEPSI) {
            val sira = secim.indexOf(s.key)
            kutular[s.key]?.text = (if (sira >= 0) "${sira + 1} · " else "") + s.ad
        }
        durum.text = if (secim.isEmpty()) "Seçim yok." else "${secim.size} widget seçili."
    }
}
