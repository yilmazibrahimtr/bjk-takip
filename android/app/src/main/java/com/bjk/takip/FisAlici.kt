package com.bjk.takip

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.net.Uri
import android.util.Base64
import androidx.core.content.FileProvider
import androidx.exifinterface.media.ExifInterface
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.IOException
import java.util.UUID

/**
 * DEFTERDAR fiş alıcı: WebView'in dosya seçici geri çağrısına bağlı kalmadan kamera/dosya seçer.
 * Seçim ve kamera yolu SharedPreferences'ta tutulur; katlanınca ya da süreç yeniden başlayınca kaybolmaz.
 * Görseller 2200 px'e küçültülüp JPEG'e çevrilir (yükleme hızlanır), PDF olduğu gibi alınır.
 */
object FisAlici {
    const val RC_CAM = 4801
    const val RC_FILE = 4802
    private const val P = "tamga_fis"

    private fun prefs(c: Context) = c.getSharedPreferences(P, Context.MODE_PRIVATE)

    fun start(a: Activity, mode: String, tag: String) {
        val p = prefs(a).edit().putString("tag", tag)
        if (mode == "camera") {
            val dir = File(a.cacheDir, "fis").apply { mkdirs() }
            val f = File(dir, "fis-" + System.currentTimeMillis() + "-" + UUID.randomUUID().toString().take(8) + ".jpg")
            p.putString("cam", f.absolutePath).commit()
            val uri = FileProvider.getUriForFile(a, a.packageName + ".files", f)
            val cam = Intent(android.provider.MediaStore.ACTION_IMAGE_CAPTURE).apply {
                putExtra(android.provider.MediaStore.EXTRA_OUTPUT, uri)
                addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION or Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
            a.startActivityForResult(cam, RC_CAM)
        } else {
            p.commit()
            val pick = Intent(Intent.ACTION_OPEN_DOCUMENT).apply {
                type = "*/*"
                addCategory(Intent.CATEGORY_OPENABLE)
                putExtra(Intent.EXTRA_MIME_TYPES, arrayOf("image/*", "application/pdf"))
                putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
            }
            a.startActivityForResult(pick, RC_FILE)
        }
    }

    /** Sonucu işler; hazırlanan dosya sayısını döndürür (arka planda çağrılmalı). */
    fun result(a: Activity, requestCode: Int, resultCode: Int, data: Intent?): Int {
        val p = prefs(a)
        if (resultCode != Activity.RESULT_OK) { p.edit().remove("cam").apply(); return 0 }
        val tag = p.getString("tag", "") ?: ""
        val uris = ArrayList<Uri>()
        if (requestCode == RC_CAM) {
            val path = p.getString("cam", null) ?: return 0
            val f = File(path); if (!f.exists() || f.length() == 0L) return 0
            uris.add(Uri.fromFile(f))
        } else {
            data?.clipData?.let { c -> for (i in 0 until c.itemCount) uris.add(c.getItemAt(i).uri) }
            data?.data?.let { if (!uris.contains(it)) uris.add(it) }
        }
        val count = stage(a, uris, tag)
        if (requestCode == RC_CAM) p.getString("cam", null)?.let { File(it).delete() }
        p.edit().remove("cam").apply()
        return count
    }

    fun shared(c: Context, uri: Uri, declaredType: String): Boolean =
        stage(c, listOf(uri), "", declaredType) > 0

    @Synchronized
    private fun stage(c: Context, uris: List<Uri>, tag: String, declaredType: String? = null): Int {
        val p = prefs(c)
        val out = File(c.cacheDir, "fis-hazir").apply { mkdirs() }
        val pending = try { JSONArray(p.getString("pending", "[]")) } catch (_: Exception) { JSONArray() }
        var count = 0
        for (uri in uris) {
            var output: File? = null
            try {
                val mime = if (uri.scheme == "file") "image/jpeg"
                    else c.contentResolver.getType(uri)?.takeUnless { it == "application/octet-stream" } ?: declaredType ?: "image/jpeg"
                val id = UUID.randomUUID()
                val originalName = adOf(c, uri)?.take(180)
                if (mime == "application/pdf") {
                    val file = File(out, "ekstre-$id.pdf")
                    output = file
                    copyPdf(c, uri, file)
                    pending.put(JSONObject().put("path", file.absolutePath).put("name", originalName ?: file.name).put("mime", mime).put("tag", tag))
                } else {
                    val file = File(out, "fis-$id.jpg")
                    output = file
                    if (!jpeg(c, uri, file)) throw IOException("Görsel okunamadı")
                    pending.put(JSONObject().put("path", file.absolutePath).put("name", (originalName ?: "fis").substringBeforeLast('.') + ".jpg").put("mime", "image/jpeg").put("tag", tag))
                }
                count++
            } catch (_: Exception) { output?.delete() }
        }
        if (count > 0) p.edit().putString("pending", pending.toString()).apply()
        return count
    }

    private fun copyPdf(c: Context, uri: Uri, file: File) {
        val limit = 20L * 1024 * 1024
        open(c, uri).use { input ->
            file.outputStream().use { sink ->
                val buffer = ByteArray(DEFAULT_BUFFER_SIZE)
                var total = 0L
                while (true) {
                    val size = input.read(buffer)
                    if (size < 0) break
                    total += size
                    if (total > limit) throw IOException("PDF 20 MB sınırını aşıyor")
                    sink.write(buffer, 0, size)
                }
                if (total == 0L) throw IOException("PDF boş")
            }
        }
    }

    fun count(c: Context): Int = try { JSONArray(prefs(c).getString("pending", "[]")).length() } catch (_: Exception) { 0 }

    /** Bekleyen dosyaları base64 olarak verir ve kuyruğu boşaltır. */
    @Synchronized
    fun take(c: Context): String {
        val p = prefs(c)
        val pending = try { JSONArray(p.getString("pending", "[]")) } catch (_: Exception) { JSONArray() }
        val res = JSONArray()
        for (i in 0 until pending.length()) {
            val o = pending.getJSONObject(i); val f = File(o.getString("path"))
            if (!f.exists()) continue
            res.put(JSONObject().put("name", o.optString("name")).put("mime", o.optString("mime")).put("tag", o.optString("tag"))
                .put("b64", Base64.encodeToString(f.readBytes(), Base64.NO_WRAP)))
            f.delete()
        }
        p.edit().putString("pending", "[]").apply()
        return res.toString()
    }

    private fun open(a: Context, u: Uri) = a.contentResolver.openInputStream(u) ?: throw IllegalStateException("açılamadı")

    private fun adOf(a: Context, u: Uri): String? = try {
        if (u.scheme == "file") u.lastPathSegment else a.contentResolver.query(u, arrayOf(android.provider.OpenableColumns.DISPLAY_NAME), null, null, null)?.use { if (it.moveToFirst()) it.getString(0) else null }
    } catch (_: Exception) { null }

    private fun jpeg(a: Context, u: Uri, out: File): Boolean {
        val b = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        open(a, u).use { BitmapFactory.decodeStream(it, null, b) }
        if (b.outWidth <= 0) return false
        var s = 1; while (maxOf(b.outWidth, b.outHeight) / (s * 2) >= 2200) s *= 2
        var bmp = open(a, u).use { BitmapFactory.decodeStream(it, null, BitmapFactory.Options().apply { inSampleSize = s }) } ?: return false
        return try {
            val k = 2200f / maxOf(bmp.width, bmp.height)
            if (k < 1f) {
                val scaled = Bitmap.createScaledBitmap(bmp, (bmp.width * k).toInt(), (bmp.height * k).toInt(), true)
                if (scaled !== bmp) { bmp.recycle(); bmp = scaled }
            }
            val rot = try { open(a, u).use { when (ExifInterface(it).getAttributeInt(ExifInterface.TAG_ORIENTATION, 1)) { 6 -> 90f; 3 -> 180f; 8 -> 270f; else -> 0f } } } catch (_: Exception) { 0f }
            if (rot != 0f) {
                val rotated = Bitmap.createBitmap(bmp, 0, 0, bmp.width, bmp.height, Matrix().apply { postRotate(rot) }, true)
                if (rotated !== bmp) { bmp.recycle(); bmp = rotated }
            }
            out.outputStream().use { bmp.compress(Bitmap.CompressFormat.JPEG, 86, it) }
            out.length() > 0
        } finally {
            if (!bmp.isRecycled) bmp.recycle()
        }
    }
}
