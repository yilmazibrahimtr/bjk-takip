package com.bjk.takip

import android.content.Context
import android.widget.RemoteViews
import org.json.JSONObject
import java.time.LocalDate
import java.time.ZonedDateTime
import java.time.format.DateTimeFormatter
import java.time.temporal.ChronoUnit
import java.util.Locale

private val shortDate = DateTimeFormatter.ofPattern("d MMM", Locale.forLanguageTag("tr-TR"))
private val calendarRecord = Regex("""ajanda/takvim\?gun=\d{4}-\d{2}-\d{2}&randevu=\d+""")
private val deadlineRecord = Regex("""(?:ajanda/uyarilar|kasa/belgeler|kasa/teknoloji|arac/bakim|seyahat/planlar)(?:\?kayit=[\w-]{1,80})?""")

abstract class TakipWidget : TamgaHomeWidget() {
    protected data class Card(val title: String, val detail: String, val date: String, val icon: Int,
                              val route: String, val important: Boolean = false)

    protected fun panel(context: Context, height: Int, title: String, detail: String, icon: Int,
                        route: String, request: Int, cards: List<Card>, empty: String): RemoteViews {
        val rows = cards.take(((height - 44) / 44).coerceIn(1, 5))
        return RemoteViews(context.packageName, R.layout.widget_takip).apply {
            text(R.id.takip_title, title)
            text(R.id.takip_detail, detail)
            text(R.id.takip_empty, empty)
            setImageViewResource(R.id.takip_icon, icon)
            visible(R.id.takip_empty, rows.isEmpty())
            removeAllViews(R.id.takip_rows)
            link(context, R.id.takip_header, request, route)
            link(context, R.id.takip_empty, request, route)
            rows.forEachIndexed { index, card ->
                val row = RemoteViews(context.packageName, R.layout.widget_takip_satir).apply {
                    text(R.id.takip_row_title, card.title)
                    text(R.id.takip_row_detail, card.detail)
                    text(R.id.takip_row_date, card.date)
                    setImageViewResource(R.id.takip_row_icon, card.icon)
                    if (card.important) setTextColor(R.id.takip_row_date, context.getColor(R.color.tw_urgent))
                    link(context, R.id.takip_card, request + index + 1, card.route)
                }
                addView(R.id.takip_rows, row)
            }
        }
    }
}

class ElcilikProgramWidget : TakipWidget() {
    override fun buildViews(context: Context, data: JSONObject, hidden: Boolean, height: Int): RemoteViews =
        schedule(context, data, hidden, height, ZonedDateTime.now(Program.zone))

    internal fun schedule(context: Context, data: JSONObject, hidden: Boolean, height: Int, now: ZonedDateTime): RemoteViews {
        val today = now.toLocalDate()
        val cards = Program.olaylar(data).filter { event ->
            !event.done && !event.isSport && (Program.bit(event.chip) and Program.GOREV) != 0 &&
                event.date in today..today.plusDays(6) && when {
                    event.end != null -> event.endAt?.isAfter(now) == true
                    event.start != null -> event.startAt?.isBefore(now) == false
                    else -> true
                }
        }.map { event ->
            val date = when (event.date) {
                today -> "Bugün"
                today.plusDays(1) -> "Yarın"
                else -> event.date.format(shortDate)
            }
            val underway = event.end != null && event.startAt?.isBefore(now) == true
            val time = when {
                underway -> "Sürüyor"
                event.start != null -> Program.hhmm(event.start)
                else -> "Gün boyu"
            }
            val dayRoute = "ajanda/takvim?gun=${event.date}"
            Card(
                if (hidden) "İş randevusu" else event.title,
                if (hidden) "Elçilik programı" else event.place.ifBlank { event.label },
                "$date\n$time", if (hidden) R.drawable.tw_art_embassy else event.icon,
                event.route.takeIf { !hidden && calendarRecord.matches(it) } ?: dayRoute, underway
            )
        }
        val empty = if (data.has("ayRandevu")) "Önümüzdeki 7 gün için iş randevusu yok." else "Programı yüklemek için TAMGA’yı aç."
        return panel(context, height, "Elçilik programı", "Önümüzdeki 7 gün · KST", R.drawable.tw_art_embassy,
            "ajanda/takvim?gun=$today", 8310, cards, empty)
    }
}

class SonTarihlerWidget : TakipWidget() {
    override fun buildViews(context: Context, data: JSONObject, hidden: Boolean, height: Int): RemoteViews =
        dates(context, data, hidden, height, LocalDate.now(Program.zone))

    internal fun dates(context: Context, data: JSONObject, hidden: Boolean, height: Int, today: LocalDate): RemoteViews {
        val snapshot = data.optJSONObject("tarihler")
        val rows = snapshot?.optJSONArray("rows")
        val cards = (0 until (rows?.length() ?: 0)).mapNotNull { index ->
            val item = rows?.optJSONObject(index) ?: return@mapNotNull null
            val date = runCatching { LocalDate.parse(item.optString("date")) }.getOrNull() ?: return@mapNotNull null
            val left = ChronoUnit.DAYS.between(today, date)
            if (left > 30) return@mapNotNull null
            val route = item.optString("route").takeIf(deadlineRecord::matches) ?: "ajanda/uyarilar"
            val (label, icon) = when (route.substringBefore('/')) {
                "kasa" -> "Belge veya garanti" to R.drawable.tw_kat_sahsi
                "arac" -> "Bakım veya sigorta" to R.drawable.tw_art_arac
                "seyahat" -> "Vize veya evrak" to R.drawable.tw_kat_sahsi
                else -> "Hatırlatma" to R.drawable.tw_art_appointment
            }
            val whenLabel = when {
                left < 0 -> "${-left} gün geçti"
                left == 0L -> "Bugün"
                left == 1L -> "Yarın"
                else -> "$left gün kaldı"
            }
            Card(if (hidden) "Son tarih" else item.optString("title", label), if (hidden) "Hatırlatma" else label,
                "${date.format(shortDate)}\n$whenLabel", if (hidden) R.drawable.tw_art_appointment else icon,
                if (hidden) "ajanda/uyarilar" else route, left <= 0)
        }
        val empty = if (snapshot == null) "Son tarihleri görmek için TAMGA’da arşivi aç." else "Geciken veya 30 gün içinde yaklaşan kayıt yok."
        return panel(context, height, "Son tarihler", "Gecikenler ve önümüzdeki 30 gün", R.drawable.tw_art_appointment,
            "ajanda/uyarilar", 8320, cards, empty)
    }
}
