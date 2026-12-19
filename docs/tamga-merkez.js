(function (root) {
  'use strict';

  // TAMGA 2.x: her güncellemede alt numara bir artar (2.1, 2.2 …). 4.xx girdileri önceki Codex dizisidir.
  const RELEASES = [
    ['2.76', '2026-12-18', [
      'GARAJ araç geçmişi için Torres ile aynı stüdyo düzeninde 3B model görselleri uygulamaya eklendi; bilinen modeller otomatik eşleşir.',
    ]],
    ['2.75', '2026-12-17', [
      'AMD mevki filtresi düzeltildi: o mevkide ilk 11 çıkan oyuncu olmasa da filtre All’a düşmez, seçili kalır ve boş durum yazısı görünür.',
      'Maç maç kipinde başlık sadeleşti: yalnız tarih, vs ve rakip takımın logosu görünür; skor alt satırda.',
      'İstatistik kartları sürükleyerek sıralanabilir: oyuncu kartında Sıralamayı düzenle ile mevki bazlı (GK/CB/LB/RB/CMD/AMD/RW/LW/ST, PG/SG/SF/PF/C) ayrı sıra kaydedilir, widget aynı sırayı kullanır, varsayılana dönülebilir.',
      'İstatistik etiketlerinde Maç başı yerine MB yazılır; istatistik rakamları widget ve kartlarda büyütüldü; kutu yazıları ortalandı; satırda 4 istatistik kutusu, grup başlıkları kaldırıldı; gezinme okları üstte, fotoğraf ve oyuncu bilgileri büyütüldü.',
    ]],
    ['2.74', '2026-12-17', [
      'Filtreler amblem ve kısaltma düzenine geçti: turnuva çiplerinde isim yerine yalnız amblem (Süper Lig, Avrupa Ligi, Türkiye Kupası, EuroLeague, BSL), mevkilerde GK/CB/LB/RB/CMD/AMD/RW/LW/ST ve PG/SG/SF/PF/C kısaltmaları.',
      'Branş seçiminde Futbol/Basketbol yazısı yerine fotogerçekçi futbol ve basketbol topu ikonları görünür; Türkiye Kupası amblemi eklendi.',
      'Maç günü ve Fikstür widget’larında iki takımın logosu yan yana; maç tarihleri daha küçük yazıyla gösterilir.',
      'Filtrelerde Tümü yerine All yazılır; sezon çipi sezondan türetilen 26/27 etiketini, maç kipi düdük ikonunu gösterir.',
    ]],
    ['2.73', '2026-12-17', [
      'Beşiktaş Oyuncu widget’ında ve SERENCEBEY kadro kartlarında yalnız en az 1 kez ilk 11 (basketbolda ilk 5) çıkmış oyuncular görünür; turnuva seçiliyken ölçüt o turnuvada ilk 11/5 çıkmaktır.',
      'Widget’lar sadeleşti: başlık ve fotoğraf büyüdü, filtre çipleri ve gezinme düğmeleri rahat dokunulacak boyda, istatistik değerleri daha büyük ve okunaklı, grup başlıkları ve kart köşeleri tutarlı.',
      'Takım ve Bugün widget’larına aynı estetik düzen geçti; Bugün’de ikonlu döviz satırı ve güncel program sınıflandırmaları korundu.',
    ]],
    ['2.72', '2026-12-17', [
      'Beşiktaş Oyuncu/Takım widget’larında ve SERENCEBEY kartlarında istatistik etiketlerindeki tekrar eden ekler kaldırıldı; etiket yalnız ana adı gösteriyor.',
      'Mevki filtreleri tek satırda: futbolda Tümü/Kaleci/Stoper/Bek/Orta saha/Kanat/Forvet, basketbolda Tümü ve 1–5 numara.',
      'Oyuncu başlığında isimle forma numarası, alt satırda mevki adı görünür; basketbolda Oyun Kurucu, Şutör Gard, Kısa Forvet, Uzun Forvet ve Pivot yazılır.',
    ]],
    ['2.71', '2026-12-17', [
      'Beşiktaş Oyuncu ve Beşiktaş Takım widget’ları onaylanan kart tasarımına geçti: oyuncu fotoğrafı / çerçevesiz logo başlığı, mevki ve turnuva filtre çipleri widget içinden dokunarak değişiyor, istatistikler alan alan gruplu ve satırda 3 alan.',
      'Bugün widget’ına döviz satırı eklendi: dolar, exchange ve won ikonlarıyla TL→Won ve Dolar→Won değerleri yan yana.',
      'Widget’larda branş topu ikonu ve turnuva logoları (Süper Lig, Avrupa Ligi, EuroLeague, BSL) görünür; açık temada beyaz zemin. Takım widget’ında futbol Beşiktaş JK, basketbol Beşiktaş Fuzul İstanbul.',
    ]],
    ['2.70', '2026-12-17', [
      'SERENCEBEY istatistik kartları yenilendi: oyuncu kartları mevki (Kaleci/Stoper/Bek/Orta saha/Kanat/Forvet, basketbolda 1–5 numara) ve turnuva (Süper Lig/Avrupa Ligi/Türkiye Kupası, EuroLeague/BSL) filtreli; istatistikler alan alan gruplu, satırda 3 alan, oyuncu fotoğrafı görünür.',
      'Hesap düzeni: gol/asist toplam, sayımlar 90 dk başı, koşu verisi olan maçların süresiyle, yüzdeler isabetli/toplam; bitiricilik ve xG verimi eklendi. Kaleci kurtarışları yüzdesel, basketbol ribaundu hücum/savunma ayrı.',
      'Takım kartı tek kartta Futbol/Basketbol filtreli (Beşiktaş JK / Beşiktaş Fuzul İstanbul), çerçevesiz logo ve turnuva logolarıyla; takım koşu/sprint oyuncu başı. Beşiktaş Oyuncu/Takım widget’larında fotoğraf ve mevki filtresi aynı düzene geçti.',
    ]],
    ['2.69', '2026-12-17', [
      'Yığın ve merkez widget’ları kaldırıldı; artık bütün widget’lar tek tek eklenir: Bugün, Programlar, BÖRÜ hızlı işlemler, Defterdar, Düzenli ödemeler, Fatura, Garaj, Sağlık özeti, Çift saat, Elçilik programı, Son tarihler, Maç günü, Fikstür, Puan durumu, Sezonun enleri, Lig merkezi, Beşiktaş Takım ve Beşiktaş Oyuncu. Kurulu yığın/merkez widget’ları ana ekrandan düşer; tek widget’lar yerinde kalır.',
    ]],
    ['2.68', '2026-12-17', [
      'Widget yığın uyumu: bütün TAMGA widget’ları standart hücre boyutlarıyla ve geniş boyutlandırma aralığıyla yayınlanır; One UI ve Smart Launcher yığınlarında başka uygulamaların widget’larıyla aynı alanı paylaşabilir. Ayar ekranı isteyen widget’lar yığına ayarsız da eklenebilir.',
    ]],
    ['2.67', '2026-12-17', [
      'GARAJ canlı sürüşte GPS mesafesini ve tahmini yakıtı, sürüş bitince toplam tahmini litreyi gösteriyor.',
    ]],
    ['2.66', '2026-12-16', [
      'GARAJ’da 15.000 km bakımına kalan mesafe, sigorta bitişine kalan gün ve ödeme planındaki kalan taksitler görünür.',
    ]],
    ['2.65', '2026-12-16', [
      'GARAJ’da aylık ve yıllık litre, pompa tutarı, indirimli ödeme ve diplomatik indirim görünür. Yeni yakıt alımları Shinhan kartına indirimli tutarla işlenir.',
    ]],
    ['2.64', '2026-12-16', [
      'GARAJ’da tamamlanan sürüşün mesafesi kaydedilir kaydedilmez kilometre sayacına ve Garaj widget’ına yansıyor.',
    ]],
    ['2.63', '2026-12-16', [
      'Fikstür widget’ında sıradaki ve tamamlanan maçlar ayrı başlıklarla kaydırılabiliyor. Sıradaki Maçlar kartında stadyum veya salon ayrı satırda.',
      'Hazine’de birikim hedefi ilerlemesi, kalan tutar ve hedef aşımı gösteriliyor. Düzenli ödemelerde kart adları eşleniyor ve açık dönem harcaması ayrı gösteriliyor.',
      'ACUN alt sekmeleri telefonda iki sütun ve küçük simgelerle gösteriliyor.',
    ]],
    ['2.62', '2026-12-16', [
      'Widget spor verisi bayatlığı düzeltildi: Drive Excel aktarımı artık widget.json özetini de yeniden üretir; futbol ve basketbol sonuçları, sıradaki maçlar, puan durumu ve sezonun enleri güncel kalır. Veri 48 saatten eskiyse widget başlığında "veri eski" notu görünür.',
      'Maç merkezi fikstürü kart düzenine geçti: arma, tarih-saat (KST), ev sahibi – konuk, iç/dış saha ve organizasyon etiketi düzenli hiyerarşide; sıradaki maç bordo-altın vurgulu.',
      'BÖRÜ hızlı işlemler yan yana kare kutulara geçti; sağlık ve hızlı işlem ikonları gerçekçi 3B bordo-altın setle yenilendi.',
      'Sağlık artık ayrı tek widget olarak da eklenebilir: ikonlu adım, son uyku ve bugünkü ilaç kaydı; veri bayatsa etiketi görünür, ⟳ düğmesi Health Connect’ten telefonda taze okur.',
      'Puan durumu widgetı sütunlu tablo oldu: sıra, arma, takım, O, G, B, M, Av ve P ayırıcı çizgilerle hizalı, satırlar alçak, Beşiktaş satırı vurgulu ve liste kaydırılabilir.',
    ]],
    ['2.61', '2026-12-16', [
      'GARAJ Sürüşler: Bugün / Bu hafta / Bu ay sekmelerinin hemen altında seçili dönemin tahmini toplam yakıt litresi ve won tutarı (indirimli; pompa notuyla) ayrı iki kartta görünür.',
      'Bugün ve Programlar widget’larında biten program kendiliğinden düşer; bitiş anına tazeleme kurulur, uygulama açılmadan kaybolur. BÖRÜ ile eklenen program widget’lara hemen yansır.',
      'Puan durumu bütün takımları kaydırılabilir listede gösterir ve veriyi güncel daldan okur. Puan durumu, Programlar ve Sezonun enleri bağımsız widget olarak da eklenebilir.',
      'Yığın widget’larda boş kalan liste sayfaları düzeltildi: bağımsız liste widget’ları da her veri yayınında tazelenir, kaydırılabilir liste servisi sayfaya göre doğru veriyi gösterir.',
    ]],
    ['2.60', '2026-12-16', [
      'GARAJ ikon kaymaları düzeltildi: ikonlar ayrılmış sütunda durur, sayı ve etiketlerin üstüne binmez. Araç özetindeki anlamsız yeşil baloncuk kaldırıldı; tutar etiketli satır olarak gösterilir.',
      'Her sürüşte haritanın yanında tahmini yakıt litresi ve won karşılığı (indirimli ve pompa) görünür.',
      'Araç geçmişi fotoğraf odaklı kartlara geçti; teknik özellikler etiket-değer ızgarasında, üç senaryoda en iyi senaryo vurgulu.',
    ]],
    ['2.59', '2026-12-16', [
      'GARAJ estetik yenileme: yakıt, bakım, sigorta, otopark, sürüş, alım-satım, dolar, altın, araç, kart, takvim ve gösterge için gerçekçi 3B ikonlar bölüm başlıklarında, özet kartlarında, gider satırlarında ve üç senaryo kartlarında.',
      'GARAJ ekranlarında yumuşak açılış ve sekme geçişleri, düzenli kart hiyerarşisi; hareket azaltma ayarına saygı duyulur.',
    ]],
    ['2.58', '2026-12-16', [
      'Düzenli ödemeler widget\u2019ında satırlar kısaldı; Ev ve faturalar ile Kart ödemeleri aynı ölçüde, iki satırlı yazılar kesilmeden sığıyor.',
      'SERENCEBEY Haberler\u2019de üstte Beşiktaş manşetleri (görselli kartlar) görünüyor; haber sitesi bağlantıları alt kısma taşındı.',
    ]],
    ['2.57', '2026-12-16', [
      'GARAJ: araç geçmişinde üç senaryo yan yana: araç sonucu, satış tutarı dolarda kalsaydı ve altında kalsaydı bugünkü karşılığı. Güncel araçta Türkiye tahmini değeri (düzenlenebilir) ile şimdi satsam hesabı.',
      'Tüketim bütün tam depo aralıklarının ağırlıklı ortalaması; litre eksik aralık atlanır, geriye giden km uyarı verir. Sürüş kartında tahmini yakıt görünür.',
      'Yakıt ve gider kayıtlarında çift harcama engeli; giderler DEFTERDAR\u2019a referansla yansır. Yakıt fişi KDV iadesinde çifte sayılmaz.',
    ]],
    ['2.56', '2026-12-16', [
      'Düzenli ödemeler bağımsız widget olarak da eklenebiliyor. Ev ve faturalar ile Kart ödemeleri aynı yükseklikte satırlar kullanıyor, boşluk listenin sonunda kalıyor.',
      'Ödeme listesi widget içinde kaydırılabiliyor. Ay ve kategori düğmeleri Defterdar Merkezi’nde de çalışıyor.',
    ]],
    ['2.55', '2026-12-16', [
      'Beşiktaş widget’larında branş, kulvar, görünüm ve mevki düğmeleri seçimleri widget içinde değiştiriyor.',
      'Oyuncu veya maç adına dokununca sonraki kayıt gösteriliyor. Serencebey sağdaki ayrı kısayoldan açılıyor.',
      'Bugün widget’ındaki saat kartları küçüldü ve program listesine daha fazla yer açıldı.',
    ]],
    ['2.54', '2026-12-16', [
      'Beşiktaş Takım ve Oyuncu widget’ları bağımsız eklenebiliyor. Sezon ve maç listeleri widget içinde kaydırılıyor.',
      'Futbolcuların verileri mevkiye göre seçiliyor. Sezon görünümünde toplam, maç başı ve oran ayrı etiketleniyor. Verisi bulunmayan satırlar gizleniyor.',
      'Futbolcu widget’ında mevki filtresiyle oyuncu listesi daraltılabiliyor.',
    ]],
    ['2.53', '2026-12-16', [
      'Bağımsız Bugün widget’ı geri geldi. Bugün ve Yarın programı küçük başlıklarla ayrı gruplarda ve widget içinde kaydırılarak okunabiliyor.',
      'Üç kur kartı aynı boyutta. Günlük farkın tutarı ve yüzdesi tek satırda, Seul ve Ankara silüetleri saatlerin arkasında.',
    ]],
    ['2.52', '2026-12-16', [
      'Widget seçim ekranında yalnızca 8 birleşik merkez ve 2 ayrı boyutta Yığın gösterilir. Eski 19 sağlayıcının işlem alıcıları birleşik sayfalar için korunur.',
      'Günlük panodaki kurların önceki gün referansına göre artış ve azalış miktarları ile yüzdeleri ayrı satırda gösterilir.',
      'Seul ve Ankara saatlerinde silik renkli şehir silüetleri korunur.',
    ]],
    ['2.51', '2026-12-16', [
      'BEŞİKTAŞ: futbolcular altı mevkiye ayrıldı: Kaleci, Bek, Stoper, Orta saha, Kanat ve Forvet.',
      'Onaylanan mevki istatistikleri sezon toplamı veya maç başına ortalama olarak listelenir; yüzdeler uygun isabet/deneme toplamlarından hesaplanır.',
      'Mevki verisi sezon kaynağından okunur; veri bulunmayan istatistiklerde değer uydurulmaz.',
    ]],
    ['2.50', '2026-12-16', [
      'VAKANÜVİS: 7 randevu kategorisi onaylanan yeni adlarına çevrildi; Sosyal Aktivite, Milli Gün ve Resepsiyon eklendi. Geçmiş kategori adları okunurken eşlenir.',
      'DEFTERDAR: Kasa, Notlar ve Devlet kapısı alt sekmeleri buraya taşındı; kayıt yolları ve arşivler değişmedi.',
      'GÜNLÜK: Kore saatine göre bugünün ve yarının randevu ve maçları birlikte gösterilir. Program yazıları küçültüldü.',
    ]],
    ['2.49', '2026-12-16', [
      'Widget sadeleştirme: 8 yeni işlevsel merkez widget’ı eklendi. Günlük, Program, BÖRÜ, Defterdar, Garaj, Sağlık, Beşiktaş Maç ve Beşiktaş İstatistik Merkezleri.',
      'İki ayrı yığın: Kompakt (2×2) ve Geniş (4×3 / 4×4). Bağımsız sayfa sıraları ve ayarlar; yeni yığınlar mevcut yığının yerleşimini değiştirmez.',
      'Mevcut 19 widget korunur. Yeni merkezler eski verileri ve filtreli görünümleri yeniden kullanır. Sağlık için araçtan bağımsız özet eklendi.',
    ]],
    ['2.48', '2026-12-15', [
      'SERENCEBEY fikstüründe Olimpia Milano’nun kendi arması gösterilir.',
      'Fikstür, Futbol, Basketbol, Haberler ve X Takibi simgeleriyle ana başlığın altında. Diğer modüllerin alt sekmelerindeki simgeler de yenilendi.',
      'Ana sayfada OTAĞ yazısının solunda yan çekmecedeki çadır görseli gösterilir.',
    ]],
    ['2.47', '2026-12-15', [
      'Çift saat ve Günlük pano widget’larında İstanbul yerine Ankara saati ve havası. Saat kartlarının arkasında silik Seul ve Ankara silüeti.',
      'Günlük panoda kurlar önceki güne göre artışta yeşil, azalışta kırmızı. Widget küçültülünce saat yazısı sığacak kadar küçülür, hava ve en düşük / en yüksek sıcaklık alt satıra iner; yazılar bölünmez, yarım kalmaz.',
      'Program widget’ı ve Günlük panoda biten kayıtlar “✓ Bitti” ile işaretlenir, başlıkları soluklaşır. Program widget’ının bağlam kartında yola çıkış saati artık yazılmaz (telefon hatırlatması aynen sürer).',
    ]],
    ['2.46', '2026-12-15', [
      'Yeni widget: TAMGA · Günlük pano (4×4). Üstte Seul ve İstanbul saati ile anlık hava, günün en düşük / en yüksek sıcaklığı; altında üç kur (1 $ → ₩, 1 ₺ → ₩, 1 $ → ₺, önceki güne göre ▲▼); en altta yalnız bugünün programı.',
      'Program satırları Program widget’ıyla aynı biçimde (ana metin, saat, 📍 yer, tür) ama daha büyük yazıyla; tarih yerine yalnız saat. Sığmayanlar başlıkta “+N” olarak görünür. Gizli kipte randevu adları yazılmaz.',
      'Hava ve kurlar arka planda saatte bir yenilenir (Open-Meteo, open.er-api.com; ikisi de anahtarsız). Kurlara dokununca AHVAL, başlığa dokununca bugünün takvimi açılır.',
    ]],
    ['2.45', '2026-12-15', [
      'Birikim hesabı: Kartlar sayfasında türü “Birikim hesabı” olan hesaplar birikim sayılır (Woori dolar hesabı bu türe alındı; vazgeçmek için türü yeniden “Hesap” yapmak yeterli).',
      'DEFTERDAR › Hesaplar: toplam net kartı yeniden tasarlandı; tutar kendi satırında, dolar ve TL karşılıkları alt satırda (taşmaz). Altında birikim hariç “Kullanılabilir net” ve birikimin ₩ · $ · ₺ karşılıkları.',
      'Ülke bölümünde (Kore) hesap özetinin altında Birikim bloğu: hesap, kendi para birimindeki tutarı ve diğer iki para birimindeki karşılığı.',
    ]],
    ['2.44', '2026-12-15', [
      'Modül sayfalarının üst bölümü yeniden tasarlandı (açık ve koyu tema): sekmeler yuvarlak bir ray içinde eşit bölmeler; “Arşiv ve diğer işlemler” simgeli kutucuklar.',
      'DEFTERDAR › Bu ay: birikim kartında tek panelde 2×2 gösterge (renk noktalı), daha belirgin tasarruf halkası; Ay kapanışı renkli sayı rozetli satırlar; ay seçimi tek parça şerit.',
      'Seul Radarı ve Hayat kronolojisi ayrıldı: Seul Radarı yalnız OTAĞ’da kendi başlığında; Hayat kronolojisi VAKANÜVİS’ten çıktı, YADİGÂR › Yaşam akışı’nın parçası (sayfada geri dönüş düğmesi var).',
    ]],
    ['2.43', '2026-12-15', [
      'BÖRÜ taksiti (할부) tanıyor: harcama CSV’sinde isteğe bağlı “Taksit” sütunu (yoksa tek çekim; 7 sütunlu eski CSV’ler aynen okunur), kart dökümlerindeki 할부 sütunu ve fiş/hızlı giriş metnindeki “할부(3개월)”, “3개월 할부”, “3 taksit” ifadeleri; “일시불” tek çekimdir.',
      'Taksit sayısı onay kuyruğuna, onaylanınca Harcamalar’daki Taksit sütununa yazılır; onay formunda ve fiş önizlemesinde değiştirilebilir. İşlem kartlarında “3 Taksit” rozeti görünür.',
      'Kart ekstresi tahmini: taksitli harcama tutarın taksit sayısına bölünmüş payıyla alım ayından başlayarak sonraki ekstrelere yansır (ör. 299.000 ₩ / 3 ay). Tek çekimler eskisi gibi bütün olarak sayılır.',
    ]],
    ['2.42', '2026-12-14', [
      'Beşiktaş Takım ve Oyuncu widget’ları dikey büyütüldüğünde sezon ve maç istatistikleri tek listede açılıyor.',
      'SERENCEBEY’de basketbol maçlarının takım istatistikleri futbol ekranındaki gibi karşılaştırma çubukları ve gruplu kartlarla yenilendi.',
      'Yaklaşan maç kartlarında uzun turnuva adları satıra sığmadığında alttan devam ediyor.',
    ]],
    ['2.41', '2026-12-14', [
      'Beşiktaş Takım ve Oyuncu widget’ları yeni sezon kartı, skor bandı, yuvarlak oyuncu portresi ve karşılaştırma grafikleriyle yenilendi.',
      'Elçilik programı widget’ı iş randevularını, Son tarihler widget’ı ise geciken ve yaklaşan kayıtları ana ekranda gösteriyor.',
      'SERENCEBEY’de Sıradaki maçlar kartlarının arka planındaki büyük, soluk turnuva logosu geri getirildi.',
    ]],
    ['2.40', '2026-12-14', [
      'SERENCEBEY’de dört turnuva logosu şeffaf görsellerle yenilendi. Süper Lig ve UEFA Avrupa Ligi logoları koyu temada beyaz yazıyla gösteriliyor.',
      'Futbol ve basketbol maçlarının tarih ve saatleri SERENCEBEY’de ve fikstür widget’larında Kore saatine göre gösteriliyor.',
    ]],
    ['2.39', '2026-12-14', [
      'Beşiktaş Takım ve Oyuncu widgetlarında Maç maç görünümü rakiple karşılıklı istatistik çubuklarına dönüştürüldü: yeşil Beşiktaş, mor rakip.',
      'Futbolda maçın iki takımına ait şut, pas, korner, xG, topa sahip olma gibi veriler kullanılır. Basketbolda rakip takım skoru, oyuncu karşılaştırmasında ise kaydedilmiş rakip maç liderleri gösterilir.',
      'Eksik rakip istatistikleri uydurulmaz ve — olarak görünür. Filtre ve widget boyutuna göre 1 ile 6 arasında istatistik satırı gösterilir.',
    ]],
    ['2.38', '2026-12-14', [
      'İki bağımsız Beşiktaş widget’ı: Takım ve Oyuncu. Futbol/basketbol, kulvar, sezon/maç, maç veya oyuncu ve istatistik filtresi; kapak ve iç ekran boyutlarına uygun çok satırlı yazılar.',
      'Maç ve oyuncu istatistikleri mevcut sezon verilerinden çıkarılır. Her widget kendi filtrelerini saklar; eski widget’lar değişmez.',
    ]],
    ['2.37', '2026-12-14', [
      'Çift saat widget’ına hava durumu eklendi: Seul ve İstanbul için hava simgesi, anlık sıcaklık ve günün en düşük / en yüksek değeri. 2×2 düzende şehir adının yanında simge ve derece görünür.',
      'Hava arka planda saatte bir yenilenir; uygulamayı açmak gerekmez. Kaynak Open-Meteo; yalnız iki şehrin merkez koordinatı gönderilir. Veri 6 saatten eskiyse “Hava güncel değil” yazar. Yığın widget’ındaki Çift saat sayfası da aynı veriyi kullanır.',
    ]],
    ['2.36', '2026-12-14', [
      'Yeni widget: TAMGA · Yığın. Ana ekran uygulamasında widget yığını olmasa da TAMGA widget’ları tek widget içinde üst üste durur; alttaki ‹ › ile ya da ortadaki ada dokunarak geçilir.',
      'Yığına girecek widget’lar ve sıraları widget ayarından seçilir (Program, BÖRÜ, Defterdar, Garaj, Çift saat, Maç günü, Fatura, Lig merkezi, Sezonun enleri, Düzenli ödemeler, Fikstür). Varsayılan: 2×2’de BÖRÜ · Defterdar · Garaj · Çift saat, 4×2’de Program · Lig merkezi · Sezonun enleri · Düzenli ödemeler · Fikstür.',
      'Yığın içindeki düğmeler (ay değiştirme, kategori ve dal filtreleri, fatura seçimi) aynen çalışır.',
    ]],
    ['2.35', '2026-12-14', [
      'Widget yığını (Samsung): widget’ların varsayılan boyutları yığına uygun hâle geldi. 2×2: BÖRÜ / hızlı işlem, Çift saat, Garaj, Defterdar. 4×2: Program, Lig merkezi, Sezonun enleri, Düzenli ödemeler, Fikstür.',
      '2×2 düzenler: BÖRÜ iki satırda dört kutu; çift saat Seul ve İstanbul alt alta; Garaj tek kartta km, yakıt ve bugünkü adım; Defterdar onay kartı.',
      '4×2 liste widget’larında başlık satırı gizlenir, yer satırlara kalır. Filtre düğmelerinin yazıları gerektiğinde ikinci satıra iner; dar Program widget’ında kategori düğmeleri iki sıraya bölünür.',
    ]],
    ['2.34', '2026-12-14', [
      'Program (takvim) widget’ı sadeleşti: her bilgi kendi satırında. Ana metin; altında 📅 tarih ve 🕒 saat; altında 📍 yer (maçta stadyum/salon); en altta program türü. Alt metinler küçük puntoda; her satır sığmazsa alt satıra iner. Ay ızgarası, altında en az üç kayıt sığıyorsa gösterilir.',
      'Açılış animasyonu yeniden yazıldı: amblem mühür gibi basılır, yazı altından yükselir. Yalnız iki katman ve ekran kartında çalışan hareketler kullanılır; uygulama yüklenirken takılmaz. Süre 2,3 sn.',
    ]],
    ['2.33', '2026-12-14', [
      'Program (takvim) widget’ı: her kaydın yeri 📍 ile ayrı satırda (randevularda yer, maçlarda stadyum/salon); saat 🕒 ile, bitiş saati varsa aralık olarak (14:00–15:00). Gizli kipte yer gösterilmez.',
      'Açılış animasyonu hafifledi: amblem parçaları artık her biri tam ekran boyutunda ayrı katman değil, kendi karesi kadar; gölge ve bulanıklık filtreleri animasyondan çıkarıldı. Görünüm aynı, süre 4,2 sn’den 3,6 sn’ye indi.',
    ]],
    ['2.32', '2026-12-14', [
      'Program (takvim) widget’ında maçlar iki takımla yazılır: ev sahibi önce (ör. Gaziantep FK - Beşiktaş, Beşiktaş Fuzul İstanbul - Armani Olimpia Milano). Altında tarih, saat ve organizasyon; bir alt satırda stadyum/salon. Uzun adlar 3 satıra kadar iner.',
    ]],
    ['2.31', '2026-12-14', [
      'Bütün widget’lar esnek: ana metinler ve alt metinler sığmadığında ikinci satıra iner (Program, Garaj ve sağlık, Defterdar, Maç günü, Fatura, Beşiktaş ve bütün liste widget’ları). Bölüm başlıkları, büyük sayılar ve düğmeler tek satırda kalır.',
      'Liste widget’larında (Fikstür, Puan durumu, Sezonun enleri, Lig merkezi, Düzenli ödemeler) satır sayısı widget’ın genişliğine ve yazıların uzunluğuna göre ayarlanır; sığmayanların sayısı başlıkta (+N).',
      'VAKANÜVİS: açılan randevuda “Düzenle” ile tarih, başlangıç/bitiş saati (±30 dk / ±1 sa kaydırma), başlık, yer, kategori, durum (Planlandı, Tamamlandı, Ertelendi, İptal) ve not değiştirilir. Yalnız değişen hücreler yazılır.',
    ]],
    ['2.30', '2026-12-14', [
      'BÖRÜ / hızlı işlem widget’ı esnek: widget’ı basılı tutup Ayarlar’dan 1–6 kutu seçilir, işaretleme sırası kutu sırasıdır. Seçenekler: Fotoğraf çek, Dosya seç, Yazı / elle, Onay bekleyen, Harcama / Randevu / Yakıt / Not ekle, Takvim, Düzenli ödemeler, Harcamalar, Garaj, Sağlık, Seul Radarı, Serencebey.',
      'Kutular iki satıra dağılır; kutu yazıları sığmazsa ikinci satıra iner. Alçak widget’ta ilk 4 kutu tek satırda.',
    ]],
    ['2.29', '2026-12-14', [
      'Düzenli ödemeler widget’ı: ödeme adı ve kanal/kart satırı gerektiğinde ikinci satıra iner, kesilmez. Widget yüksekliğine göre sığan kadar ödeme gösterilir; sığmayanların sayısı başlıkta (+N) yazar. Widget’ı büyütüp küçültünce düzen kendini yeniler.',
    ]],
    ['2.28', '2026-12-14', [
      'Düzenli ödemeler sadeleşti: üç ödeme türü sekmesi. Ev ve faturalar (kira, aidat, enerji, iletişim, sigortalar), Kart ödemeleri (kredi kartı borçları), Dijital hizmetler (kartlardan her ay kesilen abonelikler). Her sekmede ödeme sayısı ve aylık toplam.',
      'Her satırda solda ayın günü, altında ödeme kanalı / kartı; liste ayın gününe göre sıralı. Fatura geçmişi, ekstre tahmini ve öneriler “Ayrıntı”da; iptal edilenler ayrı katlanır.',
      'Düzenli ödemeler widget’ı aynı üç sınıfla: başlıktaki düğme sınıfı değiştirir, ‹ › ay; satırda gün, kanal/kart ve tutar.',
      'Ekstre aktarımı ve eski abonelik takvimi listenin altına, kapalı olarak taşındı.',
    ]],
    ['2.27', '2026-12-14', [
      'Menü sadeleşti: YURT ikiye ayrıldı. ACUN kariyer kayıtlarını (Öğrenim, Rütbeler, Görev ve atamalar, Yurt dışı ve özel görevler, Eğitimler, Koordinatörlükler, Toplantılar), YADİGÂR yaşam arşivini (Yaşam akışı, Seyir, Kasa, Devlet kapısı, Notlar) tutar.',
      'Aldığım ve Verdiğim eğitimler “Eğitimler”de, Görev yerleri “Görev ve atamalar”da sekme olarak birleşti. Kayıtlar ve adresler değişmedi.',
      'Seul Radarı OTAĞ’da, Vakanüvis’in yanında ayrı başlık.',
      'Çekmecede yalnız bulunduğun bölüm açık; diğerleri başlıktaki okla açılıp kapanır.',
    ]],
    ['2.26', '2026-12-14', [
      'Veri güvenliği: SEYİR’in Drive yedeği artık şifreli (AES-256-GCM, anahtar şifreli arşivde; arşiv bir kez açılınca hazırlanır). Eski şifresiz SEYİR yedekleri okunmaya devam eder.',
      'Drive yedeği yüklendikten sonra boyutu doğrulanır; dosyaya yalnız sayılar (kayıt, ziyaret, fotoğraf adedi) not edilir.',
      'Eski yedekler kalıcı silinmez, Drive çöp kutusuna taşınır; son 7 yedeğe ek olarak son 12 ayın her birinden bir yedek tutulur. Yeni yedekteki kayıt sayısı birden yarıdan fazla düşerse hiçbir yedek budanmaz.',
      'Yedek 3 gündür alınamadıysa ya da SEYİR şifresiz alındıysa OTAĞ göstergelerinde ve KASA › Yedekleme’de uyarı görünür.',
    ]],
    ['2.25', '2026-12-14', [
      'VAKANÜVİS › Seul Radarı: Seul, Gyeonggi ve Incheon’daki bebek fuarları, maçlar, teknoloji ve moda etkinlikleri. Kategori çipleri (varsayılan Bebek & Fuar), biten etkinlikler gizlenir; başlamak üzere olanlar “D-3 / Yarın / Sürüyor” rozetiyle, öncelikli olanlar altın rozetle görünür. “Takvime ekle” BÖRÜ randevu formunu doldurur.',
    ]],
    ['2.24', '2026-12-14', [
      'Kart ödemeleri: Ödemeler sayfasında Durum “Ara ödeme” olan satırlar (limit açmak için erken ödeme gibi) ekstre tutarı, yaklaşan ödeme ve takvim kaydı sayılmaz; tahmini ekstre dönem harcamalarından hesaplanır.',
    ]],
    ['2.23', '2026-12-14', [
      'Telefon faturasından başka karta taşınan abonelikler: fatura içi kalemin son ayı (`son`) girilebilir; sıradaki fatura tahmini ve Fatura widget’ı o aydan sonra bu kalemleri saymaz.',
      'Düzenli ödeme listesi yeni kart ve çekim günlerine göre güncellendi (içe aktarma dosyasıyla).',
    ]],
    ['2.22', '2026-12-14', [
      'Kart borcu ödemeleri: her kartın kesim ve son ödeme gününe göre sıradaki ekstrenin dönemi ve “Tahmini ekstre” (dönemdeki onaylı kart harcamaları + süren taksitler; Ödemeler sayfasında kesinleşmişse o tutar). Kapanmış dönemden sonra işleyen dönemin harcaması da görünür. Kart ödemeleri takvimdeki yaklaşan ödeme radarına girer.',
      'Düzenli ödemelerde “Öneri” satırı (hangi ödeme hangi kartta daha avantajlı) ve taksitlerde ödenen/kalan ay. İçe aktarma dosyası eski kayıtları kaldırabilir (ör. çift Hyundai Card).',
      'Serencebey sıradaki maçlar: organizasyon logosu başlıkta ve kart zemininde, tarih ve saat tek rozette.',
      'DEFTERDAR › Bu ay: aylık denge yeniden tasarlandı (birikim ve tasarruf halkası, harcanan/biriken çubuğu, ₩ ana tutarlı kutular).',
      'Harcama kategorilerinde gerçekçi 3B simgeler; ilk sıradaki kategori rengi koyu temada görünür. Açık temada çekmece renkleri düzeltildi. Rütbelerde ilk rütbe “İlk atama” olarak gösterilir.',
    ]],
    ['2.21', '2026-12-13', [
      'Düzenli ödemelere “ekstredeki işyeri adı” alanı: listede o işyerinden kayıtlı ekstredeki son çekim görünür; BÖRÜ fişte aynı işyerini görünce düzenli ödemeyle eşleştirir ve abonelik kategorisini önerir (ör. MICROSOFT*STORE → Microsoft 365).',
    ]],
    ['2.20', '2026-12-13', [
      'Düzenli ödemeler widget’ında filtre: tür (Tümü / Abonelikler / Ev ve faturalar / Sigorta / Kart borcu), hesap ya da kart (Woori, Samsung Card, SKT faturası…), ‹ ay › ve ortadaki etikete dokununca yalnız yaklaşan ödemeler. Seçimler widget başına saklanır; faturanın içinden ödenen abonelikler toplama iki kez girmez.',
      'Telefon faturası: taahhüt (ilk faturadan itibaren süre) aylık tutar olmadan da girilebilir; widget “10/24 ay · 14 ay kaldı · bitiş Oca 2028” gösterir. Widget’ta dönem (tüm aylar / son 3·6·12 ay) ve abonelik dahil/hariç filtresi.',
    ]],
    ['2.19', '2026-12-13', [
      'DEFTERDAR › Düzenli ödemeler: “Düzenli ödeme listesi” — abonelikler, kira, faturalar, sigorta ve kart borçları; hangi hesap/kartla, ayın hangi günü, bir sonraki ödeme ve aylık sabit gider toplamı. Liste şifreli arşivde durur, günlük yedeğe girer; .json dosyasıyla aktarılır, elle eklenir ve düzenlenir.',
      'Yaklaşan düzenli ödemeler takvim gündeminde görünür.',
      'Yeni widget “TAMGA · Düzenli ödemeler”: telefondaki uygulamaların kendi simgeleriyle (yoksa TAMGA’nın 3B simgeleri), tür filtresi ve ‹ ay ›; 3 gün içindeki ödemeler vurgulu.',
      'Yeni widget “TAMGA · Telefon faturası” (4×2, obsidyen ve altın): son fatura ve ortalamadan fark, aylık mini grafik, sonraki faturanın dağılımı (tarife ve diğer · cihaz taksiti · abonelikler), taksitin bitişine kalan ay. Fatura geçmişi, tarife ve taksit listede kaydın “Düzenle” formundan güncellenir; faturanın içinden ödenen abonelikler toplama iki kez girmez.',
    ]],
    ['2.18', '2026-12-13', [
      'Yeni widget “TAMGA · Lig merkezi”: Süper Lig, Avrupa Ligi, EuroLeague ve BSL’deki bütün takımlar ve oyuncular. Üstte dal · turnuva · ‹ kategori ›; futbolda 24 oyuncu kategorisi (gol, asist, reyting, xG, kilit pas, kurtarış, koşu…) ve 8 takım tablosu, basketbolda maç başı oyuncu ortalamaları ve takım tabloları (puan durumu, sayı farkı, üçlük…).',
      'Satırlarda takım logosu; Beşiktaş vurgulu, ilk 8’de değilse gerçek sırasıyla listenin sonunda gösterilir. Logo eşleştirmesi Türkçe kulüp adlarını da tanır (Marsilya, Olympiakos, Salzburg…).',
    ]],
    ['2.17', '2026-12-13', [
      'Sezonun enleri widget’ı: dal düğmesinin yanında turnuva düğmesi (Tümü / Süper Lig / Avrupa Ligi · Tümü / EuroLeague / BSL). Liderler maç maç veriden uygulamada hesaplanır.',
      'Ortalamalar: basketbolda sayı, ribaund, asist, PIR, top çalma, blok ve süre maç başı; üçlük ve futbolda pas isabeti yüzde. Futbolda maç puanı, şut, top kazanma, koşu ve kurtarış maç başı; gol, asist, xG toplam (yanında 90 dakikadaki oranı). Ortalamada takım maçlarının en az %30’unda oynamış olmak gerekir.',
    ]],
    ['2.16', '2026-12-13', [
      'Program widget’ı: uzun randevu başlıkları kesilmez, ikinci satıra geçer; proaktif kartın başlığı da iki satıra sığar. Widget genişliğine göre kaç kaydın sığacağı yeniden hesaplanır.',
    ]],
    ['2.15', '2026-12-13', [
      'Sezonun enleri: oyuncu fotoğrafları görünür. Widget’ın üstünden dal (Futbol/Basketbol) ve ‹ kategori › seçilir; her kategori için ayrı widget gerekmez. Fikstür (dal + Tüm/Lig/Avrupa) ve Puan durumu (dal + tablo) da aynı çubuğu kullanır.',
      'Fikstür ve puan durumunda eksik takım logoları düzeldi: göreli resim yolları artık doğru adresten indiriliyor, indirilene kadar uygulamanın içindeki kopya gösteriliyor.',
      'Garaj ve sağlık: sağ üstte ⟳ yenile düğmesi; adım ve uyku Health Connect’ten, km yolculuk kaydından hemen okunur, son yenileme saati düğmede yazar.',
    ]],
    ['2.14', '2026-12-13', [
      'Widget’lar: “TAMGA · Program” 7 takvim kategorisini 3B simgelerle gösterir; widget’taki simgelere dokunarak kategori açılıp kapanır, seçim her widget için ayrı saklanır. Ana ekrana koyarken Tümü / Görev / Aile ve sağlık / Spor seçilir; basılı tutup “Yeniden yapılandır” ile değişir.',
      'Proaktif kart: Program widget’ının tepesinde sıradaki iş, yola çıkış saati ve kalan süre, bugünkü maç, yarının ilk işi ya da bekleyen onaylar.',
      'Telefon bildirimi: yola çıkış (30 dk önce), elçiliğe ziyaretçi (15 dk önce) ve maç (1 saat önce). Ayar ekranından kapatılabilir.',
      'Maç günü: organizasyon logoları; başlığa dokununca İkisi / Futbol / Basketbol, tek dalda bir sonraki maç da görünür. Defterdar: onay kuyruğu tür dağılımı ve vergi iadesi son günü uyarısı.',
    ]],
    ['2.13', '2026-12-13', [
      'YURT › Devlet kapısı: Türkiye (e-Devlet, GİB, MHRS, e-Nabız, Mevzuat, UYAP…) ve Kore (정부24, 홈택스, HiKorea, 건강보험, 112/119…) resmî site ve uygulamaları tek yerde; ülke seçimi, arama, grup grup kartlar.',
      'Kore listesi Pickle’dan alındı; her kurumda İngilizce desteği, giriş yöntemi ve diplomat notu gösterilir. Şifreler TAMGA’da tutulmaz, telefonun şifre yöneticisi parmak iziyle doldurur.',
    ]],
    ['2.12', '2026-12-13', [
      'BÖRÜ harcama tablolarında “İşletme” sütunu işyeri olarak okunur; saat ve tablodaki kategori de (“Restoran” → Restoran / kafe gibi) onay kuyruğuna taşınır.',
    ]],
    ['2.11', '2026-12-13', [
      'BÖRÜ kart dökümü (Excel/CSV) okuması düzeltildi: başlık satırı uzun özetin altında olsa da bulunur, işyeri adı her satıra yazılır.',
      'Tablodan gelen harcamalar Harcamalar’da ya da onay kuyruğunda zaten varsa (aynı kart, aynı tutar, ±1 gün; fişle bölünmüş kayıtların toplamı dahil) tekrar eklenmez.',
    ]],
    ['2.10', '2026-12-13', [
      'Görev ve atamalarda görev süresince taşıdığın bütün rütbeler (ör. Komiser Yardımcısı → Komiser → Başkomiser) apoletleriyle birlikte; aynısı Görev yerleri ve Yaşam akışında.',
      'Görev yerleri kartları eşit yükseklikte ve yeni tasarımda: konum, kurum, unvan, rütbeler, dönem ve süre.',
      'YURT’a “Katıldığım toplantılar” eklendi. Yurt dışı ve özel görevler sayfasında SEYİR’deki yurt dışı seyahatlerini mesleki amaçla işaretleyebilirsin; bilgiler görevlere, eğitimlere, toplantılara, kariyer çizelgesine ve yaşam akışına aktarılır (SEYİR değişmez).',
      'Öğrenim kartlarında okul logoları; logosu olmayan okula kendi logonu atayabilirsin.',
      'Soldaki menüde YURT alt başlıklarının her birine yeni 3B simge.',
      'Randevu simgeleri uygulama kartlarındaki gibi gerçekçi 3B çizimlerle yenilendi.',
      'OTAĞ’da “Sık kullanılanlar”: en çok açtığın bölümler ve iki hızlı BÖRÜ işlemi.',
      'GARAJ › Sürüşler: listeden bir sürüşe dokununca haritada yalnız onun izi, başlangıç ve varış noktası.',
      'Serencebey’de sıradaki maçta ve fikstürde organizasyon logosu.',
      'Gebelik randevuları (ileri tarihliler dahil) ana takvime aktarılıyor; Testler ve taramalar’da “PDF sonucu ekle”: BÖRÜ raporu okuyup risk sonuçlarını çıkarıyor.',
    ]],
    ['2.9', '2026-12-12', [
      'Takvimdeki ve OTAĞ’daki maçlarda organizasyonun logosu: Trendyol Süper Lig, UEFA Avrupa Ligi, Basketbol Süper Ligi (TBF) ve EuroLeague; fikstürde yanında rakibin arması.',
      'Takvim simgeleri daha büyük ve gölgeli 3B çizimlerle yenilendi.',
      'VAKANÜVİS › Kategoriler › Simgeleri değiştir: her takvim kategorisine ve her organizasyona kendi 3B / şeffaf PNG simgeni atayabilirsin (şifreli arşivde saklanır).',
    ]],
    ['2.8', '2026-12-12', [
      'Randevular büyükelçi programı mantığıyla yedi kategoride: Büyükelçi · dış program, Büyükelçiyle birlikte, Elçiliğe ziyaretçi, Ataşelik görevi, Şahsi plan, Doktor randevusu, Gebelik · doktor. Eski randevular yeni kategorilere dağıtıldı, eski liste kaldırıldı.',
      'Kâğıt programdan (fotoğraf) gelen randevular büyükelçinin programı sayılır; elçilikte olanlar “Elçiliğe ziyaretçi”. “Ben de katılıyorum” düğmesi tek dokunuşla “Büyükelçiyle birlikte”ye alır.',
      'Randevular takvimde, OTAĞ’da ve süzgeçlerde 3B simgeleriyle; elçilik randevularında şeffaf Büyükelçilik amblemi.',
      'Maçlarda logo: rakip sayfasından her takıma kendi (3B, şeffaf PNG) logonu atayabilirsin; maç sayfalarında ve OTAĞ’da o görünür. Fotoğrafı olmayan oyuncuya fotoğraf eklenebilir.',
      'Oyuncu fotoğrafı eşleştirmesi: kaynakta forma numarası boş olan oyuncular (Doğan Alemdar gibi) baş harf ve soyadıyla eşleşir.',
    ]],
    ['2.7', '2026-12-12', [
      'Alt menü kalktı: sol üstteki TAMGA amblemine basınca (ya da ekranın sol kenarından kaydırınca) soldan menü açılır; her bölümün alt başlıkları içeriden girintili sıralanır.',
      'KÜNYE adı kalktı; Öğrenim, Rütbeler, Görev ve atamalar, Görev yerleri, Yurt dışı ve özel görevler, Aldığım ve Verdiğim eğitimler doğrudan YURT altında.',
      'Rütbelerde apolet görselleri ve rütbe basamakları; Görev ve atamalarda o tarihteki rütbe, görev yeri ve unvan birlikte.',
      'Görev yerleri tek kart (dönem, süre, unvanlar); yurt dışı görevler, eğitim verilen ve toplantıya gidilen yerler tek listede.',
      'Aldığım eğitimlerde kimden / kapsam / nerede, verdiğim eğitimlerde kime / nerede / kapsam; aynı ayrıntılar Yaşam akışında.',
      'DEFTERDAR’ın alt başlığı Hazine oldu.',
    ]],
    ['2.6', '2026-12-12', [
      'OTAĞ’ın üst barında takvim simgesi: dokununca VAKANÜVİS aylık takvimle açılır.',
      'VAKANÜVİS’te aylık takvim ızgarası (kategori renginde noktalar), kategoriye göre süzme ve renkli randevu çizgisi; yeni kategoriler (Gebelik / bebek, Aile, Resmî işlem, Araç, Eğitim / kurs, Spor / maç, Özel gün) ve “Kategoriler” bölümünden elle kategori ekleme.',
      'Hava şeridi görsel: güneş, ay ve yıldızlar, bulut, yağmur, kar, şimşek ve sis canlandırılır; arka plan havaya göre değişir.',
      'BÖRÜ’de gebelik kontrolü artık VAKANÜVİS takvimine de yazılır; daha önce yalnız OCAK’a kaydedilenler takvimle kendiliğinden eşitlenir. Randevu kategorisi metinden (gebelik, sağlık, elçilik) seçilir.',
      'OTAĞ’ın en altında dört bölümün bütün alt başlıkları (Garaj, Ulak, Seyir, Kasa …).',
    ]],
    ['2.5', '2026-12-12', [
      'Yeni OTAĞ: ince üst bar, her zaman görünen Seul hava şeridi (sıcaklık, hissedilen, en düşük/en yüksek, yağış, PM2.5 ve maske uyarısı; dokununca 6 saatlik tahmin), tür dağılımlı onay kartı, kalan süre ve yola çıkış saatiyle sıradaki iş, en fazla 5 satırlık bugün akışı, yalnız dikkat isteyen göstergeler ve tek satır AHVAL.',
      'Bağlam kartları: maç günü SERENCEBEY, kontrol günü OCAK, seyahat günü SEYİR öne çıkar; sabah “Günü planla”, akşam “Günü kapat, yarına bak”.',
      'Alt menü dört eşit bölüm: OTAĞ, DEFTERDAR, OCAK, YURT. SERENCEBEY OTAĞ sekmelerinde.',
      'BÖRÜ sürüklenebilir baloncuk oldu: kenara yaslanır, yeri saklanır, onay sayısı rozette; uzun basınca hızlı yazı, klavye ve BÖRÜ ekranında gizlenir.',
    ]],
    ['2.4', '2026-12-12', [
      'Yeni kayıt eklemenin tek kapısı BÖRÜ: DEFTERDAR’daki harcama, VAKANÜVİS’teki randevu, GARAJ’daki yakıt, Notlar, tahlil, gebelik kontrolü ve KÜNYE eğitim düğmeleri BÖRÜ’yü türü seçili açar. Mevcut kayıtları düzenleme ve silme modüllerde kalır.',
      'Tek kutuluk hızlı giriş: “Paul Bassett 15.900 Hyundai” harcama, “Pazartesi 10:30 산부인과 kontrol” randevu olarak anlaşılır; tarih, saat, tutar ve kart kendiliğinden doldurulur.',
      'BÖRÜ’de Elle ekle: Harcama, Randevu, Yakıt, Tahlil, Gebelik kontrolü ve Not için boş form.',
      'Hızlı eylem widget’ı BÖRÜ widget’ı oldu: Fotoğraf çek, Dosya seç, Yazı / elle ve bekleyen onay sayısı.',
    ]],
    ['2.3', '2026-12-12', [
      'KÜNYE’de tekrar eden rütbe, görev ve eğitim kayıtları tek kayıtta gösteriliyor; istersen arşivde de tek kayda indirilebiliyor (ekli belgeler korunur).',
      'Yurt dışı görev ve eğitimler, aynı tarih ve yerdeki SEYİR ziyaretiyle Yaşam akışında tek satırda; satır SEYİR ziyaretini açıyor.',
      'Alt menüde beş bölüm eşit aralıklı; BÖRÜ ortada, menünün hemen üstünde.',
    ]],
    ['2.2', '2026-12-12', [
      'BÖRÜ tek kapı: paylaş menüsündeki “TAMGA’ya ekle” ile gelen fotoğraf, PDF, Excel, CSV ve yazı doğrudan BÖRÜ’ye gider; istersen dosya eskisi gibi olduğu gibi de eklenebilir.',
      'OTAĞ’da tek “Onay bekleyenler” kartı: DEFTERDAR onay kuyruğu, randevu taslakları ve ULAK okunmamışları bir arada.',
      'Onay kuyruğunda kartı ve kategorisi belli, 150.000 ₩ altındaki sağlık dışı harcamalar tek dokunuşla toplu onaylanır.',
      'BÖRÜ fişte satıcının önceki harcamasından kategori ve kartı öğrenip önerir.',
      'Onay anında tamga mührü ve kısa titreşim.',
    ]],
    ['2.1', '2026-12-12', [
      'Sade yapı: alt menüde OTAĞ, DEFTERDAR, OCAK, YURT ve SERENCEBEY; ortada her ekranda BÖRÜ. Kurultay, Divan ve Ara katmanları kaldırıldı.',
      'BÖRÜ işleme motoru: fotoğraf çek, dosya seç (fotoğraf, PDF, Excel, CSV) ya da yazı yapıştır; BÖRÜ türünü tanır, alanları belgeyle karşılaştırarak çıkarır, onaylayınca ilgili modüle işler.',
      'Fiş onay kuyruğuna ve uygunsa vergi iadesine, yakıt GARAJ’a, tahlil SAĞLIK’a, gebelik muayenesi OCAK’a, randevu takvime, sertifika KÜNYE’ye yazılır; kart ekstresi Excel’i toplu işlenir.',
      'KÜNYE’de verdiğim eğitimler ve koordinatörlük sekmeleri; Yaşam akışı tüm tarihli kayıtları gösterir. Şifreli arşiv ve SEYİR her gün Drive’a yedeklenir.',
    ]],
    ['4.36', '2026-12-11', [
      'Aylık program widget’ında önceki ve sonraki aya geçiş eklendi.',
      'Kişisel, Büyükelçilik ve Spor filtreleri her widget için ayrı kaydediliyor.',
    ]],
    ['4.35', '2026-12-11', [
      'Bugün widget’ı futbol, basketbol ve randevuları içeren aylık programa dönüştü.',
      'Randevulara Kişisel ve Büyükelçilik kategorileri ve kategori simgeleri eklendi.',
      'Widget verileri birbirini beklemeden güncelleniyor, boyut ve dokunma akışları Android üzerinde denetleniyor.',
    ]],
    ['4.34', '2026-12-11', [
      'Bugün, Garaj ve sağlık ile Hızlı eylem widget’ları yenilendi.',
      'Defterdar, Maç günü ve Seul–İstanbul saatleri widget’ları eklendi.',
      'Widget kısayolları fiş okutma, randevu, görev ve onay kuyruğuna bağlandı.',
    ]],
    ['4.33', '2026-12-11', ['OTAĞ favorileri yukarı ve aşağı taşınarak sıralanabiliyor. Kurultay kısayolları kendi sırasını koruyor.']],
    ['4.32', '2026-12-11', ['Kurultay’daki beş sık kullanılan kısayol seçilip sıralanabiliyor. OTAĞ favorileri kendi düzenini koruyor.']],
    ['4.31', '2026-12-11', [
      'Kurultay’da kayıt ekleme ve favori işlemler öne çıkarıldı.',
      'Modüllerde günlük sekmeler sadeleşti. Arşiv ve diğer işlemler doğrudan açılabiliyor.',
      'Kurultay araması alt başlıkları da buluyor.',
    ]],
    ['4.30', '2026-12-11', [
      'DEFTERDAR’da otomatik ödemeler ve abonelikler Düzenli ödemeler ekranında toplandı.',
      'VAKANÜVİS’te hatırlatmalar tek ekrandan yönetiliyor.',
      'OTAĞ haftalık takvimindeki günler doğrudan o tarihin programını açıyor.',
      'Ayarlar’a sürüm geçmişi eklendi.',
    ]],
    ['4.29', '2026-12-11', [
      'Ekle ekranında fiş, randevu, görev ve harcama girişleri öne çıkarıldı.',
      'OTAĞ’dan bekleyen fiş ve randevu taslakları açılabiliyor. Sıradaki randevu ve gün programı eklendi.',
    ]],
    ['4.28', '2026-12-10', [
      'BÖRÜ fiş fotoğrafını DEFTERDAR onay kuyruğuna, randevu belgesini VAKANÜVİS’e taslak olarak aktarabiliyor.',
    ]],
    ['4.27', '2026-12-10', [
      'Abonelik ödemeleri ve erişim bitişleri OTAĞ ile VAKANÜVİS’te görünmeye başladı.',
    ]],
  ];
  const VERSION = 'TAMGA ' + RELEASES[0][0];
  const releaseTitle = version => (+version.split('.')[0] >= 4 ? 'Codex v' : 'TAMGA ') + version;
  const KEY = 'tamga:merkez:v1';
  const MAX_PINS = 10;
  const DEFAULT_PINS = ['ajanda/takvim', 'finans/onay', 'arac/giderler', 'f-transfer', 'seyahat/ziyaretler'];
  const modules = [
    ['VAKANÜVİS', 'ajanda', 'ajanda', '#8ba2f1', 'Takvim ve görevler'],
    ['DEFTERDAR', 'finans', 'finans', '#e3bc78', 'Bütçe ve harcamalar'],
    ['GARAJ', 'arac', 'arac', '#d6a583', 'Araç, yakıt ve sürüş'],
    ['SAĞLIK', 'saglik', 'saglik', '#eda1a7', 'İlaç, aktivite ve tahlil'],
    ['SEYİR', 'seyahat', 'seyahat', '#8ac7e8', 'Seyahat arşivi'],
    ['AHVAL', 'gundem', 'gundem', '#e99669', 'Gündem, kur ve kaynaklar'],
    ['SERENCEBEY', 'spor', 'spor', '#8ea8ba', 'Futbol ve basketbol'],
    ['AİLE', 'ocak', 'ocak', '#dcb3d7', 'Aile ve yaşam'],
    ['KASA', 'kasa', 'kasa', '#83c7b5', 'Belgeler ve süreler'],
    ['NOTLAR', 'notlar', 'notlar', '#b5c878', 'Notlar ve rehber'],
    ['ACUN', 'kunye', 'kunye', '#9db4c8', 'Kariyer ve zaman çizelgesi'],
    ['BÖRÜ AI', 'bilge', 'bilge', '#c8b1eb', 'Asistan ve mesleki araçlar'],
    ['ULAK', 'ulak', 'ulak', '#c9869f', 'Mesajlar ve aramalar'],
  ];
  const homeModule = ['OTAĞ', 'otag', 'otag', '#a7afff', 'Ana ekran'];
  const moduleGroups = [
    ['Günlük yaşam', ['ajanda', 'ocak', 'saglik', 'arac', 'ulak']],
    ['Arşiv ve işler', ['seyahat', 'kasa', 'notlar', 'kunye']],
    ['Takip ve analiz', ['finans', 'gundem', 'spor', 'bilge']],
  ];
  const cardDescriptions = {
    ajanda: 'Takvim ve işler', finans: 'Bütçe ve gider', arac: 'Araç ve yakıt', saglik: 'İlaç ve tahlil',
    seyahat: 'Seyahat atlası', gundem: 'Haber ve kurlar', spor: 'Futbol ve basketbol',
    ocak: 'Aile ve yaşam', kasa: 'Belgeler ve süreler', notlar: 'Notlar ve rehber',
    kunye: 'Kariyer çizelgesi', bilge: 'Yapay zekâ asistanı',
  };
  const illustratedCards = new Set(['ajanda', 'finans', 'arac', 'saglik', 'seyahat', 'gundem', 'spor', 'ocak', 'kasa', 'notlar', 'bilge', 'kunye']);
  function menuCardArt(mod) {
    const route = mod[1];
    if (!illustratedCards.has(route)) return icon(mod);
    return `<span class="kabuk-kart-gorsel" aria-hidden="true">
      <img src="img/kurultay/${route}-acik.webp" alt="" loading="lazy" width="512" height="512">
      <img src="img/kurultay/${route}-koyu.webp" alt="" loading="lazy" width="512" height="512">
    </span>`;
  }
  const views = { akis: 'Yaşam akışı', ara: 'Ara', ekle: 'BÖRÜ', ayarlar: 'Ayarlar', moduller: 'Favoriler', baglantilar: 'Bağlantılar', paylasim: 'Paylaşım' };
  const aliases = { gorevler: 'ajanda', belgeler: 'kasa', kore: 'notlar', sporhaber: 'spor', sporxtakibi: 'spor' };
  const moduleByRoute = new Map([homeModule, ...modules].map(mod => [mod[1], mod]));
  const artKeys = new Set([
    'ajanda', 'finans', 'arac', 'saglik', 'seyahat', 'gundem', 'spor', 'ocak', 'kasa',
    'notlar', 'kunye', 'bilge', 'futbol', 'basket', 'sporhaber', 'x', 'fis', 'ulak',
  ]);
  const sports = [
    ['f-fikstur', 'Futbol fikstürü'], ['b-fikstur', 'Basketbol fikstürü'],
    ['f-kadro', 'Futbol kadrosu'], ['b-kadro', 'Basketbol kadrosu'],
    ['f-puan', 'Futbol puan durumu'], ['b-puan', 'Basketbol puan durumu'],
    ['f-maclar', 'Futbol maçları'], ['b-maclar', 'Basketbol maçları'], ['f-transfer', 'Futbol transfer radarı'],
    ['b-transfer', 'Basketbol transfer radarı'], ['sporhaber', 'Haberler'], ['sporxtakibi', 'X Takibi'],
  ];
  const directLinks = [
    ['Google Takvim', 'Takvim', 'https://calendar.google.com/calendar/'],
    ['Google Drive', 'Dosyalar', 'https://drive.google.com/drive/my-drive'],
    ['Naver Map', 'Harita', 'https://map.naver.com/'],
    ['Kakao Map', 'Harita', 'https://map.kakao.com/'],
    ['Google Haritalar', 'Harita', 'https://www.google.com/maps/'],
    ['X', 'Sosyal medya', 'https://x.com/'],
  ];
  const externalPins = new Map(directLinks.map(([title, group, href]) => ['link:' + href, { title, group, href }]));
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const normalize = value => String(value ?? '').toLocaleLowerCase('tr').normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/ı/g, 'i');
  const nav = target => root.bjkNavigate?.(target);
  let sharedText = '';
  let focusNews = false;

  function safeUrl(value) {
    if (typeof value !== 'string' || value.length > 2048) return '';
    try {
      const url = new URL(value);
      return url.protocol === 'https:' && url.hostname && !url.username && !url.password ? url.href : '';
    } catch { return ''; }
  }

  function favoriteDestination(route) {
    const item = destinations().get(route);
    return item && item.route !== item.mod[1] ? item : null;
  }

  function preferences() {
    let saved;
    try { saved = JSON.parse(root.localStorage.getItem(KEY)); } catch { }
    const pins = (Array.isArray(saved?.pins) ? saved.pins : DEFAULT_PINS).flatMap(route => {
      if (typeof route !== 'string') return [];
      if (favoriteDestination(route)) return [route];
      return moduleByRoute.has(route) ? sections(route).slice(0, 1).map(([first]) => first) : [];
    });
    return {
      pins: [...new Set(pins)].slice(0, MAX_PINS),
      privatePreview: saved?.privatePreview === true,
      ...(Array.isArray(saved?.kurultayFallback) ? { kurultayFallback: saved.kurultayFallback } : {}),
    };
  }

  function store(prefs) {
    try { root.localStorage.setItem(KEY, JSON.stringify(prefs)); return true; } catch { return false; }
  }

  function sections(route) {
    if (route === 'spor') return sports;
    const content = root.TAMGA.content;
    const found = content?.moduleSections?.(route) || content?.sectionLinks(route) || [];
    if (route === 'finans') return [['finans/onay', 'Onay kuyruğu'], ...found.filter(([target]) => target !== 'finans/onay')];
    return found;
  }

  function destinations() {
    const result = new Map();
    for (const mod of modules) {
      const [title, id] = mod;
      result.set(id, { route: id, title, mod });
      for (const [route, label] of sections(id)) result.set(route, { route, title: label, mod });
    }
    return result;
  }

  function filtered(query) {
    const terms = normalize(query).trim().split(/\s+/).filter(Boolean);
    return [...destinations().values()].filter(({ route, title, mod }) => {
      const words = normalize(`${title} ${mod[0]} ${route === mod[1] ? mod[4] : ''}`);
      return terms.every(term => words.includes(term));
    });
  }

  function togglePin(route) {
    if (!favoriteDestination(route)) return false;
    const prefs = preferences();
    if (!prefs.pins.includes(route) && prefs.pins.length >= MAX_PINS) return false;
    prefs.pins = prefs.pins.includes(route) ? prefs.pins.filter(pin => pin !== route) : [route, ...prefs.pins];
    return store(prefs);
  }

  function saveFavoriteOrder(routes) {
    const prefs = preferences();
    if (routes.length !== prefs.pins.length || new Set(routes).size !== prefs.pins.length || !routes.every(route => prefs.pins.includes(route))) {
      return false;
    }
    const kurultayFallback = prefs.kurultayFallback ?? menuShortcutRoutes();
    return store({ ...prefs, pins: routes, kurultayFallback });
  }

  function art(key, loading = 'lazy') {
    if (key === 'otag') return `<span class="merkez-art merkez-art--tek" aria-hidden="true" data-art="otag">
      <img src="img/otag-v30/otag-diorama.webp" alt="" width="1152" height="768" loading="${loading}" decoding="async" draggable="false"></span>`;
    if (!artKeys.has(key)) return '';
    return `<span class="merkez-art" aria-hidden="true" data-art="${key}">
      <img src="img/simge/${key}.webp" alt="" width="512" height="512" loading="${loading}" decoding="async" draggable="false"></span>`;
  }

  function routeArt(route) {
    const view = route.split(/[/?]/, 1)[0];
    if (view.startsWith('f-')) return art('futbol');
    if (view.startsWith('b-')) return art('basket');
    if (view === 'sporhaber') return art('sporhaber');
    if (view === 'sporxtakibi') return art('x');
    return art(moduleByRoute.get(aliases[view] || view)?.[2]);
  }

  function icon(mod) {
    return `<span class="merkez-ico">${art(mod[2])}</span>`;
  }

  function pinButton(route, title, pinned) {
    return `<button type="button" class="merkez-yildiz" data-merkez-pin="${esc(route)}" aria-label="${esc(title)} favorisi" aria-pressed="${pinned}">${pinned ? '★' : '☆'}</button>`;
  }

  function favoriteRows(limit = Infinity) {
    const pins = preferences().pins.map(favoriteDestination).filter(Boolean);
    if (!pins.length) return '<p class="merkez-bos">Bir alt başlığı favorilere eklemek için yıldızı seç.</p>';
    return pins.slice(0, limit).map(({ route, title, mod }) => `<button type="button" class="merkez-satir" data-go="${route}"><span class="merkez-ico">${routeArt(route)}</span><span><strong>${esc(title)}</strong>${route === mod[1] ? '' : `<small>${mod[0]}</small>`}</span><span class="merkez-ok" aria-hidden="true">›</span></button>`).join('');
  }

  function favoriteOrderEditor() {
    return `<form class="otag30-favori-editor card" data-favorite-order-form>
      <ol>${preferences().pins.map((route, index, pins) => {
        const { title, mod } = favoriteDestination(route);
        return `<li class="otag30-favori-satir" data-favorite-route="${esc(route)}" tabindex="-1">
          <span><strong>${esc(title)}</strong><small>${esc(mod[0])}</small></span>
          <button type="button" class="chip" data-favorite-move="-1" aria-label="${esc(title)} yukarı taşı"${index === 0 ? ' disabled' : ''}>↑</button>
          <button type="button" class="chip" data-favorite-move="1" aria-label="${esc(title)} aşağı taşı"${index === pins.length - 1 ? ' disabled' : ''}>↓</button>
        </li>`;
      }).join('')}</ol>
      <div class="inline"><button type="submit" class="btn">Sırayı kaydet</button>
      <button type="button" class="btn ghost" data-favorite-order-cancel>Vazgeç</button></div>
      <p class="small mute" role="status"></p>
    </form>`;
  }

  function finishFavoriteOrder(container, saved = false) {
    container.querySelector('[data-favorite-list]').innerHTML = favoriteRows();
    const trigger = container.querySelector('[data-favorite-order]');
    trigger.setAttribute('aria-expanded', 'false');
    trigger.focus();
    container.querySelector('[data-favorite-order-status]').textContent = saved ? 'Favori sırası kaydedildi.' : '';
  }

  function directoryRows(query = '') {
    const rows = filtered(query);
    const pins = preferences().pins;
    return modules.map(mod => {
      const [title, id, , , description] = mod;
      const matches = rows.filter(row => row.mod === mod);
      if (!matches.length) return '';
      const list = matches.filter(row => row.route !== id);
      return `<section class="merkez-modul">
        <div class="merkez-modul-ust"><button type="button" class="merkez-satir" data-go="${id}">${icon(mod)}<span><strong>${title}</strong><small>${description}</small></span></button>
        </div>
        ${list.length ? `<details ${query ? 'open' : ''}><summary>Alt bölümler</summary><div>${list.map(item => `<div class="merkez-alt">
          <button type="button" data-go="${item.route}">${esc(item.title)}</button>${pinButton(item.route, item.title, pins.includes(item.route))}</div>`).join('')}</div></details>` : ''}
      </section>`;
    }).join('') || '<p class="merkez-bos">Bu aramayla eşleşen bölüm yok.</p>';
  }

  function directory() {
    return `<h1>Modüller</h1><div class="merkez-dizin-giris"><div class="field"><label for="merkez-ara">Modül veya alt bölüm ara</label>
      <input id="merkez-ara" type="search" placeholder="Harcama, ilaç, seyahat…" autocomplete="off"></div>
      <details class="merkez-sakli"><summary>Sabitlenen ekranlar</summary><div data-merkez-sabit>${favoriteRows()}</div></details></div>
      <p class="merkez-dizin-notu">OTAĞ’a en fazla 10 alt başlık ekleyebilirsin.</p><p data-merkez-status class="merkez-status" role="status"></p>
      <div class="merkez-dizin" data-merkez-list>${directoryRows()}</div>`;
  }

  function links() {
    return `<h1>Bağlantılar</h1><p data-merkez-status class="merkez-status" role="status"></p><div class="merkez-dis-grid">
      ${[...externalPins.values()].map(({ title, group, href }) => `<div class="merkez-dis"><a class="merkez-satir" href="${esc(href)}" target="_blank" rel="noopener noreferrer">
        <span><strong>${esc(title)}</strong><small>${esc(group)} · ${esc(new URL(href).hostname.replace(/^www\./, ''))}</small></span><span class="merkez-ok" aria-hidden="true">↗</span></a></div>`).join('')}
      </div><section class="merkez-panel merkez-uygulama"><h2>TAMGA’dan aç</h2>
      <button type="button" class="merkez-satir" data-go="arac/yol"><span><strong>Kayıtlı adresler</strong><small>GARAJ · Naver, Kakao veya Google ile aç</small></span><span class="merkez-ok" aria-hidden="true">›</span></button>
      <button type="button" class="merkez-satir" data-go="saglik/aktivite"><span><strong>Health Connect</strong><small>SAĞLIK · Bağlantı ve izinler</small></span><span class="merkez-ok" aria-hidden="true">›</span></button></section>`;
  }

  function releaseNotes() {
    const format = new Intl.DateTimeFormat('tr-TR', { dateStyle: 'long', timeZone: 'UTC' });
    return '<h1>Güncellemeler</h1>' + RELEASES.map(([version, day, changes], index) =>
      `<section class="card"><h2>${releaseTitle(version)}${index === 0 ? ' · Yüklü sürüm' : ''}</h2>
      <time datetime="${day}">${format.format(new Date(day + 'T12:00:00Z'))}</time>
      <ul>${changes.map(change => '<li>' + esc(change) + '</li>').join('')}</ul></section>`).join('') +
      '<button type="button" class="btn ghost" data-go="ayarlar">Ayarlara dön</button>';
  }

  function settings() {
    const appearance = root.TAMGA.theme.palette?.() || (root.TAMGA.theme.get() === 'light' ? 'orhun' : 'koz');
    return `<section class="card merkez-ayar"><h2>Görünüm ve gizlilik</h2>
      <fieldset class="merkez-tema"><legend>Tema</legend><div class="merkez-tema-secimler">
        ${[['koz', 'KÖZ Premium'], ['orhun', 'Orhun Taşı'], ['ultra', 'KÖZ Ultra'], ['minimal', 'Modern Minimal']].map(([value, label]) => `<label>
          <input type="radio" name="tamga-tema" value="${value}" data-merkez-theme ${appearance === value ? 'checked' : ''}>
          <span class="merkez-tema-ornek" data-ornek="${value}" aria-hidden="true"></span><strong>${label}</strong>
        </label>`).join('')}
      </div></fieldset>
      <label class="merkez-secim"><input type="checkbox" id="merkez-ozel" ${preferences().privatePreview ? 'checked' : ''}>
      <span><strong>Kişisel ayrıntıları gizle</strong><small>OTAĞ ve telefon widget’larında sağlık, finans ve takvim ayrıntıları yerine kısa özet gösterir.</small></span></label>
      <p data-merkez-status class="merkez-status" role="status"></p><p class="merkez-surum">${VERSION}</p><button type="button" class="btn ghost" data-go="ayarlar?bilgi=guncellemeler">Güncellemeler</button></section>${root.BJKP?.financeSettings?.() || ''}`;
  }

  function findSharedUrl(text) {
    const urls = String(text).match(/https:\/\/[^\s<>"']+/gi) || [];
    for (const url of urls) {
      const safe = safeUrl(url.replace(/[.,!?;\])}]+$/, ''));
      if (safe) return safe;
    }
    return '';
  }

  function shareView() {
    if (!sharedText) return '<h1>TAMGA’ya ekle</h1><p class="merkez-bos">Android paylaşım menüsünden bir bağlantı veya adres seç.</p>';
    return `<h1>TAMGA’ya ekle</h1><form class="merkez-panel merkez-paylas" data-merkez-shared>
      <div class="field"><label for="merkez-paylas">Gönderilen metin</label><textarea id="merkez-paylas" name="text" maxlength="2048" rows="5" required>${esc(sharedText)}</textarea></div>
      <div class="inline"><button type="submit" class="btn" value="haber">AHVAL’de haber olarak hazırla</button>
      <button type="submit" class="btn ghost" value="adres">GARAJ’da adres olarak aç</button>
      <button type="button" class="btn ghost" data-merkez-share-cancel>Vazgeç</button></div><p class="merkez-status" role="status"></p></form>`;
  }

  function takeShare() {
    const content = root.Android?.takeSharedText?.();
    if (!content) return;
    if (root.TAMGA.divan20?.receiveSharedText) return root.TAMGA.divan20.receiveSharedText(content);
    sharedText = String(content).slice(0, 2048);
    nav('paylasim');
  }

  function connection() {
    const indicator = root.document.getElementById('merkez-cevrimdisi');
    if (indicator) indicator.hidden = root.navigator.onLine !== false;
  }

  function selectNavigation(view, sport, subPage) {
    const active = sport ? 'spor' : aliases[view] || view;
    const sidebar = root.document.querySelector('[data-kabuk-dizin]');
    if (sidebar && !sidebar.childElementCount) sidebar.innerHTML = sidebarRows();
    for (const button of root.document.querySelectorAll('#merkez-nav [data-go], .kabuk-kenar [data-go], .kabuk-araclar [data-go]')) {
      if (button.dataset.go === active && !button.classList.contains('kabuk-imza')) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    }
    const label = moduleByRoute.get(active)?.[0] || views[active] || 'TAMGA';
    const breadcrumb = root.document.querySelector('[data-kabuk-yol]');
    const next = root.document.querySelector('[data-kabuk-alt]');
    if (breadcrumb) breadcrumb.textContent = label;
    if (next) {
      next.hidden = !subPage || normalize(subPage) === normalize(label);
      next.textContent = subPage || '';
    }
    root.document.title = `TAMGA | ${label}`;
    connection();
    root.TAMGA.bolum?.isaretle(view, sport);
  }

  function viewArt(view) {
    const aliases = { gorevler: 'ajanda', belgeler: 'kasa', kore: 'notlar', sporxtakibi: 'x' };
    return aliases[view] || (root.document.body.dataset.sport === 'b' ? 'basket'
      : root.document.body.dataset.sport === 'f' ? 'futbol' : view);
  }

  function afterRoute(view, section) {
    const key = viewArt(view);
    if (view !== 'otag' && artKeys.has(key)) {
      const heading = root.document.querySelector('#main > h1, #main :is(.seyir-hero, .seyir-atlas-head) h1');
      if (heading) {
        heading.classList.add('merkez-resimli-baslik');
        heading.insertAdjacentHTML('afterbegin', art(key, 'eager'));
      }
      const glyph = root.document.querySelector('#main .life-glyph');
      if (glyph) {
        glyph.classList.add('merkez-resimli-glyph');
        glyph.innerHTML = art(key, 'eager');
      }
    }
    if (!focusNews || view !== 'gundem' || section !== 'arsiv') return;
    focusNews = false;
    root.document.querySelector('form[data-key="gundem/arsiv"]')?.focus();
  }

  function openDialog(dialog, trigger, fallback) {
    if (typeof dialog.showModal !== 'function') return nav(fallback);
    if (dialog.open) return;
    dialog.showModal();
    if (trigger.hasAttribute('aria-expanded')) trigger.setAttribute('aria-expanded', 'true');
    dialog.addEventListener('close', () => {
      if (!dialog.open) cancelCardExit(dialog);
      if (trigger.hasAttribute('aria-expanded')) trigger.setAttribute('aria-expanded', 'false');
      trigger.focus({ preventScroll: true });
    }, { once: true });
  }

  function sidebarRows() {
    return moduleGroups.map(([title, routes]) => `<section class="kabuk-kume"><h2>${title}</h2><ul>${routes.map(route => {
      const [name, , , color] = moduleByRoute.get(route);
      return `<li><button type="button" data-go="${route}"><span style="--kabuk-nokta:${color}" aria-hidden="true"></span>${name}</button></li>`;
    }).join('')}</ul></section>`).join('');
  }

  const shortcutKey = 'tamga:kurultay-kisayollari:v1';
  const maxShortcuts = 5;

  function shortcutChoices() {
    return [...destinations().values()].filter(item => item.route !== item.mod[1]);
  }

  function menuShortcutRoutes() {
    let saved;
    try { saved = JSON.parse(root.localStorage.getItem(shortcutKey)); } catch { }
    const prefs = preferences();
    const routes = Array.isArray(saved) ? saved : prefs.kurultayFallback ?? prefs.pins;
    const allowed = new Set(shortcutChoices().map(item => item.route));
    return [...new Set(routes.filter(route => allowed.has(route)))].slice(0, maxShortcuts);
  }

  function saveMenuShortcuts(routes) {
    const allowed = new Set(shortcutChoices().map(item => item.route));
    if (routes.length > maxShortcuts || new Set(routes).size !== routes.length || !routes.every(route => allowed.has(route))) return false;
    try { root.localStorage.setItem(shortcutKey, JSON.stringify(routes)); return true; }
    catch { return false; }
  }

  function shortcutEditor() {
    const routes = menuShortcutRoutes();
    const favorites = new Set(preferences().pins);
    const groups = new Map();
    for (const item of shortcutChoices()) {
      const label = favorites.has(item.route) ? 'Favorilerim' : item.mod[0];
      if (!groups.has(label)) groups.set(label, []);
      groups.get(label).push(item);
    }
    const ordered = [...groups].sort(([first], [second]) => Number(second === 'Favorilerim') - Number(first === 'Favorilerim'));
    const options = selected => ordered.map(([label, items]) => `<optgroup label="${esc(label)}">${items.map(item =>
      `<option value="${esc(item.route)}"${selected === item.route ? ' selected' : ''}>${esc(label === 'Favorilerim' ? item.mod[0] + ' · ' + item.title : item.title)}</option>`).join('')}</optgroup>`).join('');
    return `<form class="kabuk-kisayol-editor card" data-shortcut-form aria-labelledby="kurultay-kisayol-baslik">
      <h2 id="kurultay-kisayol-baslik">Sık kullanılanları düzenle</h2>
      <p class="small mute">Kısayolları yukarıdan aşağıya sırala. Boş bıraktığın satırlar görünmez.</p>
      ${Array.from({ length: maxShortcuts }, (_, index) => `<div class="kabuk-kisayol-satir">
        <label for="kurultay-kisayol-${index}">${index + 1}. kısayol</label>
        <select id="kurultay-kisayol-${index}" name="shortcut"><option value="">Boş</option>${options(routes[index])}</select>
        <button type="button" class="chip" data-shortcut-move="-1" aria-label="${index + 1}. kısayolu yukarı taşı"${index === 0 ? ' disabled' : ''}>↑</button>
        <button type="button" class="chip" data-shortcut-move="1" aria-label="${index + 1}. kısayolu aşağı taşı"${index === maxShortcuts - 1 ? ' disabled' : ''}>↓</button>
      </div>`).join('')}
      <div class="inline"><button class="btn" type="submit">Kaydet</button>
      <button class="btn ghost" type="button" data-shortcut-cancel>Vazgeç</button></div>
      <p class="small mute" role="status"></p>
    </form>`;
  }

  function menuShortcuts(entries, label, editable = false) {
    if (!entries.length && !editable) return '';
    return `<section class="kabuk-menu-kisayol"><h2>${label}</h2>
      ${editable ? '<div class="inline"><button type="button" class="chip" data-go="ekle">Kayıt ekle</button>' +
        '<button type="button" class="chip" data-shortcut-edit>Düzenle</button></div>' : ''}
      <div class="inline">
      ${entries.map(({ route, title }) => `<button type="button" class="chip" data-go="${esc(route)}">${esc(title)}</button>`).join('')}
      </div></section>`;
  }

  function menuRows(view, sport, query = '') {
    const active = sport ? 'spor' : aliases[view] || view;
    const terms = normalize(query).trim().split(/\s+/).filter(Boolean);
    const row = mod => `<li><button type="button" class="kabuk-bolum-kart" data-go="${mod[1]}" style="--kart-renk:${mod[3]}"${active === mod[1] ? ' aria-current="page"' : ''}>
      ${menuCardArt(mod)}<span class="kabuk-kart-metin"><strong>${mod[0]}</strong><small>${cardDescriptions[mod[1]] || mod[4]}</small></span>${mod[1] === 'ulak' ? root.TAMGA.ulak?.badge() || '' : ''}
    </button></li>`;
    const entries = moduleGroups.flatMap(([, routes]) => routes)
      .map(route => moduleByRoute.get(route))
      .filter(mod => terms.every(term => normalize(`${mod[0]} ${mod[4]} ${cardDescriptions[mod[1]] || ''}`).includes(term)));
    const matchingSections = query.trim() ? filtered(query).filter(item => item.route !== item.mod[1]) : [];
    const favorites = query.trim() ? [] : menuShortcutRoutes().map(favoriteDestination).filter(Boolean);
    const shortcuts = query.trim() ? menuShortcuts(matchingSections, 'Alt başlıklar') :
      menuShortcuts(favorites, 'Sık kullanılanlar', true);
    if (!entries.length && !matchingSections.length) return '<p class="kabuk-menu-bos" role="status">Kurultayda eşleşme bulunamadı.</p>';
    return shortcuts + (entries.length ? `<ul class="kabuk-menu-izgara">${entries.map(row).join('')}</ul>` : '');
  }

  function filterMenu(query = '') {
    cancelCardExit(root.document.getElementById('merkez-menu'));
    const { view, sport } = root.document.body.dataset;
    root.document.querySelector('[data-merkez-menu-list]').innerHTML = menuRows(view, sport, query);
  }

  function showMenu(trigger) {
    const dialog = root.document.getElementById('merkez-menu');
    if (dialog.open) return;
    const search = dialog.querySelector('[data-kabuk-filtre]');
    search.value = '';
    search.closest('.kabuk-menu-ara').hidden = false;
    filterMenu();
    root.TAMGA.ulak?.refresh();
    openDialog(dialog, trigger, 'moduller');
  }

  function closeActions() {
    if (root.TAMGA.cekmece?.kapat()) return true;
    const dialog = root.document.querySelector('#merkez-menu[open]');
    if (!dialog) return false;
    cancelCardExit(dialog);
    dialog.close();
    return true;
  }

  const cardExits = new WeakMap();

  function cancelCardExit(dialog) {
    const animation = cardExits.get(dialog);
    if (!animation) return;
    cardExits.delete(dialog);
    animation.cancel();
  }

  function chooseMenuCard(event) {
    const button = event.target.closest('.kabuk-bolum-kart');
    if (!button) return;
    event.stopPropagation();
    const dialog = event.currentTarget;
    if (!dialog.open || cardExits.has(dialog)) return;
    const route = button.dataset.go;
    const openSection = () => { dialog.close(); nav(route); };
    if (!button.animate || root.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return openSection();

    const card = button.getBoundingClientRect();
    const grid = button.closest('.kabuk-menu-izgara').getBoundingClientRect();
    const distance = card.left + card.width / 2 <= grid.left + grid.width / 2 ? '-110%' : '110%';
    const animation = button.animate([
      { transform: 'translateX(0)', opacity: 1 },
      { transform: `translateX(${distance})`, opacity: 0 },
    ], { duration: 280, easing: 'cubic-bezier(.46,.03,.75,.41)', fill: 'forwards' });
    cardExits.set(dialog, animation);
    animation.finished.then(() => {
      if (cardExits.get(dialog) !== animation) return;
      cardExits.delete(dialog);
      if (dialog.open) openSection();
      animation.cancel();
    }, () => {
      if (cardExits.get(dialog) === animation) cardExits.delete(dialog);
    });
  }

  function click(event) {
    const panel = event.target;
    if (panel.id === 'merkez-menu') {
      const bounds = panel.getBoundingClientRect();
      if (event.clientX >= bounds.right || event.clientX < bounds.left) panel.close();
    }
    const button = event.target.closest('button');
    if (!button) return;
    if (button.hasAttribute('data-favorite-order')) {
      const container = button.closest('.otag30-pins');
      if (button.getAttribute('aria-expanded') === 'true') return finishFavoriteOrder(container);
      container.querySelector('[data-favorite-order-status]').textContent = '';
      container.querySelector('[data-favorite-list]').innerHTML = favoriteOrderEditor();
      button.setAttribute('aria-expanded', 'true');
      container.querySelector('[data-favorite-route]')?.focus();
      return;
    }
    if (button.hasAttribute('data-favorite-order-cancel')) return finishFavoriteOrder(button.closest('.otag30-pins'));
    if (button.hasAttribute('data-favorite-move')) {
      const row = button.closest('[data-favorite-route]');
      const list = row.parentElement;
      const up = button.dataset.favoriteMove === '-1';
      const neighbor = up ? row.previousElementSibling : row.nextElementSibling;
      if (!neighbor) return;
      if (up) neighbor.before(row);
      else neighbor.after(row);
      for (const item of list.children) {
        item.querySelector('[data-favorite-move="-1"]').disabled = item === list.firstElementChild;
        item.querySelector('[data-favorite-move="1"]').disabled = item === list.lastElementChild;
      }
      (button.disabled ? row.querySelector(`[data-favorite-move="${up ? 1 : -1}"]`) : button).focus();
      return;
    }
    if (button.hasAttribute('data-shortcut-edit')) {
      const dialog = button.closest('#merkez-menu');
      dialog.querySelector('.kabuk-menu-ara').hidden = true;
      const target = dialog.querySelector('[data-merkez-menu-list]');
      target.innerHTML = shortcutEditor();
      target.querySelector('select').focus();
      return;
    }
    if (button.hasAttribute('data-shortcut-cancel')) return finishShortcutEditor(button.closest('#merkez-menu'));
    if (button.hasAttribute('data-shortcut-move')) {
      const form = button.form;
      const selects = [...form.querySelectorAll('select[name=shortcut]')];
      const index = selects.indexOf(button.parentElement.querySelector('select'));
      const next = index + Number(button.dataset.shortcutMove);
      if (index >= 0 && selects[next]) {
        [selects[index].value, selects[next].value] = [selects[next].value, selects[index].value];
        selects[next].focus();
      }
      return;
    }
    if (button.hasAttribute('data-merkez-menu')) return showMenu(button);
    if (button.hasAttribute('data-merkez-close')) return button.closest('dialog')?.close();
    if (button.dataset.go && button.closest('#merkez-menu')) return closeActions();
    if (button.hasAttribute('data-merkez-share-cancel')) { sharedText = ''; return nav('otag'); }
    if (!button.dataset.merkezPin) return;
    const route = button.dataset.merkezPin;
    const status = root.document.querySelector('[data-merkez-status]');
    if (!togglePin(route)) { status.textContent = preferences().pins.length >= MAX_PINS ? 'En fazla 10 favori seçebilirsin.' : 'Favori kaydedilemedi.'; return; }
    const pinned = preferences().pins.includes(route);
    button.textContent = pinned ? '★' : '☆';
    button.setAttribute('aria-pressed', String(pinned));
    status.textContent = pinned ? 'OTAĞ’a eklendi.' : 'OTAĞ’dan kaldırıldı.';
    const favorites = root.document.querySelector('[data-merkez-sabit]');
    if (favorites) favorites.innerHTML = favoriteRows();
  }

  function finishShortcutEditor(dialog) {
    dialog.querySelector('.kabuk-menu-ara').hidden = false;
    filterMenu();
    dialog.querySelector('[data-shortcut-edit]')?.focus();
  }

  root.document?.addEventListener('submit', event => {
    const form = event.target;
    if (form.matches('[data-favorite-order-form]')) {
      event.preventDefault();
      const routes = [...form.querySelectorAll('[data-favorite-route]')].map(row => row.dataset.favoriteRoute);
      if (saveFavoriteOrder(routes)) finishFavoriteOrder(form.closest('.otag30-pins'), true);
      else form.querySelector('[role=status]').textContent = 'Favori sırası kaydedilemedi.';
      return;
    }
    if (!form.matches('[data-shortcut-form]')) return;
    event.preventDefault();
    const routes = [...form.querySelectorAll('select[name=shortcut]')].map(item => item.value).filter(Boolean);
    const status = form.querySelector('[role=status]');
    if (new Set(routes).size !== routes.length) {
      status.textContent = 'Her kısayolu yalnızca bir kez seç.';
      return;
    }
    if (!saveMenuShortcuts(routes)) {
      status.textContent = 'Kısayollar kaydedilemedi.';
      return;
    }
    finishShortcutEditor(form.closest('#merkez-menu'));
  });

  root.TAMGA = root.TAMGA || {};
  root.TAMGA.hub = { afterRoute, art, closeActions, directory, favoriteRows, saveFavoriteOrder, filtered, findSharedUrl, icon, links, menuRows, menuShortcutRoutes, saveMenuShortcuts, modules, preferences, routeArt, safeUrl, selectNavigation, settings, releaseNotes, shareView, togglePin };
  root.bjkSharedTextReady = takeShare;
  root.document?.getElementById('merkez-menu')?.addEventListener('click', chooseMenuCard);
  root.document?.addEventListener('click', click);
  root.document?.addEventListener('keydown', event => {
    if (event.key === 'Escape' && event.target.closest?.('#merkez-menu[open]')) {
      event.preventDefault();
      closeActions();
    }
    if (!event.isComposing && !event.defaultPrevented && (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') closeActions();
  });
  root.document?.addEventListener('input', event => {
    if (event.target.hasAttribute('data-kabuk-filtre')) return filterMenu(event.target.value);
    if (event.target.id !== 'merkez-ara') return;
    root.document.querySelector('[data-merkez-list]').innerHTML = directoryRows(event.target.value.trim());
  });
  root.document?.addEventListener('change', event => {
    if (event.target.hasAttribute('data-merkez-theme')) {
      const saved = root.TAMGA.theme.set(event.target.value);
      root.document.querySelector('[data-merkez-status]').textContent = saved
        ? 'Tema kaydedildi.' : 'Tema bu oturum için değiştirildi.';
      return;
    }
    if (event.target.id !== 'merkez-ozel') return;
    const prefs = { ...preferences(), privatePreview: event.target.checked };
    const status = root.document.querySelector('[data-merkez-status]');
    if (!store(prefs)) { event.target.checked = !prefs.privatePreview; status.textContent = 'Tercih kaydedilemedi.'; return; }
    root.Android?.setWidgetPrivacy?.(prefs.privatePreview);
    status.textContent = 'Tercih kaydedildi.';
  });
  root.document?.addEventListener('submit', event => {
    const form = event.target.closest('[data-merkez-shared]');
    if (!form) return;
    event.preventDefault();
    const value = form.elements.text.value.trim();
    if (!value) return;
    if (event.submitter?.value === 'adres') {
      root.TAMGA.yol.prepare(value);
      sharedText = '';
      return nav('arac/yol');
    }
    const url = findSharedUrl(value);
    if (!url) { form.querySelector('[role=status]').textContent = 'Haber için geçerli bir HTTPS bağlantısı gir.'; return; }
    root.TAMGA.content.prefillNews(url);
    focusNews = true;
    sharedText = '';
    nav('gundem/arsiv');
  });
  root.document?.addEventListener('DOMContentLoaded', () => {
    root.Android?.setWidgetPrivacy?.(preferences().privatePreview);
    takeShare();
  });
  root.addEventListener?.('online', connection);
  root.addEventListener?.('offline', connection);
})(typeof window !== 'undefined' ? window : globalThis);
