package com.bjk.takip

import android.Manifest
import android.app.Activity
import android.content.ActivityNotFoundException
import android.content.ContentUris
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.database.Cursor
import android.net.Uri
import android.provider.CallLog
import android.provider.ContactsContract
import android.provider.ContactsContract.CommonDataKinds.Phone
import android.provider.ContactsContract.Data as ContactData
import android.provider.Telephony
import android.telephony.PhoneNumberUtils
import android.telephony.TelephonyManager
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.util.Locale

internal data class UlakSms(
    val id: Long,
    val address: String,
    val sender: String,
    val text: String,
    val time: Long,
    val unread: Boolean,
    val threadId: Long,
)

internal data class UlakCall(
    val id: Long,
    val number: String,
    val name: String,
    val type: Int,
    val durationSeconds: Long,
    val time: Long,
)

internal data class UlakContact(
    val id: Long,
    val contactId: Long,
    val lookupKey: String,
    val name: String,
    val number: String,
    val normalized: String?,
)

internal enum class UlakWhatsAppResult { CALL, CHAT, UNAVAILABLE }

/** Private read-only queries. The caller checks the current unlock state and runs provider reads off the UI thread. */
internal class UlakDeviceData(private val context: Context) {
    private val resolver get() = context.contentResolver
    private val phoneColumns = arrayOf(
        Phone._ID, Phone.CONTACT_ID, Phone.LOOKUP_KEY, Phone.DISPLAY_NAME, Phone.NUMBER, Phone.NORMALIZED_NUMBER,
    )

    fun sms(): List<UlakSms> {
        requirePermission(Manifest.permission.READ_SMS)
        val fields = arrayOf(
            Telephony.Sms._ID, Telephony.Sms.ADDRESS, Telephony.Sms.BODY, Telephony.Sms.DATE,
            Telephony.Sms.READ, Telephony.Sms.THREAD_ID,
        )
        val names = mutableMapOf<String, String>()
        return rows(Telephony.Sms.Inbox.CONTENT_URI, fields, dateSort(Telephony.Sms.DATE, Telephony.Sms._ID), 200) { row ->
            val address = row.string(1)
            UlakSms(row.getLong(0), address, names.getOrPut(address) { nameByNumber(address) }, row.string(2),
                row.getLong(3), row.getInt(4) == 0, row.getLong(5))
        }
    }

    fun recentCalls(): List<UlakCall> {
        requirePermission(Manifest.permission.READ_CALL_LOG)
        val fields = arrayOf(
            CallLog.Calls._ID, CallLog.Calls.NUMBER, CallLog.Calls.CACHED_NAME, CallLog.Calls.TYPE,
            CallLog.Calls.DURATION, CallLog.Calls.DATE,
        )
        val names = mutableMapOf<String, String>()
        return rows(CallLog.Calls.CONTENT_URI, fields, dateSort(CallLog.Calls.DATE, CallLog.Calls._ID), 100) { row ->
            val number = row.string(1)
            val name = row.string(2).ifBlank { names.getOrPut(number) { nameByNumber(number) } }
            UlakCall(row.getLong(0), number, name, row.getInt(3), row.getLong(4).coerceAtLeast(0), row.getLong(5))
        }
    }

    fun searchContacts(query: String): List<UlakContact> {
        requirePermission(Manifest.permission.READ_CONTACTS)
        val text = query.trim().take(100)
        if (text.length < 2) return emptyList()
        val uri = Phone.CONTENT_FILTER_URI.buildUpon().appendPath(text).build()
        return rows(uri, phoneColumns, "${Phone.DISPLAY_NAME} ASC", 40, ::contact)
            .filter { it.number.isNotBlank() }
            .distinctBy { it.lookupKey to (it.normalized ?: it.number) }
    }

    fun contactPicker(): Intent = Intent(Intent.ACTION_PICK, Phone.CONTENT_URI)

    fun pickedContact(uri: Uri): UlakContact? {
        requirePermission(Manifest.permission.READ_CONTACTS)
        if (uri.scheme != "content" || uri.authority != ContactsContract.AUTHORITY) return null
        return rows(uri, phoneColumns, null, 1, ::contact).firstOrNull()?.takeIf { it.number.isNotBlank() }
    }

    private fun contact(row: Cursor): UlakContact = UlakContact(
        row.getLong(0), row.getLong(1), row.string(2).ifBlank { row.getLong(1).toString() },
        row.string(3).ifBlank { row.string(4) }, row.string(4), row.getString(5)?.takeIf { it.isNotBlank() },
    )

    fun openSms(entry: UlakSms): Boolean {
        val preferred = Telephony.Sms.getDefaultSmsPackage(context)
        val address = entry.address.takeIf { it.isNotBlank() } ?: return launchPackage(preferred)
        val uri = Uri.fromParts("smsto", address, null)
        return (preferred != null && start(Intent(Intent.ACTION_SENDTO, uri).setPackage(preferred))) ||
            start(Intent(Intent.ACTION_SENDTO, uri))
    }

    fun dial(contact: UlakContact): Boolean = dialNumber(contact.normalized ?: contact.number)

    fun dialNumber(number: String): Boolean {
        val safeNumber = dialable(number) ?: return false
        val uri = Uri.fromParts("tel", safeNumber, null)
        return (hasPermission(Manifest.permission.CALL_PHONE) && start(Intent(Intent.ACTION_CALL, uri))) ||
            start(Intent(Intent.ACTION_DIAL, uri))
    }

    suspend fun openWhatsApp(contact: UlakContact, defaultRegion: String): UlakWhatsAppResult {
        val number = whatsappE164(contact.normalized ?: contact.number, defaultRegion)
            ?: whatsappE164(contact.number, defaultRegion)
            ?: return UlakWhatsAppResult.UNAVAILABLE
        val voice = withContext(Dispatchers.IO) {
            if (!hasPermission(Manifest.permission.READ_CONTACTS)) return@withContext null
            try { voiceAction(contact, number, defaultRegion) }
            catch (_: SecurityException) { null }
            catch (_: IllegalArgumentException) { null }
        }
        if (voice != null && start(voice)) return UlakWhatsAppResult.CALL
        val url = Uri.Builder().scheme("https").authority("wa.me").appendPath(number.removePrefix("+")).build()
        return if (start(Intent(Intent.ACTION_VIEW, url))) UlakWhatsAppResult.CHAT else UlakWhatsAppResult.UNAVAILABLE
    }

    fun defaultRegion(): String {
        val phone = context.getSystemService(TelephonyManager::class.java)
        val sim = phone?.simCountryIso.orEmpty().uppercase(Locale.ROOT)
        val carrier = phone?.networkCountryIso.orEmpty().uppercase(Locale.ROOT)
        return listOf(sim, carrier, Locale.getDefault().country).firstOrNull { it == "TR" || it == "KR" } ?: "TR"
    }

    private data class VoiceRow(val id: Long, val pkg: String, val candidates: List<String>)

    private fun voiceAction(contact: UlakContact, number: String, region: String): Intent? {
        val fields = arrayOf(ContactData._ID, ContactsContract.RawContacts.ACCOUNT_TYPE, ContactData.DATA1,
            ContactData.DATA2, ContactData.DATA3, ContactData.DATA4)
        val contacts = resolver.query(ContactData.CONTENT_URI, fields, "${ContactData.CONTACT_ID}=? AND ${ContactData.MIMETYPE}=?",
            arrayOf(contact.contactId.toString(), WHATSAPP_VOICE), null)?.use { cursor ->
            buildList {
                while (size < 20 && cursor.moveToNext()) {
                    val account = cursor.string(1)
                    val pkg = if (account.startsWith(WHATSAPP_BUSINESS)) WHATSAPP_BUSINESS else WHATSAPP
                    add(VoiceRow(cursor.getLong(0), pkg, (2..5).map { cursor.string(it) }))
                }
            }
        }.orEmpty()
        val match = contacts.firstOrNull { row ->
            row.candidates.any { raw ->
                val candidate = raw.substringBefore('@')
                whatsappE164(candidate, region) == number ||
                    (candidate.firstOrNull()?.isDigit() == true && "+$candidate" == number)
            }
        } ?: contacts.singleOrNull()?.takeIf { singlePhone(contact.contactId, number, region) } ?: return null
        return Intent(Intent.ACTION_VIEW, ContentUris.withAppendedId(ContactData.CONTENT_URI, match.id)).setPackage(match.pkg)
    }

    private fun singlePhone(contactId: Long, expected: String, region: String): Boolean =
        resolver.query(Phone.CONTENT_URI, arrayOf(Phone.NUMBER, Phone.NORMALIZED_NUMBER), "${Phone.CONTACT_ID}=?",
            arrayOf(contactId.toString()), null)?.use { cursor ->
            var found = false
            while (cursor.moveToNext()) {
                val actual = whatsappE164(cursor.getString(1) ?: cursor.string(0), region)
                if (actual != expected) return@use false
                found = true
            }
            found
        } == true

    private fun nameByNumber(number: String): String {
        val fallback = number.ifBlank { "Bilinmeyen numara" }
        if (!hasPermission(Manifest.permission.READ_CONTACTS) || dialable(number) == null) return fallback
        return try {
            val uri = ContactsContract.PhoneLookup.CONTENT_FILTER_URI.buildUpon().appendPath(number).build()
            resolver.query(uri, arrayOf(ContactsContract.PhoneLookup.DISPLAY_NAME), null, null, null)
                ?.use { if (it.moveToFirst()) it.string(0).ifBlank { fallback } else fallback } ?: fallback
        } catch (_: SecurityException) { fallback }
    }

    private fun <T> rows(uri: Uri, fields: Array<String>, sort: String?, limit: Int, read: (Cursor) -> T): List<T> =
        resolver.query(uri, fields, null, null, sort)?.use { cursor ->
            buildList {
                while (size < limit && cursor.moveToNext()) add(read(cursor))
            }
        }.orEmpty()

    private fun launchPackage(pkg: String?): Boolean =
        pkg?.let { context.packageManager.getLaunchIntentForPackage(it) }?.let(::start) == true

    private fun start(intent: Intent): Boolean = try {
        if (context !is Activity) intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        context.startActivity(intent)
        true
    } catch (_: ActivityNotFoundException) { false }
      catch (_: SecurityException) { false }

    private fun hasPermission(permission: String): Boolean =
        context.checkSelfPermission(permission) == PackageManager.PERMISSION_GRANTED

    private fun requirePermission(permission: String) {
        if (!hasPermission(permission)) throw SecurityException()
    }

    private fun Cursor.string(column: Int): String = getString(column).orEmpty()
    private fun dateSort(date: String, id: String): String = "$date DESC, $id DESC"

    internal companion object {
        private const val WHATSAPP = "com.whatsapp"
        private const val WHATSAPP_BUSINESS = "com.whatsapp.w4b"
        private const val WHATSAPP_VOICE = "vnd.android.cursor.item/vnd.com.whatsapp.voip.call"
        private val phoneCharacters = Regex("[+0-9(). \\-]{2,50}")
        private val internationalNumber = Regex("\\+[1-9][0-9]{6,14}")

        private fun dialable(number: String): String? {
            val value = number.trim().takeIf(phoneCharacters::matches) ?: return null
            return value.filter { it == '+' || it.isDigit() }.takeIf { it.matches(Regex("\\+?[0-9]{2,15}")) }
        }

        fun whatsappE164(number: String, defaultRegion: String): String? {
            val raw = dialable(number) ?: return null
            val normalized = if (raw.startsWith("00")) "+${raw.drop(2)}" else raw
            val region = defaultRegion.uppercase(Locale.ROOT).takeIf { it == "KR" || it == "TR" } ?: return null
            return PhoneNumberUtils.formatNumberToE164(normalized, region)?.takeIf(internationalNumber::matches)
        }
    }
}
