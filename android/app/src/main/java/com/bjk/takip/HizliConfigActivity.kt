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
 * 2.30 · BÖRÜ / hızlı işlem widget'ının ayar ekranı. Widget ana ekrana konurken ve basılı tutup
 * "Ayarlar" (yeniden yapılandır) ile açılır. İşaretleme sırası kutu sırasıdır; en az 1, en çok 6 kutu.
 */
class HizliConfigActivity : Activity() {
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
        title = "Hızlı işlemler"
        secim += HizliEylem.secili(this, widgetId).map { it.key }
        val dp = resources.displayMetrics.density
        val pad = (16 * dp).toInt()
        val body = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(pad, pad, pad, pad) }
        fun label(t: String, bold: Boolean = false) = TextView(this).apply {
            text = t; textSize = if (bold) 17f else 14f; if (bold) setTypeface(typeface, Typeface.BOLD)
            setPadding(0, (8 * dp).toInt(), 0, (6 * dp).toInt())
        }
        body.addView(label("Hızlı işlemler", true))
        body.addView(label("Widget'ta görünecek kutuları seçin. İşaretleme sırası kutuların sırasıdır; en çok ${HizliEylem.EN_COK} kutu. " +
            "Alçak widget'ta ilk 4 kutu tek satırda görünür."))
        durum = label("")
        body.addView(durum)
        for (e in HizliEylem.HEPSI) {
            val kutu = CheckBox(this).apply {
                isChecked = e.key in secim
                setOnCheckedChangeListener { b, acik ->
                    if (acik) {
                        if (secim.size >= HizliEylem.EN_COK) { b.isChecked = false; durum.text = "En çok ${HizliEylem.EN_COK} kutu seçilebilir."; return@setOnCheckedChangeListener }
                        if (e.key !in secim) secim += e.key
                    } else secim -= e.key
                    yenile()
                }
            }
            kutular[e.key] = kutu
            body.addView(kutu)
        }
        body.addView(Button(this).apply {
            text = "Varsayılana dön"
            setOnClickListener {
                secim.clear(); secim += HizliEylem.VARSAYILAN.split(',')
                kutular.forEach { (k, c) -> c.setOnCheckedChangeListener(null); c.isChecked = k in secim }
                recreateListeners(); yenile()
            }
        })
        body.addView(Button(this).apply {
            text = "Kaydet"
            setOnClickListener {
                if (secim.isEmpty()) { durum.text = "En az bir kutu seçin."; return@setOnClickListener }
                WidgetPrefs.put(this@HizliConfigActivity, widgetId, mapOf("eylemler" to secim.joinToString(",")))
                HizliWidget().onUpdate(this@HizliConfigActivity, AppWidgetManager.getInstance(this@HizliConfigActivity), intArrayOf(widgetId))
                setResult(RESULT_OK, Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId))
                finish()
            }
        })
        yenile()
        setContentView(ScrollView(this).apply { addView(body) })
    }

    private fun recreateListeners() {
        for (e in HizliEylem.HEPSI) kutular[e.key]?.setOnCheckedChangeListener { b, acik ->
            if (acik) {
                if (secim.size >= HizliEylem.EN_COK) { b.isChecked = false; durum.text = "En çok ${HizliEylem.EN_COK} kutu seçilebilir."; return@setOnCheckedChangeListener }
                if (e.key !in secim) secim += e.key
            } else secim -= e.key
            yenile()
        }
    }

    /** Kutu yazılarında sıra numarası: "2 · Dosya seç". */
    private fun yenile() {
        for (e in HizliEylem.HEPSI) {
            val sira = secim.indexOf(e.key)
            kutular[e.key]?.text = (if (sira >= 0) "${sira + 1} · " else "") + (if (e.simge.isNotEmpty()) e.simge + "  " else "") + e.ad
        }
        if (secim.isNotEmpty()) durum.text = "${secim.size} kutu seçili."
    }
}
