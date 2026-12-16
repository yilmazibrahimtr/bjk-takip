package com.bjk.takip

import java.util.Locale
import org.json.JSONObject

internal object BesiktasIstatistik {
    enum class Tur(val etiket: String) { TOPLAM("Toplam"), ORTALAMA("Maç başı"), ORAN("Oran") }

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
            return if (!sezon) degerler.first() else if (tur == Tur.TOPLAM) degerler.sum() else degerler.average()
        }
    }

    private fun toplam(key: String, ad: String) = Alan(key, ad, Tur.TOPLAM)
    private fun ort(key: String, ad: String) = Alan(key, ad, Tur.ORTALAMA)
    private fun oran(key: String, ad: String, isabet: String, deneme: String) =
        Alan(key, ad, Tur.ORAN, isabet to deneme)

    private val pas = oran("pip", "Pas isabeti", "pi", "pas")
    private val sut = oran("sup", "Şut isabeti", "si", "su")
    private val ikili = oran("duelPct", "İkili mücadele başarısı", "duelWin", "duel")
    private val golAsist = listOf(toplam("g", "Gol"), toplam("a", "Asist"))
    private val defans = golAsist + listOf(
        ort("top", "Top kazanma"), ort("tackle", "Müdahale"), ort("intercept", "Pas arası"), ikili,
        oran("airPct", "Hava topu başarısı", "airWin", "air")
    )
    private val hucum = golAsist + listOf(
        ort("keypass", "Kilit pas"), ort("chance", "Yaratılan net fırsat"), ort("dribble", "Başarılı dripling"),
        pas, ort("xg", "Gol beklentisi (xG)"), ort("xa", "Asist beklentisi (xA)")
    )
    private val ortak = listOf(
        toplam("mp", "Maç"), toplam("dk", "Oynanan dakika"), toplam("yellow", "Sarı kart"),
        toplam("red", "Kırmızı kart"), toplam("motm", "Maçın oyuncusu seçilme"),
        ort("pu", "Performans puanı"), ort("km", "Koşu mesafesi (km)")
    )
    private val roller = mapOf(
        "Kaleci" to listOf(
            toplam("clean", "Gol yemeden bitirilen maç"), toplam("penSave", "Penaltı kurtarışı"),
            ort("save", "Kurtarış"), ort("concede", "Yenilen gol"), pas,
            oran("longPct", "Uzun pas isabeti", "longOk", "long")
        ),
        "Bek" to defans + oran("crossPct", "Orta isabeti", "crossOk", "cross"),
        "Stoper" to defans,
        "Orta saha" to hucum,
        "Kanat" to hucum,
        "Forvet" to golAsist + listOf(
            toplam("penGoal", "Penaltı golü"), ort("si", "İsabetli şut"), sut,
            ort("xg", "Gol beklentisi (xG)"), ort("boxTouch", "Ceza sahasında topla buluşma")
        )
    )

    private val atislar = listOf(
        oran("twoPct", "2 sayı isabeti", "two", "twoTry"),
        oran("threePct", "3 sayı isabeti", "u", "ud"),
        oran("ftPct", "Serbest atış isabeti", "ft", "ftTry")
    )
    private val basketbolOyuncu = listOf(
        toplam("mp", "Maç"), toplam("dk", "Oynanan dakika"), ort("g", "Sayı"), ort("reb", "Ribaund"),
        ort("ast", "Asist"), ort("stl", "Top çalma"), ort("kay", "Top kaybı"), ort("blok", "Blok"), ort("pir", "PIR")
    ) + atislar
    private val futbolTakim = listOf(
        toplam("mp", "Maç"), toplam("w", "Galibiyet"), toplam("d", "Beraberlik"), toplam("l", "Mağlubiyet"),
        toplam("g", "Atılan gol"), toplam("y", "Yenilen gol"), toplam("clean", "Gol yemeden bitirilen maç"),
        ort("xg", "Gol beklentisi (xG)"), ort("xga", "Rakibin gol beklentisi (xGA)"), ort("su", "Şut"),
        ort("si", "İsabetli şut"), ort("net", "Net fırsat"), ort("pas", "Pas"), ort("kor", "Korner"),
        ort("top", "Top kazanma"), ort("ku", "Kurtarış"),
        Alan("pos", "Topa sahip olma", Tur.ORAN), pas, sut, ikili
    )
    private val basketbolTakim = listOf(
        toplam("mp", "Maç"), toplam("w", "Galibiyet"), toplam("l", "Mağlubiyet"),
        ort("g", "Atılan sayı"), ort("y", "Yenilen sayı"), ort("margin", "Sayı farkı"),
        ort("oreb", "Hücum ribaundu"), ort("dreb", "Savunma ribaundu"), ort("ast", "Asist"),
        ort("stl", "Top çalma"), ort("kay", "Top kaybı"), ort("blok", "Blok"), ort("foul", "Faul")
    ) + atislar

    fun alanlar(oyuncu: Boolean, futbol: Boolean, mevki: String?, sezon: Boolean): List<Alan> {
        val alanlar = when {
            oyuncu && futbol -> ortak + roller[mevki].orEmpty()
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
