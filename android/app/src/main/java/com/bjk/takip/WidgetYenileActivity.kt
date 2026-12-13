package com.bjk.takip

import android.app.Activity
import android.os.Bundle
import android.widget.Toast
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import org.json.JSONObject
import java.time.LocalDate
import java.time.ZoneId

/**
 * Garaj ve sağlık widget'ındaki ⟳ düğmesi. Görünmez, bir saniyeden kısa açılır:
 * Health Connect yalnız ön plandaki uygulamaya okuma izni verdiği için okuma bu ekrandan yapılır.
 * Adım ve uyku telefonda okunur, yalnız widget önbelleğine yazılır; km yolculuk kaydından zaten yerelde hesaplanır.
 */
class WidgetYenileActivity : Activity() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        scope.launch {
            val mesaj = try {
                if (HealthBridge.sdk(this@WidgetYenileActivity) != "hazir") "Health Connect yok; km güncellendi"
                else {
                    val hc = HealthBridge.read(this@WidgetYenileActivity, 2)
                    TamgaWidgetData.put(this@WidgetYenileActivity, JSONObject().put("saglik", saglik(hc)).toString())
                    "Garaj ve sağlık güncellendi"
                }
            } catch (e: Throwable) { "Sağlık verisi okunamadı; km güncellendi" }
            TamgaWidgetData.markRefreshed(this@WidgetYenileActivity)
            Toast.makeText(this@WidgetYenileActivity, mesaj, Toast.LENGTH_SHORT).show()
            finish()
            @Suppress("DEPRECATION") overridePendingTransition(0, 0)
        }
    }

    override fun onDestroy() { scope.cancel(); super.onDestroy() }

    companion object {
        /** widget-veri.js health() ile aynı biçim: bugünün adımı + en son uyku (uyanık süre düşülür). */
        fun saglik(hc: JSONObject, today: LocalDate = LocalDate.now(ZoneId.of("Asia/Seoul"))): JSONObject {
            val out = JSONObject().put("date", today.toString())
            val gun = hc.optJSONArray("gun")
            for (i in 0 until (gun?.length() ?: 0)) {
                val g = gun!!.optJSONObject(i) ?: continue
                if (g.optString("tarih") == today.toString() && !g.isNull("adim")) out.put("adim", g.optLong("adim"))
            }
            val uyku = hc.optJSONArray("uyku")
            var son: JSONObject? = null
            for (i in 0 until (uyku?.length() ?: 0)) {
                val u = uyku!!.optJSONObject(i) ?: continue
                if (son == null || u.optLong("bit") > son.optLong("bit")) son = u
            }
            if (son != null) {
                val dk = ((son.optLong("bit") - son.optLong("bas")) / 60000 - (son.optJSONObject("evre")?.optLong("uyanik") ?: 0)).toInt()
                if (dk > 0) out.put("uyku", "${dk / 60} sa ${(dk % 60).toString().padStart(2, '0')} dk uyku")
            }
            return out
        }
    }
}
