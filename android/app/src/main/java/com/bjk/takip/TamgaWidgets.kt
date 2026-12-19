package com.bjk.takip

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.view.View
import android.widget.RemoteViews
import org.json.JSONObject
import java.text.NumberFormat
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.YearMonth
import java.time.format.DateTimeFormatter
import java.util.Locale

private val turkish = Locale.forLanguageTag("tr-TR")
private val seoul = ZoneId.of("Asia/Seoul")
private val dateHeading = DateTimeFormatter.ofPattern("d MMMM EEEE", turkish)
private val dateSmall = DateTimeFormatter.ofPattern("d MMM", turkish)
private val dateTimeSmall = DateTimeFormatter.ofPattern("d MMM · HH:mm", turkish).withZone(seoul)
private val sportsRoute = Regex("[fb]-(?:fikstur|mac-[a-zA-Z0-9-]+)")
private val calendarRoute = Regex("ajanda/takvim\\?gun=\\d{4}-\\d{2}-\\d{2}&randevu=\\d+")

object TamgaWidgetData {
    private const val PREFS = "tamga_widget"

    private fun preferences(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    fun get(context: Context): JSONObject = runCatching {
        JSONObject(preferences(context).getString("snap", "{}") ?: "{}")
    }.getOrDefault(JSONObject())

    fun isPrivate(context: Context): Boolean = preferences(context).getBoolean("private_preview", false)

    fun setPrivacy(context: Context, hidden: Boolean) {
        if (isPrivate(context) == hidden) return
        preferences(context).edit().putBoolean("private_preview", hidden).apply()
        updateAll(context)
    }

    @Synchronized
    fun put(context: Context, json: String) {
        if (json.length > 720_000) return
        val update = runCatching { JSONObject(json) }.getOrNull() ?: return
        val sport = update.optJSONObject("bjk")
        if (json.length > 160_000 && (update.length() != 1 || sport == null ||
                listOf("f", "b").count { sport.optJSONObject(it) != null } != 1 || sport.length() != 2 ||
                sport.optString("at").isBlank())) return
        val snapshot = get(context)
        // Widget'taki ⟳ ile telefondan okunan adım, uygulamanın daha eski önbelleğiyle ezilmesin.
        val oldHealth = snapshot.optJSONObject("saglik"); val newHealth = update.optJSONObject("saglik")
        if (oldHealth != null && newHealth != null && oldHealth.optString("date") == newHealth.optString("date") &&
            oldHealth.optLong("adim", -1) > newHealth.optLong("adim", -1)) newHealth.put("adim", oldHealth.optLong("adim"))
        if (sport != null) {
            val merged = snapshot.optJSONObject("bjk") ?: JSONObject()
            for (key in listOf("f", "b", "at")) if (sport.has(key)) merged.put(key, sport.get(key))
            snapshot.put("bjk", merged)
        }
        for (key in listOf("ajanda", "ilacAdet", "ilacKilitli", "gun", "arac", "saglik", "onay", "onayTur", "abonelik", "futbol", "basketbol", "ayRandevu", "aySpor", "liderler", "lig", "duzenli", "tarihler")) {
            if (update.has(key)) snapshot.put(key, update.get(key))
        }
        // Older snapshots included medication names. Only a daily count is needed here.
        snapshot.remove("ilac")
        snapshot.put("upd", System.currentTimeMillis())
        preferences(context).edit().putString("snap", snapshot.toString()).apply()
        updateAll(context)
        TamgaAlarm.planla(context)
        if (update.has("liderler") || update.has("lig") || update.has("duzenli")) runCatching { WidgetWorker.refreshAll(context) }
    }

    internal fun monthState(context: Context, id: Int): MonthWidgetState {
        val prefs = preferences(context)
        val month = runCatching { YearMonth.parse(prefs.getString("month:$id", null)) }.getOrNull()
        // 2.14: 8 düğmeli filtre "kfilters"; eski üç düğmeli seçim bir kez çevrilir.
        val filters = if (prefs.contains("kfilters:$id")) prefs.getInt("kfilters:$id", Program.ALL).let { if (it == 0xFF) Program.ALL else it }
            else if (prefs.contains("filters:$id")) Program.fromLegacy(prefs.getInt("filters:$id", 7)) else Program.ALL
        return MonthWidgetState(month, filters)
    }

    internal fun saveMonthState(context: Context, id: Int, state: MonthWidgetState) {
        preferences(context).edit().putString("month:$id", state.month?.toString()).putInt("kfilters:$id", state.filters).apply()
    }

    internal fun deleteMonthStates(context: Context, ids: IntArray) {
        val edit = preferences(context).edit()
        for (id in ids) edit.remove("month:$id").remove("filters:$id").remove("kfilters:$id").remove("mac:$id")
        edit.apply()
    }

    fun markRefreshed(context: Context) {
        preferences(context).edit().putLong("garaj:yenilendi", System.currentTimeMillis()).apply()
        updateAll(context)
    }
    internal fun refreshedAt(context: Context) = preferences(context).getLong("garaj:yenilendi", 0)

    internal fun macMode(context: Context, id: Int) = preferences(context).getString("mac:$id", "ikisi") ?: "ikisi"
    internal fun saveMacMode(context: Context, id: Int, mode: String) = preferences(context).edit().putString("mac:$id", mode).apply()

    internal fun providers(): List<TamgaHomeWidget> = listOf(
        BugunWidget(), GunlukWidget(), GarajSaglikWidget(), SaglikWidget(), HizliWidget(), DefterdarWidget(), MacGunuWidget(), SaatlerWidget(), FaturaWidget(), ElcilikProgramWidget(), SonTarihlerWidget()
    )

    fun updateAll(context: Context) {
        val manager = AppWidgetManager.getInstance(context)
        for (provider in providers()) {
            val ids = manager.getAppWidgetIds(ComponentName(context, provider.javaClass))
            if (ids.isNotEmpty()) provider.onUpdate(context, manager, ids)
        }
        for (provider in listOf(BesiktasTakimWidget(), BesiktasOyuncuWidget())) {
            val ids = manager.getAppWidgetIds(ComponentName(context, provider.javaClass))
            if (ids.isNotEmpty()) provider.onUpdate(context, manager, ids)
        }
        // 2.61: bağımsız liste widget'ları (puan durumu, sezonun enleri, lig, fikstür) da tazelenir.
        val manager2 = AppWidgetManager.getInstance(context)
        val listeler: List<Pair<Class<out ListWidget>, ListWidget>> = listOf(
            FixtureWidget::class.java to FixtureWidget(), TableWidget::class.java to TableWidget(),
            LeadersWidget::class.java to LeadersWidget(), LigWidget::class.java to LigWidget(), OdemeWidget::class.java to OdemeWidget())
        for ((cls, w) in listeler) for (id in manager2.getAppWidgetIds(ComponentName(context, cls))) w.render(context, manager2, id)
    }
}

abstract class TamgaHomeWidget : AppWidgetProvider() {
    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
        val data = TamgaWidgetData.get(context)
        val hidden = TamgaWidgetData.isPrivate(context)
        for (id in ids) {
            val options = manager.getAppWidgetOptions(id)
            val height = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT).takeIf { it > 0 } ?: 145
            val width = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH)
            manager.updateAppWidget(id, viewsForSize(context, data, hidden, width, height, id))
        }
    }

    override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, id: Int, options: Bundle) {
        onUpdate(context, manager, intArrayOf(id))
    }

    internal open fun viewsForId(context: Context, data: JSONObject, hidden: Boolean, height: Int, id: Int) =
        buildViews(context, data, hidden, height)

    /** 2.35: genişlik de bilinir (dp, dikey tutuş; 0 = bilinmiyor). 2×2 widget yığını için dar düzen [dar] ile uygulanır. */
    internal open fun viewsForSize(context: Context, data: JSONObject, hidden: Boolean, width: Int, height: Int, id: Int): RemoteViews =
        viewsForId(context, data, hidden, height, id).also { if (dar(width) && height < 190) it.darUygula(context, data, hidden) }

    /** 2×2 hücre ≈ 110–160dp; 170dp altı dar sayılır. */
    protected fun dar(width: Int) = width in 1 until 170

    protected open fun RemoteViews.darUygula(context: Context, data: JSONObject, hidden: Boolean) {}

    internal abstract fun buildViews(context: Context, data: JSONObject, hidden: Boolean, height: Int): RemoteViews

    protected fun RemoteViews.text(id: Int, content: CharSequence) = setTextViewText(id, content)

    protected fun RemoteViews.visible(id: Int, shown: Boolean) =
        setViewVisibility(id, if (shown) View.VISIBLE else View.GONE)

    protected fun RemoteViews.link(context: Context, view: Int, request: Int, route: String, action: String? = null) {
        val intent = Intent(context, MainActivity::class.java)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
            .setData(Uri.Builder().scheme("tamga-widget").authority("open").appendPath(request.toString()).appendQueryParameter("route", route).build())
            .putExtra("hash", route)
        if (action != null) intent.putExtra("eylem", action)
        ShellLaunchGuard.stampInternalIntent(context, intent)
        setOnClickPendingIntent(view, PendingIntent.getActivity(context, request, intent,
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT))
    }


    /** Program kaydı satırı (Program widget'ı ve 2.46 Günlük pano ortak): ana metin · 📅 tarih 🕒 saat · 📍 yer · tür. */
    protected fun programSatiri(context: Context, event: JSONObject, hidden: Boolean, request: Int, layout: Int, collection: Boolean = false): RemoteViews =
        RemoteViews(context.packageName, layout).apply {
                val date = event.line("date")
                val kind = event.line("kind")
                val sport = kind == "football" || kind == "basketball"

            val chip = Program.chipOf(event)
            val org = event.line("org")
            val icon = when {
                kind == "football" || kind == "basketball" -> Program.orgIcon(org)
                    ?: if (kind == "football") R.drawable.tw_kat_futbol else R.drawable.tw_kat_basketbol
                hidden -> R.drawable.tw_art_appointment
                else -> Program.CHIPS.firstOrNull { it.key == chip }?.icon ?: R.drawable.tw_kat_sahsi
            }
            setImageViewResource(R.id.ay_simge, icon)
            text(R.id.ay_ad, if (!sport && hidden) "Randevu" else event.line("title", "Etkinlik"))
            val label = when {
                kind == "football" -> listOf("Futbol", Program.orgAd(org)).filter { it.isNotEmpty() }.joinToString(" · ")
                kind == "basketball" -> listOf("Basketbol", Program.orgAd(org)).filter { it.isNotEmpty() }.joinToString(" · ")
                hidden -> "Randevu"
                else -> Program.CHIPS.firstOrNull { it.key == chip }?.label ?: "Randevu"
            }
            // 2.34: her bilgi kendi satırında — 📅 tarih  🕒 saat / 📍 yer / program türü (gizli kipte yer yok)
            val saat = event.line("time").let { t -> if (t.isEmpty()) "" else "   🕒 " + t + event.line("end").let { e -> if (e.isNotEmpty() && !sport) "–$e" else "" } }
            text(R.id.ay_zaman, "📅 " + (day(date)?.format(dateSmall) ?: date) + saat)
            val yer = if (sport) event.line("venue") else if (hidden) "" else event.line("place")
            visible(R.id.ay_yer, yer.isNotEmpty())
            if (yer.isNotEmpty()) text(R.id.ay_yer, "📍 $yer")
            // 2.47: biten kayıt soluk başlık ve "✓ Bitti" ile işaretlenir
            if (Program.bitti(event, java.time.ZonedDateTime.now(Program.zone))) {
                text(R.id.ay_tur, "✓ Bitti · $label")
                setTextColor(R.id.ay_tur, context.getColor(R.color.tw_artis))
                setTextColor(R.id.ay_ad, context.getColor(R.color.tw_muted))
                setContentDescription(R.id.ay_kayit, (if (!sport && hidden) "Randevu" else event.line("title", "Etkinlik")) + ", bitti")
            } else text(R.id.ay_tur, label)
            val route = event.line("route").takeIf { (sport && sportsRoute.matches(it)) || (!hidden && calendarRoute.matches(it)) }
                ?: "ajanda/takvim?gun=$date"
            if (collection) setOnClickFillInIntent(R.id.ay_kayit, Intent().putExtra("hash", route))
            else link(context, R.id.ay_kayit, request, route)
                }

    protected fun number(value: Number): String = NumberFormat.getIntegerInstance(turkish).format(value)
}

private fun JSONObject?.line(key: String, fallback: String = ""): String =
    this?.optString(key, "")?.takeIf { it.isNotBlank() && it != "null" }?.take(90) ?: fallback

private fun day(value: String): LocalDate? = runCatching { LocalDate.parse(value) }.getOrNull()

private fun isCurrent(event: JSONObject?, now: Instant, today: LocalDate): Boolean {
    if (event == null) return false
    val instant = event.optLong("epoch")
    if (instant > 0) return instant >= now.toEpochMilli()
    return day(event.line("date"))?.let { it >= today } ?: false
}

private fun eventTime(event: JSONObject?, today: LocalDate): String {
    val date = day(event.line("date")) ?: return ""
    val time = event.line("time")
    val label = when (date) {
        today -> "Bugün"
        today.plusDays(1) -> "Yarın"
        else -> dateSmall.format(date)
    }
    return if (time.isEmpty()) label else "$label · $time"
}

internal data class MonthWidgetState(val month: YearMonth? = null, val filters: Int = Program.ALL) {
    fun showsChip(chip: String): Boolean = filters and Program.bit(chip) != 0

    fun after(action: String, current: YearMonth): MonthWidgetState = when {
        action == "prev" || action == "next" -> {
            val next = (month ?: current).plusMonths(if (action == "prev") -1 else 1)
            if (next.year in 1900..2200) copy(month = next.takeUnless { it == current }) else this
        }
        action == "all" -> copy(filters = Program.ALL)
        action.startsWith("k:") -> copy(filters = filters xor Program.bit(action.removePrefix("k:")))
        else -> this
    }
}

class BugunWidget : TamgaHomeWidget() {
    private val actionName = "com.tamga.otag.action.MONTH_WIDGET"

    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != actionName) {
            super.onReceive(context, intent)
            return
        }
        val id = intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID)
        val manager = AppWidgetManager.getInstance(context)
        if (id !in manager.getAppWidgetIds(ComponentName(context, BugunWidget::class.java))) return
        val current = YearMonth.now(seoul)
        val old = TamgaWidgetData.monthState(context, id)
        val next = old.after(intent.getStringExtra("command").orEmpty(), current)
        if (next != old) {
            TamgaWidgetData.saveMonthState(context, id, next)
            onUpdate(context, manager, intArrayOf(id))
        }
    }

    override fun onDeleted(context: Context, ids: IntArray) {
        TamgaWidgetData.deleteMonthStates(context, ids)
    }

    override fun viewsForId(context: Context, data: JSONObject, hidden: Boolean, height: Int, id: Int) =
        monthViews(context, data, hidden, height, id, TamgaWidgetData.monthState(context, id),
            AppWidgetManager.getInstance(context).getAppWidgetOptions(id).getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH).takeIf { it > 0 } ?: 250)

    override fun buildViews(context: Context, data: JSONObject, hidden: Boolean, height: Int) =
        monthViews(context, data, hidden, height, AppWidgetManager.INVALID_APPWIDGET_ID, MonthWidgetState())

    private fun RemoteViews.command(context: Context, viewId: Int, id: Int, command: String) {
        val intent = Intent(context, BugunWidget::class.java).setAction(actionName)
            .setData(Uri.Builder().scheme("tamga-widget").authority("month").appendPath(id.toString()).appendPath(command).build())
            .putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id)
            .putExtra("command", command)
        val pending = PendingIntent.getBroadcast(context, id, intent, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        setOnClickPendingIntent(viewId, pending)
    }

    // 3B simgeli filtre düğmesi; sağ üstte o ayki kayıt sayısı. Kapalı düğme soluk görünür.
    private fun chipView(context: Context, widget: Int, chip: Program.Chip, active: Boolean, count: Int) =
        RemoteViews(context.packageName, R.layout.widget_ay_chip).apply {
            setImageViewResource(R.id.chip_simge, chip.icon)
            setInt(R.id.chip_simge, "setImageAlpha", if (active) 255 else 70)
            setInt(R.id.chip, "setBackgroundResource", if (active) R.drawable.tw_kart_focus else R.drawable.tw_filter_chip)
            setTextViewText(R.id.chip_say, if (count > 0) count.toString() else "")
            setContentDescription(R.id.chip, "${chip.label}, $count kayıt, " + if (active) "gösteriliyor" else "gizli")
            command(context, R.id.chip, widget, "k:" + chip.key)
        }

    internal fun monthViews(context: Context, data: JSONObject, hidden: Boolean, height: Int, id: Int, state: MonthWidgetState, width: Int = 250): RemoteViews {
        // 2.16: uzun başlıklar kesilmek yerine ikinci satıra geçer. Satır sayısını tahmin etmek için
        // 13sp kalın yazıda ortalama ~7.3dp/harf; simge (36dp) ve kenar boşlukları (16dp) düşülür.
        val perLine = ((width - 52) / 7.3).toInt().coerceAtLeast(12)
        fun twoLines(text: String) = text.length > perLine
        val today = LocalDate.now(seoul)
        val selected = state.month ?: YearMonth.from(today)
        val first = selected.atDay(1)
        val monthRows = listOf("ayRandevu", "aySpor").flatMap { key ->
            val array = data.optJSONArray(key)
            (0 until (array?.length() ?: 0)).mapNotNull { array?.optJSONObject(it) }
        }.filter { day(it.line("date"))?.let { date -> YearMonth.from(date) == selected } == true }
        val counts = monthRows.groupingBy { Program.chipOf(it) }.eachCount()
        // 2.61: içinde bulunulan ayda biten program listeden otomatik düşer (geçmiş aylar arşiv olarak kalır).
        val rows = monthRows.filter { state.showsChip(Program.chipOf(it)) }
            .filter { selected != YearMonth.from(today) || !Program.bitti(it, java.time.ZonedDateTime.now(seoul)) }
            .sortedWith(compareBy({ it.line("date") < today.toString() }, { it.line("date") }, { it.line("time") }))
        val baglam = Program.baglam(data, java.time.ZonedDateTime.now(seoul), hidden)
        return RemoteViews(context.packageName, R.layout.widget_bugun).apply {
            val kur = Kur.kayit(context)?.takeIf { System.currentTimeMillis() - it.optLong("t") < 48 * 3600_000L }
            fun kurBicim(v: Double, ondalik: Int) = if (v > 0) NumberFormat.getNumberInstance(turkish)
                .apply { minimumFractionDigits = ondalik; maximumFractionDigits = ondalik }.format(v) else "–"
            text(R.id.ay_kur_tl, kurBicim(kur?.optDouble("tryKrw", 0.0) ?: 0.0, 2))
            text(R.id.ay_kur_usd, kurBicim(kur?.optDouble("usdKrw", 0.0) ?: 0.0, 0))
            text(R.id.ay_baslik, first.format(DateTimeFormatter.ofPattern("MMMM yyyy", turkish)).replaceFirstChar { it.titlecase(turkish) })
            link(context, R.id.tw_root, 7100, "ajanda/takvim?ay=" + first.toString().take(7))
            link(context, R.id.ay_baslik, 7101, "ajanda/takvim?ay=$selected")
            command(context, R.id.ay_onceki, id, "prev")
            command(context, R.id.ay_sonraki, id, "next")
            removeAllViews(R.id.ay_filters)
            removeAllViews(R.id.ay_filters2)
            // 2.35: düğme başına ~26dp (22dp simge + pay) düşmüyorsa ikinci yarısı alt sıraya iner
            val ikiSira = width - 24 < Program.CHIPS.size * 26
            val bolum = if (ikiSira) (Program.CHIPS.size + 1) / 2 else Program.CHIPS.size
            for ((n, chip) in Program.CHIPS.withIndex())
                addView(if (n < bolum) R.id.ay_filters else R.id.ay_filters2, chipView(context, id, chip, state.showsChip(chip.key), counts[chip.key] ?: 0))
            removeAllViews(R.id.ay_gunler)
            removeAllViews(R.id.ay_etkinlikler)
            val offset = first.dayOfWeek.value - 1
            val weeks = (offset + selected.lengthOfMonth() + 6) / 7
            // Compact (2-row) widgets keep month navigation and the next appointment readable.
            // Taller variants reveal category filters, then the full calendar when it fits.
            val showFilters = height >= 135
            visible(R.id.ay_filters, showFilters)
            visible(R.id.ay_filters2, showFilters && ikiSira)
            val showBaglam = baglam != null && height >= 118
            val baglamTall = baglam != null && baglam.ust.length > ((width - 52) / 6.8).toInt()
            visible(R.id.ay_baglam, showBaglam)
            if (baglam != null) {
                setImageViewResource(R.id.ay_baglam_simge, baglam.icon)
                text(R.id.ay_baglam_ust, baglam.ust)
                text(R.id.ay_baglam_alt, baglam.alt)
                setContentDescription(R.id.ay_baglam, baglam.ust + ", " + baglam.alt)
                link(context, R.id.ay_baglam, 7105, baglam.route.takeIf { calendarRoute.matches(it) || sportsRoute.matches(it) || it == "finans/onay" || it.startsWith("ajanda/takvim?gun=") } ?: "otag")
            }
            val chrome = 20 + 5 + 36 + 32  // 2.73: kök dolgu 10dp + (if (showFilters) (if (ikiSira) 62 else 32) else 0) + (if (showBaglam) (if (baglamTall) 60 else 44) else 0)
            val calendarSize = (weeks + 1) * 18
            // 2.34/2.71: ay ızgarası altında en az 2 kayıt sığıyorsa gösterilir (döviz satırı + iki sıra kategori çipleri yer kaplıyor)
            val showCalendar = height >= chrome + calendarSize + 6 + 18 + minOf(2, rows.size) * 42
            visible(R.id.ay_gunler, showCalendar)
            val used = chrome + (if (showCalendar) calendarSize else 0)
            val summaryFits = height >= used + 18 + 4
            val showSummary = summaryFits && (rows.isEmpty() || showCalendar || height >= used + 18 + 38 + 4)
            visible(R.id.ay_ozet, showSummary)
            if (showCalendar) {
                val days = monthRows.filter { state.showsChip(Program.chipOf(it)) }.map { it.line("date") }.toSet()
                val weekdays = listOf("Pt", "Sa", "Ça", "Pe", "Cu", "Ct", "Pa")
                for (week in -1 until weeks) {
                    val line = RemoteViews(context.packageName, R.layout.widget_ay_hafta)
                    for (column in 0..6) {
                        val date = first.plusDays((week * 7 + column - offset).toLong())
                        val inMonth = YearMonth.from(date) == selected
                        val cell = RemoteViews(context.packageName, R.layout.widget_ay_gun)
                        cell.text(R.id.ay_gun, when {
                            week == -1 -> weekdays[column]
                            !inMonth -> ""
                            date.toString() in days -> "${date.dayOfMonth}·"
                            else -> date.dayOfMonth.toString()
                        })
                        if (week >= 0 && inMonth) {
                            if (date == today) cell.setInt(R.id.ay_gun, "setBackgroundResource", R.drawable.tw_kart)
                            cell.setContentDescription(R.id.ay_gun, dateHeading.format(date) + if (date.toString() in days) ", etkinlik var" else "")
                            cell.link(context, R.id.ay_gun, 7110 + date.dayOfMonth, "ajanda/takvim?gun=$date")
                        }
                        line.addView(R.id.ay_hafta, cell)
                    }
                    addView(R.id.ay_gunler, line)
                }
            }
            val space = height - chrome - (if (showCalendar) calendarSize else 0) - (if (showSummary) 18 else 0)
            // 2.34: kayıt yüksekliği = başlık (1–2 satır × 15dp) + tarih/saat 11 + yer 11 (varsa) + tür 10 + boşluk 6
            var limit = 0; var used2 = 0
            for (event in rows) {
                val spor = event.line("kind") in listOf("football", "basketball")
                val baslik = if (twoLines(if (hidden && !spor) "Randevu" else event.line("title"))) 30 else 15
                val yerVar = if (spor) event.line("venue").isNotEmpty() else !hidden && event.line("place").isNotEmpty()
                val h = 4 + baslik + 11 + (if (yerVar) 11 else 0) + 10
                if (used2 + h > space || limit >= 10) break
                used2 += h; limit++
            }
            text(R.id.ay_ozet, when {
                rows.isNotEmpty() -> "${rows.size} etkinlik · ${minOf(limit, rows.size)} gösteriliyor"
                state.filters == 0 -> "Tüm filtreler kapalı · bir simgeye dokun"
                data.has("ayRandevu") || data.has("aySpor") -> "Bu ay seçilen filtrelerde kayıt yok"
                else -> "Programı almak için TAMGA’yı aç"
            })
            for ((index, event) in rows.take(limit).withIndex()) {
                val eventView = programSatiri(context, event, hidden, 7150 + index, R.layout.widget_ay_etkinlik)
                addView(R.id.ay_etkinlikler, eventView)
            }
        }
    }
}

class GarajSaglikWidget : TamgaHomeWidget() {
    override fun buildViews(context: Context, data: JSONObject, hidden: Boolean, height: Int): RemoteViews {
        val car = data.optJSONObject("arac")
        val health = data.optJSONObject("saglik")
        val base = car?.optDouble("capaKm", 0.0) ?: 0.0
        val odometer = if (base > 0 && base.isFinite()) {
            val anchor = car?.optLong("capaT") ?: 0
            val trips = TripStore.all(context)
            val distance = (0 until trips.length()).sumOf { index ->
                val trip = trips.optJSONObject(index)
                if (trip != null && trip.optLong("start") >= anchor) trip.optDouble("km", 0.0) else 0.0
            }
            number(base + distance) + " km"
        } else "— km"
        val steps = health?.optInt("adim", -1)?.takeIf { it >= 0 && health.line("date") == LocalDate.now(seoul).toString() }
        return RemoteViews(context.packageName, if (height >= 190) R.layout.widget_garaj_large else R.layout.widget_garaj).apply {
            // 2.15: yenile düğmesi için başlık hep görünür; dar widget'ta inceltilir.
            visible(R.id.tw_header, true)
            if (height < 125 && android.os.Build.VERSION.SDK_INT >= 31) setViewLayoutHeight(R.id.tw_header, 20f, android.util.TypedValue.COMPLEX_UNIT_DIP)
            val refreshed = TamgaWidgetData.refreshedAt(context).takeIf { it > 0 && System.currentTimeMillis() - it < 12 * 3600_000L }
            text(R.id.g_yenile, refreshed?.let { "⟳ " + DateTimeFormatter.ofPattern("HH:mm").withZone(seoul).format(Instant.ofEpochMilli(it)) } ?: "⟳")
            setOnClickPendingIntent(R.id.g_yenile, PendingIntent.getActivity(context, 7209,
                Intent(context, WidgetYenileActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_NO_ANIMATION),
                PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT))
            if (height >= 190) {
                val model = car.line("ad", "Araç").trim()
                val isTorres = model.contains("torres", ignoreCase = true)
                val vehicleName = when {
                    hidden -> "GARAJ"
                    model.length > 0 && model != "Araç" -> model
                    else -> "KGM New Torres"
                }
                text(R.id.g_hero_name, vehicleName)
                text(R.id.g_hero_sub, when {
                    hidden -> "Araç ayrıntıları gizli"
                    isTorres -> "2027  /  1.5 GASOLINE"
                    else -> "KİLOMETRE  ·  YAKIT  ·  AKTİVİTE"
                })
                setImageViewResource(R.id.g_hero_art, if (isTorres && !hidden) R.drawable.tw_torres_photo else R.drawable.tw_art_arac)
            }
            // Protect key figures from clipping in a two-row launcher cell.
            if (height < 125) {
                setTextViewTextSize(R.id.g_km, android.util.TypedValue.COMPLEX_UNIT_SP, 17f)
                setTextViewTextSize(R.id.g_adim, android.util.TypedValue.COMPLEX_UNIT_SP, 14f)
            }
            text(R.id.g_ad, if (hidden) "Araç" else car.line("ad", "Araç kilometresi"))
            text(R.id.g_km, if (hidden) "Garajı aç" else odometer)
            text(R.id.g_yakit, if (hidden) "Araç ayrıntıları gizli" else car.line("yakit", "Son yakıt kaydı yok"))
            text(R.id.g_adim, if (hidden) "Aktiviteyi aç" else steps?.let { number(it) + " adım" } ?: "— adım")
            text(R.id.g_uyku, if (hidden) "Sağlık ayrıntıları gizli" else health.line("uyku", "Uyku kaydı yok"))
            link(context, R.id.tw_root, 7200, "arac/guncel")
            if (height >= 190) link(context, R.id.tw_hero, 7203, "arac/guncel")
            link(context, R.id.g_arac, 7201, "arac/guncel")
            link(context, R.id.g_saglik, 7202, "saglik/aktivite")
        }
    }

    // 2.35 · 2×2: tek kart — km, yakıt ve bugünkü adım alt alta
    override fun RemoteViews.darUygula(context: Context, data: JSONObject, hidden: Boolean) {
        visible(R.id.g_saglik, false)
        visible(R.id.g_ara, false)
        visible(R.id.g_car_art, false)
        if (hidden) return
        val health = data.optJSONObject("saglik")
        val steps = health?.optInt("adim", -1)?.takeIf { it >= 0 && health.line("date") == LocalDate.now(seoul).toString() }
        val car = data.optJSONObject("arac")
        text(R.id.g_yakit, car.line("yakit", "Son yakıt kaydı yok") + "\n" + (steps?.let { number(it) + " adım" } ?: "— adım"))
        setInt(R.id.g_yakit, "setMaxLines", 3)
    }
}

/** 2.30 · BÖRÜ / hızlı işlem widget'ı kutuları. Sıra ve seçim widget başına `WidgetPrefs` "eylemler" (virgüllü anahtarlar). */
object HizliEylem {
    data class Eylem(val key: String, val simge: String, val ad: String, val route: String, val eylem: String? = null)
    val HEPSI = listOf(
        Eylem("kamera", "◉", "Fotoğraf çek", "ekle", "boru-kamera"),
        Eylem("dosya", "▤", "Dosya seç", "ekle", "boru-dosya"),
        Eylem("yazi", "✎", "Yazı / elle", "ekle", "boru-yazi"),
        Eylem("onay", "", "Onay bekleyen", "finans/onay"),
        Eylem("harcama", "₩", "Harcama ekle", "ekle", "form-exp"),
        Eylem("randevu", "◷", "Randevu ekle", "ekle", "form-cal"),
        Eylem("yakit", "⛽", "Yakıt ekle", "ekle", "form-fuel"),
        Eylem("not", "✐", "Not ekle", "ekle", "note-new"),
        Eylem("takvim", "▦", "Takvim", "ajanda/takvim"),
        Eylem("duzenli", "↻", "Düzenli ödemeler", "finans/duzenli"),
        Eylem("harcamalar", "≡", "Harcamalar", "finans/harcamalar"),
        Eylem("garaj", "◈", "Garaj", "arac"),
        Eylem("saglik", "✚", "Sağlık", "saglik"),
        Eylem("radar", "⌖", "Seul Radarı", "ajanda/radar"),
        Eylem("serencebey", "⚽", "Serencebey", "spor"),
    )
    const val VARSAYILAN = "kamera,dosya,yazi,onay"
    const val EN_COK = 6
    /** Kayıtlı seçim → kutular (bilinmeyen anahtarlar atlanır, tekrar yok, en çok 6; boşsa varsayılan). */
    fun cozumle(kayit: String): List<Eylem> {
        val secim = kayit.split(',').map { it.trim() }.distinct().mapNotNull { k -> HEPSI.firstOrNull { it.key == k } }.take(EN_COK)
        return secim.ifEmpty { cozumle(VARSAYILAN) }
    }
    fun secili(context: Context, id: Int) = cozumle(WidgetPrefs.get(context, id, "eylemler", VARSAYILAN))
    /** n kutunun iki satıra dağılımı: üst satır ceil(n/2), alt satır kalan (en çok 3 + 3). */
    fun dagilim(n: Int): Pair<Int, Int> { val ust = minOf(3, (n + 1) / 2); return ust to minOf(3, n - ust) }
}

class HizliWidget : TamgaHomeWidget() {
    private val slot = intArrayOf(R.id.h_s0, R.id.h_s1, R.id.h_s2, R.id.h_s3, R.id.h_s4, R.id.h_s5)
    private val ikon = intArrayOf(R.id.h_p0, R.id.h_p1, R.id.h_p2, R.id.h_p3, R.id.h_p4, R.id.h_p5)
    private val ad = intArrayOf(R.id.h_l0, R.id.h_l1, R.id.h_l2, R.id.h_l3, R.id.h_l4, R.id.h_l5)
    private val kisa = intArrayOf(R.id.h_k0, R.id.h_k1, R.id.h_k2, R.id.h_k3)

    override fun buildViews(context: Context, data: JSONObject, hidden: Boolean, height: Int): RemoteViews =
        viewsForId(context, data, hidden, height, 0)

    private var darIzgara = false

    // 2.35 · 2×2: iki satır × iki kutu (seçilenlerin ilk dördü), yazılar biraz küçük
    override fun viewsForSize(context: Context, data: JSONObject, hidden: Boolean, width: Int, height: Int, id: Int): RemoteViews {
        darIzgara = dar(width)
        return try { viewsForId(context, data, hidden, height, id).apply {
            // 2.62: kutular kare — ölçü genişlik/yükseklikten, dokunma hedefi en az 56dp.
            if (height >= 110 && width > 0 && android.os.Build.VERSION.SDK_INT >= 31) {
                val cols = if (darIzgara) 2 else 3
                val cell = minOf((width - 24) / cols, (height - 24) / 2).coerceIn(56, 120).toFloat()
                for (n in slot.indices) {
                    setViewLayoutWidth(slot[n], cell, android.util.TypedValue.COMPLEX_UNIT_DIP)
                    setViewLayoutHeight(slot[n], cell, android.util.TypedValue.COMPLEX_UNIT_DIP)
                }
            }
            if (darIzgara && height >= 110) for (n in ad.indices)
                setTextViewTextSize(ad[n], android.util.TypedValue.COMPLEX_UNIT_SP, 11f)
        } } finally { darIzgara = false }
    }

    override fun viewsForId(context: Context, data: JSONObject, hidden: Boolean, height: Int, id: Int): RemoteViews {
        val eylemler = if (id == 0) HizliEylem.cozumle(HizliEylem.VARSAYILAN) else HizliEylem.secili(context, id)
        val pending = data.optInt("onay", -1)
        val sayi = if (pending < 0) "—" else number(pending)
        // Aynı işlemi taşıyan iki widget'ın dokunuşları karışmasın: istek kodu widget + kutu
        fun kod(n: Int) = 7300 + n + (id and 0xFFFF) * 16
        val expanded = height >= 110
        return RemoteViews(context.packageName, if (expanded) R.layout.widget_hizli else R.layout.widget_hizli_kisa).apply {
            if (!expanded) {
                for (n in kisa.indices) {
                    val e = eylemler.getOrNull(n)?.takeIf { !darIzgara || n < 2 }
                    visible(kisa[n], e != null)
                    if (e == null) continue
                    text(kisa[n], (if (e.key == "onay") sayi else e.simge) + " " + e.ad)
                    link(context, kisa[n], kod(n), e.route, e.eylem)
                }
                return@apply
            }
            val (ust, alt) = if (darIzgara) minOf(2, eylemler.size).let { it to minOf(2, eylemler.size - it) } else HizliEylem.dagilim(eylemler.size)
            visible(R.id.h_r1, alt > 0)
            val yer = (0 until ust).toList() + (3 until 3 + alt).toList()
            for (n in slot.indices) visible(slot[n], n in yer)
            for ((i, n) in yer.withIndex()) {
                val e = eylemler[i]
                WidgetIkonlar.bitmap("hz_" + e.key)?.let { setImageViewBitmap(ikon[n], it) }
                text(ad[n], if (e.key == "onay") e.ad + " (" + sayi + ")" else e.ad)
                link(context, slot[n], kod(n), e.route, e.eylem)
            }
        }
    }
}

class DefterdarWidget : TamgaHomeWidget() {
    override fun buildViews(context: Context, data: JSONObject, hidden: Boolean, height: Int): RemoteViews {
        val today = LocalDate.now(seoul)
        val next = data.optJSONObject("abonelik").takeIf { isCurrent(it, Instant.now(), today) }
        val pending = data.optInt("onay", -1)
        return RemoteViews(context.packageName, if (height >= 190) R.layout.widget_defterdar_large else R.layout.widget_defterdar).apply {
            visible(R.id.tw_header, height >= 125)
            if (height < 125) {
                setTextViewTextSize(R.id.d_count, android.util.TypedValue.COMPLEX_UNIT_SP, 21f)
                setTextViewTextSize(R.id.d_next, android.util.TypedValue.COMPLEX_UNIT_SP, 11f)
            }
            text(R.id.d_count, if (pending < 0) "—" else number(pending))
            // 2.14: onay kuyruğunun tür dağılımı ve vergi iadesi son günü
            val dagilim = Program.onayDagilim(data)
            text(R.id.d_label, if (pending > 0 && dagilim.isNotEmpty()) dagilim else "Onay bekleyen")
            val vergi = Program.vergiSonGun(today)
            text(R.id.d_status, when {
                vergi != null -> "● VERGİ İADESİ SON GÜN " + vergi.format(dateSmall).uppercase(turkish)
                pending < 0 -> "VERİ BEKLENİYOR"
                pending == 0 -> "✓ İŞLEMLER TAMAM"
                else -> "● İŞLEM GEREKİYOR"
            })
            setTextColor(R.id.d_status, if (pending > 0 || vergi != null) 0xFFD8BA86.toInt() else 0xFFA5AEB8.toInt())
            visible(R.id.d_status, height >= 118)
            text(R.id.d_next, if (hidden) "Düzenli ödemeler" else next.line("title", "Düzenli ödemeler"))
            text(R.id.d_date, if (next != null) eventTime(next, today) + " · " +
                (if (next.line("status") == "ending") "Erişim bitişi" else "Ödeme") else "Takvimi aç")
            link(context, R.id.tw_root, 7400, "finans/duzenli")
            if (height >= 190) link(context, R.id.tw_hero, 7403, "finans/duzenli")
            link(context, R.id.d_onay, 7401, "finans/onay")
            val id = next.line("id").takeIf { !hidden && it.matches(Regex("[a-f0-9]{64}")) }
            link(context, R.id.d_duzenli, 7402, if (id != null) "finans/duzenli?abonelik=$id" else "finans/duzenli")
        }
    }

    // 2.35 · 2×2: yalnız onay kartı (sayı, tür dağılımı, durum)
    override fun RemoteViews.darUygula(context: Context, data: JSONObject, hidden: Boolean) {
        visible(R.id.d_duzenli, false)
        visible(R.id.d_ara, false)
        visible(R.id.tw_header, false)
        visible(R.id.d_status, true)
    }
}

class MacGunuWidget : TamgaHomeWidget() {
    private val actionName = "com.tamga.otag.action.MAC_WIDGET"
    private val modes = listOf("ikisi", "futbol", "basketbol")

    // Başlığa dokununca dal filtresi döner: İkisi → Futbol → Basketbol. Seçim widget başına saklanır.
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != actionName) { super.onReceive(context, intent); return }
        val id = intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID)
        val manager = AppWidgetManager.getInstance(context)
        if (id !in manager.getAppWidgetIds(ComponentName(context, MacGunuWidget::class.java))) return
        val current = TamgaWidgetData.macMode(context, id)
        TamgaWidgetData.saveMacMode(context, id, modes[(modes.indexOf(current) + 1).mod(modes.size)])
        onUpdate(context, manager, intArrayOf(id))
    }

    override fun onDeleted(context: Context, ids: IntArray) = TamgaWidgetData.deleteMonthStates(context, ids)

    override fun viewsForId(context: Context, data: JSONObject, hidden: Boolean, height: Int, id: Int) =
        macViews(context, data, height, id, TamgaWidgetData.macMode(context, id))

    override fun buildViews(context: Context, data: JSONObject, hidden: Boolean, height: Int) =
        macViews(context, data, height, AppWidgetManager.INVALID_APPWIDGET_ID, "ikisi")

    private fun macViews(context: Context, data: JSONObject, height: Int, id: Int, mode: String): RemoteViews {
        val now = Instant.now()
        val today = LocalDate.now(seoul)
        return RemoteViews(context.packageName, if (height >= 190) R.layout.widget_mac_large else R.layout.widget_mac).apply {
            visible(R.id.tw_header, height >= 125)
            if (height < 125) {
                setTextViewTextSize(R.id.m_f_ad, android.util.TypedValue.COMPLEX_UNIT_SP, 12f)
                setTextViewTextSize(R.id.m_b_ad, android.util.TypedValue.COMPLEX_UNIT_SP, 12f)
                setTextViewTextSize(R.id.m_f_saat, android.util.TypedValue.COMPLEX_UNIT_SP, 9f)
                setTextViewTextSize(R.id.m_b_saat, android.util.TypedValue.COMPLEX_UNIT_SP, 9f)
            }
            val header = Intent(context, MacGunuWidget::class.java).setAction(actionName)
                .setData(Uri.Builder().scheme("tamga-widget").authority("mac").appendPath(id.toString()).build())
                .putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id)
            setOnClickPendingIntent(R.id.tw_header, PendingIntent.getBroadcast(context, 7590 + id.coerceAtLeast(0) % 1000, header,
                PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT))
            text(R.id.m_baslik, "SIRADAKİ MAÇLAR  ·  " + when (mode) { "futbol" -> "FUTBOL"; "basketbol" -> "BASKETBOL"; else -> "İKİSİ" } + "  ▾")
            if (mode != "ikisi") visible(R.id.tw_header, true)
            visible(R.id.m_f, mode != "basketbol")
            visible(R.id.m_b, mode != "futbol")
            val spor = Program.olaylar(data).filter { it.isSport && !it.date.isBefore(today) }
            fun match(key: String, sport: String, panel: Int, name: Int, stamp: Int, request: Int) {
                val event = data.optJSONObject(key).takeIf { isCurrent(it, now, today) }
                val icon = if (sport == "f") R.id.m_f_ikon else R.id.m_b_ikon
                setImageViewResource(icon, Program.orgIcon(event.line("org"))
                    ?: if (sport == "f") R.drawable.tw_kat_futbol else R.drawable.tw_kat_basketbol)
                // Tek dal seçiliyken genişleyen kartta bir sonraki maç da görünür.
                val sonra = if (sport == "f") R.id.m_f_sonra else R.id.m_b_sonra
                val kind = if (sport == "f") "football" else "basketball"
                val second = spor.filter { it.sport == kind && it.title != event.line("title") }.firstOrNull {
                    it.date.toString() > event.line("date", today.toString())
                }
                visible(sonra, mode != "ikisi" && second != null)
                if (second != null) text(sonra, "Sonra: ${second.title} · ${second.date.format(dateSmall)}" +
                    Program.orgAd(second.org).let { if (it.isEmpty()) "" else " · $it" })
                val kickoff = event?.optLong("kickoff") ?: 0
                val label = when {
                    event == null -> "Fikstürü aç"
                    kickoff > 0 && kickoff <= now.toEpochMilli() -> "Maç saati geçti"
                    kickoff > 0 -> {
                        val days = java.time.temporal.ChronoUnit.DAYS.between(today, Instant.ofEpochMilli(kickoff).atZone(seoul).toLocalDate())
                        val countdown = when {
                            days >= 2 -> "$days gün kaldı"
                            days == 1L -> "Yarın"
                            else -> "Bugün"
                        }
                        dateTimeSmall.format(Instant.ofEpochMilli(kickoff)) + " · " + countdown
                    }
                    else -> eventTime(event, today) + " · Saat belirsiz"
                }
                text(name, event.line("title", "Sıradaki maç"))
                // 2.74: maç kartında iki takımın logosu; tarih satırı küçültüldü (düzen dosyası).
                val logos = WidgetData.json(context)
                val rival = event.line("title").split(" – ", " - ").map { it.trim() }
                    .firstOrNull { it.isNotEmpty() && !it.contains("Beşiktaş", ignoreCase = true) }.orEmpty()
                val sportName = if (sport == "f") "futbol" else "basketbol"
                val bjkLogo = if (sport == "f") R.id.m_f_logo_bjk else R.id.m_b_logo_bjk
                val rivalLogo = if (sport == "f") R.id.m_f_logo_rakip else R.id.m_b_logo_rakip
                WidgetData.bitmap(context, WidgetData.logoPath(logos, "Beşiktaş", sportName))
                    ?.let { setImageViewBitmap(bjkLogo, it) }
                val rivalBmp = if (rival.isEmpty()) null
                    else WidgetData.bitmap(context, WidgetData.logoPath(logos, rival, sportName))
                if (rivalBmp != null) setImageViewBitmap(rivalLogo, rivalBmp)
                visible(rivalLogo, rivalBmp != null)
                val org = Program.orgAd(event.line("org"))
                text(stamp, if (event != null && org.isNotEmpty() && height >= 125) "$label · $org" else label)
                val place = if (sport == "f") R.id.m_f_yer else R.id.m_b_yer
                val venue = event.line("venue").ifBlank {
                    when (event?.opt("home")) { true -> "İç saha"; false -> "Deplasman"; else -> "" }
                }
                visible(place, venue.isNotBlank())
                text(place, venue)
                val route = event.line("route").takeIf { sportsRoute.matches(it) && it.startsWith("$sport-") } ?: "$sport-fikstur"
                link(context, panel, request, route)
            }
            link(context, R.id.tw_root, 7500, "spor")
            if (height >= 190) link(context, R.id.tw_hero, 7503, "spor")
            match("futbol", "f", R.id.m_f, R.id.m_f_ad, R.id.m_f_saat, 7501)
            match("basketbol", "b", R.id.m_b, R.id.m_b_ad, R.id.m_b_saat, 7502)
        }
    }
}

class SaatlerWidget : TamgaHomeWidget() {
    // 2.37: hava durumu arka planda saatte bir çekilir (HavaWorker); widget güncellenirken eskiyse yenisi istenir.
    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
        super.onUpdate(context, manager, ids)
        runCatching { Hava.planla(context) }
    }

    // 2.35 · 2×2: Seul ve Ankara (2.47) alt alta (widget_saatler_dar)
    override fun viewsForSize(context: Context, data: JSONObject, hidden: Boolean, width: Int, height: Int, id: Int): RemoteViews =
        if (dar(width)) RemoteViews(context.packageName, R.layout.widget_saatler_dar).apply {
            link(context, R.id.tw_root, 7601, "otag")
            havaYaz(context, kisa = true)
        }
        else buildViews(context, data, hidden, height)

    override fun buildViews(context: Context, data: JSONObject, hidden: Boolean, height: Int) =
        RemoteViews(context.packageName, R.layout.widget_saatler).apply {
            visible(R.id.tw_header, height >= 125)
            link(context, R.id.tw_root, 7601, "otag")
            havaYaz(context, kisa = false)
        }

    /** 2.37: her şehrin kartında simge, anlık sıcaklık ve günün en düşük / en yüksek değeri. Dar düzende yalnız simge + derece. */
    private fun RemoteViews.havaYaz(context: Context, kisa: Boolean) {
        for ((sehir, view) in listOf("seul" to R.id.s_seul_hava, "ank" to R.id.s_ank_hava)) {
            val ozet = Hava.ozet(context, sehir)
            text(view, if (!kisa) ozet else if (ozet.startsWith("Hava")) "" else ozet.substringBefore("  ·"))
        }
    }
}
