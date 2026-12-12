package com.bjk.takip

import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.ImageDecoder
import android.graphics.pdf.PdfRenderer
import android.net.Uri
import android.os.ParcelFileDescriptor
import android.os.Build
import android.provider.OpenableColumns
import android.util.Base64
import com.google.android.gms.tasks.Tasks
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.korean.KoreanTextRecognizerOptions
import java.io.File
import kotlin.math.roundToInt

internal object BoruDocument {
    private const val MAX_BYTES = 20 * 1024 * 1024
    private const val MAX_PAGES = 8
    private const val MAX_RAW = 4 * 1024 * 1024
    private val TABLE_TYPES = arrayOf(
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "text/csv", "text/comma-separated-values",
        "application/csv", "text/tab-separated-values", "text/plain"
    )
    private val TABLE_EXT = Regex("\\.(xlsx|csv|tsv|txt)$", RegexOption.IGNORE_CASE)
    private const val MAX_SIDE = 2200

    fun picker(receipt: Boolean) = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
        addCategory(Intent.CATEGORY_OPENABLE)
        type = if (receipt) "image/*" else "*/*"
        putExtra(Intent.EXTRA_MIME_TYPES, if (receipt) arrayOf("image/*") else arrayOf("image/*", "application/pdf"))
    }

    /** BÖRÜ işleme motoru: fotoğraf, PDF, Excel, CSV ve metin dosyası. */
    fun pickerAny() = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
        addCategory(Intent.CATEGORY_OPENABLE)
        type = "*/*"
        putExtra(Intent.EXTRA_MIME_TYPES, arrayOf("image/*", "application/pdf", *TABLE_TYPES))
    }

    fun mimeOf(context: Context, uri: Uri) = context.contentResolver.getType(uri).orEmpty()
    fun needsOcr(mime: String) = mime.startsWith("image/") || mime == "application/pdf"

    fun displayName(context: Context, uri: Uri): String = try {
        context.contentResolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use {
            if (it.moveToFirst()) it.getString(0).orEmpty() else ""
        }.orEmpty()
    } catch (_: Exception) { "" }

    /** Tablo veya metin dosyasını ham olarak (base64) döndürür; çözümleme web tarafında yapılır. */
    fun readRaw(context: Context, uri: Uri, mime: String): String {
        val name = displayName(context, uri)
        require(mime in TABLE_TYPES || TABLE_EXT.containsMatchIn(name)) { "Fotoğraf, PDF, Excel (.xlsx), CSV veya metin dosyası seç." }
        val bytes = requireNotNull(context.contentResolver.openInputStream(uri)).use { input ->
            val out = java.io.ByteArrayOutputStream()
            val buffer = ByteArray(64 * 1024)
            while (true) {
                val size = input.read(buffer)
                if (size < 0) break
                require(out.size() + size <= MAX_RAW) { "Tablo dosyası en fazla 4 MB olabilir." }
                out.write(buffer, 0, size)
            }
            out.toByteArray()
        }
        return Base64.encodeToString(bytes, Base64.NO_WRAP)
    }

    fun recognize(context: Context, uri: Uri, receipt: Boolean, mimeOverride: String? = null): String {
        val resolver = context.contentResolver
        val mime = mimeOverride ?: resolver.getType(uri).orEmpty()
        require(mime.startsWith("image/") || (!receipt && mime == "application/pdf")) {
            "Fiş için fotoğraf, randevu için fotoğraf veya PDF seç."
        }
        val recognizer = TextRecognition.getClient(KoreanTextRecognizerOptions.Builder().build())
        try {
            fun read(image: InputImage) = Tasks.await(recognizer.process(image)).text
            if (mime.startsWith("image/")) {
                if (Build.VERSION.SDK_INT < 28) return read(InputImage.fromFilePath(context, uri))
                val source = ImageDecoder.createSource(resolver, uri)
                val bitmap = ImageDecoder.decodeBitmap(source) { decoder, info, _ ->
                    decoder.allocator = ImageDecoder.ALLOCATOR_SOFTWARE
                    val scale = MAX_SIDE.toDouble() / maxOf(info.size.width, info.size.height)
                    if (scale < 1) decoder.setTargetSize(
                        (info.size.width * scale).roundToInt().coerceAtLeast(1),
                        (info.size.height * scale).roundToInt().coerceAtLeast(1)
                    )
                }
                return try { read(InputImage.fromBitmap(bitmap, 0)) } finally { bitmap.recycle() }
            }
            // Some document providers return a pipe. PdfRenderer requires a seekable descriptor.
            val file = File.createTempFile("boru-belge-", ".pdf", context.cacheDir)
            try {
                requireNotNull(resolver.openInputStream(uri)).use { input ->
                    file.outputStream().use { output ->
                        val buffer = ByteArray(64 * 1024)
                        var total = 0
                        while (true) {
                            val size = input.read(buffer)
                            if (size < 0) break
                            total += size
                            require(total <= MAX_BYTES) { "PDF en fazla 20 MB olabilir." }
                            output.write(buffer, 0, size)
                        }
                    }
                }
                val descriptor = ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY)
                val renderer = try { PdfRenderer(descriptor) } catch (error: Exception) {
                    descriptor.close()
                    throw error
                }
                // The renderer keeps an open descriptor after unlinking the temporary copy.
                file.delete()
                return renderer.use { pdf ->
                    require(pdf.pageCount in 1..MAX_PAGES) { "PDF en fazla 8 sayfa olabilir." }
                    (0 until pdf.pageCount).joinToString("\n\n") { index ->
                        pdf.openPage(index).use { page ->
                            val scale = MAX_SIDE.toDouble() / maxOf(page.width, page.height)
                            val bitmap = Bitmap.createBitmap(
                                (page.width * scale).roundToInt().coerceAtLeast(1),
                                (page.height * scale).roundToInt().coerceAtLeast(1), Bitmap.Config.ARGB_8888
                            )
                            try {
                                bitmap.eraseColor(Color.WHITE)
                                page.render(bitmap, null, null, PdfRenderer.Page.RENDER_MODE_FOR_DISPLAY)
                                read(InputImage.fromBitmap(bitmap, 0))
                            } finally { bitmap.recycle() }
                        }
                    }
                }
            } finally { file.delete() }
        } finally { recognizer.close() }
    }
}
