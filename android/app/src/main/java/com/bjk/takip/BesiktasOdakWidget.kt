package com.bjk.takip

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.Bitmap
import android.graphics.BitmapShader
import android.graphics.Canvas
import android.graphics.Matrix
import android.graphics.Paint
import android.graphics.Shader
import android.net.Uri
import android.os.Bundle
import android.util.TypedValue
import android.view.View
import android.widget.RemoteViews
import org.json.JSONArray
import org.json.JSONObject
import java.util.Locale

/**
 * Beşiktaş'a özel iki bağımsız widget.
 * Veriler yalnız uygulamanın var olan sezon JSON'larından üretilen bjk anlık görüntüsünden okunur.
 * Her widget ID'sinin filtreleri bağımsızdır; önceki list widget'larına dokunulmaz.
 */
abstract class BesiktasOdakWidget : AppWidgetProvider() {
    protected abstract val oyuncu: Boolean
    private val action = "com.tamga.otag.BJK_ODAK"

    private fun pref(c: Context, id: Int, key: String, default: String) =
        WidgetPrefs.get(c, id, "bjkodak." + key, default)
    private fun save(c: Context, id: Int, key: String, value: String) =
        WidgetPrefs.put(c, id, mapOf("bjkodak." + key to value))
    private fun items(a: JSONArray?): List<JSONObject> =
        (0 until (a?.length() ?: 0)).mapNotNull { a?.optJSONObject(it) }
    private fun sports(c: Context, id: Int) = pref(c,id,"sport","f")
    private fun source(c: Context, id: Int): JSONObject =
        TamgaWidgetData.get(c).optJSONObject("bjk")?.optJSONObject(sports(c,id)) ?: JSONObject()
    private fun competition(c: Context,id:Int) = pref(c,id,"scope","tum")
    private fun mode(c: Context,id:Int) = pref(c,id,"mode","genel")
    private fun stats(c: Context,id:Int) = pref(c,id,"metric","0").toIntOrNull()?.coerceIn(0,99) ?: 0
    private fun index(c: Context,id:Int,key:String) = pref(c,id,key,"0").toIntOrNull()?.coerceAtLeast(0) ?: 0
    private fun fit(c:Context,id:Int, arr:List<JSONObject>) : List<JSONObject> {
        val scope=competition(c,id)
        if(scope=="tum") return arr
        return arr.filter {
            val s=it.optString("o").lowercase(Locale.forLanguageTag("tr-TR"))
            if(sports(c,id)=="f") if(scope=="lig") "lig" in s && "avrupa" !in s else "avrupa" in s || "uefa" in s
            else if(scope=="lig") "bsl" in s || "süper" in s else "euroleague" in s || "euro" in s
        }
    }
    private fun cats(c: Context,id:Int): List<Pair<String,String>> {
        val football=sports(c,id)=="f"
        return if(oyuncu) {
            if(football) listOf("g" to "Gol","a" to "Asist","xg" to "xG","su" to "Şut","si" to "İsabetli şut",
                "pas" to "Pas","pi" to "İsabetli pas","dk" to "Dakika","pu" to "Maç puanı",
                "top" to "Top kazanma","ku" to "Kurtarış")
            else listOf("g" to "Sayı","reb" to "Ribaund","ast" to "Asist","u" to "Üçlük",
                "stl" to "Top çalma","kay" to "Top kaybı","pir" to "PIR","dk" to "Dakika","blok" to "Blok")
        } else {
            if(football) listOf("pos" to "Topa sahip olma %","xg" to "Gol beklentisi (xG)",
                "net" to "Net fırsat","su" to "Şut","si" to "İsabetli şut",
                "kor" to "Korner","pas" to "Pas","pi" to "İsabetli pas",
                "top" to "Top kazanma","ku" to "Kurtarış","g" to "Atılan gol","y" to "Yenilen gol")
            else listOf("g" to "Atılan sayı","y" to "Yenilen sayı","reb" to "Ribaund",
                "ast" to "Asist","u" to "Üçlük","stl" to "Top çalma",
                "kay" to "Top kaybı","pir" to "PIR")
        }
    }
    private fun sum(rows:List<JSONObject>):JSONObject {
        val result=JSONObject()
        for(row in rows) for(k in row.keys()) result.put(k,result.optDouble(k,0.0)+row.optDouble(k,0.0))
        return result
    }
    private fun number(v: Double):String = if(v.isNaN() || v.isInfinite()) "—"
        else if(v==v.toLong().toDouble()) v.toLong().toString()
        else String.format(Locale.forLanguageTag("tr-TR"),"%.1f",v)
    private fun timeStamp(d:String) = if(d.length>=10) d.substring(8,10)+"."+d.substring(5,7)+"."+d.substring(0,4) else d
    private fun portrait(photo: Bitmap): Bitmap {
        val size = 96
        val scale = size.toFloat() / minOf(photo.width, photo.height)
        val matrix = Matrix().apply {
            setScale(scale, scale)
            postTranslate((size - photo.width * scale) / 2, (size - photo.height * scale) / 2)
        }
        val shader = BitmapShader(photo, Shader.TileMode.CLAMP, Shader.TileMode.CLAMP).apply { setLocalMatrix(matrix) }
        val paint = Paint(Paint.ANTI_ALIAS_FLAG or Paint.FILTER_BITMAP_FLAG).apply { this.shader = shader }
        return Bitmap.createBitmap(size, size, Bitmap.Config.ARGB_8888).also {
            Canvas(it).drawCircle(size / 2f, size / 2f, size / 2f, paint)
        }
    }

    private fun cmdIntent(c:Context,id:Int,cmd:String):PendingIntent {
        val intent=Intent(c, javaClass).setAction(action)
            .setData(Uri.parse("tamga-bjk-odak://"+javaClass.simpleName+"/"+id+"/"+cmd))
            .putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID,id).putExtra("cmd",cmd)
        return PendingIntent.getBroadcast(c,0,intent,PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    }
    override fun onReceive(context:Context,intent:Intent) {
        if(intent.action!=action) { super.onReceive(context,intent); return }
        val mgr=AppWidgetManager.getInstance(context)
        val id=intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID,-1)
        if(id !in mgr.getAppWidgetIds(ComponentName(context,javaClass))) return
        val cmd=intent.getStringExtra("cmd").orEmpty()
        val oldSport=sports(context,id)
        when(cmd) {
            "sport" -> {
                save(context,id,"sport",if(oldSport=="f")"b" else "f")
                save(context,id,"scope","tum");save(context,id,"player","0")
                save(context,id,"match","0");save(context,id,"metric","0")
            }
            "mode" -> { save(context,id,"mode",if(mode(context,id)=="genel")"mac" else "genel");save(context,id,"match","0") }
            "scope" -> { val a=listOf("tum","lig","avrupa");save(context,id,"scope",a[(a.indexOf(competition(context,id))+1).rem(a.size)]);save(context,id,"match","0") }
            "metric" -> save(context,id,"metric",((stats(context,id)+1)%cats(context,id).size).toString())
            "prev","next" -> {
                if(!oyuncu && mode(context,id)=="genel") {
                    val size=cats(context,id).size
                    val step=if(cmd=="prev") -1 else 1
                    save(context,id,"metric",((stats(context,id)+step+size)%size).toString())
                } else {
                val data=source(context,id)
                val rows=fit(context,id,items(data.optJSONArray("maclar")))
                val people=items(data.optJSONArray("oyuncular"))
                val key=if(oyuncu && mode(context,id)=="genel") "player" else "match"
                val selected=if(key=="player") people.size else if(oyuncu) {
                    val person=people.getOrNull(index(context,id,"player").coerceIn(0,(people.size-1).coerceAtLeast(0)))
                    val valid=rows.map { it.optString("d") }.toSet()
                    items(person?.optJSONArray("ms")).count { g -> items(data.optJSONArray("maclar")).getOrNull(g.optInt("i",-1))?.optString("d") in valid }
                } else rows.size
                if(selected>0) {
                    val step=if(cmd=="prev") -1 else 1
                    save(context,id,key,((index(context,id,key)+step+selected)%selected).toString())
                }
                }
            }
        }
        render(context,mgr,id)
    }
    override fun onUpdate(context:Context,mgr:AppWidgetManager,ids:IntArray) {
        for(id in ids) render(context,mgr,id)
    }
    override fun onAppWidgetOptionsChanged(context:Context,mgr:AppWidgetManager,id:Int,options:Bundle?) {
        render(context,mgr,id)
    }
    private fun render(c:Context,mgr:AppWidgetManager,id:Int) {
        val opt = mgr.getAppWidgetOptions(id)
        val width = opt.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 250)
        val height = opt.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 180)
        mgr.updateAppWidget(id, views(c, id, width, height))
    }

    internal fun views(c: Context, id: Int, width: Int, height: Int, data: JSONObject = source(c, id)): RemoteViews {
        val views = RemoteViews(c.packageName, R.layout.widget_bjk_odak)
        if (oyuncu) views.setInt(R.id.bjk_root, "setBackgroundResource", R.drawable.tw_bjk_oyuncu_zemin)
        val football=sports(c,id)=="f"
        val general=mode(c,id)=="genel"
        val allMatches=items(data.optJSONArray("maclar"))
        val matches=fit(c,id,allMatches)
        val people=items(data.optJSONArray("oyuncular"))
        val metrics=cats(c,id)
        val cat=metrics[stats(c,id)%metrics.size]
        val scope=when(competition(c,id)) { "lig" -> if(football)"Süper Lig" else "BSL"; "avrupa" -> if(football)"Avrupa Ligi" else "EuroLeague"; else -> "Tüm kulvarlar" }
        views.setTextViewText(R.id.bjk_header,if(oyuncu)"BEŞİKTAŞ · OYUNCU" else "BEŞİKTAŞ · TAKIM")
        views.setTextViewText(R.id.bjk_sport,if(football)"⚽ FUTBOL" else "🏀 BASKETBOL")
        views.setTextViewText(R.id.bjk_mode,if(general)"GENEL" else "MAÇ MAÇ")
        views.setTextViewText(R.id.bjk_scope,scope)
        views.setTextViewText(R.id.bjk_metric,cat.second+" ↻")
        val match:JSONObject?
        val values:JSONObject
        val title:String
        val sub:String
        val selection:String
        var photo: Bitmap? = null
        var ratingCount=0
        if(oyuncu) {
            val p=people.getOrNull(index(c,id,"player").coerceIn(0,(people.size-1).coerceAtLeast(0)))
            val validDates=matches.map{it.optString("d")}.toSet()
            val games=items(p?.optJSONArray("ms")).mapNotNull { g ->
                allMatches.getOrNull(g.optInt("i",-1))?.let{m->if(m.optString("d") in validDates) m to g.optJSONObject("s") else null}
            }.sortedByDescending{it.first.optString("d")}
            val selected=games.getOrNull(index(c,id,"match").coerceIn(0,(games.size-1).coerceAtLeast(0)))
            match=if(general)null else selected?.first
            values=if(general) sum(games.mapNotNull { it.second }) else selected?.second?:JSONObject()
            ratingCount=games.count { it.second?.has("pu")==true }
            title=p?.optString("n")?.takeIf{it.isNotBlank()} ?:"Oyuncu verisi bekleniyor"
            selection=if(general) (p?.optString("n")?:"Oyuncu seç") else selected?.first?.let {timeStamp(it.optString("d"))+" · "+it.optString("r")} ?:"Maç yok"
            sub=if(general) scope+" · "+games.size+" maç" else match?.let{timeStamp(it.optString("d"))+" · "+it.optString("o")+" · "+it.optString("r")} ?: "Maç verisi yok"
            photo = WidgetData.bitmap(c, p?.optString("ph"))?.let(::portrait)
        } else {
            match=if(general)null else matches.getOrNull(index(c,id,"match").coerceIn(0,(matches.size-1).coerceAtLeast(0)))
            values=if(general)sum(matches.mapNotNull{it.optJSONObject("s")}) else match?.optJSONObject("s")?:JSONObject()
            title=if(general) "Sezon istatistikleri" else "Beşiktaş - "+(match?.optString("r")?:"Maç yok")
            selection=if(general) "Sezon toplamı · "+matches.size+" maç" else match?.let{timeStamp(it.optString("d"))+" · "+it.optString("r")} ?: "Maç verisi yok"
            sub=if(general)scope+" · "+matches.size+" maç" else match?.let{
                timeStamp(it.optString("d"))+" · "+it.optString("o")+" · "+(if(it.optBoolean("h"))"İç saha" else "Deplasman")+" · "+it.optString("sc")
            } ?:"Maç verisi yok"
        }
        val raw=values.opt(cat.first)
        val value=if(raw is Number) {
            // Yüzde ve maç puanı sezon toplamı yerine mevcut maçların ortalamasıdır.
            val samples = when {
                general && oyuncu && cat.first == "pu" -> ratingCount
                general && !oyuncu && cat.first == "pos" -> matches.count { it.optJSONObject("s")?.opt("pos") is Number }
                else -> 1
            }.coerceAtLeast(1)
            val n = raw.toDouble() / samples
            number(n)
        } else "—"
        val narrow=width in 1..225
        // Dar ekranda filtrede maçın tarihini tekrarlama; tarihi alt metin zaten gösterir.
        // Kategori düğmesinin yerini ana değere dokunma alır; oyuncu/maç etiketi iki satırda sığar.
        val compactSelection=if(narrow) {
            if(general && !oyuncu) "Sezon · "+matches.size+" maç"
            else if(general) title
            else match?.optString("r")?.takeIf{it.isNotBlank()} ?: "Maç yok"
        } else selection
        views.setTextViewText(R.id.bjk_selection,compactSelection)
        views.setTextViewText(R.id.bjk_name,title)
        views.setTextViewText(R.id.bjk_sub,sub)
        views.setTextViewText(R.id.bjk_number, value + if (cat.first == "pos" && value != "—") "%" else "")
        views.setTextViewText(R.id.bjk_value, cat.second + " ↻")
        views.setViewVisibility(R.id.bjk_metric,if(narrow)View.GONE else View.VISIBLE)

        if(!general) {
            views.setViewVisibility(R.id.bjk_detail,View.GONE)
            views.setViewVisibility(R.id.bjk_compare,View.VISIBLE)
            val score = match?.optString("sc").orEmpty().replace('-', '–')
            val scoreVisible = !oyuncu && score.isNotBlank() && height >= 218
            views.setViewVisibility(R.id.bjk_scoreboard, if (scoreVisible) View.VISIBLE else View.GONE)
            if (scoreVisible) {
                views.setTextViewText(R.id.bjk_score, score)
                val meta = listOf(sub.substringBeforeLast(" · "), "Beşiktaş – Rakip").joinToString("\n")
                views.setTextViewText(R.id.bjk_match_meta, meta)
            }
            val rivalName=match?.optString("r")?.takeIf{it.isNotBlank()}?:"Rakip"
            views.setTextViewText(R.id.bjk_compare_left,if(oyuncu)title else "BEŞİKTAŞ")
            views.setTextViewText(R.id.bjk_compare_right,if(oyuncu && !football)rivalName+" · lider" else rivalName)
            val rival=match?.optJSONObject("vs")?:JSONObject()
            val leaders=match?.optJSONObject("leaders")?:JSONObject()
            val rows=intArrayOf(R.id.bjk_cmp_row0,R.id.bjk_cmp_row1,R.id.bjk_cmp_row2,R.id.bjk_cmp_row3,R.id.bjk_cmp_row4,R.id.bjk_cmp_row5)
            val labels=intArrayOf(R.id.bjk_cmp_name0,R.id.bjk_cmp_name1,R.id.bjk_cmp_name2,R.id.bjk_cmp_name3,R.id.bjk_cmp_name4,R.id.bjk_cmp_name5)
            val left=intArrayOf(R.id.bjk_cmp_l0,R.id.bjk_cmp_l1,R.id.bjk_cmp_l2,R.id.bjk_cmp_l3,R.id.bjk_cmp_l4,R.id.bjk_cmp_l5)
            val right=intArrayOf(R.id.bjk_cmp_r0,R.id.bjk_cmp_r1,R.id.bjk_cmp_r2,R.id.bjk_cmp_r3,R.id.bjk_cmp_r4,R.id.bjk_cmp_r5)
            val lb=intArrayOf(R.id.bjk_cmp_lb0,R.id.bjk_cmp_lb1,R.id.bjk_cmp_lb2,R.id.bjk_cmp_lb3,R.id.bjk_cmp_lb4,R.id.bjk_cmp_lb5)
            val rb=intArrayOf(R.id.bjk_cmp_rb0,R.id.bjk_cmp_rb1,R.id.bjk_cmp_rb2,R.id.bjk_cmp_rb3,R.id.bjk_cmp_rb4,R.id.bjk_cmp_rb5)
            val chartHeight = height - if (scoreVisible) 30 else 0
            val count = when {
                chartHeight >= 390 -> 6
                chartHeight >= 315 -> 5
                chartHeight >= 255 -> 4
                chartHeight >= 215 -> 3
                chartHeight >= 175 -> 2
                else -> 1
            }.coerceAtMost(metrics.size)
            val start=stats(c,id)%metrics.size
            var visibleRival=false
            for(i in rows.indices) {
                views.setViewVisibility(rows[i],if(i<count)View.VISIBLE else View.GONE)
                if(i>=count)continue
                val (key,label)=metrics[(start+i)%metrics.size]
                val a=values.opt(key) as? Number
                // Oyuncu ile rakip takımın toplamını karşılaştırmak yanıltıcıdır.
                // Oyuncu görünümünde yalnız gerçek rakip oyuncu lider verisi varsa kıyasla.
                val leader=if(oyuncu && !football)leaders.optJSONObject(key) else null
                val b=(if(oyuncu)leader?.opt("v") else rival.opt(key)) as? Number
                // Rakip verisi yoksa iki boş taraf yerine yalnız Beşiktaş sütunu.
                views.setViewVisibility(right[i],if(b==null)View.GONE else View.VISIBLE)
                views.setViewVisibility(rb[i],if(b==null)View.GONE else View.VISIBLE)
                if(b!=null) visibleRival=true
                val metricName=if(leader!=null && leader.optString("n").isNotBlank()) label+" · "+leader.optString("n") else label
                views.setTextViewText(labels[i],metricName)
                views.setTextViewText(left[i],a?.let{number(it.toDouble())}?:"—")
                views.setTextViewText(right[i],b?.let{number(it.toDouble())}?:"—")
                val av=a?.toDouble()?.coerceAtLeast(0.0)?:0.0
                val bv=b?.toDouble()?.coerceAtLeast(0.0)?:0.0
                val maximum=maxOf(av+bv,0.001)
                views.setProgressBar(lb[i],100,if(a==null)0 else (av/maximum*100).toInt().coerceIn(0,100),false)
                views.setProgressBar(rb[i],100,if(b==null)0 else (bv/maximum*100).toInt().coerceIn(0,100),false)
            }
            views.setViewVisibility(R.id.bjk_compare_right,if(visibleRival)View.VISIBLE else View.GONE)
            views.setTextViewText(R.id.bjk_metric,if(narrow)"↻" else "İstatistik "+(start+1)+"/"+metrics.size+" ↻")
            views.setViewVisibility(R.id.bjk_metric,View.VISIBLE)
            views.setTextViewTextSize(R.id.bjk_metric,TypedValue.COMPLEX_UNIT_SP,10f)
        } else {
            views.setViewVisibility(R.id.bjk_detail,View.VISIBLE)
            views.setViewVisibility(R.id.bjk_compare,View.GONE)
        }

        val updated=TamgaWidgetData.get(c).optJSONObject("bjk")?.optString("at").orEmpty()
        if (updated.length >= 10 && general && height >= 225) {
            views.setTextViewText(R.id.bjk_extra, "Veri tarihi · " + timeStamp(updated.take(10)))
            views.setViewVisibility(R.id.bjk_extra, View.VISIBLE)
        }
        views.setViewVisibility(R.id.bjk_header_row, if (height >= 157) View.VISIBLE else View.GONE)
        if(width in 1..225) {
            views.setTextViewTextSize(R.id.bjk_sport,TypedValue.COMPLEX_UNIT_SP,9f)
            views.setTextViewTextSize(R.id.bjk_scope,TypedValue.COMPLEX_UNIT_SP,9f)
            views.setTextViewTextSize(R.id.bjk_selection,TypedValue.COMPLEX_UNIT_SP,10f)
            views.setTextViewTextSize(R.id.bjk_name,TypedValue.COMPLEX_UNIT_SP,11f)
            views.setTextViewTextSize(R.id.bjk_sub,TypedValue.COMPLEX_UNIT_SP,9f)
            views.setTextViewTextSize(R.id.bjk_number,TypedValue.COMPLEX_UNIT_SP,21f)
        }
        if(height in 1..170) {
            views.setTextViewTextSize(R.id.bjk_name,TypedValue.COMPLEX_UNIT_SP,11f)
            views.setTextViewTextSize(R.id.bjk_sub,TypedValue.COMPLEX_UNIT_SP,9f)
            views.setTextViewTextSize(R.id.bjk_number,TypedValue.COMPLEX_UNIT_SP,18f)
        }
        val logoPath = WidgetData.logoPath(WidgetData.json(c), "Beşiktaş", if (football) "futbol" else "basketbol")
        val logo = WidgetData.bitmap(c, logoPath) ?: WidgetData.bitmap(c, "img/0d7efc1766c9d8-96.png")
        val headerImage = if (oyuncu && !general) photo ?: logo else logo
        if (headerImage != null) views.setImageViewBitmap(R.id.bjk_logo, headerImage)
        if (oyuncu && general && height >= 158 && width >= 165) {
            views.setViewVisibility(R.id.bjk_portrait, View.VISIBLE)
            if (photo != null) {
                views.setImageViewBitmap(R.id.bjk_photo, photo)
                views.setViewVisibility(R.id.bjk_photo, View.VISIBLE)
            } else {
                val initials = title.split(' ').filter(String::isNotBlank).take(2)
                    .joinToString("") { it.first().uppercase(Locale.forLanguageTag("tr-TR")) }
                views.setTextViewText(R.id.bjk_initials, if (people.isEmpty()) "BJK" else initials)
            }
        }
        for((view,command) in listOf(
            R.id.bjk_sport to "sport",R.id.bjk_mode to "mode",R.id.bjk_scope to "scope",
            R.id.bjk_prev to "prev",R.id.bjk_next to "next",R.id.bjk_selection to "next",
            R.id.bjk_metric to "metric", R.id.bjk_metric_panel to "metric"
        )) views.setOnClickPendingIntent(view,cmdIntent(c,id,command))
        val route=if(football) {if(oyuncu)"f-kadro" else "f-maclar"} else {if(oyuncu)"b-kadro" else "b-fikstur"}
        val open=Intent(c,MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            .putExtra("hash",route)
        views.setOnClickPendingIntent(R.id.bjk_root,PendingIntent.getActivity(c,id,open,PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE))
        return views
    }
}

class BesiktasTakimWidget: BesiktasOdakWidget() {override val oyuncu=false}
class BesiktasOyuncuWidget: BesiktasOdakWidget() {override val oyuncu=true}
