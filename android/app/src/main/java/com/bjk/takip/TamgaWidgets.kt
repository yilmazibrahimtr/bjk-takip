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
        if (json.length > 32_768) return
        val update = runCatching { JSONObject(json) }.getOrNull() ?: return
        val snapshot = get(context)
        for (key in listOf("ajanda", "ilacAdet", "ilacKilitli", "gun", "arac", "saglik", "onay", "abonelik", "futbol", "basketbol", "ayRandevu", "aySpor")) {
            if (update.has(key)) snapshot.put(key, update.get(key))
        }
        // Older snapshots included medication names. Only a daily count is needed here.
        snapshot.remove("ilac")
        snapshot.put("upd", System.currentTimeMillis())
        preferences(context).edit().putString("snap", snapshot.toString()).apply()
        updateAll(context)
    }

    internal fun providers(): List<TamgaHomeWidget> = listOf(
        BugunWidget(), GarajSaglikWidget(), HizliWidget(), DefterdarWidget(), MacGunuWidget(), SaatlerWidget()
    )

    fun updateAll(context: Context) {
        val manager = AppWidgetManager.getInstance(context)
        for (provider in providers()) {
            val ids = manager.getAppWidgetIds(ComponentName(context, provider.javaClass))
            if (ids.isNotEmpty()) provider.onUpdate(context, manager, ids)
        }
    }
}

abstract class TamgaHomeWidget : AppWidgetProvider() {
    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
        val data = TamgaWidgetData.get(context)
        val hidden = TamgaWidgetData.isPrivate(context)
        for (id in ids) {
            val options = manager.getAppWidgetOptions(id)
            val height = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT).takeIf { it > 0 } ?: 145
            manager.updateAppWidget(id, buildViews(context, data, hidden, height))
        }
    }

    override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, id: Int, options: Bundle) {
        onUpdate(context, manager, intArrayOf(id))
    }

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
        setOnClickPendingIntent(view, PendingIntent.getActivity(context, request, intent,
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT))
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

class BugunWidget : TamgaHomeWidget() {
    override fun buildViews(context: Context, data: JSONObject, hidden: Boolean, height: Int): RemoteViews {
        val today = LocalDate.now(seoul)
        val first = today.withDayOfMonth(1)
        val rows = listOf("ayRandevu", "aySpor").flatMap { key ->
            val array = data.optJSONArray(key)
            (0 until (array?.length() ?: 0)).mapNotNull { array?.optJSONObject(it) }
        }.filter { day(it.line("date"))?.let { date -> date.month == today.month && date.year == today.year } == true }
            .sortedWith(compareBy({ it.line("date") < today.toString() }, { it.line("date") }, { it.line("time") }))
        return RemoteViews(context.packageName, R.layout.widget_bugun).apply {
            text(R.id.ay_baslik, first.format(DateTimeFormatter.ofPattern("MMMM yyyy", turkish)).replaceFirstChar { it.titlecase(turkish) })
            link(context, R.id.tw_root, 7100, "ajanda/takvim?ay=" + first.toString().take(7))
            link(context, R.id.ay_header, 7101, "ajanda/takvim?ay=" + first.toString().take(7))
            removeAllViews(R.id.ay_gunler)
            removeAllViews(R.id.ay_etkinlikler)
            val offset = first.dayOfWeek.value - 1
            val weeks = (offset + today.lengthOfMonth() + 6) / 7
            val showCalendar = height >= 76 + (weeks + 1) * 20
            visible(R.id.ay_gunler, showCalendar)
            if (showCalendar) {
                val days = rows.map { it.line("date") }.toSet()
                val weekdays = listOf("Pt", "Sa", "Ça", "Pe", "Cu", "Ct", "Pa")
                for (week in -1 until weeks) {
                    val line = RemoteViews(context.packageName, R.layout.widget_ay_hafta)
                    for (column in 0..6) {
                        val date = first.plusDays((week * 7 + column - offset).toLong())
                        val inMonth = date.month == first.month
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
            val space = height - 68 - if (showCalendar) (weeks + 1) * 20 else 0
            val limit = (space / 38).coerceIn(1, 10)
            text(R.id.ay_ozet, when {
                rows.isNotEmpty() -> "${rows.size} etkinlik · ${minOf(limit, rows.size)} gösteriliyor"
                data.has("ayRandevu") || data.has("aySpor") -> "Bu ay için gösterilecek kayıt yok"
                else -> "Programı almak için TAMGA’yı aç"
            })
            for ((index, event) in rows.take(limit).withIndex()) {
                val date = event.line("date")
                val kind = event.line("kind")
                val sport = kind == "football" || kind == "basketball"
                val eventView = RemoteViews(context.packageName, R.layout.widget_ay_etkinlik).apply {
                    val icon = when {
                        kind == "football" -> R.drawable.tw_art_football
                        kind == "basketball" -> R.drawable.tw_art_basketball
                        kind == "embassy" && !hidden -> R.drawable.tw_art_embassy
                        else -> R.drawable.tw_art_appointment
                    }
                    setImageViewResource(R.id.ay_simge, icon)
                    text(R.id.ay_ad, if (!sport && hidden) "Randevu" else event.line("title", "Etkinlik"))
                    val label = when (kind) {
                        "football" -> "Futbol"
                        "basketball" -> "Basketbol"
                        "embassy" -> if (hidden) "Randevu" else "Büyükelçilik"
                        else -> "Randevu"
                    }
                    text(R.id.ay_zaman, listOfNotNull(day(date)?.format(dateSmall), event.line("time").ifEmpty { null }, label).joinToString(" · "))
                    val route = event.line("route").takeIf { (sport && sportsRoute.matches(it)) || (!hidden && calendarRoute.matches(it)) }
                        ?: "ajanda/takvim?gun=$date"
                    link(context, R.id.ay_kayit, 7150 + index, route)
                }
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
        return RemoteViews(context.packageName, R.layout.widget_garaj).apply {
            text(R.id.g_ad, if (hidden) "Araç" else car.line("ad", "Araç kilometresi"))
            text(R.id.g_km, if (hidden) "Garajı aç" else odometer)
            text(R.id.g_yakit, if (hidden) "Araç ayrıntıları gizli" else car.line("yakit", "Son yakıt kaydı yok"))
            text(R.id.g_adim, if (hidden) "Aktiviteyi aç" else steps?.let { number(it) + " adım" } ?: "— adım")
            text(R.id.g_uyku, if (hidden) "Sağlık ayrıntıları gizli" else health.line("uyku", "Uyku kaydı yok"))
            link(context, R.id.tw_root, 7200, "arac/guncel")
            link(context, R.id.g_arac, 7201, "arac/guncel")
            link(context, R.id.g_saglik, 7202, "saglik/aktivite")
        }
    }
}

class HizliWidget : TamgaHomeWidget() {
    override fun buildViews(context: Context, data: JSONObject, hidden: Boolean, height: Int): RemoteViews {
        val expanded = height >= 96
        return RemoteViews(context.packageName, if (expanded) R.layout.widget_hizli else R.layout.widget_hizli_kisa).apply {
            link(context, R.id.h_fis, 7301, "ekle?islem=fis")
            link(context, R.id.h_harcama, 7302, "finans/harcamalar", "form-exp")
            if (expanded) {
                link(context, R.id.h_randevu, 7303, "ekle?islem=randevu")
                link(context, R.id.h_gorev, 7304, "ajanda/gorevler?yeni=1")
            }
        }
    }
}

class DefterdarWidget : TamgaHomeWidget() {
    override fun buildViews(context: Context, data: JSONObject, hidden: Boolean, height: Int): RemoteViews {
        val today = LocalDate.now(seoul)
        val next = data.optJSONObject("abonelik").takeIf { isCurrent(it, Instant.now(), today) }
        val pending = data.optInt("onay", -1)
        return RemoteViews(context.packageName, R.layout.widget_defterdar).apply {
            text(R.id.d_count, if (pending < 0) "—" else number(pending))
            text(R.id.d_label, "Onay bekleyen")
            text(R.id.d_next, if (hidden) "Düzenli ödemeler" else next.line("title", "Düzenli ödemeler"))
            text(R.id.d_date, if (next != null) eventTime(next, today) + " · " +
                (if (next.line("status") == "ending") "Erişim bitişi" else "Ödeme") else "Takvimi aç")
            link(context, R.id.tw_root, 7400, "finans/duzenli")
            link(context, R.id.d_onay, 7401, "finans/onay")
            val id = next.line("id").takeIf { !hidden && it.matches(Regex("[a-f0-9]{64}")) }
            link(context, R.id.d_duzenli, 7402, if (id != null) "finans/duzenli?abonelik=$id" else "finans/duzenli")
        }
    }
}

class MacGunuWidget : TamgaHomeWidget() {
    override fun buildViews(context: Context, data: JSONObject, hidden: Boolean, height: Int): RemoteViews {
        val now = Instant.now()
        val today = LocalDate.now(seoul)
        return RemoteViews(context.packageName, R.layout.widget_mac).apply {
            fun match(key: String, sport: String, panel: Int, name: Int, stamp: Int, request: Int) {
                val event = data.optJSONObject(key).takeIf { isCurrent(it, now, today) }
                val kickoff = event?.optLong("kickoff") ?: 0
                val label = when {
                    event == null -> "Fikstürü aç"
                    kickoff > 0 && kickoff <= now.toEpochMilli() -> "Maç saati geçti"
                    kickoff > 0 -> dateTimeSmall.format(Instant.ofEpochMilli(kickoff))
                    else -> eventTime(event, today) + " · Saat belirsiz"
                }
                text(name, event.line("title", "Sıradaki maç"))
                text(stamp, label)
                val route = event.line("route").takeIf { sportsRoute.matches(it) && it.startsWith("$sport-") } ?: "$sport-fikstur"
                link(context, panel, request, route)
            }
            link(context, R.id.tw_root, 7500, "spor")
            match("futbol", "f", R.id.m_f, R.id.m_f_ad, R.id.m_f_saat, 7501)
            match("basketbol", "b", R.id.m_b, R.id.m_b_ad, R.id.m_b_saat, 7502)
        }
    }
}

class SaatlerWidget : TamgaHomeWidget() {
    override fun buildViews(context: Context, data: JSONObject, hidden: Boolean, height: Int) =
        RemoteViews(context.packageName, R.layout.widget_saatler).apply {
            link(context, R.id.tw_root, 7601, "otag")
        }
}
