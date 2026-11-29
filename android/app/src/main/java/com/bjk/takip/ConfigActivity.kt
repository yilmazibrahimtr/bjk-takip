package com.bjk.takip

import android.app.Activity
import android.appwidget.AppWidgetManager
import android.content.Intent
import android.graphics.Typeface
import android.os.Bundle
import android.view.ViewGroup
import android.widget.Button
import android.widget.LinearLayout
import android.widget.RadioButton
import android.widget.RadioGroup
import android.widget.ScrollView
import android.widget.TextView
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

/** Widget eklenirken (ve sonradan uzun basınca) gösterilen seçim ekranı. */
class ConfigActivity : Activity() {
    private var widgetId = AppWidgetManager.INVALID_APPWIDGET_ID
    private var kind = "fixture"
    private lateinit var body: LinearLayout
    private val sportGroup by lazy { RadioGroup(this) }
    private val optGroup by lazy { RadioGroup(this) }
    private val scopeGroup by lazy { RadioGroup(this) }
    private var json: JSONObject? = null
    private var sport = "futbol"

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setResult(RESULT_CANCELED)
        widgetId = intent?.extras?.getInt(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID) ?: AppWidgetManager.INVALID_APPWIDGET_ID
        if (widgetId == AppWidgetManager.INVALID_APPWIDGET_ID) { finish(); return }
        val info = AppWidgetManager.getInstance(this).getAppWidgetInfo(widgetId)
        kind = when (info?.provider?.className?.substringAfterLast('.')) {
            "TableWidget" -> "table"; "LeadersWidget" -> "leaders"; else -> "fixture"
        }
        sport = WidgetPrefs.get(this, widgetId, "sport", "futbol")

        val pad = (16 * resources.displayMetrics.density).toInt()
        body = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(pad, pad, pad, pad) }
        setContentView(ScrollView(this).apply { addView(body) })
        title = when (kind) { "table" -> "Puan durumu widget'ı"; "leaders" -> "Sezonun enleri widget'ı"; else -> "Fikstür widget'ı" }

        json = WidgetData.json(this)
        if (json == null) {
            body.addView(label("Veriler indiriliyor…"))
            Thread {
                try {
                    val c = URL(Config.WIDGET_JSON).openConnection() as HttpURLConnection
                    val t = c.inputStream.bufferedReader().use { it.readText() }
                    getSharedPreferences("bjk", MODE_PRIVATE).edit().putString("widget", t).putLong("fetched", System.currentTimeMillis()).apply()
                    json = JSONObject(t)
                } catch (e: Exception) { }
                runOnUiThread { buildUi() }
            }.start()
        } else buildUi()
    }

    private fun label(t: String, bold: Boolean = false) = TextView(this).apply {
        text = t; textSize = if (bold) 16f else 14f; if (bold) setTypeface(typeface, Typeface.BOLD)
        setPadding(0, (12 * resources.displayMetrics.density).toInt(), 0, (4 * resources.displayMetrics.density).toInt())
    }

    private fun radio(group: RadioGroup, items: List<Pair<String, String>>, selected: String) {
        group.removeAllViews()
        for ((idx, it) in items.withIndex()) {
            val rb = RadioButton(this).apply { text = it.second; tag = it.first }
            rb.id = android.view.View.generateViewId()
            group.addView(rb, ViewGroup.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT))
            if (it.first == selected) rb.isChecked = true
        }
        if (group.checkedRadioButtonId == -1 && group.childCount > 0) (group.getChildAt(0) as RadioButton).isChecked = true
    }

    private fun selected(group: RadioGroup): String? = (group.findViewById<RadioButton>(group.checkedRadioButtonId))?.tag as? String

    private fun buildUi() {
        body.removeAllViews()
        body.addView(label(title.toString(), true))
        body.addView(label("Dal"))
        val sports = mutableListOf("futbol" to "Futbol", "basketbol" to "Basketbol")
        if (kind == "fixture") sports.add("ikisi" to "İkisi birlikte")
        radio(sportGroup, sports, sport)
        body.addView(sportGroup)
        sportGroup.setOnCheckedChangeListener { _, _ -> sport = selected(sportGroup) ?: "futbol"; fillOptions() }

        if (kind == "fixture") {
            body.addView(label("Hangi maçlar?"))
            radio(scopeGroup, listOf("tumu" to "Tümü (lig, kupa, Avrupa)", "lig" to "Sadece lig", "avrupa" to "Sadece Avrupa"), WidgetPrefs.get(this, widgetId, "scope", "tumu"))
            body.addView(scopeGroup)
        } else {
            body.addView(label(if (kind == "table") "Tablo" else "Kategori"))
            body.addView(optGroup)
            fillOptions()
        }
        body.addView(Button(this).apply {
            text = "Widget'ı ekle"
            setOnClickListener { save() }
        })
    }

    private fun fillOptions() {
        if (kind == "fixture") return
        val sp = if (sport == "ikisi") "futbol" else sport
        val items = ArrayList<Pair<String, String>>()
        if (kind == "table") {
            val t = json?.optJSONObject(sp)?.optJSONArray("tables")
            if (t != null) for (i in 0 until t.length()) items.add(i.toString() to t.getJSONObject(i).optString("name"))
            if (items.isEmpty()) items.add("0" to "Bu dal için tablo yok")
            radio(optGroup, items, WidgetPrefs.get(this, widgetId, "table", "0"))
        } else {
            val l = json?.optJSONObject(sp)?.optJSONObject("leaders")
            if (l != null) { val it = l.keys(); while (it.hasNext()) { val k = it.next(); items.add(k to (l.optJSONObject(k)?.optString("label") ?: k)) } }
            if (items.isEmpty()) items.add((if (sp == "futbol") "gol" else "sayi") to "Varsayılan")
            radio(optGroup, items, WidgetPrefs.get(this, widgetId, "cat", ""))
        }
    }

    private fun save() {
        val map = HashMap<String, String>()
        map["sport"] = selected(sportGroup) ?: "futbol"
        when (kind) {
            "fixture" -> map["scope"] = selected(scopeGroup) ?: "tumu"
            "table" -> map["table"] = selected(optGroup) ?: "0"
            else -> map["cat"] = selected(optGroup) ?: "gol"
        }
        WidgetPrefs.put(this, widgetId, map)
        WidgetWorker.refreshAll(this)
        WidgetWorker.runNow(this)
        setResult(RESULT_OK, Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widgetId))
        finish()
    }
}
