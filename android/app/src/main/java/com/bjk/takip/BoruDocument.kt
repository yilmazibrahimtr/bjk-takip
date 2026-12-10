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
import com.google.android.gms.tasks.Tasks
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.korean.KoreanTextRecognizerOptions
import java.io.File
import kotlin.math.roundToInt

internal object BoruDocument {
    private const val MAX_BYTES = 20 * 1024 * 1024
    private const val MAX_PAGES = 5
    private const val MAX_SIDE = 2200

    fun picker(receipt: Boolean) = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
        addCategory(Intent.CATEGORY_OPENABLE)
        type = if (receipt) "image/*" else "*/*"
        putExtra(Intent.EXTRA_MIME_TYPES, if (receipt) arrayOf("image/*") else arrayOf("image/*", "application/pdf"))
    }

    fun recognize(context: Context, uri: Uri, receipt: Boolean): String {
        val resolver = context.contentResolver
        val mime = resolver.getType(uri).orEmpty()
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
                    require(pdf.pageCount in 1..MAX_PAGES) { "Randevu PDF’si en fazla 5 sayfa olabilir." }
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
