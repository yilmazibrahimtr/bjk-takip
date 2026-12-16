package com.bjk.takip

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.os.Looper
import com.google.android.gms.location.FusedLocationProviderClient
import com.google.android.gms.location.LocationCallback
import com.google.android.gms.location.LocationRequest
import com.google.android.gms.location.LocationResult
import com.google.android.gms.location.LocationServices
import com.google.android.gms.location.Priority

/** Araç Bluetooth'una bağlıyken konumu kaydeden ön plan hizmeti. */
class TripService : Service() {
    companion object {
        const val CH = "trip"
        const val CHANGED = "com.bjk.takip.TRIP_CHANGED"
        @Volatile var running = false
        fun start(ctx: Context) {
            val i = Intent(ctx, TripService::class.java)
            if (Build.VERSION.SDK_INT >= 26) ctx.startForegroundService(i) else ctx.startService(i)
        }
        fun stop(ctx: Context) { ctx.stopService(Intent(ctx, TripService::class.java)) }
        fun channel(ctx: Context) {
            if (Build.VERSION.SDK_INT >= 26) {
                val nm = ctx.getSystemService(NotificationManager::class.java)
                nm.createNotificationChannel(NotificationChannel(CH, "Yolculuk kaydı", NotificationManager.IMPORTANCE_LOW))
            }
        }
    }

    private var client: FusedLocationProviderClient? = null
    private val pts = ArrayList<DoubleArray>()
    private var startMs = 0L
    private val cb = object : LocationCallback() {
        override fun onLocationResult(r: LocationResult) {
            for (l in r.locations) {
                if (l.hasAccuracy() && l.accuracy > 60) continue
                synchronized(pts) { pts.add(doubleArrayOf(l.latitude, l.longitude, l.time / 1000.0, l.speed.toDouble())) }
            }
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (running) return START_NOT_STICKY
        channel(this)
        val open = PendingIntent.getActivity(this, 1, Intent(this, MainActivity::class.java).putExtra("hash", "arac"), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val n: Notification = Notification.Builder(this, CH)
            .setContentTitle("Yolculuk kaydediliyor")
            .setContentText("Kafkas Kartalı · araç bağlantısı kesilince kayıt biter")
            .setSmallIcon(android.R.drawable.ic_menu_mylocation)
            .setContentIntent(open).setOngoing(true).build()
        try {
            if (Build.VERSION.SDK_INT >= 29) startForeground(42, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION) else startForeground(42, n)
        } catch (e: Exception) { stopSelf(); return START_NOT_STICKY }
        running = true
        startMs = System.currentTimeMillis()
        client = LocationServices.getFusedLocationProviderClient(this)
        val req = LocationRequest.Builder(Priority.PRIORITY_HIGH_ACCURACY, 5000L).setMinUpdateDistanceMeters(15f).build()
        try { client?.requestLocationUpdates(req, cb, Looper.getMainLooper()) } catch (e: SecurityException) { stopSelf() }
        notifyTripChanged(this)
        return START_NOT_STICKY
    }

    override fun onDestroy() {
        running = false
        try { client?.removeLocationUpdates(cb) } catch (_: Exception) { }
        val copy = synchronized(pts) { ArrayList(pts) }
        val s = startMs; val e = System.currentTimeMillis(); val ctx = applicationContext
        Thread {
            val saved = runCatching { TripStore.save(ctx, s, e, copy) }.getOrDefault(false)
            notifyTripChanged(ctx)
            if (saved) {
                runCatching { TamgaWidgetData.updateAll(ctx) }
                if (runCatching { TripStore.addPlaces(ctx, s, copy) }.getOrDefault(false)) notifyTripChanged(ctx)
            }
        }.start()
        super.onDestroy()
    }

    private fun notifyTripChanged(ctx: Context) {
        ctx.sendBroadcast(Intent(CHANGED).setPackage(ctx.packageName))
    }
}
