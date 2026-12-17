package com.bjk.takip

import java.util.Locale
import org.json.JSONObject

internal object BesiktasIstatistik {
    enum class Tur(val etiket: String) { TOPLAM("Toplam"), ORTALAMA("Maç başı"), ORAN("Oran"), PER90("90 dk başı") }

    data class Alan(
        val key: String,
        val ad: String,
        val tur: Tur,
        val oran: Pair<String, String>? = null,
        val grup: String = "GENEL"
    ) {
        fun deger(kayitlar: List<JSONObject>, sezon: Boolean): Double? {
            fun JSONObject.sayi(key: String) = (opt(key) as? Number)?.toDouble()?.takeIf { it.isFinite() }
            if (oran != null) {
                val (isabet, deneme) = oran
                val ciftler = kayitlar.mapNotNull { kayit ->
                    val a = kayit.sayi(isabet)
                    val b = kayit.sayi(deneme)
                    if (a != null && b != null && b > 0 && a in 0.0..b) a to b else null
                }
                if (ciftler.isNotEmpty()) return ciftler.sumOf { it.first } * 100 / ciftler.sumOf { it.second }
            }
            val degerler = kayitlar.mapNotNull { it.sayi(key) }
            if (degerler.isEmpty()) return null
            if (!sezon) return degerler.first()
            if (tur == Tur.PER90) {
                // Koşu yalnız verisi olan maçların süresiyle; diğer sayımlar toplam süreyle.
                val sure = kayitlar.filter { it.sayi(key) != null }.sumOf { it.sayi("dk") ?: 0.0 }
                return if (sure > 0) degerler.sum() / (sure / 90) else null
            }
            return if (tur == Tur.TOPLAM) degerler.sum() else degerler.average()
        }
    }

    private fun toplam(key: String, ad: String, grup: String = "GENEL") = Alan(key, ad, Tur.TOPLAM, grup = grup)
    private fun ort(key: String, ad: String, grup: String = "GENEL") = Alan(key, ad, Tur.ORTALAMA, grup = grup)
    private fun per90(key: String, ad: String, grup: String = "GENEL") = Alan(key, ad, Tur.PER90, grup = grup)
    private fun oran(key: String, ad: String, isabet: String, deneme: String, grup: String = "GENEL") =
        Alan(key, ad, Tur.ORAN, isabet to deneme, grup)

    private val pas = oran("pip", "Pas isabeti", "pi", "pas", "PAS")
    private val uzunPas = oran("longPct", "Uzun pas isabeti", "longOk", "long", "PAS")
    private val sut = oran("sup", "Şut isabeti", "si", "su", "HÜCUM")
    private val orta = oran("crossPct", "Orta isabeti", "crossOk", "cross", "PAS")
    private val hava = oran("airPct", "Hava topu kazanma", "airWin", "air", "MÜCADELE")
    private val zemin = oran("groundPct", "Zemin mücadelesi", "groundWin", "ground", "MÜCADELE")
    private val golAsist = listOf(toplam("g", "Gol", "HÜCUM"), toplam("a", "Asist", "HÜCUM"))
    private val genel = listOf(
        toplam("mp", "Maç sayısı"), toplam("ilk11", "İlk 11"), toplam("dk", "Dakika"),
        ort("pu", "Maç başı puan")
    )
    private val fiziksel = listOf(per90("km", "90 dk başı koşu (km)", "FİZİKSEL"), Alan("speed", "Maks. hız", Tur.ORTALAMA, grup = "FİZİKSEL"))
    private val disiplin = listOf(toplam("yellow", "Sarı kart", "DİSİPLİN"), toplam("red", "Kırmızı kart", "DİSİPLİN"))
    private val savunma = listOf(
        per90("tackle", "90 dk başı top çalma", "SAVUNMA"), per90("intercept", "90 dk başı pas arası", "SAVUNMA"),
        per90("top", "90 dk başı top kazanma", "SAVUNMA"), per90("blocked", "90 dk başı engellenen şut", "SAVUNMA")
    )
    private val hucumCekirdek = golAsist + listOf(
        per90("xg", "90 dk başı xG", "HÜCUM"), per90("xa", "90 dk başı xA", "HÜCUM"),
        oran("bitiricilik", "Bitiricilik (gol / toplam şut)", "g", "su", "HÜCUM"),
        oran("xgVerimi", "xG verimi (gol / xG)", "g", "xg", "HÜCUM"), sut
    )
    private val pasGrup = listOf(
        pas, per90("pi", "90 dk başı isabetli pas", "PAS"), per90("touch", "90 dk başı topla buluşma", "PAS"),
        uzunPas, per90("longOk", "90 dk başı isabetli uzun pas", "PAS"),
        orta, per90("crossOk", "90 dk başı isabetli orta", "PAS")
    )
    private val roller = mapOf(
        "Kaleci" to listOf(
            oran("savePct", "Kurtarış yüzdesi", "save", "saveConcede", "KALECİ"),
            oran("saveBoxPct", "Ceza sahası içi kurtarış (kurtarışların payı)", "saveBox", "save", "KALECİ"),
            toplam("xgot", "Karşılaşılan xGOT", "KALECİ"), toplam("prevent", "Engellenen gol", "KALECİ"),
            toplam("clean", "Gol yemediği maç", "KALECİ"), pas, uzunPas
        ),
        "Stoper" to golAsist + listOf(pas, uzunPas) + savunma + listOf(hava, zemin),
        "Bek" to golAsist + listOf(pas, uzunPas, orta) + savunma + listOf(hava, zemin),
        "Orta saha" to hucumCekirdek + pasGrup + savunma.dropLast(1) +
            listOf(per90("foulDrawn", "90 dk başı maruz kalınan faul", "MÜCADELE"), hava, zemin),
        "Kanat" to hucumCekirdek + listOf(per90("su", "90 dk başı toplam şut", "HÜCUM")) + pasGrup + savunma.dropLast(1) +
            listOf(per90("foulDrawn", "90 dk başı maruz kalınan faul", "MÜCADELE"), hava, zemin),
        "Forvet" to hucumCekirdek + listOf(per90("su", "90 dk başı toplam şut", "HÜCUM"), per90("si", "90 dk başı isabetli şut", "HÜCUM")) +
            pasGrup + listOf(per90("pas", "90 dk başı toplam pas", "PAS")) + savunma.dropLast(1) +
            listOf(per90("foulDrawn", "90 dk başı maruz kalınan faul", "MÜCADELE"), hava, zemin)
    )

    private val atislar = listOf(
        oran("twoPct", "2 sayı isabet yüzdesi", "two", "twoTry", "HÜCUM"),
        oran("threePct", "3 sayı isabet yüzdesi", "u", "ud", "HÜCUM"),
        oran("ftPct", "Serbest atış isabet yüzdesi", "ft", "ftTry", "HÜCUM")
    )
    private val basketbolOyuncu = listOf(
        toplam("mp", "Maç sayısı"), toplam("ilk5", "İlk 5 sayısı"), ort("dk", "Maç başı dakika"),
        ort("g", "Maç başı sayı", "HÜCUM"), ort("two", "Maç başı 2P isabet", "HÜCUM"), atislar[0],
        ort("u", "Maç başı 3P isabet", "HÜCUM"), atislar[1], ort("ft", "Maç başı FT isabet", "HÜCUM"), atislar[2],
        ort("oreb", "Maç başı hücum ribaundu", "RİBAUND VE SAVUNMA"), ort("dreb", "Maç başı savunma ribaundu", "RİBAUND VE SAVUNMA"),
        ort("reb", "Maç başı toplam ribaund", "RİBAUND VE SAVUNMA"), ort("ast", "Maç başı asist", "HÜCUM"),
        ort("stl", "Maç başı top çalma", "RİBAUND VE SAVUNMA"), ort("kay", "Maç başı top kaybı", "HÜCUM"),
        ort("blok", "Maç başı blok", "RİBAUND VE SAVUNMA"), ort("pir", "Maç başı PIR", "RİBAUND VE SAVUNMA")
    )
    private val futbolTakim = listOf(
        toplam("mp", "Maç sayısı"), toplam("w", "Galibiyet"), toplam("d", "Beraberlik"), toplam("l", "Mağlubiyet"),
        toplam("g", "Atılan", "SONUÇ"), toplam("y", "Yenilen", "SONUÇ"), toplam("clean", "Gol yemediği maç", "SONUÇ"),
        ort("xg", "Maç başı xG", "HÜCUM"), ort("xga", "Maç başı xGA", "SAVUNMA"),
        Alan("pos", "Topa sahip olma", Tur.ORAN, grup = "PAS"), pas, sut,
        ort("su", "90 dk başı şut", "HÜCUM"), ort("si", "90 dk başı isabetli şut", "HÜCUM"),
        ort("net", "90 dk başı net fırsat", "HÜCUM"), ort("pas", "90 dk başı pas", "PAS"),
        ort("kor", "90 dk başı korner", "HÜCUM"), ort("top", "90 dk başı top kazanma", "SAVUNMA"), ort("ku", "90 dk başı kurtarış", "SAVUNMA")
    )
    private val basketbolTakim = listOf(
        toplam("mp", "Maç sayısı"), toplam("w", "Galibiyet"), toplam("l", "Mağlubiyet"),
        ort("g", "Maç başı attığı", "SONUÇ"), ort("y", "Maç başı yediği", "SONUÇ"), ort("margin", "Maç başı fark", "SONUÇ"),
        atislar[0], atislar[1], atislar[2],
        ort("oreb", "Maç başı hücum ribaundu", "RİBAUND VE SAVUNMA"), ort("dreb", "Maç başı savunma ribaundu", "RİBAUND VE SAVUNMA"),
        ort("reb", "Maç başı toplam ribaund", "RİBAUND VE SAVUNMA"), ort("ast", "Maç başı asist", "HÜCUM"),
        ort("stl", "Maç başı top çalma", "RİBAUND VE SAVUNMA"), ort("kay", "Maç başı top kaybı", "HÜCUM"),
        ort("blok", "Maç başı blok", "RİBAUND VE SAVUNMA")
    )

    fun alanlar(oyuncu: Boolean, futbol: Boolean, mevki: String?, sezon: Boolean): List<Alan> {
        // 2.74: mevki kısaltmayla gelir (GK/CB/LB/RB/CMD/AMD/RW/LW/ST); alan grubu eşlemesi.
        val grup = when (mevki) {
            "GK" -> "Kaleci"; "CB" -> "Stoper"; "LB", "RB" -> "Bek"
            "CMD", "AMD" -> "Orta saha"; "RW", "LW" -> "Kanat"; "ST" -> "Forvet"
            else -> mevki
        }
        val alanlar = when {
            oyuncu && futbol -> genel + roller[grup].orEmpty() + (if (grup == "Kaleci") emptyList() else fiziksel + disiplin)
            oyuncu -> basketbolOyuncu
            futbol -> futbolTakim
            else -> basketbolTakim
        }
        return if (sezon) alanlar else alanlar.filterNot { it.key in setOf("mp", "w", "d", "l", "clean") }
    }
}

internal object FutbolMevki {
    val adlar = listOf("Kaleci", "Bek", "Stoper", "Orta saha", "Kanat", "Forvet")
    // 2.74: filtre çiplerinde ve başlıkta mevki kısaltmaları.
    val kisaltmalar = listOf("GK", "CB", "LB", "RB", "CMD", "AMD", "RW", "LW", "ST")

    fun kisaltma(raw: String): String? = when (raw.trim().uppercase(Locale.ROOT)) {
        "GK", "G", "KALECİ", "KALECI" -> "GK"
        "CB", "RCB", "LCB", "STOPER" -> "CB"
        "LB", "LWB", "SOL BEK" -> "LB"
        "RB", "RWB", "SAĞ BEK" -> "RB"
        "BEK", "FB" -> "RB"
        "DM", "DMD", "CDM", "CM", "CMD", "ORTA SAHA" -> "CMD"
        "CAM", "AM", "AMD" -> "AMD"
        "LW", "LM", "SOL KANAT" -> "LW"
        "RW", "RM", "SAĞ KANAT" -> "RW"
        "KANAT" -> "RW"
        "ST", "CF", "FW", "FORVET", "SANTRFOR" -> "ST"
        else -> null
    }

    fun ad(raw: String): String? = when (raw.trim().uppercase(Locale.ROOT)) {
        "GK", "G", "KALECİ", "KALECI" -> "Kaleci"
        "LB", "RB", "LWB", "RWB", "FB", "BEK", "SOL BEK", "SAĞ BEK" -> "Bek"
        "CB", "RCB", "LCB", "STOPER" -> "Stoper"
        "DM", "DMD", "CM", "CMD", "CAM", "AM", "MF", "ORTA SAHA" -> "Orta saha"
        "LW", "RW", "LM", "RM", "KANAT", "SOL KANAT", "SAĞ KANAT" -> "Kanat"
        "ST", "CF", "FW", "FORVET", "SANTRFOR" -> "Forvet"
        else -> null
    }
}
