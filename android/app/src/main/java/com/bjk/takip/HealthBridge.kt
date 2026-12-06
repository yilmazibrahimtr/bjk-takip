package com.bjk.takip

import android.app.Activity
import android.os.Bundle
import android.widget.ScrollView
import android.widget.TextView
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.PermissionController
import androidx.health.connect.client.permission.HealthPermission
import androidx.health.connect.client.records.ActiveCaloriesBurnedRecord
import androidx.health.connect.client.records.SleepSessionRecord
import androidx.health.connect.client.records.StepsRecord
import androidx.health.connect.client.records.TotalCaloriesBurnedRecord
import androidx.health.connect.client.request.AggregateGroupByPeriodRequest
import androidx.health.connect.client.request.ReadRecordsRequest
import androidx.health.connect.client.time.TimeRangeFilter
import org.json.JSONArray
import org.json.JSONObject
import java.time.Instant
import java.time.LocalDate
import java.time.Period
import java.time.ZoneId

/**
 * SAĞLIK › Aktivite ve uyku: Samsung Health → Health Connect → TAMGA.
 * Veriler yalnızca cihazda okunur; hiçbir yere yazılmaz, gönderilmez.
 */
object HealthBridge {
    const val RC_HEALTH = 4716
    val PERMS = setOf(
        HealthPermission.getReadPermission(StepsRecord::class),
        HealthPermission.getReadPermission(SleepSessionRecord::class),
        HealthPermission.getReadPermission(TotalCaloriesBurnedRecord::class),
        HealthPermission.getReadPermission(ActiveCaloriesBurnedRecord::class),
    )

    /** "yok" | "guncelle" | "hazir" */
    fun sdk(a: Activity): String = when (HealthConnectClient.getSdkStatus(a)) {
        HealthConnectClient.SDK_AVAILABLE -> "hazir"
        HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED -> "guncelle"
        else -> "yok"
    }

    fun requestIntent(a: Activity) = PermissionController.createRequestPermissionResultContract().createIntent(a, PERMS)

    suspend fun status(a: Activity): JSONObject {
        val o = JSONObject().put("sdk", sdk(a))
        if (o.getString("sdk") == "hazir") {
            val g = HealthConnectClient.getOrCreate(a).permissionController.getGrantedPermissions()
            o.put("izin", g.containsAll(PERMS)).put("kismi", PERMS.any { it in g })
        } else o.put("izin", false)
        return o
    }

    suspend fun read(a: Activity, days: Int): JSONObject {
        val c = HealthConnectClient.getOrCreate(a)
        val g = c.permissionController.getGrantedPermissions()
        val zone = ZoneId.systemDefault()
        val start = LocalDate.now(zone).minusDays((days - 1).toLong()).atStartOfDay()
        val end = LocalDate.now(zone).plusDays(1).atStartOfDay()
        val metrics = buildSet {
            if (HealthPermission.getReadPermission(StepsRecord::class) in g) add(StepsRecord.COUNT_TOTAL)
            if (HealthPermission.getReadPermission(TotalCaloriesBurnedRecord::class) in g) add(TotalCaloriesBurnedRecord.ENERGY_TOTAL)
            if (HealthPermission.getReadPermission(ActiveCaloriesBurnedRecord::class) in g) add(ActiveCaloriesBurnedRecord.ACTIVE_CALORIES_TOTAL)
        }
        val gun = JSONArray()
        if (metrics.isNotEmpty()) {
            val res = c.aggregateGroupByPeriod(AggregateGroupByPeriodRequest(metrics, TimeRangeFilter.between(start, end), Period.ofDays(1)))
            for (r in res) {
                gun.put(JSONObject()
                    .put("tarih", r.startTime.toLocalDate().toString())
                    .put("adim", r.result[StepsRecord.COUNT_TOTAL] ?: JSONObject.NULL)
                    .put("kcal", r.result[TotalCaloriesBurnedRecord.ENERGY_TOTAL]?.inKilocalories?.let { Math.round(it) } ?: JSONObject.NULL)
                    .put("aktifKcal", r.result[ActiveCaloriesBurnedRecord.ACTIVE_CALORIES_TOTAL]?.inKilocalories?.let { Math.round(it) } ?: JSONObject.NULL))
            }
        }
        val uyku = JSONArray()
        if (HealthPermission.getReadPermission(SleepSessionRecord::class) in g) {
            val from = start.minusHours(12).atZone(zone).toInstant()
            val recs = c.readRecords(ReadRecordsRequest(SleepSessionRecord::class, TimeRangeFilter.between(from, Instant.now()))).records
            for (s in recs) {
                val st = JSONObject()
                for (x in s.stages) {
                    val k = when (x.stage) {
                        SleepSessionRecord.STAGE_TYPE_DEEP -> "derin"
                        SleepSessionRecord.STAGE_TYPE_LIGHT -> "hafif"
                        SleepSessionRecord.STAGE_TYPE_REM -> "rem"
                        SleepSessionRecord.STAGE_TYPE_AWAKE, SleepSessionRecord.STAGE_TYPE_AWAKE_IN_BED, SleepSessionRecord.STAGE_TYPE_OUT_OF_BED -> "uyanik"
                        else -> "diger"
                    }
                    st.put(k, st.optLong(k, 0) + (x.endTime.toEpochMilli() - x.startTime.toEpochMilli()) / 60000)
                }
                uyku.put(JSONObject()
                    .put("bas", s.startTime.toEpochMilli()).put("bit", s.endTime.toEpochMilli())
                    .put("kaynak", s.metadata.dataOrigin.packageName)
                    .put("evre", st))
            }
        }
        return JSONObject().put("gun", gun).put("uyku", uyku).put("okundu", System.currentTimeMillis())
    }
}

/** Health Connect'in istediği gizlilik açıklaması ekranı. */
class HealthRationaleActivity : Activity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val t = TextView(this).apply {
            setPadding(48, 64, 48, 64); textSize = 16f
            text = "TAMGA, Health Connect üzerinden yalnızca adım, yakılan kalori ve uyku kayıtlarınızı OKUR.\n\n" +
                "• Veriler yalnızca bu telefonda, SAĞLIK › Aktivite ve uyku ekranında gösterilir.\n" +
                "• Hiçbir sağlık verisi sunucuya, Google E-Tablolar'a ya da başka bir uygulamaya gönderilmez.\n" +
                "• TAMGA Health Connect'e veri yazmaz.\n\n" +
                "İzni istediğiniz zaman Ayarlar › Health Connect › Uygulama izinleri'nden geri alabilirsiniz."
        }
        setContentView(ScrollView(this).apply { addView(t) })
    }
}
