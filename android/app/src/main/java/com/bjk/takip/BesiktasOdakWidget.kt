package com.bjk.takip

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapShader
import android.graphics.Canvas
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.Shader
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.view.View
import android.widget.RemoteViews
import android.widget.RemoteViewsService
import org.json.JSONArray
import org.json.JSONObject
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.text.NumberFormat
import java.util.Locale

abstract class BesiktasOdakWidget : AppWidgetProvider() {
    protected abstract val oyuncu: Boolean
    private val tur get() = if (oyuncu) "oyuncu" else "takim"

    private fun pref(context: Context, id: Int, key: String, default: String) =
        WidgetPrefs.get(context, id, "bjkodak.$tur.$key", WidgetPrefs.get(context, id, "bjkodak.$key", default))

    private fun save(context: Context, id: Int, vararg values: Pair<String, String>) =
        WidgetPrefs.put(context, id, values.associate { (key, value) -> "bjkodak.$tur.$key" to value })

    private fun items(array: JSONArray?): List<JSONObject> =
        (0 until (array?.length() ?: 0)).mapNotNull { array?.optJSONObject(it) }

    private fun source(context: Context, id: Int): JSONObject =
        TamgaWidgetData.get(context).optJSONObject("bjk")?.optJSONObject(pref(context, id, "sport", "f")) ?: JSONObject()

    private data class Mac(val bilgi: JSONObject, val veri: JSONObject)

    private data class Secim(
        val futbol: Boolean, val sezon: Boolean, val kapsam: String,
        val kisiler: List<JSONObject>, val kisi: JSONObject?, val maclar: List<Mac>, val mac: Mac?,
        val mevki: String?, val mevkiFiltresi: String
    )

    private val scopes = listOf("tum", "lig", "avrupa", "kupa")

    private fun mevkiAd(futbol: Boolean, raw: String): String? =
        if (futbol) FutbolMevki.ad(raw)
        else Regex("""\(([1-5])\)""").find(raw)?.groupValues?.get(1)?.plus(" numara")

    private fun positionOptions(futbol: Boolean, people: List<JSONObject>): List<String> {
        val adlar = if (futbol) FutbolMevki.adlar else (1..5).map { "$it numara" }
        val present = people.mapNotNull { mevkiAd(futbol, it.optString("pos")) }.toSet()
        return listOf("") + adlar.filter { it in present }
    }

    private fun selection(context: Context, id: Int, data: JSONObject): Secim {
        val futbol = pref(context, id, "sport", "f") == "f"
        val sezon = pref(context, id, "mode", "genel") == "genel"
        val scope = pref(context, id, "scope", "tum")
        val roster = items(data.optJSONArray("oyuncular"))
        val position = if (oyuncu) pref(context, id, "position", "")
            .takeIf { it in positionOptions(futbol, roster) }.orEmpty() else ""
        val people = if (position.isEmpty()) roster else roster.filter { mevkiAd(futbol, it.optString("pos")) == position }
        val person = if (oyuncu) people.pick(pref(context, id, "player", "0")) else null
        val matches = items(data.optJSONArray("maclar"))
        val books = if (oyuncu) items(person?.optJSONArray("ms")).mapNotNull { row ->
            val match = matches.getOrNull(row.optInt("i", -1))
            val stats = row.optJSONObject("s")
            if (match == null || stats == null) null else Mac(match, stats)
        } else matches.mapNotNull { match ->
            val stats = match.optJSONObject("s") ?: return@mapNotNull null
            if (match.optString("sc").isBlank() || stats.opt("g") !is Number || stats.opt("y") !is Number) null else Mac(match, stats)
        }
        val filtered = books.filter { match ->
            val tournament = match.bilgi.optString("o").lowercase(TR)
            when (scope) {
                "lig" -> if (futbol) "lig" in tournament && "avrupa" !in tournament else "bsl" in tournament || "süper" in tournament
                "avrupa" -> if (futbol) "avrupa" in tournament || "uefa" in tournament else "euro" in tournament
                "kupa" -> futbol && "kupa" in tournament
                else -> true
            }
        }.sortedByDescending { it.bilgi.optString("d") }
        val label = when (scope) {
            "lig" -> if (futbol) "Süper Lig" else "BSL"
            "avrupa" -> if (futbol) "Avrupa Ligi" else "EuroLeague"
            "kupa" -> "Türkiye Kupası"
            else -> "Tüm kulvarlar"
        }
        return Secim(futbol, sezon, label, people, person, filtered,
            filtered.pick(pref(context, id, "match", "0")), mevkiAd(futbol, person?.optString("pos").orEmpty()), position)
    }

    private fun <T> List<T>.pick(raw: String): T? =
        if (isEmpty()) null else this[(raw.toIntOrNull() ?: 0).mod(size)]

    private fun counted(match: Mac, futbol: Boolean): JSONObject {
        val values = JSONObject(match.veri.toString()).put("mp", 1)
        if (oyuncu) return values
        val home = (values.opt("g") as? Number)?.toDouble() ?: return values
        val away = (values.opt("y") as? Number)?.toDouble() ?: return values
        values.put("w", if (home > away) 1 else 0)
        values.put("l", if (home < away) 1 else 0)
        if (futbol) {
            values.put("d", if (home == away) 1 else 0)
            values.put("clean", if (away == 0.0) 1 else 0)
        } else values.put("margin", home - away)
        return values
    }

    private data class Satir(
        val alan: BesiktasIstatistik.Alan, val deger: Double, val rakip: Double? = null, val lider: String = ""
    )

    private fun metrics(selected: Secim): List<Satir> {
        val matches = if (selected.sezon) selected.maclar else listOfNotNull(selected.mac)
        val values = matches.map { counted(it, selected.futbol) }
        val match = selected.mac?.bilgi
        val rival = listOfNotNull(match?.optJSONObject("vs"))
        return BesiktasIstatistik.alanlar(oyuncu, selected.futbol, selected.mevki, selected.sezon).mapNotNull { field ->
            val value = field.deger(values, selected.sezon) ?: return@mapNotNull null
            val leader = if (!selected.sezon && oyuncu && !selected.futbol)
                match?.optJSONObject("leaders")?.optJSONObject(field.key) else null
            val other = when {
                selected.sezon -> null
                oyuncu -> (leader?.opt("v") as? Number)?.toDouble()?.takeIf { it.isFinite() }
                else -> field.deger(rival, false)
            }
            Satir(field, value, other, leader?.optString("n").orEmpty())
        }
    }

    internal fun rows(context: Context, id: Int): List<RemoteViews> =
        selection(context, id, source(context, id)).let { rowViews(context, it, metrics(it)) }

    private fun rowViews(context: Context, selection: Secim, rows: List<Satir>): List<RemoteViews> =
        rows.map { row ->
            val left = format(row.deger, row.alan.tur == BesiktasIstatistik.Tur.ORAN)
            val right = row.rakip
            if (right == null || !row.deger.isFinite() || row.deger < 0 || right < 0) {
                RemoteViews(context.packageName, R.layout.widget_bjk_sezon_satir).apply {
                    setTextViewText(R.id.bjk_stat_label, row.alan.ad +
                        if (selection.sezon) " · ${row.alan.tur.etiket}" else "")
                    setTextViewText(R.id.bjk_stat_number, left)
                }
            } else {
                val sum = row.deger + right
                RemoteViews(context.packageName, R.layout.widget_bjk_kiyas_satir).apply {
                    setTextViewText(R.id.bjk_cmp_name, if (row.lider.isBlank()) row.alan.ad else "${row.alan.ad} · ${row.lider}")
                    setTextViewText(R.id.bjk_cmp_l, left)
                    setTextViewText(R.id.bjk_cmp_r, format(right, row.alan.tur == BesiktasIstatistik.Tur.ORAN))
                    setProgressBar(R.id.bjk_cmp_lb, 100, if (sum > 0) (row.deger * 100 / sum).toInt() else 0, false)
                    setProgressBar(R.id.bjk_cmp_rb, 100, if (sum > 0) (right * 100 / sum).toInt() else 0, false)
                }
            }
        }

    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != ACTION) { super.onReceive(context, intent); return }
        val manager = AppWidgetManager.getInstance(context)
        val id = intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, -1)
        if (id !in manager.getAppWidgetIds(ComponentName(context, javaClass))) return
        when (intent.getStringExtra("cmd")) {
            "sport" -> save(context, id, "sport" to if (pref(context, id, "sport", "f") == "f") "b" else "f",
                "scope" to "tum", "player" to "0", "match" to "0")
            "mode" -> save(context, id, "mode" to if (pref(context, id, "mode", "genel") == "genel") "mac" else "genel", "match" to "0")
            "scope" -> {
                val usable = if (pref(context, id, "sport", "f") == "f") scopes else scopes.dropLast(1)
                val index = usable.indexOf(pref(context, id, "scope", "tum"))
                save(context, id, "scope" to usable[(index + 1).mod(usable.size)], "match" to "0")
            }
            "position" -> {
                if (oyuncu) {
                    val options = positionOptions(pref(context, id, "sport", "f") == "f",
                        items(source(context, id).optJSONArray("oyuncular")))
                    val current = pref(context, id, "position", "")
                    val next = options[(options.indexOf(current) + 1).mod(options.size)]
                    save(context, id, "position" to next, "player" to "0", "match" to "0")
                }
            }
            "prev", "next" -> {
                val selected = selection(context, id, source(context, id))
                val players = oyuncu && selected.sezon
                val size = if (players) selected.kisiler.size else selected.maclar.size
                if (size > 0) {
                    val key = if (players) "player" else "match"
                    val index = pref(context, id, key, "0").toIntOrNull() ?: 0
                    val step = if (intent.getStringExtra("cmd") == "prev") -1 else 1
                    save(context, id, key to (index + step).mod(size).toString())
                }
            }
        }
        render(context, manager, id)
    }

    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
        ids.forEach { render(context, manager, it) }
    }

    override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, id: Int, options: Bundle?) {
        render(context, manager, id)
    }

    private fun render(context: Context, manager: AppWidgetManager, id: Int) {
        val options = manager.getAppWidgetOptions(id)
        manager.updateAppWidget(id, views(context, id, options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 250),
            options.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 180)))
        refreshLegacyCollection(manager, intArrayOf(id))
    }

    private fun commandIntent(context: Context, id: Int, command: String): PendingIntent {
        val intent = Intent(context, javaClass).setAction(ACTION)
            .setData(Uri.parse("tamga-widget://besiktas/$tur/$id/$command"))
            .putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id).putExtra("cmd", command)
        return PendingIntent.getBroadcast(context, 0, intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    }

    internal fun views(context: Context, id: Int, width: Int, height: Int, data: JSONObject = source(context, id)): RemoteViews {
        val selected = selection(context, id, data)
        val rows = metrics(selected)
        val compact = width < 225 || height < 180
        val match = selected.mac?.bilgi
        val opponent = match?.optString("r").orEmpty()
        val personName = selected.kisi?.optString("n") ?: "Oyuncu verisi bekleniyor"
        val title = if (oyuncu) listOfNotNull(personName, selected.mevki).joinToString(" · ") else if (selected.futbol) "Beşiktaş JK" else "Beşiktaş Fuzul İstanbul"
        val score = match?.optString("sc").orEmpty().replace('-', '–')
        val matchLabel = if (match == null) "Maç verisi yok" else listOf(date(match.optString("d")), opponent, score).filter { it.isNotBlank() }.joinToString(" · ")
        return RemoteViews(context.packageName, R.layout.widget_bjk_odak).apply {
            if (oyuncu) setInt(R.id.bjk_root, "setBackgroundResource", R.drawable.tw_bjk_oyuncu_zemin)
            setTextViewText(R.id.bjk_sport, if (selected.futbol) "Futbol" else "Basketbol")
            setTextViewText(R.id.bjk_mode, if (selected.sezon) "Sezon" else "Maç maç")
            setTextViewText(R.id.bjk_scope, selected.kapsam)
            val navigation = !selected.sezon || oyuncu
            setViewVisibility(R.id.bjk_prev, if (navigation) View.VISIBLE else View.GONE)
            setViewVisibility(R.id.bjk_next, if (navigation) View.VISIBLE else View.GONE)
            setTextViewText(R.id.bjk_selection, if (selected.sezon) title else matchLabel)
            setViewVisibility(R.id.bjk_header_row, if (height >= 155) View.VISIBLE else View.GONE)
            setTextViewText(R.id.bjk_header, if (!selected.sezon && oyuncu) title else if (oyuncu) "BEŞİKTAŞ · OYUNCU" else "BEŞİKTAŞ · TAKIM")
            val logos = WidgetData.json(context)
            val path = WidgetData.logoPath(logos, "Beşiktaş", if (selected.futbol) "futbol" else "basketbol")
            val fallback = WidgetData.bitmap(context, path) ?: WidgetData.bitmap(context, "img/0d7efc1766c9d8-96.png")
            val photo = if (oyuncu) WidgetData.bitmap(context, selected.kisi?.optString("ph"))?.let(::portrait) else null
            (photo ?: fallback)?.let { setImageViewBitmap(R.id.bjk_logo, it) }
            setTextViewText(R.id.bjk_ozet, if (selected.sezon) "${selected.maclar.size} maç"
                else match?.optString("o").orEmpty())
            val positionLabel = selected.mevkiFiltresi.ifEmpty { "Tüm mevkiler" }
            setViewVisibility(R.id.bjk_position, if (oyuncu) View.VISIBLE else View.GONE)
            setTextViewText(R.id.bjk_position, "$positionLabel ↻")
            setContentDescription(R.id.bjk_position, "Mevki filtresi: $positionLabel. Sonraki mevki için dokun.")
            if (!selected.sezon && rows.any { it.rakip != null }) {
                setViewVisibility(R.id.bjk_compare, View.VISIBLE)
                setTextViewText(R.id.bjk_compare_left, if (oyuncu) personName else title)
                setTextViewText(R.id.bjk_compare_right, if (oyuncu) "Rakip lider" else opponent)
            }
            setViewVisibility(R.id.bjk_empty, if (rows.isEmpty()) View.VISIBLE else View.GONE)
            setViewVisibility(R.id.bjk_stats, if (rows.isEmpty()) View.GONE else View.VISIBLE)
            if (rows.isNotEmpty()) {
                if (Build.VERSION.SDK_INT >= 31) {
                    val items = RemoteViews.RemoteCollectionItems.Builder().setViewTypeCount(2)
                    rowViews(context, selected, rows).forEachIndexed { position, row -> items.addItem(position.toLong(), row) }
                    setRemoteAdapter(R.id.bjk_stats, items.build())
                } else setRemoteAdapter(R.id.bjk_stats, Intent(context, BesiktasListeService::class.java)
                    .setData(Uri.parse("tamga-widget://besiktas-liste/$tur/$id")))
            }
            if (compact) setTextViewTextSize(R.id.bjk_selection, android.util.TypedValue.COMPLEX_UNIT_SP, 10f)
            for ((view, cmd) in listOf(R.id.bjk_sport to "sport", R.id.bjk_mode to "mode", R.id.bjk_scope to "scope",
                    R.id.bjk_prev to "prev", R.id.bjk_next to "next", R.id.bjk_position to "position")) {
                setOnClickPendingIntent(view, commandIntent(context, id, cmd))
            }
            setOnClickPendingIntent(R.id.bjk_selection, if (navigation) commandIntent(context, id, "next") else null)
            if (navigation) {
                val secim = if (selected.sezon) title else matchLabel
                val sonraki = if (selected.sezon) "Sonraki oyuncu" else "Sonraki maç"
                setContentDescription(R.id.bjk_selection, "$secim. $sonraki için dokunun.")
            } else setContentDescription(R.id.bjk_selection, title)
            val route = when {
                selected.futbol && oyuncu -> "f-kadro"
                selected.futbol -> "f-maclar"
                oyuncu -> "b-kadro"
                else -> "b-fikstur"
            }
            val open = Intent(context, MainActivity::class.java)
                .setData(Uri.parse("tamga-widget://besiktas-ac/$route/$id"))
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP).putExtra("hash", route)
            // Eski 2.54 görünümü aynı kapsayıcıda güncellendiğinde kök tıklamasını temizle.
            setOnClickPendingIntent(R.id.bjk_root, null)
            setOnClickPendingIntent(R.id.bjk_open, PendingIntent.getActivity(context, 0, open,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE))
        }
    }

    companion object {
        private const val ACTION = "com.tamga.otag.BJK_ODAK"
        private val TR = Locale.forLanguageTag("tr-TR")
        private val DATE = DateTimeFormatter.ofPattern("d MMM", TR)
        private fun date(value: String) = runCatching { LocalDate.parse(value.take(10)).format(DATE) }.getOrDefault(value)
        private fun format(value: Double, percent: Boolean): String =
            NumberFormat.getNumberInstance(TR).apply { maximumFractionDigits = if (percent) 1 else 2 }.format(value) +
                if (percent) "%" else ""

        private fun portrait(photo: Bitmap): Bitmap {
            val size = 96
            val scale = size.toFloat() / minOf(photo.width, photo.height)
            val matrix = Matrix().apply {
                setScale(scale, scale)
                postTranslate((size - photo.width * scale) / 2, (size - photo.height * scale) / 2)
            }
            val shader = BitmapShader(photo, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP).apply { setLocalMatrix(matrix) }
            val paint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG).apply { this.shader = shader }
            return Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888).also {
                Canvas(it).drawCircle(size / 2f, size / 2f, size / 2f, paint)
            }
        }

        @Suppress("DEPRECATION")
        internal fun refreshLegacyCollection(manager: AppWidgetManager, ids: IntArray) {
            if (Build.VERSION.SDK_INT < 31) manager.notifyAppWidgetViewDataChanged(ids, R.id.bjk_stats)
        }
    }
}

class BesiktasTakimWidget : BesiktasOdakWidget() { override val oyuncu = false }
class BesiktasOyuncuWidget : BesiktasOdakWidget() { override val oyuncu = true }

class BesiktasListeService : RemoteViewsService() {
    override fun onGetViewFactory(intent: Intent): RemoteViewsFactory = object : RemoteViewsFactory {
        private val provider = if (intent.data?.pathSegments?.firstOrNull() == "oyuncu") BesiktasOyuncuWidget() else BesiktasTakimWidget()
        private val id = intent.data?.lastPathSegment?.toIntOrNull() ?: 0
        private var rows = emptyList<RemoteViews>()
        override fun onCreate() = onDataSetChanged()
        override fun onDataSetChanged() { rows = provider.rows(applicationContext, id) }
        override fun onDestroy() { rows = emptyList() }
        override fun getCount() = rows.size
        override fun getViewAt(position: Int): RemoteViews? = rows.getOrNull(position)
        override fun getLoadingView(): RemoteViews? = null
        override fun getViewTypeCount() = 2
        override fun getItemId(position: Int) = position.toLong()
        override fun hasStableIds() = false
    }
}
