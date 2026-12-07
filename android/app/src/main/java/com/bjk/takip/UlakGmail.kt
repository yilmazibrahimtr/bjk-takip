package com.bjk.takip

import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.net.Uri
import com.google.android.gms.auth.api.identity.AuthorizationRequest
import com.google.android.gms.auth.api.identity.AuthorizationResult
import com.google.android.gms.common.api.Scope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.withContext
import org.json.JSONException
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.IOException
import java.io.InputStream
import java.net.URL
import javax.net.ssl.HttpsURLConnection

internal data class UlakMail(
    val id: String,
    val threadId: String,
    val sender: String,
    val subject: String,
    val snippet: String,
    val time: Long,
    val unread: Boolean,
    private val gmailAccount: String,
) {
    fun webAddress(): Uri = Uri.Builder().scheme("https").authority("mail.google.com").path("/mail/")
        .apply { if (gmailAccount.isNotEmpty()) appendQueryParameter("authuser", gmailAccount) }
        .encodedFragment("all/$threadId")
        .build()
}

internal enum class UlakGmailFailure(val message: String) {
    PERMISSION("Gmail okuma izni verilmedi. İzinler bölümünden Gmail’i yeniden bağlayabilirsin."),
    EXPIRED("Gmail oturumunun süresi doldu. Gmail’i yeniden bağla."),
    API_DISABLED("Gmail API bu Google Cloud projesinde etkin değil. Google Cloud Console’da Gmail API’yi etkinleştir."),
    FORBIDDEN("Google bu hesap için Gmail erişimine izin vermedi. Google Cloud kapsamını ve hesap ayarlarını kontrol et."),
    BUSY("Gmail geçici olarak meşgul. Biraz sonra tekrar dene."),
    NETWORK("Gmail’e ulaşılamadı. İnternet bağlantını kontrol et."),
    RESPONSE("Gmail’den geçerli bir yanıt alınamadı."),
    NOT_FOUND("Gmail’de bu ileti artık bulunmuyor."),
}

internal class UlakGmailException(val failure: UlakGmailFailure) : Exception(failure.message) {
    val invalidToken: Boolean get() = failure == UlakGmailFailure.EXPIRED || failure == UlakGmailFailure.PERMISSION
}

/** Only a supported target has accepted the intent. Gmail decides whether to honor a thread deep link. */
internal enum class UlakGmailOpenResult { MESSAGE, GMAIL, UNAVAILABLE }

internal object UlakGmail {
    const val SCOPE = "https://www.googleapis.com/auth/gmail.readonly"
    private const val APP = "com.google.android.gm"
    private const val MAX_RESPONSE_BYTES = 256 * 1024
    private val messageId = Regex("[A-Za-z0-9_-]{1,128}")

    fun authorizationRequest(): AuthorizationRequest = AuthorizationRequest.builder()
        .setRequestedScopes(listOf(Scope(SCOPE)))
        .setOptOutIncludingGrantedScopes(true)
        .build()

    fun token(result: AuthorizationResult): String {
        if (result.grantedScopes.orEmpty().toSet() != setOf(SCOPE)) throw UlakGmailException(UlakGmailFailure.PERMISSION)
        return result.accessToken?.takeIf { it.isNotBlank() } ?: throw UlakGmailException(UlakGmailFailure.PERMISSION)
    }

    suspend fun inbox(token: String): List<UlakMail> = withContext(Dispatchers.IO) {
        val listing = get(token, url("messages").appendQueryParameter("labelIds", "INBOX")
            .appendQueryParameter("maxResults", "50").appendQueryParameter("fields", "messages(id)").toString())
        val messages = listing.optJSONArray("messages") ?: return@withContext emptyList()
        val ids = (0 until minOf(messages.length(), 50)).mapNotNull { index ->
            messages.optJSONObject(index)?.optString("id")?.takeIf(messageId::matches)
        }.distinct()
        if (ids.isEmpty()) return@withContext emptyList()
        val account = get(token, url("profile").appendQueryParameter("fields", "emailAddress").toString())
            .optString("emailAddress").take(320)
        coroutineScope {
            ids.chunked(4).flatMap { group ->
                group.map { id -> async { getMessage(token, id, account) } }.awaitAll().filterNotNull()
            }.sortedByDescending { it.time }
        }
    }

    private fun getMessage(token: String, id: String, account: String): UlakMail? {
        val fields = "id,threadId,internalDate,labelIds,snippet,payload/headers"
        val target = url("messages", id).appendQueryParameter("format", "full").appendQueryParameter("fields", fields)
        return try {
            mail(get(token, target.toString()), account)
        } catch (error: UlakGmailException) {
            if (error.failure == UlakGmailFailure.NOT_FOUND) null else throw error
        }
    }

    private fun mail(result: JSONObject, account: String): UlakMail? {
        val id = result.optString("id").takeIf(messageId::matches) ?: return null
        val thread = result.optString("threadId").takeIf(messageId::matches) ?: id
        val labels = result.optJSONArray("labelIds")
        val currentLabels = (0 until (labels?.length() ?: 0)).map { index -> labels?.optString(index) }
        if ("INBOX" !in currentLabels) return null
        val headers = result.optJSONObject("payload")?.optJSONArray("headers")
        fun header(name: String): String {
            for (index in 0 until (headers?.length() ?: 0)) {
                val entry = headers?.optJSONObject(index) ?: continue
                if (entry.optString("name").equals(name, ignoreCase = true)) return entry.optString("value").trim().take(512)
            }
            return ""
        }
        return UlakMail(id, thread, header("From").ifBlank { "Bilinmeyen gönderen" },
            header("Subject").ifBlank { "Konusuz" }, result.optString("snippet").take(512),
            result.optString("internalDate").toLongOrNull() ?: 0L, "UNREAD" in currentLabels, account)
    }

    fun open(context: Context, mail: UlakMail): UlakGmailOpenResult {
        val url = mail.webAddress()
        if (start(context, Intent(Intent.ACTION_VIEW, url).setPackage(APP))) return UlakGmailOpenResult.MESSAGE
        val launch = context.packageManager.getLaunchIntentForPackage(APP)
        if (launch != null && start(context, launch)) return UlakGmailOpenResult.GMAIL
        return UlakGmailOpenResult.UNAVAILABLE
    }

    private fun start(context: Context, intent: Intent): Boolean = try {
        if (context !is Activity) intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        context.startActivity(intent)
        true
    } catch (_: ActivityNotFoundException) { false }
      catch (_: SecurityException) { false }

    private fun url(vararg path: String): Uri.Builder = Uri.Builder().scheme("https").authority("gmail.googleapis.com")
        .appendPath("gmail").appendPath("v1").appendPath("users").appendPath("me")
        .apply { path.forEach { appendPath(it) } }

    private fun get(token: String, url: String): JSONObject {
        val connection = try { URL(url).openConnection() as HttpsURLConnection }
        catch (_: IOException) { throw UlakGmailException(UlakGmailFailure.NETWORK) }
        try {
            connection.requestMethod = "GET"
            connection.instanceFollowRedirects = false
            connection.useCaches = false
            connection.connectTimeout = 8_000
            connection.readTimeout = 10_000
            connection.setRequestProperty("Authorization", "Bearer $token")
            connection.setRequestProperty("Accept", "application/json")
            connection.setRequestProperty("Cache-Control", "no-store")
            return when (connection.responseCode) {
                200 -> connection.inputStream.use { JSONObject(it.readJsonText()) }
                401 -> throw UlakGmailException(UlakGmailFailure.EXPIRED)
                403 -> throw forbidden(connection.errorStream)
                404 -> throw UlakGmailException(UlakGmailFailure.NOT_FOUND)
                429, in 500..599 -> throw UlakGmailException(UlakGmailFailure.BUSY)
                else -> throw UlakGmailException(UlakGmailFailure.RESPONSE)
            }
        } catch (_: IOException) {
            throw UlakGmailException(UlakGmailFailure.NETWORK)
        } catch (_: JSONException) {
            throw UlakGmailException(UlakGmailFailure.RESPONSE)
        } finally {
            connection.disconnect()
        }
    }

    private fun forbidden(stream: InputStream?): UlakGmailException {
        val status = try { stream?.use { JSONObject(it.readJsonText()).optJSONObject("error") } }
        catch (_: JSONException) { null }
        catch (_: IOException) { null }
        catch (_: UlakGmailException) { null }
        val reasons = buildSet {
            for (key in listOf("errors", "details")) {
                val items = status?.optJSONArray(key) ?: continue
                for (index in 0 until items.length()) items.optJSONObject(index)?.optString("reason")?.let(::add)
            }
        }
        return UlakGmailException(when {
            "SERVICE_DISABLED" in reasons || "accessNotConfigured" in reasons -> UlakGmailFailure.API_DISABLED
            "ACCESS_TOKEN_SCOPE_INSUFFICIENT" in reasons || "insufficientPermissions" in reasons -> UlakGmailFailure.PERMISSION
            "rateLimitExceeded" in reasons || "userRateLimitExceeded" in reasons -> UlakGmailFailure.BUSY
            else -> UlakGmailFailure.FORBIDDEN
        })
    }

    private fun InputStream.readJsonText(): String {
        val bytes = ByteArrayOutputStream()
        val buffer = ByteArray(8192)
        while (true) {
            val count = read(buffer)
            if (count < 0) break
            if (bytes.size() + count > MAX_RESPONSE_BYTES) throw UlakGmailException(UlakGmailFailure.RESPONSE)
            bytes.write(buffer, 0, count)
        }
        return bytes.toString(Charsets.UTF_8.name())
    }
}
