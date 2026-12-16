package com.bjk.takip

import android.content.Context
import android.widget.RemoteViews
import org.json.JSONObject
import java.time.LocalDate
import java.time.ZoneId

/** OCAK: garajdan bağımsız, gizlilik önizlemesini destekleyen sağlık özeti. */
class SaglikOdakWidget : TamgaHomeWidget() {
    override fun buildViews(context: Context, data: JSONObject, hidden: Boolean, height: Int): RemoteViews {
        val health = data.optJSONObject("saglik")
        val today=LocalDate.now(ZoneId.of("Asia/Seoul")).toString()
        val current=health?.optString("date")==today
        val steps=if(current) health?.optInt("adim",-1)?:-1 else -1
        val sleep=health?.optString("uyku").orEmpty().takeIf{it.isNotBlank()}?:"—"
        val medicine=data.optInt("ilacAdet",-1).takeIf{it>=0}
        return RemoteViews(context.packageName,R.layout.widget_saglik_odak).apply {
            setTextViewText(R.id.sg_steps,if(steps<0)"—" else steps.toString())
            setTextViewText(R.id.sg_sleep,if(hidden)"Gizli" else sleep)
            setTextViewText(R.id.sg_meds,if(hidden)"Gizli" else medicine?.toString()?:"—")
            setTextViewText(R.id.sg_date,"Bugün · Seul")
            val i=android.content.Intent(context,MainActivity::class.java)
                .addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK)
                .putExtra("hash","saglik")
            setOnClickPendingIntent(R.id.sg_root,android.app.PendingIntent.getActivity(context,0x5301,i,
                android.app.PendingIntent.FLAG_IMMUTABLE or android.app.PendingIntent.FLAG_UPDATE_CURRENT))
        }
    }
}
