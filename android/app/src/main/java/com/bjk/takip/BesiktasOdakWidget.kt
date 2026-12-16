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
    private fun selectedPlayer(c: Context, id: Int, data: JSONObject): JSONObject? {
        val people = items(data.optJSONArray("oyuncular"))
        return people.getOrNull(index(c, id, "player").coerceIn(0, (people.size - 1).coerceAtLeast(0)))
    }
    private fun cats(c: Context,id:Int, data: JSONObject = source(c, id)): List<Pair<String,String>> {
        val football=sports(c,id)=="f"
        return if(oyuncu) {
            if(football) {
                val player = selectedPlayer(c, id, data)
                FutbolMevki.secili(player?.optString("pos").orEmpty()).map { it.key to it.ad }
            }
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
        if(id !in mgr.getAppWidgetIds(ComponentName(context,javaClass)) && !Yigin.icinde(context,id)) return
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
        if(Yigin.icinde(context,id)) Yigin.yenile(context,id) else render(context,mgr,id)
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
        val metrics=cats(c,id,data)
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
        var footballPos=""
        var playedStats:List<JSONObject> = emptyList()
        if(oyuncu) {
            val p=selectedPlayer(c,id,data)
            val validDates=matches.map{it.optString("d")}.toSet()
            val games=items(p?.optJSONArray("ms")).mapNotNull { g ->
                allMatches.getOrNull(g.optInt("i",-1))?.let{m->if(m.optString("d") in validDates) m to g.optJSONObject("s") else null}
            }.sortedByDescending{it.first.optString("d")}
            val selected=games.getOrNull(index(c,id,"match").coerceIn(0,(games.size-1).coerceAtLeast(0)))
            match=if(general)null else selected?.first
            playedStats=games.mapNotNull { it.second }
            footballPos=p?.optString("pos").orEmpty()
            values=if(general) sum(playedStats) else selected?.second?:JSONObject()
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
        val narrow = width in 1..225
        val expanded = height >= 242
        fun statValue(key: String, raw: Number?): String {
            // 2.51: Onaylanan mevki setinde sezon toplamı ile maç başına ortalama ayrı hesaplanır.
            if (general && oyuncu && football) {
                val samples=playedStats.mapNotNull { (it.opt(key) as? Number)?.toDouble() }
                if (samples.isEmpty()) return "—"
                val rateParts=mapOf(
                    "pip" to ("pi" to "pas"), "sup" to ("si" to "su"),
                    "longPct" to ("longOk" to "long"), "crossPct" to ("crossOk" to "cross"),
                    "airPct" to ("airWin" to "air"), "groundPct" to ("groundWin" to "ground"),
                    "duelPct" to ("duelWin" to "duel")
                )
                val rate=rateParts[key]?.let { (numer,denom) ->
                    val valid=playedStats.filter { (it.opt(numer) as? Number)!=null && (it.opt(denom) as? Number)!=null }
                    val totalDenom=valid.sumOf { (it.opt(denom) as Number).toDouble() }
                    if(totalDenom>0) valid.sumOf { (it.opt(numer) as Number).toDouble() }*100.0/totalDenom else null
                }
                val n=rate ?: if(FutbolMevki.sekil(footballPos,key)=="T") samples.sum() else samples.average()
                return number(n) + if(key.endsWith("Pct") || key in listOf("pip","sup")) "%" else ""
            }
            if (raw == null) return "—"
            // Yüzde ve maç puanı sezon toplamı yerine mevcut maçların ortalamasıdır.
            val samples = when {
                general && oyuncu && key == "pu" -> ratingCount
                general && !oyuncu && key == "pos" -> matches.count { it.optJSONObject("s")?.opt("pos") is Number }
                else -> 1
            }.coerceAtLeast(1)
            val formatted = number(raw.toDouble() / samples)
            return if (key == "pos" && formatted != "—") "$formatted%" else formatted
        }
        // Dar ekranda filtrede maçın tarihini tekrarlama; tarihi alt metin zaten gösterir.
        // Kategori düğmesinin yerini ana değere dokunma alır; oyuncu/maç etiketi iki satırda sığar.
        val compactSelection=if(narrow) {
            if(general && !oyuncu) "Sezon · "+matches.size+" maç"
            else if(general) title
            else match?.optString("r")?.takeIf{it.isNotBlank()} ?: "Maç yok"
        } else selection
        views.setTextViewText(R.id.bjk_selection,compactSelection)
        if (expanded && general && !oyuncu) {
            views.setViewVisibility(R.id.bjk_prev, View.GONE)
            views.setViewVisibility(R.id.bjk_next, View.GONE)
        }
        views.setTextViewText(R.id.bjk_name,if(football && oyuncu) title + " · " + when(FutbolMevki.mevki(footballPos)) {
            "gk" -> "Kaleci"; "cb" -> "Stoper"; "fb" -> "Bek"; "wg" -> "Kanat"; "st" -> "Forvet"; else -> "Orta saha"
        } else title)
        views.setTextViewText(R.id.bjk_sub,sub)
        views.setTextViewText(R.id.bjk_number, statValue(cat.first, values.opt(cat.first) as? Number))
        views.setTextViewText(R.id.bjk_value, cat.second + (if(football && oyuncu && general) (if(FutbolMevki.sekil(footballPos,cat.first)=="T") " · toplam" else " · ortalama") else "") + " ↻")
        views.setViewVisibility(R.id.bjk_metric,if (narrow || expanded) View.GONE else View.VISIBLE)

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
            val reserved = (if (height >= 157) 143 else 118) + (if (scoreVisible) 30 else 0) + (if (narrow) 5 else 0)
            val count = ((height - reserved) / 34).coerceIn(1, metrics.size)
            val start = if (expanded) 0 else stats(c, id) % metrics.size
            var visibleRival = false
            views.removeAllViews(R.id.bjk_compare_rows)
            repeat(count) { index ->
                val (key, label) = metrics[(start + index) % metrics.size]
                val a = values.opt(key) as? Number
                // Oyuncu performansı yalnızca gerçek rakip oyuncu lider değeriyle kıyaslanır.
                val leader = if (oyuncu && !football) leaders.optJSONObject(key) else null
                val b = (if (oyuncu) leader?.opt("v") else rival.opt(key)) as? Number
                if (b != null) visibleRival = true
                val rivalLeader = leader?.optString("n").orEmpty()
                val metricName = if (rivalLeader.isBlank()) label else "$label · $rivalLeader"
                val av = a?.toDouble()?.coerceAtLeast(0.0) ?: 0.0
                val bv = b?.toDouble()?.coerceAtLeast(0.0) ?: 0.0
                val total = (av + bv).coerceAtLeast(0.001)
                val row = RemoteViews(c.packageName, R.layout.widget_bjk_kiyas_satir).apply {
                    setViewVisibility(R.id.bjk_cmp_r, if (b == null) View.GONE else View.VISIBLE)
                    setViewVisibility(R.id.bjk_cmp_rb, if (b == null) View.GONE else View.VISIBLE)
                    setTextViewText(R.id.bjk_cmp_name, metricName)
                    setTextViewText(R.id.bjk_cmp_l, statValue(key, a))
                    setTextViewText(R.id.bjk_cmp_r, statValue(key, b))
                    setProgressBar(R.id.bjk_cmp_lb, 100, (av / total * 100).toInt().coerceIn(0, 100), false)
                    setProgressBar(R.id.bjk_cmp_rb, 100, (bv / total * 100).toInt().coerceIn(0, 100), false)
                }
                views.addView(R.id.bjk_compare_rows, row)
            }
            views.setViewVisibility(R.id.bjk_compare_right, if (visibleRival) View.VISIBLE else View.GONE)
            if (!expanded) {
                views.setTextViewText(R.id.bjk_metric, if (narrow) "↻" else "İstatistik " + (start + 1) + "/" + metrics.size + " ↻")
                views.setViewVisibility(R.id.bjk_metric, View.VISIBLE)
                views.setTextViewTextSize(R.id.bjk_metric, TypedValue.COMPLEX_UNIT_SP, 10f)
            }
        } else {
            views.setViewVisibility(R.id.bjk_detail, View.VISIBLE)
            views.setViewVisibility(R.id.bjk_compare, View.GONE)
            if (expanded) {
                views.setViewVisibility(R.id.bjk_metric_panel, View.GONE)
                views.setViewVisibility(R.id.bjk_general_stats, View.VISIBLE)
                views.removeAllViews(R.id.bjk_general_stats)
                val count = ((height - 155) / 27).coerceIn(1, metrics.size)
                for ((key, label) in metrics.take(count)) {
                    val row = RemoteViews(c.packageName, R.layout.widget_bjk_sezon_satir).apply {
                        setTextViewText(R.id.bjk_stat_label, label)
                        setTextViewText(R.id.bjk_stat_number, statValue(key, values.opt(key) as? Number))
                    }
                    views.addView(R.id.bjk_general_stats, row)
                }
            }
        }

        val updated=TamgaWidgetData.get(c).optJSONObject("bjk")?.optString("at").orEmpty()
        if (updated.length >= 10 && general && !expanded && height >= 218) {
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
        )) {
            if (view != R.id.bjk_selection || !expanded || !general || oyuncu) {
                views.setOnClickPendingIntent(view, cmdIntent(c,id,command))
            }
        }
        val route=if(football) {if(oyuncu)"f-kadro" else "f-maclar"} else {if(oyuncu)"b-kadro" else "b-fikstur"}
        val open=Intent(c,MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            .putExtra("hash",route)
        views.setOnClickPendingIntent(R.id.bjk_root,PendingIntent.getActivity(c,id,open,PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE))
        return views
    }
}

class BesiktasTakimWidget: BesiktasOdakWidget() {override val oyuncu=false}
class BesiktasOyuncuWidget: BesiktasOdakWidget() {override val oyuncu=true}
