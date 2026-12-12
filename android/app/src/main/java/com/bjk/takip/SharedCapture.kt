package com.bjk.takip

import android.content.ContentResolver
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.ImageDecoder
import android.os.Build
import android.provider.OpenableColumns
import android.net.Uri
import android.util.Base64
import androidx.core.content.IntentCompat
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.IOException
import java.nio.ByteBuffer
import java.util.UUID

internal class SharedCapture private constructor(
    val id: String,
    private val name: String,
    private val mime: String,
    private val bytes: ByteArray
) {
    class Rejected(message: String) : IOException(message)

    fun info(): String = JSONObject()
        .put("id", id).put("name", name).put("mime", mime).put("size", bytes.size).toString()

    fun chunk(offset: Int, count: Int): String {
        if (offset < 0 || count !in 1..CHUNK_SIZE || offset > bytes.size - count) return ""
        return Base64.encodeToString(bytes, offset, count, Base64.NO_WRAP)
    }

    /** BÖRÜ: paylaşılan fotoğraf ya da PDF'i telefonda okur (geçici kopya hemen silinir). */
    fun recognize(context: Context): String {
        require(mime.startsWith("image/") || mime == "application/pdf") { "Bu dosya metin olarak okunamaz." }
        val temp = java.io.File.createTempFile("boru-paylasim-", if (mime == "application/pdf") ".pdf" else ".img", context.cacheDir)
        return try {
            temp.writeBytes(bytes)
            BoruDocument.recognize(context, Uri.fromFile(temp), false, mime)
        } finally { temp.delete() }
    }

    companion object {
        const val XLSX = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        val TEXT_TYPES = setOf("text/csv", "text/comma-separated-values", "text/plain", "text/tab-separated-values", "application/csv")
        private const val LIMIT = 20 * 1024 * 1024
        private const val CHUNK_SIZE = 256 * 1024
        private const val MAX_PHOTO_EDGE = 2600

        fun read(context: Context, intent: Intent, declaredType: String): SharedCapture {
            val uri = IntentCompat.getParcelableExtra(intent, Intent.EXTRA_STREAM, Uri::class.java)
                ?: intent.clipData?.takeIf { it.itemCount == 1 }?.getItemAt(0)?.uri
                ?: throw Rejected("Tek bir dosya seç.")
            if (uri.scheme != ContentResolver.SCHEME_CONTENT || uri.authority.isNullOrEmpty() || uri.authority == "${context.packageName}.files") {
                throw Rejected("Paylaşılan dosya okunamadı.")
            }
            val resolver = context.contentResolver
            val name = runCatching {
                resolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)
                    ?.use { cursor -> if (cursor.moveToFirst()) cursor.getString(0) else null }
            }.getOrNull()?.take(180)?.takeIf { it.isNotBlank() } ?: "Paylaşılan dosya"
            val data = resolver.openInputStream(uri)?.use { input ->
                ByteArrayOutputStream().use { output ->
                    val buffer = ByteArray(DEFAULT_BUFFER_SIZE)
                    while (true) {
                        val size = input.read(buffer)
                        if (size < 0) break
                        if (output.size() > LIMIT - size) throw Rejected("Bir dosya en fazla 20 MB olabilir.")
                        output.write(buffer, 0, size)
                    }
                    output.toByteArray()
                }
            } ?: throw Rejected("Paylaşılan dosya okunamadı.")
            val type = determineType(data)
            if (type.isNotEmpty()) return SharedCapture(UUID.randomUUID().toString(), name, type, data)
            // BÖRÜ: Excel, CSV ve metin dosyaları web tarafında çözülür.
            val zip = data.size > 4 && data[0] == 0x50.toByte() && data[1] == 0x4B.toByte()
            if (zip && (name.endsWith(".xlsx", true) || declaredType == XLSX)) return SharedCapture(UUID.randomUUID().toString(), name, XLSX, data)
            if (!zip && (declaredType in TEXT_TYPES || Regex("\\.(csv|tsv|txt)$", RegexOption.IGNORE_CASE).containsMatchIn(name))) {
                return SharedCapture(UUID.randomUUID().toString(), name, if (name.endsWith(".txt", true)) "text/plain" else "text/csv", data)
            }
            // Android fotoğraf sağlayıcılarının JPEG/PNG dışındaki kamera biçimlerini de kabul et.
            if (Build.VERSION.SDK_INT >= 28 && declaredType.startsWith("image/")) {
                val jpeg = convertImage(data)
                return SharedCapture(UUID.randomUUID().toString(), name.substringBeforeLast('.') + ".jpg", "image/jpeg", jpeg)
            }
            throw Rejected("Fotoğraf, PDF, Excel (.xlsx), CSV veya metin dosyası seç.")
        }

        private fun determineType(bytes: ByteArray): String {
            fun match(offset: Int, expected: String) = expected.indices.all { i ->
                bytes.getOrNull(offset + i)?.toInt() == expected[i].code
            }
            fun signature(vararg expected: Int) = expected.indices.all { i ->
                bytes.getOrNull(i)?.let { it.toInt() and 0xff } == expected[i]
            }
            return when {
                signature(255, 216, 255) -> "image/jpeg"
                signature(137, 80, 78, 71, 13, 10, 26, 10) -> "image/png"
                match(0, "RIFF") && match(8, "WEBP") -> "image/webp"
                match(0, "GIF87a") || match(0, "GIF89a") -> "image/gif"
                match(0, "%PDF-") -> "application/pdf"
                else -> ""
            }
        }

        @androidx.annotation.RequiresApi(28)
        private fun convertImage(bytes: ByteArray): ByteArray {
            val source = ImageDecoder.createSource(ByteBuffer.wrap(bytes))
            val photo = ImageDecoder.decodeBitmap(source) { decoder, info, _ ->
                val width = info.size.width
                val height = info.size.height
                val scale = minOf(1.0, MAX_PHOTO_EDGE.toDouble() / maxOf(width, height))
                decoder.allocator = ImageDecoder.ALLOCATOR_SOFTWARE
                decoder.setTargetSize(maxOf(1, (width * scale).toInt()), maxOf(1, (height * scale).toInt()))
            }
            return try {
                ByteArrayOutputStream().use { output ->
                    if (!photo.compress(Bitmap.CompressFormat.JPEG, 88, output) || output.size() > LIMIT) {
                        throw Rejected("Fotoğraf açılamadı.")
                    }
                    output.toByteArray()
                }
            } finally {
                photo.recycle()
            }
        }
    }
}
