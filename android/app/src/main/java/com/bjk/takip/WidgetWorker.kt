package com.bjk.takip

import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import androidx.work.Constraints
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.Worker
import androidx.work.WorkerParameters
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.TimeUnit

/** widget.json dosyasını indirir, saklar ve widget'ları yeniler. */
class WidgetWorker(ctx: Context, params: WorkerParameters) : Worker(ctx, params) {
    override fun doWork(): Result {
        return try {
            val conn = URL(Config.WIDGET_JSON + "?t=" + System.currentTimeMillis() / 60000).openConnection() as HttpURLConnection
            conn.connectTimeout = 15000
            conn.readTimeout = 20000
            conn.useCaches = false
            val text = conn.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() }
            conn.disconnect()
            applicationContext.getSharedPreferences("bjk", Context.MODE_PRIVATE).edit()
                .putString("widget", text).putLong("fetched", System.currentTimeMillis()).apply()
            refreshAll(applicationContext)
            try { WidgetData.downloadImages(applicationContext, org.json.JSONObject(text)) } catch (_: Exception) { }
            refreshAll(applicationContext)
            Result.success()
        } catch (e: Exception) {
            refreshAll(applicationContext)
            Result.retry()
        }
    }

    companion object {
        private val net = Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()

        fun schedule(ctx: Context) {
            val req = PeriodicWorkRequestBuilder<WidgetWorker>(1, TimeUnit.HOURS).setConstraints(net).build()
            WorkManager.getInstance(ctx).enqueueUniquePeriodicWork("bjk-widget", ExistingPeriodicWorkPolicy.KEEP, req)
        }

        fun runNow(ctx: Context) {
            val req = OneTimeWorkRequestBuilder<WidgetWorker>().setConstraints(net).build()
            WorkManager.getInstance(ctx).enqueueUniqueWork("bjk-widget-now", ExistingWorkPolicy.REPLACE, req)
        }

        fun refreshAll(ctx: Context) {
            val mgr = AppWidgetManager.getInstance(ctx)
            for (id in mgr.getAppWidgetIds(ComponentName(ctx, BjkWidget::class.java))) BjkWidget.render(ctx, mgr, id)
            val list: List<Pair<Class<out ListWidget>, ListWidget>> = listOf(
                FixtureWidget::class.java to FixtureWidget(), TableWidget::class.java to TableWidget(), LeadersWidget::class.java to LeadersWidget(),
                LigWidget::class.java to LigWidget(), OdemeWidget::class.java to OdemeWidget())
            for ((cls, w) in list) for (id in mgr.getAppWidgetIds(ComponentName(ctx, cls))) w.render(ctx, mgr, id)
            Yigin.hepsiniYenile(ctx)
        }
    }
}
