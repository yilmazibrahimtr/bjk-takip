package com.bjk.takip

import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.widget.RemoteViews
import org.json.JSONObject
import java.text.NumberFormat
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale

/**
 * OCAK sağlık özeti: adım (Health Connect), son uyku ve bugünkü ilaç kaydı sayısı.
 * Veri yalnız cihaz içindedir: uygulama açılınca widget-veri.js önbelleği yayınlar,
 * ⟳ düğmesi HealthBridge ile telefondan taze okur. Bayat veri gizlenmez, etiketlenir.
 */
open class SaglikOdakWidget : TamgaHomeWidget() {
    override fun buildViews(context: Context, data: JSONObject, hidden: Boolean, height: Int): RemoteViews {
        val health = data.optJSONObject("saglik")
        val seoul = ZoneId.of("Asia/Seoul")
        val today = LocalDate.now(seoul).toString()
        val date = health?.optString("date").orEmpty()
        val current = date == today
        val steps = if (current) health?.optInt("adim", -1) ?: -1 else -1
        val sleep = health?.optString("uyku").orEmpty().takeIf { it.isNotBlank() }
        val medicine = data.optInt("ilacAdet", -1).takeIf { it >= 0 }
        val locked = data.optBoolean("ilacKilitli", false)
        val refreshed = TamgaWidgetData.refreshedAt(context)
            .takeIf { it > 0 && System.currentTimeMillis() - it < 12 * 3600_000L }
        val freshness = when {
            hidden -> "Sağlık ayrıntıları gizli"
            health == null -> "Veri yok · TAMGA’yı aç ya da ⟳ ile yenile"
            !current -> "Veri eski · $date · ⟳ ile yenile"
            refreshed != null -> "Bugün · Seul · ⟳ " +
                DateTimeFormatter.ofPattern("HH:mm").withZone(seoul).format(Instant.ofEpochMilli(refreshed)) + " güncellendi"
            else -> "Bugün · Seul"
        }
        return RemoteViews(context.packageName, R.layout.widget_saglik_odak).apply {
            setTextViewText(R.id.sg_steps, when {
                hidden -> "Gizli"
                steps < 0 -> "— adım"
                else -> NumberFormat.getIntegerInstance(Locale.forLanguageTag("tr-TR")).format(steps) + " adım"
            })
            setTextViewText(R.id.sg_sleep, when {
                hidden -> "Gizli"
                sleep != null -> sleep
                else -> "Uyku kaydı yok"
            })
            setTextViewText(R.id.sg_meds, when {
                hidden -> "Gizli"
                locked -> "Arşiv kilitli"
                medicine != null -> "$medicine kayıt"
                else -> "İlaç kaydı yok"
            })
            setTextViewText(R.id.sg_date, freshness)
            setTextViewText(R.id.sg_yenile, "⟳")
            WidgetIkonlar.bitmap("sg_kalp")?.let { setImageViewBitmap(R.id.sg_ik_kalp, it) }
            WidgetIkonlar.bitmap("sg_adim")?.let { setImageViewBitmap(R.id.sg_ik_adim, it) }
            WidgetIkonlar.bitmap("sg_uyku")?.let { setImageViewBitmap(R.id.sg_ik_uyku, it) }
            WidgetIkonlar.bitmap("sg_ilac")?.let { setImageViewBitmap(R.id.sg_ik_ilac, it) }
            val open = ShellLaunchGuard.stampInternalIntent(context, Intent(context, MainActivity::class.java)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                .putExtra("hash", "saglik"))
            setOnClickPendingIntent(R.id.sg_root, PendingIntent.getActivity(context, 0x5301, open,
                PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT))
            setOnClickPendingIntent(R.id.sg_yenile, PendingIntent.getActivity(context, 0x5302,
                Intent(context, WidgetYenileActivity::class.java)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_NO_ANIMATION),
                PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT))
        }
    }
}

/** 2.62: Sağlık, merkez/yığından ayrı tek (bağımsız) widget olarak da eklenebilir. */
class SaglikWidget : SaglikOdakWidget()
