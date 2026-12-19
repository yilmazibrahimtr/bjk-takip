package com.bjk.takip

import android.Manifest
import android.app.AlarmManager
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import org.json.JSONArray
import org.json.JSONObject
import java.time.Duration
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId
import java.time.ZonedDateTime

/**
 * TAMGA 2.14 · widget'ların proaktif katmanı.
 * Takvim kategorileri (VAKANÜVİS 2.8) widget filtreleri, sıradaki iş kartı ve telefon hatırlatmaları
 * hepsi burada; veri yalnız telefondaki widget önbelleğinden (tamga_widget) okunur.
 */
internal object Program {
    val zone: ZoneId = ZoneId.of("Asia/Seoul")

    data class Chip(val key: String, val label: String, val icon: Int)

    /** Filtre düğmeleri: 7 takvim kategorisi + spor. Sıra = bit sırası (değiştirme: kayıtlı filtreler bozulur). */
    val CHIPS = listOf(
        Chip("buyukelci", "Büyükelçi / Dış Program", R.drawable.tw_kat_buyukelci),
        Chip("birlikte", "Yakın Koruma Görevi", R.drawable.tw_kat_birlikte),
        Chip("elcilik", "Elçilik Ziyareti", R.drawable.tw_kat_elcilik),
        Chip("atase", "Ataşe Unvanıyla Katılım", R.drawable.tw_kat_atase),
        Chip("sahsi", "Kişisel Plan", R.drawable.tw_kat_sahsi),
        Chip("doktor", "Doktor Randevusu", R.drawable.tw_kat_doktor),
        Chip("gebelik", "Gebelik Kontrolü", R.drawable.tw_kat_gebelik),
        Chip("spor", "Spor", R.drawable.tw_kat_futbol),
        Chip("sosyal", "Sosyal Aktivite", R.drawable.tw_kat_sahsi),
        Chip("milligun", "Milli Gün", R.drawable.tw_kat_buyukelci),
        Chip("resepsiyon", "Resepsiyon", R.drawable.tw_kat_birlikte),
    )
    const val ALL = 0x7FF
    fun bit(key: String) = CHIPS.indexOfFirst { it.key == key }.let { if (it < 0) 0 else 1 shl it }
    val GOREV = bit("buyukelci") or bit("birlikte") or bit("elcilik") or bit("atase") or bit("milligun") or bit("resepsiyon")
    val AILE = bit("sahsi") or bit("doktor") or bit("gebelik") or bit("sosyal")
    val SPOR = bit("spor")
    val PRESETS = listOf("tumu" to ALL, "gorev" to GOREV, "aile" to AILE, "spor" to SPOR)

    /** Eski (2.13 ve öncesi) üç düğmeli filtreyi yeni düğmelere çevirir. */
    fun fromLegacy(old: Int): Int = (if (old and 1 != 0) AILE else 0) or (if (old and 2 != 0) GOREV else 0) or (if (old and 4 != 0) SPOR else 0)

    private val LIGLER = mapOf(
        "superlig" to Pair("Süper Lig", R.drawable.tw_lig_superlig), "uel" to Pair("Avrupa Ligi", R.drawable.tw_lig_uel),
        "tbf" to Pair("BSL", R.drawable.tw_lig_tbf), "euroleague" to Pair("EuroLeague", R.drawable.tw_lig_euroleague),
    )
    fun orgAd(org: String) = LIGLER[org]?.first.orEmpty()
    fun orgIcon(org: String) = LIGLER[org]?.second

    data class Olay(
        val title: String, val date: LocalDate, val start: LocalTime?, val end: LocalTime?, val chip: String,
        val sport: String, val org: String, val place: String, val route: String, val done: Boolean = false,
    ) {
        val isSport get() = sport.isNotEmpty()
        val startAt: ZonedDateTime? get() = start?.let { date.atTime(it).atZone(zone) }
        val endAt: ZonedDateTime? get() = startAt?.let { s -> end?.let { e -> date.atTime(e).atZone(zone).takeIf { it.isAfter(s) } } ?: s.plusMinutes(if (isSport) 120 else 60) }
        val icon: Int get() = when {
            isSport -> orgIcon(org) ?: if (sport == "basketball") R.drawable.tw_kat_basketbol else R.drawable.tw_kat_futbol
            else -> CHIPS.firstOrNull { it.key == chip }?.icon ?: R.drawable.tw_kat_sahsi
        }
        val label: String get() = when {
            isSport -> listOf(if (sport == "basketball") "Basketbol" else "Futbol", orgAd(org)).filter { it.isNotEmpty() }.joinToString(" · ")
            else -> CHIPS.firstOrNull { it.key == chip }?.label ?: "Randevu"
        }
    }

    private fun JSONObject.s(key: String) = optString(key, "").trim()
    private fun time(value: String) = runCatching { LocalTime.parse(value.take(5)) }.getOrNull()

    fun chipOf(row: JSONObject): String {
        val kind = row.s("kind")
        if (kind == "football" || kind == "basketball") return "spor"
        val kat = row.s("kat")
        if (CHIPS.any { it.key == kat }) return kat
        return if (kind == "embassy") "buyukelci" else "sahsi"
    }

    fun olaylar(data: JSONObject): List<Olay> = listOf("ayRandevu", "aySpor").flatMap { key ->
        val array = data.optJSONArray(key) ?: JSONArray()
        (0 until array.length()).mapNotNull { index ->
            val row = array.optJSONObject(index) ?: return@mapNotNull null
            val date = runCatching { LocalDate.parse(row.s("date")) }.getOrNull() ?: return@mapNotNull null
            val kind = row.s("kind")
            Olay(row.s("title").ifEmpty { "Etkinlik" }, date, time(row.s("time")), time(row.s("end")), chipOf(row),
                if (kind == "football" || kind == "basketball") kind else "", row.s("org"), row.s("place"), row.s("route"), row.optBoolean("done"))
        }
    }.sortedWith(compareBy({ it.date }, { it.start ?: LocalTime.MIN }))

    fun kalan(d: Duration): String {
        val m = d.toMinutes().coerceAtLeast(0)
        return when {
            m < 1 -> "şimdi"
            m < 60 -> "$m dk kaldı"
            else -> "${m / 60} sa ${(m % 60).toString().padStart(2, '0')} dk kaldı"
        }
    }

    fun hhmm(t: LocalTime?) = t?.toString()?.take(5).orEmpty()

    /** 2.47: biten kayıt — `done` işaretli, geçmiş günde ya da bugün bitiş saati (yoksa başlangıç + 1 sa / maçta 2 sa) geçmiş. */
    fun bitti(row: JSONObject, now: ZonedDateTime): Boolean {
        if (row.optBoolean("done")) return true
        val date = runCatching { LocalDate.parse(row.s("date")) }.getOrNull() ?: return false
        val today = now.toLocalDate()
        if (date != today) return date.isBefore(today)
        val start = time(row.s("time")) ?: return false
        val kind = row.s("kind")
        val o = Olay("", date, start, time(row.s("end")), "", if (kind == "football" || kind == "basketball") kind else "", "", "", "")
        return !o.endAt!!.isAfter(now)
    }

    data class Baglam(val ust: String, val alt: String, val icon: Int, val route: String)

    /** Program widget'ının tepesindeki tek kart: şu an en çok dikkat isteyen şey. */
    fun baglam(data: JSONObject, now: ZonedDateTime, hidden: Boolean): Baglam? {
        val today = now.toLocalDate()
        val list = olaylar(data)
        fun ad(o: Olay) = if (hidden && !o.isSport) o.label else o.title
        fun route(o: Olay) = o.route.ifEmpty { "ajanda/takvim?gun=${o.date}" }
        val current = list.filter { it.date == today && it.startAt != null && it.endAt!!.isAfter(now) }
            .minByOrNull { it.startAt!! }
        if (current != null) {
            val start = current.startAt!!
            val alt = when {
                !now.isBefore(start) -> "Devam ediyor · bitiş ${hhmm(current.endAt!!.toLocalTime())}"
                else -> "${current.label} · ${kalan(Duration.between(now, start))}"
            }
            return Baglam("${hhmm(current.start)} · ${ad(current)}", alt, current.icon, route(current))
        }
        val untimed = list.filter { it.date == today && it.start == null }
        if (untimed.isNotEmpty()) return Baglam("Bugün · ${ad(untimed[0])}",
            if (untimed.size > 1) "${untimed[0].label} · +${untimed.size - 1} kayıt" else untimed[0].label, untimed[0].icon, route(untimed[0]))
        val tomorrow = list.firstOrNull { it.date == today.plusDays(1) }
        val pending = data.optInt("onay", -1)
        if (tomorrow != null) {
            return Baglam("Yarın ${hhmm(tomorrow.start).ifEmpty { "" }} · ${ad(tomorrow)}".replace("Yarın  · ", "Yarın · "),
                listOfNotNull(tomorrow.label, if (pending > 0) "$pending onay bekliyor" else null).joinToString(" · "),
                tomorrow.icon, route(tomorrow))
        }
        if (pending > 0) return Baglam("Onay bekleyen $pending kayıt", onayDagilim(data).ifEmpty { "DEFTERDAR › Onay kuyruğu" }, R.drawable.tw_art_finans, "finans/onay")
        val next = list.firstOrNull { it.date.isAfter(today) } ?: return null
        return Baglam("Sıradaki · ${ad(next)}", "${next.date.dayOfMonth} ${next.date.month.getDisplayName(java.time.format.TextStyle.SHORT, java.util.Locale.forLanguageTag("tr-TR"))} · ${next.label}", next.icon, route(next))
    }

    /** Onay kuyruğu tür dağılımı: "2 harcama · 1 yakıt". */
    fun onayDagilim(data: JSONObject): String {
        val tur = data.optJSONObject("onayTur") ?: return ""
        return tur.keys().asSequence().map { it to tur.optInt(it) }.filter { it.second > 0 }
            .sortedByDescending { it.second }.take(3)
            .joinToString(" · ") { "${it.second} ${it.first.lowercase(java.util.Locale.forLanguageTag("tr-TR"))}" }
    }

    /** Kore diplomatik vergi iadesi: çeyrek sonrası ayın 15'i. 2026 sınırı doldu (AGENTS §5), o yıl için uyarı yok. */
    fun vergiSonGun(today: LocalDate): LocalDate? {
        val candidates = (0..1).map { today.withDayOfMonth(1).plusMonths(it.toLong()) }
            .filter { it.monthValue in listOf(1, 4, 7, 10) }.map { it.withDayOfMonth(15) }
            .filter { !it.isBefore(today) }
        val deadline = candidates.minOrNull() ?: return null
        val period = deadline.minusMonths(1)
        if (period.year == 2026) return null
        return deadline.takeIf { java.time.temporal.ChronoUnit.DAYS.between(today, it) <= 20 }
    }

    data class Hatirlatma(val key: String, val at: ZonedDateTime, val baslik: String, val metin: String, val route: String)

    fun hatirlatmalar(data: JSONObject, now: ZonedDateTime, hidden: Boolean): List<Hatirlatma> =
        olaylar(data).filter { it.startAt != null && it.startAt!!.isAfter(now.minusMinutes(15)) && it.startAt!!.isBefore(now.plusDays(2)) }
            .mapNotNull { o ->
                val start = o.startAt!!
                val ad = if (hidden && !o.isSport) o.label else o.title
                val route = o.route.ifEmpty { "ajanda/takvim?gun=${o.date}" }
                val key = "${o.date}|${hhmm(o.start)}|${o.title}".hashCode().toString(16)
                when {
                    o.isSport -> Hatirlatma("m$key", start.minusMinutes(60), "Maç 1 saat sonra · ${hhmm(o.start)}",
                        "Beşiktaş – ${o.title}" + orgAd(o.org).let { if (it.isEmpty()) "" else " · $it" }, route)
                    o.chip == "elcilik" -> Hatirlatma("z$key", start.minusMinutes(15), "Ziyaretçi 15 dk sonra · ${hhmm(o.start)}",
                        listOf(ad, o.place).filter { it.isNotEmpty() }.joinToString(" · "), route)
                    else -> Hatirlatma("r$key", start.minusMinutes(30), "Yola çıkma zamanı · ${hhmm(o.start)}",
                        listOf(ad, if (hidden) "" else o.place, o.label).filter { it.isNotEmpty() }.joinToString(" · "), route)
                }
            }.sortedBy { it.at }
}

/** Hatırlatma alarmları ve bildirimleri. Alarm, bir sonraki hatırlatma anına kurulur; çalınca bildirir ve sonrakini kurar. */
internal object TamgaAlarm {
    private const val PREFS = "tamga_widget"
    const val ACTION = "com.tamga.otag.action.PROGRAM_ALARM"
    private const val CHANNEL = "tamga_program"
    private fun prefs(c: Context) = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    fun enabled(c: Context) = prefs(c).getBoolean("bildirim:acik", true)
    fun setEnabled(c: Context, on: Boolean) { prefs(c).edit().putBoolean("bildirim:acik", on).apply(); planla(c) }

    private fun sent(c: Context): MutableList<String> = runCatching {
        val a = JSONArray(prefs(c).getString("bildirim:gonderilen", "[]")); MutableList(a.length()) { a.getString(it) }
    }.getOrDefault(mutableListOf())

    private fun pending(c: Context, kind: String, code: Int) = PendingIntent.getBroadcast(c, code,
        ShellLaunchGuard.stampInternalIntent(c, Intent(c, TamgaAlarmReceiver::class.java).setAction(ACTION).setData(Uri.parse("tamga-alarm://$kind")).putExtra("tur", kind)),
        PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)

    /** Zamanı gelmiş hatırlatmaları bildirir, bir sonrakine alarm kurar. Hata widget'ı etkilemesin diye sessiz. */
    @Synchronized
    fun planla(c: Context) = runCatching {
        val am = c.getSystemService(AlarmManager::class.java) ?: return@runCatching
        val data = TamgaWidgetData.get(c)
        val now = ZonedDateTime.now(Program.zone)
        val list = Program.hatirlatmalar(data, now, TamgaWidgetData.isPrivate(c))
        val gonderilen = sent(c)
        if (enabled(c)) {
            // Geç kalan (telefon kapalı/uyku) hatırlatma 10 dk içindeyse yine gösterilir.
            list.filter { !it.at.isAfter(now) && it.at.isAfter(now.minusMinutes(10)) && it.key !in gonderilen }.forEach {
                bildir(c, it); gonderilen.add(it.key)
            }
            prefs(c).edit().putString("bildirim:gonderilen", JSONArray(gonderilen.takeLast(80)).toString()).apply()
        }
        val next = if (enabled(c)) list.firstOrNull { it.at.isAfter(now) && it.key !in gonderilen } else null
        val alarm = pending(c, "bildirim", 9101)
        if (next == null) am.cancel(alarm) else {
            val at = next.at.toInstant().toEpochMilli()
            if (Build.VERSION.SDK_INT < 31 || am.canScheduleExactAlarms()) am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, alarm)
            else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, alarm)
        }
        // 2.61: biten program widget'tan kendiliğinden düşsün diye en yakın bitiş anına tazeleme kurulur;
        // yakın programda geri sayım için en geç 10 dk'da bir (uyandırmaz).
        val olaylar = Program.olaylar(data)
        val yakin = olaylar.any { o -> o.startAt?.let { it.isAfter(now.minusHours(2)) && it.isBefore(now.plusHours(3)) } == true }
        val sonrakiBitis = olaylar.mapNotNull { it.endAt }.filter { it.isAfter(now) }.minOrNull()
        val tick = pending(c, "yenile", 9102)
        val tickAt = listOfNotNull(
            sonrakiBitis?.let { it.toInstant().toEpochMilli() + 5_000L },
            if (yakin) System.currentTimeMillis() + 10 * 60_000L else null,
        ).minOrNull()
        if (tickAt != null) am.set(AlarmManager.RTC, tickAt, tick) else am.cancel(tick)
    }

    private fun bildir(c: Context, h: Program.Hatirlatma) {
        if (Build.VERSION.SDK_INT >= 33 && c.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return
        val nm = c.getSystemService(NotificationManager::class.java) ?: return
        if (Build.VERSION.SDK_INT >= 26 && nm.getNotificationChannel(CHANNEL) == null)
            nm.createNotificationChannel(NotificationChannel(CHANNEL, "Program hatırlatmaları", NotificationManager.IMPORTANCE_HIGH).apply {
                description = "Yola çıkış, ziyaretçi ve maç öncesi hatırlatmalar"
            })
        val open = PendingIntent.getActivity(c, h.key.hashCode(), ShellLaunchGuard.stampInternalIntent(c, Intent(c, MainActivity::class.java)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
            .setData(Uri.Builder().scheme("tamga-widget").authority("bildirim").appendPath(h.key).build())
            .putExtra("hash", h.route)), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val n = android.app.Notification.Builder(c, CHANNEL)
            .setSmallIcon(android.R.drawable.ic_popup_reminder)
            .setContentTitle(h.baslik).setContentText(h.metin)
            .setStyle(android.app.Notification.BigTextStyle().bigText(h.metin))
            .setCategory(android.app.Notification.CATEGORY_REMINDER)
            .setContentIntent(open).setAutoCancel(true).build()
        nm.notify(h.key.hashCode(), n)
    }
}

class TamgaAlarmReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val isCustom = intent.action == TamgaAlarm.ACTION && ShellLaunchGuard.isAuthorizedInternalIntent(context, intent)
        val isSystem = intent.action == Intent.ACTION_BOOT_COMPLETED || intent.action == Intent.ACTION_MY_PACKAGE_REPLACED
        if (!isCustom && !isSystem) return
        TamgaWidgetData.updateAll(context)
        TamgaAlarm.planla(context)
    }
}
