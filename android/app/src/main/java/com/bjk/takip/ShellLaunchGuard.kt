package com.bjk.takip

import android.content.Context
import android.content.Intent
import android.net.Uri
import org.json.JSONArray
import org.json.JSONObject
import java.security.MessageDigest
import java.util.UUID

/**
 * TAMGA 3.1 (İP-4a) · Android kabuğu başlatma ve intent güvenliği yardımcıları.
 * - ERG-54: Dış uygulamalardan gelen yetkisiz eylem/rota ekstralarını engeller (nonce + allowlist).
 * - ERG-29: Sabit gecikmeli postDelayed yerine WebView hazır olunca tüketilen pendingAction kuyruğu.
 * - ERG-72: hash / eylem / fisKamera / startTrip ekstralarının tekil tüketimi ve durum koruma.
 */
object ShellLaunchGuard {
    const val EXTRA_NONCE = "tamga_launch_nonce"
    const val KIND_FIS_KAMERA = "fisKamera"
    const val KIND_EYLEM = "eylem"
    const val KIND_HASH = "hash"

    private const val PREFS = "tamga_shell_guard"
    private const val KEY_NONCE = "nonce"
    private val SAFE_ROUTE = Regex("^[a-zA-Z0-9/_?=&.%-]+$")

    val ALLOWED_WIDGET_ACTIONS = setOf(
        "boru-kamera",
        "boru-dosya",
        "boru-yazi",
        "form-exp",
        "form-cal",
        "form-fuel",
        "note-new",
    )

    data class PendingAction(val kind: String, val value: String, val delivery: String = java.util.UUID.randomUUID().toString())

    @Synchronized
    fun nonce(context: Context): String {
        val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
        val existing = prefs.getString(KEY_NONCE, null)
        if (!existing.isNullOrBlank()) return existing
        val created = UUID.randomUUID().toString()
        prefs.edit().putString(KEY_NONCE, created).apply()
        return created
    }

    /** Uygulama içi PendingIntent/Intent çağrılarına kurulum başına tekil gizli anahtar ekler. */
    fun stampInternalIntent(context: Context, intent: Intent): Intent {
        return intent.putExtra(EXTRA_NONCE, nonce(context))
    }

    /** Yalnızca bu kurulumun kendi imzaladığı (nonce eşleşen) iç intent'leri yetkilendirir. */
    fun isAuthorizedInternalIntent(context: Context, intent: Intent?): Boolean {
        if (intent == null) return false
        val provided = intent.getStringExtra(EXTRA_NONCE) ?: return false
        val expected = nonce(context)
        return MessageDigest.isEqual(
            provided.toByteArray(Charsets.UTF_8),
            expected.toByteArray(Charsets.UTF_8),
        )
    }

    fun isAllowedAction(action: String?): Boolean =
        action != null && action in ALLOWED_WIDGET_ACTIONS

    fun isSafeRoute(route: String?): Boolean {
        if (route.isNullOrBlank() || route.length > 256) return false
        if (route.startsWith("#") || route.contains("..") || route.contains("://")) return false
        val lower = route.lowercase()
        if (lower.startsWith("javascript:") || lower.startsWith("intent:") ||
            lower.startsWith("data:") || lower.startsWith("file:")
        ) return false
        return SAFE_ROUTE.matches(route)
    }

    fun isAppAssetUrl(url: String?): Boolean {
        if (url.isNullOrBlank()) return false
        val parsed = runCatching { Uri.parse(url) }.getOrNull() ?: return false
        val base = Uri.parse(Config.SITE)
        return parsed.scheme == "https" &&
            parsed.authority == base.authority &&
            parsed.path?.startsWith("/assets/") == true
    }

    /** Tüketilen tüm yönlendirme ve eylem ekstralarını intent üzerinden siler (tekrar çalışmayı önler). */
    fun consumeExtras(intent: Intent?) {
        if (intent == null) return
        intent.removeExtra("hash")
        intent.removeExtra("eylem")
        intent.removeExtra("fisKamera")
        intent.removeExtra("startTrip")
        intent.removeExtra(EXTRA_NONCE)
    }

    fun serializeQueue(queue: Collection<PendingAction>): String {
        val arr = JSONArray()
        for (item in queue) {
            arr.put(JSONObject().put("kind", item.kind).put("value", item.value).put("delivery", item.delivery))
        }
        return arr.toString()
    }

    fun deserializeQueue(raw: String?): List<PendingAction> {
        if (raw.isNullOrBlank()) return emptyList()
        return runCatching {
            val arr = JSONArray(raw)
            buildList {
                for (i in 0 until arr.length()) {
                    val obj = arr.optJSONObject(i) ?: continue
                    val kind = obj.optString("kind")
                    val value = obj.optString("value")
                    val delivery = runCatching { java.util.UUID.fromString(obj.optString("delivery")).toString() }
                        .getOrElse { java.util.UUID.randomUUID().toString() }
                    when (kind) {
                        KIND_FIS_KAMERA -> add(PendingAction(KIND_FIS_KAMERA, "", delivery))
                        KIND_EYLEM -> if (isAllowedAction(value)) add(PendingAction(KIND_EYLEM, value, delivery))
                        KIND_HASH -> if (isSafeRoute(value)) add(PendingAction(KIND_HASH, value, delivery))
                    }
                }
            }
        }.getOrDefault(emptyList())
    }
}
