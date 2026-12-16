package com.bjk.takip

import android.content.Context
import android.location.Geocoder
import android.location.Location
import android.util.AtomicFile
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.Locale

/** Yolculuk kayıtları yalnızca telefonda, uygulamanın kendi klasöründe (trips.json) tutulur. */
object TripStore {
    private fun file(ctx: Context) = AtomicFile(File(ctx.filesDir, "trips.json"))

    @Synchronized
    fun all(ctx: Context): JSONArray = try { JSONArray(file(ctx).readFully().decodeToString()) } catch (e: Exception) { JSONArray() }

    private fun city(ctx: Context, lat: Double, lng: Double): String = try {
        @Suppress("DEPRECATION")
        val a = Geocoder(ctx, Locale.KOREAN).getFromLocation(lat, lng, 1)?.firstOrNull()
        a?.locality ?: a?.subAdminArea ?: a?.adminArea ?: ""
    } catch (e: Exception) { "" }

    private fun place(ctx: Context, lat: Double, lng: Double): String = try {
        @Suppress("DEPRECATION")
        val a = Geocoder(ctx, Locale("tr")).getFromLocation(lat, lng, 1)?.firstOrNull()
        if (a == null) "" else listOfNotNull(a.subLocality ?: a.thoroughfare, a.locality ?: a.subAdminArea).distinct().joinToString(", ")
    } catch (e: Exception) { "" }

    fun segmentMeters(previous: DoubleArray, next: DoubleArray): Double {
        val result = FloatArray(1)
        Location.distanceBetween(previous[0], previous[1], next[0], next[1], result)
        return result[0].toDouble()
    }

    fun displayKm(meters: Double) = Math.round(meters / 100.0) / 10.0

    fun save(ctx: Context, startMs: Long, endMs: Long, pts: List<DoubleArray>,
             meters: Double = (1 until pts.size).sumOf { segmentMeters(pts[it - 1], pts[it]) },
             fuelL100: Double? = null): Boolean {
        if (startMs <= 0 || endMs < startMs || pts.size < 2) return false
        val km = meters / 1000.0
        val maxV = pts.subList(1, pts.size).maxOf { it[3] }
        if (!km.isFinite() || km < 0.3) return false
        val step = maxOf(1, pts.size / 600)
        val arr = JSONArray()
        for (i in pts.indices step step) arr.put(JSONArray().put(round5(pts[i][0])).put(round5(pts[i][1])))
        arr.put(JSONArray().put(round5(pts.last()[0])).put(round5(pts.last()[1])))
        val durMin = (endMs - startMs) / 60000.0
        val o = JSONObject()
            .put("id", startMs).put("start", startMs).put("end", endMs)
            .put("km", displayKm(meters)).put("min", Math.round(durMin))
            .put("avgKmh", if (durMin > 0) Math.round(km / (durMin / 60.0)) else 0)
            .put("maxKmh", Math.round(maxV * 3.6))
            .put("from", "").put("to", "").put("fromCity", "").put("toCity", "")
            .put("toLat", pts.last()[0]).put("toLng", pts.last()[1])
            .put("pts", arr)
        if (fuelL100 != null && fuelL100.isFinite() && fuelL100 > 0) o.put("fuelL100", fuelL100)
        return writeTrip(ctx, o)
    }

    // Adres çözümlemesi tamamlanan mesafenin kaydedilmesini veya görünmesini bekletmez.
    fun addPlaces(ctx: Context, startMs: Long, pts: List<DoubleArray>): Boolean {
        val start = pts.first()
        val end = pts.last()
        val addresses = JSONObject()
            .put("id", startMs)
            .put("from", place(ctx, start[0], start[1])).put("to", place(ctx, end[0], end[1]))
            .put("fromCity", city(ctx, start[0], start[1])).put("toCity", city(ctx, end[0], end[1]))
        if (addresses.keys().asSequence().none { it != "id" && addresses.optString(it).isNotBlank() }) return false
        return writeTrip(ctx, addresses, updatePlaces = true)
    }

    @Synchronized
    private fun writeTrip(ctx: Context, record: JSONObject, updatePlaces: Boolean = false): Boolean {
        val storage = file(ctx)
        val list = if (storage.baseFile.exists() || File(ctx.filesDir, "trips.json.bak").exists()) {
            JSONArray(storage.readFully().decodeToString())
        } else JSONArray()
        val existing = (0 until list.length()).asSequence().mapNotNull { list.optJSONObject(it) }
            .firstOrNull { it.optLong("id") == record.optLong("id") }
        if (updatePlaces) {
            if (existing == null) return false
            for (key in listOf("from", "to", "fromCity", "toCity")) existing.put(key, record.getString(key))
        } else {
            if (existing != null) return false
            list.put(record)
        }
        val keep = JSONArray()
        for (i in maxOf(0, list.length() - 3000) until list.length()) keep.put(list.get(i))
        val output = storage.startWrite()
        try {
            output.write(keep.toString().encodeToByteArray())
            storage.finishWrite(output)
        } catch (error: Exception) {
            storage.failWrite(output)
            throw error
        }
        return true
    }

    private fun round5(v: Double) = Math.round(v * 1e5) / 1e5
}
