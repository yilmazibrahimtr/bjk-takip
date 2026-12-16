package com.bjk.takip

/** Kullanıcının 16 Aralık 2026'da onayladığı mevki bazlı futbolcu istatistik seti.
 * T = sezon toplamı, O = oynadığı maçlar üzerinden ortalama. Oynanmamış veya kaynağı
 * bulunmayan metrikler sıfıra dönüştürülmez; widget "—" gösterir.
 */
object FutbolMevki {
    data class Alan(val key:String, val ad:String, val sekil:String)
    private val ortak = listOf(
            Alan("dk","Oynanan dakika","T"),
            Alan("pu","Maç performans puanı","O"),
            Alan("km","Koşu mesafesi (km)","O"),
            Alan("yellow","Sarı kart","T"),
            Alan("red","Kırmızı kart","T"),
            Alan("motm","Maçın oyuncusu seçilme","T")
    )
    private val roller:Map<String,List<Alan>> = mapOf(
        "gk" to listOf(
            Alan("pip","Pas isabeti (%)","O"),
            Alan("airPct","Hava topu başarı (%)","O"),
            Alan("longOk","İsabetli uzun pas","O"),
            Alan("longPct","Uzun pas başarı (%)","O"),
            Alan("save","Kaleci kurtarışı","O"),
            Alan("saveBox","Ceza sahasından kurtarış","O"),
            Alan("prevent","Engellenen gol","T"),
            Alan("xgot","Karşılaşılan xGOT","O"),
            Alan("penSave","Penaltı kurtarışı","T"),
            Alan("concede","Yenilen gol (kaleci)","O"),
            Alan("clean","Gol yemeden bitirilen maç","T")
        ),
        "cb" to listOf(
            Alan("g","Gol","T"),
            Alan("a","Asist","T"),
            Alan("pip","Pas isabeti (%)","O"),
            Alan("top","Top kazanma","O"),
            Alan("tackle","Top çalma müdahalesi","O"),
            Alan("intercept","Pas arası","O"),
            Alan("blocked","Engellenen şut","O"),
            Alan("groundPct","Zemin mücadelesi başarı (%)","O"),
            Alan("airWin","Kazanılan hava topu","O"),
            Alan("airPct","Hava topu başarı (%)","O"),
            Alan("duelPct","İkili mücadele başarı (%)","O"),
            Alan("longOk","İsabetli uzun pas","O"),
            Alan("longPct","Uzun pas başarı (%)","O"),
            Alan("speed","Maksimum hız (km/sa)","O"),
            Alan("lost","Kaybedilen top","O")
        ),
        "fb" to listOf(
            Alan("g","Gol","T"),
            Alan("a","Asist","T"),
            Alan("xa","Asist beklentisi (xA)","O"),
            Alan("sup","Şut isabeti (%)","O"),
            Alan("pip","Pas isabeti (%)","O"),
            Alan("top","Top kazanma","O"),
            Alan("tackle","Top çalma müdahalesi","O"),
            Alan("intercept","Pas arası","O"),
            Alan("groundPct","Zemin mücadelesi başarı (%)","O"),
            Alan("airPct","Hava topu başarı (%)","O"),
            Alan("duelPct","İkili mücadele başarı (%)","O"),
            Alan("longOk","İsabetli uzun pas","O"),
            Alan("longPct","Uzun pas başarı (%)","O"),
            Alan("crossOk","İsabetli orta","O"),
            Alan("crossPct","Orta isabeti (%)","O"),
            Alan("speed","Maksimum hız (km/sa)","O"),
            Alan("dribble","Başarılı dripling","O"),
            Alan("keypass","Kilit pas","O"),
            Alan("chance","Yaratılan net fırsat","O"),
            Alan("lost","Kaybedilen top","O")
        ),
        "mf" to listOf(
            Alan("g","Gol","T"),
            Alan("a","Asist","T"),
            Alan("xg","Gol beklentisi (xG)","O"),
            Alan("xa","Asist beklentisi (xA)","O"),
            Alan("si","İsabetli şut","O"),
            Alan("sup","Şut isabeti (%)","O"),
            Alan("pip","Pas isabeti (%)","O"),
            Alan("top","Top kazanma","O"),
            Alan("touch","Topla buluşma","O"),
            Alan("tackle","Top çalma müdahalesi","O"),
            Alan("intercept","Pas arası","O"),
            Alan("groundPct","Zemin mücadelesi başarı (%)","O"),
            Alan("airPct","Hava topu başarı (%)","O"),
            Alan("duelPct","İkili mücadele başarı (%)","O"),
            Alan("longOk","İsabetli uzun pas","O"),
            Alan("longPct","Uzun pas başarı (%)","O"),
            Alan("crossPct","Orta isabeti (%)","O"),
            Alan("foul","Yapılan faul","O"),
            Alan("foulDrawn","Maruz kalınan faul","O"),
            Alan("speed","Maksimum hız (km/sa)","O"),
            Alan("dribble","Başarılı dripling","O"),
            Alan("boxTouch","Ceza sahasında topla buluşma","O"),
            Alan("keypass","Kilit pas","O"),
            Alan("chance","Yaratılan net fırsat","T"),
            Alan("lost","Kaybedilen top","O")
        ),
        "wg" to listOf(
            Alan("g","Gol","T"),
            Alan("a","Asist","T"),
            Alan("xg","Gol beklentisi (xG)","O"),
            Alan("xa","Asist beklentisi (xA)","O"),
            Alan("sup","Şut isabeti (%)","O"),
            Alan("pip","Pas isabeti (%)","O"),
            Alan("groundPct","Zemin mücadelesi başarı (%)","O"),
            Alan("airPct","Hava topu başarı (%)","O"),
            Alan("longPct","Uzun pas başarı (%)","O"),
            Alan("crossOk","İsabetli orta","O"),
            Alan("crossPct","Orta isabeti (%)","O"),
            Alan("foulDrawn","Maruz kalınan faul","O"),
            Alan("speed","Maksimum hız (km/sa)","O"),
            Alan("dribble","Başarılı dripling","O"),
            Alan("dribbleTry","Dripling denemesi","O"),
            Alan("boxTouch","Ceza sahasında topla buluşma","O"),
            Alan("keypass","Kilit pas","O"),
            Alan("chance","Yaratılan net fırsat","T"),
            Alan("lost","Kaybedilen top","O")
        ),
        "st" to listOf(
            Alan("g","Gol","T"),
            Alan("a","Asist","T"),
            Alan("xg","Gol beklentisi (xG)","O"),
            Alan("xa","Asist beklentisi (xA)","O"),
            Alan("si","İsabetli şut","O"),
            Alan("sup","Şut isabeti (%)","O"),
            Alan("pip","Pas isabeti (%)","O"),
            Alan("touch","Topla buluşma","O"),
            Alan("groundPct","Zemin mücadelesi başarı (%)","O"),
            Alan("airPct","Hava topu başarı (%)","O"),
            Alan("duelPct","İkili mücadele başarı (%)","O"),
            Alan("foulDrawn","Maruz kalınan faul","O"),
            Alan("speed","Maksimum hız (km/sa)","O"),
            Alan("boxTouch","Ceza sahasında topla buluşma","O"),
            Alan("keypass","Kilit pas","O"),
            Alan("chance","Yaratılan net fırsat","T"),
            Alan("lost","Kaybedilen top","O"),
            Alan("offside","Ofsayt","O"),
            Alan("penGoal","Penaltı golü","T"),
            Alan("penMiss","Penaltı kaçırma","T")
        )
    )

    fun mevki(raw:String):String {
        val v=raw.trim().uppercase(java.util.Locale.ROOT)
        return when {
            v=="GK" || v=="G" || v.contains("KALECİ") -> "gk"
            v=="LB" || v=="RB" || v=="LWB" || v=="RWB" || v.contains("BEK") -> "fb"
            v=="CB" || v=="RCB" || v=="LCB" || v.contains("STOPER") -> "cb"
            v=="LW" || v=="RW" || v=="LM" || v=="RM" || v.contains("KANAT") -> "wg"
            v=="ST" || v=="CF" || v=="FW" || v.contains("FORVET") -> "st"
            else -> "mf"
        }
    }
    fun secili(position:String):List<Alan> {
        val roles = roller.getValue(mevki(position))
        return (ortak + roles).distinctBy { it.key }
    }
    fun sekil(position:String,key:String):String = secili(position).firstOrNull { it.key==key }?.sekil ?: "O"
}
