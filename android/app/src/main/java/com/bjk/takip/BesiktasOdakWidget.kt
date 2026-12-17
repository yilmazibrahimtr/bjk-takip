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
import android.os.Build
import android.os.Bundle
import android.view.View
import android.widget.RemoteViews
import android.widget.RemoteViewsService
import org.json.JSONArray
import org.json.JSONObject
import java.time.LocalDate
import java.time.format.DateTimeFormatter
import java.text.NumberFormat
import java.util.Locale

abstract class BesiktasOdakWidget : AppWidgetProvider() {
    protected abstract val oyuncu: Boolean
    private val tur get() = if (oyuncu) "oyuncu" else "takim"

    private fun pref(context: Context, id: Int, key: String, default: String) =
        WidgetPrefs.get(context, id, "bjkodak.$tur.$key", WidgetPrefs.get(context, id, "bjkodak.$key", default))

    private fun save(context: Context, id: Int, vararg values: Pair<String, String>) =
        WidgetPrefs.put(context, id, values.associate { (key, value) -> "bjkodak.$tur.$key" to value })

    private fun items(array: JSONArray?): List<JSONObject> =
        (0 until (array?.length() ?: 0)).mapNotNull { array?.optJSONObject(it) }

    private fun source(context: Context, id: Int): JSONObject =
        TamgaWidgetData.get(context).optJSONObject("bjk")?.optJSONObject(pref(context, id, "sport", "f")) ?: JSONObject()

    private data class Mac(val bilgi: JSONObject, val veri: JSONObject)

    private data class Secim(
        val futbol: Boolean, val sezon: Boolean, val kapsam: String,
        val kisiler: List<JSONObject>, val kisi: JSONObject?, val maclar: List<Mac>, val mac: Mac?,
        val mevki: String?, val mevkiFiltresi: String, val sira: List<String> = emptyList()
    )

    private val scopes = listOf("tum", "lig", "avrupa", "kupa")

    // 2.74: mevki her yerde kısaltmayla (futbol GK/CB/LB/RB/CMD/AMD/RW/LW/ST, basketbol PG/SG/SF/PF/C).
    private fun mevkiAd(futbol: Boolean, raw: String): String? =
        if (futbol) FutbolMevki.kisaltma(raw)
        else Regex("""\(([1-5])\)""").find(raw)?.groupValues?.get(1)?.let {
            listOf("PG", "SG", "SF", "PF", "C")[it.toInt() - 1]
        }

    private fun mevkiGorunum(futbol: Boolean, mevki: String?): String? = mevki

    private fun formaNo(kisi: JSONObject?): String? {
        val raw = kisi?.opt("no") ?: return null
        val text = when (raw) {
            is Number -> if (raw.toDouble() % 1.0 == 0.0) raw.toInt().toString() else raw.toString()
            is String -> raw.trim()
            else -> ""
        }
        return text.takeIf { it.isNotBlank() && it != "0" }
    }

    // Turnuva kapsamı eşlemesi: oyuncu uygunluğu ve maç süzgeci aynı ölçütü kullanır.
    private fun scopeMatches(scope: String, futbol: Boolean, org: String): Boolean {
        val tournament = org.lowercase(TR)
        return when (scope) {
            "lig" -> if (futbol) "lig" in tournament && "avrupa" !in tournament else "bsl" in tournament || "süper" in tournament
            "avrupa" -> if (futbol) "avrupa" in tournament || "uefa" in tournament else "euro" in tournament
            "kupa" -> futbol && "kupa" in tournament
            else -> true
        }
    }

    // 2.73: oyuncu widget'ında yalnız seçili turnuvada (Tümü'de toplamda) en az 1 kez
    // ilk 11 (futbol) / ilk 5 (basketbol) çıkmış oyuncular görünür.
    private fun startedInScope(person: JSONObject, matches: List<JSONObject>, futbol: Boolean, scope: String): Boolean {
        val key = if (futbol) "ilk11" else "ilk5"
        return items(person.optJSONArray("ms")).any { row ->
            val stats = row.optJSONObject("s") ?: return@any false
            if ((stats.opt(key) as? Number)?.toInt() != 1) return@any false
            val match = matches.getOrNull(row.optInt("i", -1)) ?: return@any false
            scopeMatches(scope, futbol, match.optString("o"))
        }
    }

    private fun selection(context: Context, id: Int, data: JSONObject): Secim {
        val futbol = pref(context, id, "sport", "f") == "f"
        val sezon = pref(context, id, "mode", "genel") == "genel"
        val scope = pref(context, id, "scope", "tum")
        val matchesAll = items(data.optJSONArray("maclar"))
        val rosterAll = items(data.optJSONArray("oyuncular"))
        val roster = if (oyuncu) rosterAll.filter { startedInScope(it, matchesAll, futbol, scope) } else rosterAll
        // 2.75: seçili mevki, kapsamda ilk 11/5 çıkan oyuncusu olmasa da seçili kalır;
        // yalnız geçerli kısaltma listesine karşı doğrulanır, All'a düşülmez.
        val gecerliMevkiler = if (futbol) FutbolMevki.kisaltmalar else listOf("PG", "SG", "SF", "PF", "C")
        val position = if (oyuncu) pref(context, id, "position", "")
            .takeIf { it.isEmpty() || it in gecerliMevkiler }.orEmpty() else ""
        val people = if (position.isEmpty()) roster else roster.filter { mevkiAd(futbol, it.optString("pos")) == position }
        val person = if (oyuncu) people.pick(pref(context, id, "player", "0")) else null
        val matches = matchesAll
        val books = if (oyuncu) items(person?.optJSONArray("ms")).mapNotNull { row ->
            val match = matches.getOrNull(row.optInt("i", -1))
            val stats = row.optJSONObject("s")
            if (match == null || stats == null) null else Mac(match, stats)
        } else matches.mapNotNull { match ->
            val stats = match.optJSONObject("s") ?: return@mapNotNull null
            if (match.optString("sc").isBlank() || stats.opt("g") !is Number || stats.opt("y") !is Number) null else Mac(match, stats)
        }
        val filtered = books.filter { scopeMatches(scope, futbol, it.bilgi.optString("o")) }
            .sortedByDescending { it.bilgi.optString("d") }
        val label = when (scope) {
            "lig" -> if (futbol) "Süper Lig" else "BSL"
            "avrupa" -> if (futbol) "Avrupa Ligi" else "EuroLeague"
            "kupa" -> "Türkiye Kupası"
            else -> "Tüm kulvarlar"
        }
        val mevki = mevkiAd(futbol, person?.optString("pos").orEmpty())
        // 2.75: mevki bazlı istatistik sıralaması uygulama kartından gelir.
        val siraDizi = if (oyuncu && mevki != null) data.optJSONObject("sira")?.optJSONArray(mevki) else null
        val sira = (0 until (siraDizi?.length() ?: 0)).map { siraDizi!!.optString(it) }.filter { it.isNotBlank() }
        return Secim(futbol, sezon, label, people, person, filtered,
            filtered.pick(pref(context, id, "match", "0")), mevki, position, sira)
    }

    private fun <T> List<T>.pick(raw: String): T? =
        if (isEmpty()) null else this[(raw.toIntOrNull() ?: 0).mod(size)]

    private fun counted(match: Mac, futbol: Boolean): JSONObject {
        val values = JSONObject(match.veri.toString()).put("mp", 1)
        if (oyuncu) return values
        val home = (values.opt("g") as? Number)?.toDouble() ?: return values
        val away = (values.opt("y") as? Number)?.toDouble() ?: return values
        values.put("w", if (home > away) 1 else 0)
        values.put("l", if (home < away) 1 else 0)
        if (futbol) {
            values.put("d", if (home == away) 1 else 0)
            values.put("clean", if (away == 0.0) 1 else 0)
        } else values.put("margin", home - away)
        return values
    }

    private data class Satir(
        val alan: BesiktasIstatistik.Alan, val deger: Double, val rakip: Double? = null, val lider: String = ""
    )

    private fun metrics(selected: Secim): List<Satir> {
        val matches = if (selected.sezon) selected.maclar else listOfNotNull(selected.mac)
        val values = matches.map { counted(it, selected.futbol) }
        val match = selected.mac?.bilgi
        val rival = listOfNotNull(match?.optJSONObject("vs"))
        return BesiktasIstatistik.alanlar(oyuncu, selected.futbol, selected.mevki, selected.sezon).mapNotNull { field ->
            val value = field.deger(values, selected.sezon) ?: return@mapNotNull null
            val leader = if (!selected.sezon && oyuncu && !selected.futbol)
                match?.optJSONObject("leaders")?.optJSONObject(field.key) else null
            val other = when {
                selected.sezon -> null
                oyuncu -> (leader?.opt("v") as? Number)?.toDouble()?.takeIf { it.isFinite() }
                else -> field.deger(rival, false)
            }
            Satir(field, value, other, leader?.optString("n").orEmpty())
        }.let { satirlar ->
            if (selected.sira.isEmpty()) satirlar else {
                val yer = selected.sira.mapIndexed { i, l -> siraAnahtar(l) to i }.toMap()
                satirlar.withIndex().sortedBy { (i, satir) -> yer[siraAnahtar(satir.alan.ad)] ?: (1000000 + i) }
                    .map { it.value }
            }
        }
    }

    // Uygulama kartındaki etiketlerle widget etiketlerini eşler (2P/3P/FT, parantez eki).
    private fun siraAnahtar(etiket: String): String {
        var sonuc = etiket.lowercase(TR).trim()
        if (sonuc.endsWith(")") && " (" in sonuc) sonuc = sonuc.substringBeforeLast(" (")
        return sonuc.replace(Regex("^maç başı "), "mb ").replace(Regex("^2p "), "2 sayı ").replace(Regex("^3p "), "3 sayı ")
            .replace(Regex("^ft "), "serbest atış ").trim()
    }

    internal fun rows(context: Context, id: Int): List<RemoteViews> =
        selection(context, id, source(context, id)).let { rowViews(context, it, metrics(it)) }

    private fun acikTema(context: Context): Boolean =
        (context.resources.configuration.uiMode and android.content.res.Configuration.UI_MODE_NIGHT_MASK) !=
            android.content.res.Configuration.UI_MODE_NIGHT_YES

    private fun rowViews(context: Context, selection: Secim, rows: List<Satir>): List<RemoteViews> {
        val acik = acikTema(context)
        val sonuc = mutableListOf<RemoteViews>()
        // Ardışık aynı grup tek başlık altında; özel sıralamada gruplar tekrarlanabilir.
        val gruplar = mutableListOf<Pair<String, MutableList<Satir>>>()
        rows.forEach { satir ->
            val son = gruplar.lastOrNull()
            if (son != null && son.first == satir.alan.grup) son.second += satir
            else gruplar += satir.alan.grup to mutableListOf(satir)
        }
        gruplar.forEach { (grup, alanlar) ->
            sonuc += RemoteViews(context.packageName, R.layout.widget_bjk_grup_satir).apply {
                setTextViewText(R.id.bjk_grup, grup)
                if (acik) setTextColor(R.id.bjk_grup, 0xFF8E2434.toInt())
            }
            alanlar.chunked(4).forEach { uclu ->
                sonuc += RemoteViews(context.packageName, R.layout.widget_bjk_izgara_satir).apply {
                    val hucreler = listOf(
                        Triple(R.id.bjk_c0, R.id.bjk_stat_number, R.id.bjk_stat_label),
                        Triple(R.id.bjk_c1, R.id.bjk_c1v, R.id.bjk_c1l),
                        Triple(R.id.bjk_c2, R.id.bjk_c2v, R.id.bjk_c2l),
                        Triple(R.id.bjk_c3, R.id.bjk_c3v, R.id.bjk_c3l)
                    )
                    hucreler.forEachIndexed { i, (kutu, degerId, etiketId) ->
                        val row = uclu.getOrNull(i)
                        if (row == null) {
                            setViewVisibility(kutu, View.INVISIBLE)
                        } else {
                            setViewVisibility(kutu, View.VISIBLE)
                            if (acik) {
                                setInt(kutu, "setBackgroundResource", R.drawable.tw_bjk_hucre_acik)
                                setTextColor(degerId, 0xFF2B1B20.toInt())
                                setTextColor(etiketId, 0xFF7A6A62.toInt())
                            }
                            setTextViewText(degerId, format(row.deger, row.alan.tur == BesiktasIstatistik.Tur.ORAN))
                            setTextViewText(etiketId, row.alan.ad)
                        }
                    }
                }
            }
        }
        return sonuc
    }

    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != ACTION) { super.onReceive(context, intent); return }
        val manager = AppWidgetManager.getInstance(context)
        val id = intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, -1)
        if (id !in manager.getAppWidgetIds(ComponentName(context, javaClass))) return
        val cmd = intent.getStringExtra("cmd").orEmpty()
        when {
            cmd.startsWith("sport:") -> save(context, id, "sport" to cmd.removePrefix("sport:"),
                "scope" to "tum", "player" to "0", "match" to "0", "position" to "")
            cmd.startsWith("scope:") -> save(context, id, "scope" to cmd.removePrefix("scope:"), "match" to "0", "player" to "0")
            cmd.startsWith("position:") -> {
                if (oyuncu) save(context, id, "position" to cmd.removePrefix("position:"),
                    "player" to "0", "match" to "0")
            }
            cmd == "sport" -> save(context, id, "sport" to if (pref(context, id, "sport", "f") == "f") "b" else "f",
                "scope" to "tum", "player" to "0", "match" to "0")
            cmd == "mode" -> save(context, id, "mode" to if (pref(context, id, "mode", "genel") == "genel") "mac" else "genel", "match" to "0")
            cmd == "scope" -> {
                val usable = if (pref(context, id, "sport", "f") == "f") scopes else scopes.dropLast(1)
                val index = usable.indexOf(pref(context, id, "scope", "tum"))
                save(context, id, "scope" to usable[(index + 1).mod(usable.size)], "match" to "0", "player" to "0")
            }
            cmd == "position" -> {
                if (oyuncu) {
                    val options = listOf("") + if (pref(context, id, "sport", "f") == "f")
                        FutbolMevki.kisaltmalar else listOf("PG", "SG", "SF", "PF", "C")
                    val current = pref(context, id, "position", "")
                    val next = options[(options.indexOf(current) + 1).mod(options.size)]
                    save(context, id, "position" to next, "player" to "0", "match" to "0")
                }
            }
            cmd == "prev" || cmd == "next" -> {
                val selected = selection(context, id, source(context, id))
                val players = oyuncu && selected.sezon
                val size = if (players) selected.kisiler.size else selected.maclar.size
                if (size > 0) {
                    val key = if (players) "player" else "match"
                    val index = pref(context, id, key, "0").toIntOrNull() ?: 0
                    val step = if (cmd == "prev") -1 else 1
                    save(context, id, key to (index + step).mod(size).toString())
                }
            }
        }
        render(context, manager, id)
    }

    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
        ids.forEach { render(context, manager, it) }
    }

    override fun onAppWidgetOptionsChanged(context: Context, manager: AppWidgetManager, id: Int, options: Bundle?) {
        render(context, manager, id)
    }

    private fun render(context: Context, manager: AppWidgetManager, id: Int) {
        val options = manager.getAppWidgetOptions(id)
        manager.updateAppWidget(id, views(context, id, options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 250),
            options.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 180)))
        refreshLegacyCollection(manager, intArrayOf(id))
    }

    private fun commandIntent(context: Context, id: Int, command: String): PendingIntent {
        val intent = Intent(context, javaClass).setAction(ACTION)
            .setData(Uri.parse("tamga-widget://besiktas/$tur/$id/$command"))
            .putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, id).putExtra("cmd", command)
        return PendingIntent.getBroadcast(context, 0, intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
    }

    internal fun views(context: Context, id: Int, width: Int, height: Int, data: JSONObject = source(context, id)): RemoteViews {
        val selected = selection(context, id, data)
        val rows = metrics(selected)
        val acik = acikTema(context)
        val match = selected.mac?.bilgi
        val opponent = match?.optString("r").orEmpty()
        val personName = selected.kisi?.optString("n")
            ?: if (oyuncu && selected.kisiler.isEmpty() && selected.mevkiFiltresi.isNotEmpty())
                "${selected.mevkiFiltresi} oyuncusu yok"
            else if (oyuncu && selected.kisiler.isEmpty()) "Bu turnuvada ilk ${if (selected.futbol) "11" else "5"} çıkan oyuncu yok"
            else "Oyuncu verisi bekleniyor"
        val title = if (oyuncu) listOfNotNull(personName, formaNo(selected.kisi)).joinToString(" · ")
            else if (selected.futbol) "Beşiktaş JK" else "Beşiktaş Fuzul İstanbul"
        val score = match?.optString("sc").orEmpty().replace('-', '–')
        // 2.75: maç maç kipinde başlık sade: yalnız tarih + vs + rakip logosu.
        val matchLabel = if (match == null) "Maç verisi yok" else date(match.optString("d")) + " vs"
        val scope = pref(context, id, "scope", "tum")
        val scopeChips = if (selected.futbol) listOf(
            "tum" to "All", "lig" to "Süper Lig", "avrupa" to "Avrupa Ligi", "kupa" to "Türkiye Kupası"
        ) else listOf("tum" to "All", "avrupa" to "EuroLeague", "lig" to "BSL")
        val posChips = if (selected.futbol) listOf("") + FutbolMevki.kisaltmalar
            else listOf("", "PG", "SG", "SF", "PF", "C")
        return RemoteViews(context.packageName, R.layout.widget_bjk_odak).apply {
            if (acik) {
                setInt(R.id.bjk_root, "setBackgroundResource", R.drawable.tw_bjk_zemin_acik)
                setTextColor(R.id.bjk_selection, 0xFF2B1B20.toInt())
                setTextColor(R.id.bjk_header, 0xFF7A6A62.toInt())
                setTextColor(R.id.bjk_ozet, 0xFF8E2434.toInt())
                setTextColor(R.id.bjk_empty, 0xFF7A6A62.toInt())
            }
            fun chip(view: Int, text: String, secili: Boolean) {
                setTextViewText(view, text)
                setInt(view, "setBackgroundResource", when {
                    secili -> R.drawable.tw_bjk_cip_secili
                    acik -> R.drawable.tw_bjk_cip_acik
                    else -> R.drawable.tw_bjk_cip
                })
                setTextColor(view, when {
                    secili -> 0xFF2A1A05.toInt()
                    acik -> 0xFF7A6A62.toInt()
                    else -> 0xFFC9B8A8.toInt()
                })
            }
            // Başlık: oyuncu fotoğrafı / çerçevesiz logo, ad, mevki rozeti
            val navigation = !selected.sezon || oyuncu
            setViewVisibility(R.id.bjk_prev, if (navigation) View.VISIBLE else View.GONE)
            setViewVisibility(R.id.bjk_next, if (navigation) View.VISIBLE else View.GONE)
            setTextViewText(R.id.bjk_selection, if (selected.sezon) title else matchLabel)
            setTextViewText(R.id.bjk_header, when {
                !selected.sezon && oyuncu -> title
                oyuncu -> mevkiGorunum(selected.futbol, selected.mevki)?.let { "● $it" } ?: "BEŞİKTAŞ · OYUNCU"
                selected.futbol -> "Futbol · Takım"
                else -> "Basketbol · Takım"
            })
            val logos = WidgetData.json(context)
            val path = WidgetData.logoPath(logos, "Beşiktaş", if (selected.futbol) "futbol" else "basketbol")
            val fallback = WidgetData.bitmap(context, path) ?: WidgetData.bitmap(context, "img/0d7efc1766c9d8-96.png")
            val photo = if (oyuncu) WidgetData.bitmap(context, selected.kisi?.optString("ph")) else null
            (photo ?: fallback)?.let { setImageViewBitmap(R.id.bjk_logo, it) }
            setTextViewText(R.id.bjk_ozet, if (selected.sezon) "${selected.maclar.size} maç · ${selected.kapsam}"
                else score)
            val rakipLogo = if (!selected.sezon && match != null)
                WidgetData.bitmap(context, WidgetData.logoPath(logos, opponent, if (selected.futbol) "futbol" else "basketbol")) else null
            setViewVisibility(R.id.bjk_rakip, if (rakipLogo != null) View.VISIBLE else View.GONE)
            rakipLogo?.let { setImageViewBitmap(R.id.bjk_rakip, it) }
            setContentDescription(R.id.bjk_rakip, opponent)
            // Branş: yazı yerine fotogerçekçi futbol/basketbol topu çipleri + Sezon/Maç maç
            fun ikonCip(view: Int, bmp: Bitmap?, secili: Boolean, aciklama: String) {
                setInt(view, "setBackgroundResource", when {
                    secili -> R.drawable.tw_bjk_cip_secili
                    acik -> R.drawable.tw_bjk_cip_acik
                    else -> R.drawable.tw_bjk_cip
                })
                if (bmp != null) setImageViewBitmap(view, bmp)
                setContentDescription(view, aciklama)
            }
            ikonCip(R.id.bjk_sport, Amblem3d.bitmap("futbol"), selected.futbol, "Futbol")
            ikonCip(R.id.bjk_sport2, Amblem3d.bitmap("basket"), !selected.futbol, "Basketbol")
            // Sezon çipi verideki sezondan türetilir (2026-27 → 26/27); maç kipi düdük ikonu.
            val sezonEtiket = sezonKisa(data.optString("sezon"), selected.maclar.firstOrNull()?.bilgi?.optString("d").orEmpty())
            setViewVisibility(R.id.bjk_mode, if (selected.sezon) View.VISIBLE else View.GONE)
            setViewVisibility(R.id.bjk_mode_icon, if (selected.sezon) View.GONE else View.VISIBLE)
            chip(R.id.bjk_mode, sezonEtiket, false)
            setContentDescription(R.id.bjk_mode, "Sezon $sezonEtiket")
            ikonCip(R.id.bjk_mode_icon, Amblem3d.bitmap("duduk"), false, "Maç maç")
            // Mevki filtresi çipleri (yalnız oyuncu)
            setViewVisibility(R.id.bjk_pos_row1, if (oyuncu) View.VISIBLE else View.GONE)
            val posIds = listOf(R.id.bjk_position, R.id.bjk_pos1, R.id.bjk_pos2, R.id.bjk_pos3,
                R.id.bjk_pos4, R.id.bjk_pos5, R.id.bjk_pos6, R.id.bjk_pos7, R.id.bjk_pos8, R.id.bjk_pos9)
            if (oyuncu) posIds.forEachIndexed { i, view ->
                val value = posChips.getOrNull(i)
                if (value == null) setViewVisibility(view, View.GONE) else {
                    setViewVisibility(view, View.VISIBLE)
                    chip(view, value.ifEmpty { "All" },
                        selected.mevkiFiltresi == value)
                    setContentDescription(view, "Mevki filtresi: " + value.ifEmpty { "Tüm mevkiler" })
                    setOnClickPendingIntent(view, commandIntent(context, id, "position:$value"))
                }
            }
            // Turnuva filtresi: Tümü yazıyla, diğerleri yalnız amblem (futbolda dördü tek satırda)
            fun amblem(key: String, secili: Boolean): Bitmap? = when (key) {
                "lig" -> WidgetData.bitmap(context, if (selected.futbol)
                    if (acik || secili) "img/lig/superlig.png" else "img/lig/superlig-beyaz.png" else "img/lig/tbf.png")
                "avrupa" -> WidgetData.bitmap(context, if (selected.futbol)
                    if (acik || secili) "img/lig/uel.png" else "img/lig/uel-beyaz.png" else "img/lig/euroleague.png")
                "kupa" -> Amblem3d.bitmap("kupa")
                else -> null
            }
            val scopeIds = listOf(R.id.bjk_scope, R.id.bjk_scope1, R.id.bjk_scope2, R.id.bjk_scope3)
            scopeIds.forEachIndexed { i, view ->
                val item = scopeChips.getOrNull(i)
                if (item == null) setViewVisibility(view, View.GONE) else {
                    setViewVisibility(view, View.VISIBLE)
                    if (item.first == "tum") chip(view, "All", scope == item.first)
                    else ikonCip(view, amblem(item.first, scope == item.first), scope == item.first, item.second)
                    setOnClickPendingIntent(view, commandIntent(context, id, "scope:${item.first}"))
                }
            }
            setViewVisibility(R.id.bjk_compare, View.GONE)
            setTextViewText(R.id.bjk_empty, if (oyuncu && selected.kisiler.isEmpty() && selected.mevkiFiltresi.isNotEmpty())
                "${selected.mevkiFiltresi} mevkisinde seçili turnuvada en az 1 kez ilk ${if (selected.futbol) "11" else "5"} çıkmış oyuncu bulunmuyor"
                else if (oyuncu && selected.kisiler.isEmpty())
                "Seçili turnuvada en az 1 kez ilk ${if (selected.futbol) "11" else "5"} çıkmış oyuncu bulunmuyor"
                else "Bu seçim için istatistik bulunamadı")
            setViewVisibility(R.id.bjk_empty, if (rows.isEmpty()) View.VISIBLE else View.GONE)
            setViewVisibility(R.id.bjk_stats, if (rows.isEmpty()) View.GONE else View.VISIBLE)
            if (rows.isNotEmpty()) {
                if (Build.VERSION.SDK_INT >= 31) {
                    val items = RemoteViews.RemoteCollectionItems.Builder().setViewTypeCount(2)
                    rowViews(context, selected, rows).forEachIndexed { position, row -> items.addItem(position.toLong(), row) }
                    setRemoteAdapter(R.id.bjk_stats, items.build())
                } else setRemoteAdapter(R.id.bjk_stats, Intent(context, BesiktasListeService::class.java)
                    .setData(Uri.parse("tamga-widget://besiktas-liste/$tur/$id")))
            }
            setOnClickPendingIntent(R.id.bjk_sport, commandIntent(context, id, "sport:f"))
            setOnClickPendingIntent(R.id.bjk_sport2, commandIntent(context, id, "sport:b"))
            setOnClickPendingIntent(R.id.bjk_mode, commandIntent(context, id, "mode"))
            setOnClickPendingIntent(R.id.bjk_mode_icon, commandIntent(context, id, "mode"))
            setOnClickPendingIntent(R.id.bjk_prev, commandIntent(context, id, "prev"))
            setOnClickPendingIntent(R.id.bjk_next, commandIntent(context, id, "next"))
            if (navigation) setOnClickPendingIntent(R.id.bjk_selection, commandIntent(context, id, "next"))
            if (navigation) {
                val secim = if (selected.sezon) title else listOf(matchLabel, opponent, score).filter { it.isNotBlank() }.joinToString(" ")
                val sonraki = if (selected.sezon) "Sonraki oyuncu" else "Sonraki maç"
                setContentDescription(R.id.bjk_selection, "$secim. $sonraki için dokunun.")
            } else setContentDescription(R.id.bjk_selection, title)
            val route = when {
                selected.futbol && oyuncu -> "f-kadro"
                selected.futbol -> "f-maclar"
                oyuncu -> "b-kadro"
                else -> "b-fikstur"
            }
            val open = Intent(context, MainActivity::class.java)
                .setData(Uri.parse("tamga-widget://besiktas-ac/$route/$id"))
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP).putExtra("hash", route)
            setOnClickPendingIntent(R.id.bjk_open, PendingIntent.getActivity(context, 0, open,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE))
        }
    }

    companion object {
        private const val ACTION = "com.tamga.otag.BJK_ODAK"
        private val TR = Locale.forLanguageTag("tr-TR")
        private val DATE = DateTimeFormatter.ofPattern("d MMM", TR)
        private fun date(value: String) = runCatching { LocalDate.parse(value.take(10)).format(DATE) }.getOrDefault(value)
        // "2026-27" / "2026/2027" → "26/27"; sezon alanı yoksa son maç tarihinden türetilir.
        internal fun sezonKisa(sezon: String, sonMacTarihi: String): String {
            Regex("""(\d{4})\s*[-/](\d{2,4})""").find(sezon)?.let {
                return it.groupValues[1].takeLast(2) + "/" + it.groupValues[2].takeLast(2)
            }
            val tarih = runCatching { LocalDate.parse(sonMacTarihi.take(10)) }.getOrNull() ?: LocalDate.now()
            val baslangic = if (tarih.monthValue >= 7) tarih.year else tarih.year - 1
            return (baslangic % 100).toString().padStart(2, '0') + "/" + ((baslangic + 1) % 100).toString().padStart(2, '0')
        }
        private fun format(value: Double, percent: Boolean): String =
            NumberFormat.getNumberInstance(TR).apply { maximumFractionDigits = if (percent) 1 else 2 }.format(value) +
                if (percent) "%" else ""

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

        @Suppress("DEPRECATION")
        internal fun refreshLegacyCollection(manager: AppWidgetManager, ids: IntArray) {
            if (Build.VERSION.SDK_INT < 31) manager.notifyAppWidgetViewDataChanged(ids, R.id.bjk_stats)
        }
    }
}

class BesiktasTakimWidget : BesiktasOdakWidget() { override val oyuncu = false }
class BesiktasOyuncuWidget : BesiktasOdakWidget() { override val oyuncu = true }

class BesiktasListeService : RemoteViewsService() {
    override fun onGetViewFactory(intent: Intent): RemoteViewsFactory = object : RemoteViewsFactory {
        private val provider = if (intent.data?.pathSegments?.firstOrNull() == "oyuncu") BesiktasOyuncuWidget() else BesiktasTakimWidget()
        private val id = intent.data?.lastPathSegment?.toIntOrNull() ?: 0
        private var rows = emptyList<RemoteViews>()
        override fun onCreate() = onDataSetChanged()
        override fun onDataSetChanged() { rows = provider.rows(applicationContext, id) }
        override fun onDestroy() { rows = emptyList() }
        override fun getCount() = rows.size
        override fun getViewAt(position: Int): RemoteViews? = rows.getOrNull(position)
        override fun getLoadingView(): RemoteViews? = null
        override fun getViewTypeCount() = 2
        override fun getItemId(position: Int) = position.toLong()
        override fun hasStableIds() = false
    }
}
