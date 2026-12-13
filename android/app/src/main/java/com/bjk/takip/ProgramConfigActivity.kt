package com.bjk.takip

import android.app.Activity
import android.appwidget.AppWidgetManager
import android.content.Intent
import android.graphics.Typeface
import android.os.Bundle
import android.view.ViewGroup
import android.widget.Button
import android.widget.CheckBox
import android.widget.LinearLayout
import android.widget.RadioButton
import android.widget.RadioGroup
import android.widget.ScrollView
import android.widget.Switch
import android.widget.TextView

/** TAMGA · Program widget'ı ana ekrana konurken (ve basılı tutup "Yeniden yapılandır" ile) açılan ayar ekranı. */
class ProgramConfigActivity : Activity() {
    private var widgetId = AppWidgetManager.INVALID_APPWIDGET_ID
    private val checks = mutableMapOf<String, CheckBox>()
    private var syncing = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setResult(RESULT_CANCELED)
        widgetId = intent?.extras?.getInt(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID)
            ?: AppWidgetManager.INVALID_APPWIDGET_ID
        if (widgetId == AppWidgetManager.INVALID_APPWIDGET_ID) { finish(); return }
        title = "Program widget'ı"
        val state = TamgaWidgetData.monthState(this, widgetId)
        val dp = resources.displayMetrics.density
        val pad = (16 * dp).toInt()
        val body = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(pad, pad, pad, pad) }
        fun label(t: String, bold: Boolean = false) = TextView(this).apply {
            text = t; textSize = if (bold) 17f else 14f; if (bold) setTypeface(typeface, Typeface.BOLD)
            setPadding(0, (12 * dp).toInt(), 0, (4 * dp).toInt())
        }
        body.addView(label("Program widget'ı", true))
        body.addView(label("Bu widget'ta hangi kayıtlar görünsün? Sonradan widget'taki simgelere dokunarak da açıp kapatabilirsiniz."))

        val presets = RadioGroup(this)
        val names = mapOf("tumu" to "Tümü", "gorev" to "Görev: büyükelçi, birlikte, ziyaretçi, ataşelik",
            "aile" to "Aile ve sağlık: şahsi, doktor, gebelik", "spor" to "Spor: futbol ve basketbol")
        for ((key, mask) in Program.PRESETS) {
            presets.addView(RadioButton(this).apply {
                id = android.view.View.generateViewId(); text = names[key]; tag = mask
                isChecked = state.filters == mask
            }, ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT))
        }
        body.addView(presets)
        body.addView(label("Kategoriler"))
        for (chip in Program.CHIPS) {
            val box = CheckBox(this).apply {
                text = if (chip.key == "spor") "Spor (futbol ve basketbol)" else chip.label
                isChecked = state.showsChip(chip.key)
                setCompoundDrawablesRelativeWithIntrinsicBounds(null, null,
                    getDrawable(chip.icon)?.apply { setBounds(0, 0, (26 * dp).toInt(), (26 * dp).toInt()) }, null)
                setOnCheckedChangeListener { _, _ -> if (!syncing) presets.clearCheck() }
            }
            checks[chip.key] = box
            body.addView(box)
        }
        presets.setOnCheckedChangeListener { group, checked ->
            val mask = group.findViewById<RadioButton>(checked)?.tag as? Int ?: return@setOnCheckedChangeListener
            syncing = true
            for (chip in Program.CHIPS) checks[chip.key]?.isChecked = mask and Program.bit(chip.key) != 0
            syncing = false
        }

        body.addView(label("Hatırlatmalar"))
        val notify = Switch(this).apply {
            text = "Telefon bildirimi: yola çıkış (30 dk önce), ziyaretçi (15 dk önce), maç (1 saat önce)"
            isChecked = TamgaAlarm.enabled(this@ProgramConfigActivity)
        }
        body.addView(notify)

        body.addView(Button(this).apply {
            text = "Kaydet"
            setOnClickListener {
                var mask = 0
                for (chip in Program.CHIPS) if (checks[chip.key]?.isChecked == true) mask = mask or Program.bit(chip.key)
                TamgaWidgetData.saveMonthState(this@ProgramConfigActivity, widgetId, state.copy(filters = mask))
                TamgaAlarm.setEnabled(this@ProgramConfigActivity, notify.isChecked)
                val manager = AppWidgetManager.getInstance(this@ProgramConfigActivity)
                BugunWidget().onUpdate(this@ProgramConfigActivity, manager, intArrayOf(widgetId))
                setResult(RESULT_OK, Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId))
                finish()
            }
        })
        setContentView(ScrollView(this).apply { addView(body) })
    }
}
