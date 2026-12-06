package com.bjk.takip

import android.content.Context
import android.location.Geocoder
import android.location.Location
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.Locale

/** Yolculuk kayıtları yalnızca telefonda, uygulamanın kendi klasöründe (trips.json) tutulur. */
object TripStore {
    private fun file(ctx: Context) = File(ctx.filesDir, "trips.json")

    @Synchronized
    fun all(ctx: Context): JSONArray = try { JSONArray(file(ctx).readText()) } catch (e: Exception) { JSONArray() }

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

    @Synchronized
    fun save(ctx: Context, startMs: Long, endMs: Long, pts: List<DoubleArray>) {
        if (pts.size < 2) return
        var m = 0.0; var maxV = 0.0
        val r = FloatArray(1)
        for (i in 1 until pts.size) {
            Location.distanceBetween(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], r)
            m += r[0]; maxV = maxOf(maxV, pts[i][3])
        }
        val km = m / 1000.0
        if (km < 0.3) return
        val step = maxOf(1, pts.size / 600)
        val arr = JSONArray()
        for (i in pts.indices step step) arr.put(JSONArray().put(round5(pts[i][0])).put(round5(pts[i][1])))
        arr.put(JSONArray().put(round5(pts.last()[0])).put(round5(pts.last()[1])))
        val durMin = (endMs - startMs) / 60000.0
        val o = JSONObject()
            .put("id", startMs).put("start", startMs).put("end", endMs)
            .put("km", Math.round(km * 10) / 10.0).put("min", Math.round(durMin))
            .put("avgKmh", if (durMin > 0) Math.round(km / (durMin / 60.0)) else 0)
            .put("maxKmh", Math.round(maxV * 3.6))
            .put("from", place(ctx, pts.first()[0], pts.first()[1]))
            .put("to", place(ctx, pts.last()[0], pts.last()[1]))
            .put("fromCity", city(ctx, pts.first()[0], pts.first()[1]))
            .put("toCity", city(ctx, pts.last()[0], pts.last()[1]))
            .put("toLat", pts.last()[0]).put("toLng", pts.last()[1])
            .put("pts", arr)
        val list = all(ctx)
        list.put(o)
        val keep = JSONArray()
        val from = maxOf(0, list.length() - 3000)
        for (i in from until list.length()) keep.put(list.get(i))
        file(ctx).writeText(keep.toString())
        try { TamgaWidgetData.updateAll(ctx) } catch (_: Exception) { }
    }

    private fun round5(v: Double) = Math.round(v * 1e5) / 1e5
}
