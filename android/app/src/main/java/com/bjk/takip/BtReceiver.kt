package com.bjk.takip

import android.app.NotificationManager
import android.app.PendingIntent
import android.bluetooth.BluetoothDevice
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.os.Build
import android.app.Notification

/** Araç Bluetooth'una bağlanınca kaydı başlatır, bağlantı kopunca bitirir. */
class BtReceiver : BroadcastReceiver() {
    override fun onReceive(ctx: Context, intent: Intent) {
        val dev: BluetoothDevice? = if (Build.VERSION.SDK_INT >= 33) intent.getParcelableExtra(BluetoothDevice.EXTRA_DEVICE, BluetoothDevice::class.java)
            else @Suppress("DEPRECATION") intent.getParcelableExtra(BluetoothDevice.EXTRA_DEVICE)
        val car = ctx.getSharedPreferences("bjk", Context.MODE_PRIVATE).getString("carAddr", null) ?: return
        if (dev == null || dev.address != car) return
        when (intent.action) {
            BluetoothDevice.ACTION_ACL_CONNECTED -> try { TripService.start(ctx) } catch (e: Exception) { askToStart(ctx) }
            BluetoothDevice.ACTION_ACL_DISCONNECTED -> TripService.stop(ctx)
        }
    }

    private fun askToStart(ctx: Context) {
        TripService.channel(ctx)
        val pi = PendingIntent.getActivity(ctx, 2, ShellLaunchGuard.stampInternalIntent(ctx, Intent(ctx, MainActivity::class.java).putExtra("hash", "arac").putExtra("startTrip", true)),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val n = Notification.Builder(ctx, TripService.CH).setContentTitle("Araca bağlandınız")
            .setContentText("Yolculuk kaydını başlatmak için dokunun").setSmallIcon(android.R.drawable.ic_menu_mylocation)
            .setContentIntent(pi).setAutoCancel(true).build()
        try { ctx.getSystemService(NotificationManager::class.java).notify(43, n) } catch (_: Exception) { }
    }
}
