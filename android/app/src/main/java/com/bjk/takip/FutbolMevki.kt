package com.bjk.takip

import java.util.Locale
import org.json.JSONObject

internal object BesiktasIstatistik {
    enum class Tur(val etiket: String) { TOPLAM("Toplam"), ORTALAMA("Maç başı"), ORAN("Oran"), PER90("90 dk başı") }

    data class Alan(
        val key: String,
        val ad: String,
        val tur: Tur,
        val oran: Pair<String, String>? = null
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

    private fun toplam(key: String, ad: String) = Alan(key, ad, Tur.TOPLAM)
    private fun ort(key: String, ad: String) = Alan(key, ad, Tur.ORTALAMA)
    private fun per90(key: String, ad: String) = Alan(key, ad, Tur.PER90)
    private fun oran(key: String, ad: String, isabet: String, deneme: String) =
        Alan(key, ad, Tur.ORAN, isabet to deneme)

    private val pas = oran("pip", "Pas isabeti", "pi", "pas")
    private val uzunPas = oran("longPct", "Uzun pas isabeti", "longOk", "long")
    private val sut = oran("sup", "Şut isabeti", "si", "su")
    private val orta = oran("crossPct", "Orta isabeti", "crossOk", "cross")
    private val hava = oran("airPct", "Hava topu kazanma", "airWin", "air")
    private val zemin = oran("groundPct", "Zemin mücadelesi", "groundWin", "ground")
    private val golAsist = listOf(toplam("g", "Gol"), toplam("a", "Asist"))
    private val genel = listOf(
        toplam("mp", "Maç sayısı"), toplam("ilk11", "İlk 11"), toplam("dk", "Dakika"),
        ort("pu", "Maç başı puan")
    )
    private val fiziksel = listOf(per90("km", "90 dk başı koşu (km)"), Alan("speed", "Maks. hız", Tur.ORTALAMA))
    private val disiplin = listOf(toplam("yellow", "Sarı kart"), toplam("red", "Kırmızı kart"))
    private val savunma = listOf(
        per90("tackle", "90 dk başı top çalma"), per90("intercept", "90 dk başı pas arası"),
        per90("top", "90 dk başı top kazanma"), per90("blocked", "90 dk başı engellenen şut")
    )
    private val hucumCekirdek = golAsist + listOf(
        per90("xg", "90 dk başı xG"), per90("xa", "90 dk başı xA"),
        oran("bitiricilik", "Bitiricilik (gol / toplam şut)", "g", "su"),
        oran("xgVerimi", "xG verimi (gol / xG)", "g", "xg"), sut
    )
    private val pasGrup = listOf(
        pas, per90("pi", "90 dk başı isabetli pas"), per90("touch", "90 dk başı topla buluşma"),
        uzunPas, per90("longOk", "90 dk başı isabetli uzun pas"),
        orta, per90("crossOk", "90 dk başı isabetli orta")
    )
    private val roller = mapOf(
        "Kaleci" to listOf(
            oran("savePct", "Kurtarış yüzdesi", "save", "saveConcede"),
            oran("saveBoxPct", "Ceza sahası içi kurtarış (kurtarışların payı)", "saveBox", "save"),
            toplam("xgot", "Karşılaşılan xGOT"), toplam("prevent", "Engellenen gol"),
            toplam("clean", "Gol yemediği maç"), pas, uzunPas
        ),
        "Stoper" to golAsist + listOf(pas, uzunPas) + savunma + listOf(hava, zemin),
        "Bek" to golAsist + listOf(pas, uzunPas, orta) + savunma + listOf(hava, zemin),
        "Orta saha" to hucumCekirdek + pasGrup + savunma.dropLast(1) +
            listOf(per90("foulDrawn", "90 dk başı maruz kalınan faul"), hava, zemin),
        "Kanat" to hucumCekirdek + listOf(per90("su", "90 dk başı toplam şut")) + pasGrup + savunma.dropLast(1) +
            listOf(per90("foulDrawn", "90 dk başı maruz kalınan faul"), hava, zemin),
        "Forvet" to hucumCekirdek + listOf(per90("su", "90 dk başı toplam şut"), per90("si", "90 dk başı isabetli şut")) +
            pasGrup + listOf(per90("pas", "90 dk başı toplam pas")) + savunma.dropLast(1) +
            listOf(per90("foulDrawn", "90 dk başı maruz kalınan faul"), hava, zemin)
    )

    private val atislar = listOf(
        oran("twoPct", "2 sayı isabet yüzdesi", "two", "twoTry"),
        oran("threePct", "3 sayı isabet yüzdesi", "u", "ud"),
        oran("ftPct", "Serbest atış isabet yüzdesi", "ft", "ftTry")
    )
    private val basketbolOyuncu = listOf(
        toplam("mp", "Maç sayısı"), toplam("ilk5", "İlk 5 sayısı"), ort("dk", "Maç başı dakika"),
        ort("g", "Maç başı sayı"), ort("two", "Maç başı 2P isabet"), atislar[0],
        ort("u", "Maç başı 3P isabet"), atislar[1], ort("ft", "Maç başı FT isabet"), atislar[2],
        ort("oreb", "Maç başı hücum ribaundu"), ort("dreb", "Maç başı savunma ribaundu"),
        ort("reb", "Maç başı toplam ribaund"), ort("ast", "Maç başı asist"),
        ort("stl", "Maç başı top çalma"), ort("kay", "Maç başı top kaybı"),
        ort("blok", "Maç başı blok"), ort("pir", "Maç başı PIR")
    )
    private val futbolTakim = listOf(
        toplam("mp", "Maç sayısı"), toplam("w", "Galibiyet"), toplam("d", "Beraberlik"), toplam("l", "Mağlubiyet"),
        toplam("g", "Atılan"), toplam("y", "Yenilen"), toplam("clean", "Gol yemediği maç"),
        ort("xg", "Maç başı xG"), ort("xga", "Maç başı xGA"),
        Alan("pos", "Topa sahip olma", Tur.ORAN), pas, sut,
        ort("su", "90 dk başı şut"), ort("si", "90 dk başı isabetli şut"),
        ort("net", "90 dk başı net fırsat"), ort("pas", "90 dk başı pas"),
        ort("kor", "90 dk başı korner"), ort("top", "90 dk başı top kazanma"), ort("ku", "90 dk başı kurtarış")
    )
    private val basketbolTakim = listOf(
        toplam("mp", "Maç sayısı"), toplam("w", "Galibiyet"), toplam("l", "Mağlubiyet"),
        ort("g", "Maç başı attığı"), ort("y", "Maç başı yediği"), ort("margin", "Maç başı fark"),
        atislar[0], atislar[1], atislar[2],
        ort("oreb", "Maç başı hücum ribaundu"), ort("dreb", "Maç başı savunma ribaundu"),
        ort("reb", "Maç başı toplam ribaund"), ort("ast", "Maç başı asist"),
        ort("stl", "Maç başı top çalma"), ort("kay", "Maç başı top kaybı"),
        ort("blok", "Maç başı blok")
    )

    fun alanlar(oyuncu: Boolean, futbol: Boolean, mevki: String?, sezon: Boolean): List<Alan> {
        val alanlar = when {
            oyuncu && futbol -> genel + roller[mevki].orEmpty() + (if (mevki == "Kaleci") emptyList() else fiziksel + disiplin)
            oyuncu -> basketbolOyuncu
            futbol -> futbolTakim
            else -> basketbolTakim
        }
        return if (sezon) alanlar else alanlar.filterNot { it.key in setOf("mp", "w", "d", "l", "clean") }
    }
}

internal object FutbolMevki {
    val adlar = listOf("Kaleci", "Bek", "Stoper", "Orta saha", "Kanat", "Forvet")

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
