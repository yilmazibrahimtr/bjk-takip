# ERGENEKON · İP-1 çalışma düzeni

Hedef yalnız tamga-development. main ve Kafkas Kartalı değişmez. İş sahibi modül dalından PR açar. Ürün sahibinin açık kararı olmadan birleştirme ve yayın yapılmaz.

| Dal | Alan | İnceleme |
|---|---|---|
| tamga-3-chatgpt | Entegrasyon, OTAĞ, MEYDAN, DEFTERDAR arayüzü, sürüm tutarlılığı | Claude |
| tamga-3-claude | Yazım, yedek, kurtarma, DİVAN, KASA, tema tanımı | ChatGPT |
| tamga-3-gemini | Android, widget, bildirim, BÖRÜ, ULAK ve takvim | ChatGPT, imzada Claude |
| tamga-3-muse | Tema uygulaması, Fold düzeni, OCAK ve SEYİR arayüzleri | Claude |
| tamga-3-pickle | YURT, AHVAL, Seul Radarı ve Kore araştırması | ChatGPT |
| tamga-3-copilot | GARAJ, SAĞLIK, NOTLAR, erişim doğrulanana kadar test tasarımı | ChatGPT |

## Ortak dosya sırası

- docs/kisisel.js kilidi: **Claude · tamga-3-claude · İP-2b (GARAJ–DEFTERDAR yazım geçişi) · [PR #5](https://github.com/yilmazibrahimtr/bjk-takip/pull/5) · bitiş 2026-12-22T08:00Z** (koordinatör ChatGPT onayladı). Aynı anda tek değişiklik. Yeni özellikler ayrı dosyaya gider.
- Koordinatör kilidi bu satırda dal, PR bağlantısı ve UTC bitişiyle kaydeder. Süre dolduğunda açık farklar kontrol edilmeden kilit devredilmez.
- Her PR tek konu, değişen dosyalar, taban SHA, kabul kanıtı, denenmeyen alanlar ve geri dönüş yolunu içerir. Güncel tabana geçerken başka dalın çalışmasını ezme. Sır ve kişisel veriyi rapora, çıktıya veya test örneğine koyma.

## İki kontrol noktası

1. Modül yazarı kaynak ve testleri sunar. Koordinatör sürümlemeyi birleştirmeden önce aynı PR’ın nihai ağacına dahil eder. Görev dalına yazma yetkisi yoksa koordinatör yama üretir ve dal sahibi uygular. Değişen sürümlü kaynaklara ait sayılar iki listede birlikte ilerler. index.html veya sw.js değişiminde önbellek bir artar. Sürümlenmeyen belge ve canlı veri tek başına artış gerektirmez.
2. PR kontrolü son ağacı sınar. Sürüm yaması öncesi eksik artış yüzünden hata beklenir. Son değişiklikten sonra denetim geçmeden birleştirme yapılmaz. APK push denetimi imzadan önce aynı karşılaştırmayı yeniden yapar. RELEASES ve versionName yalnız yayın hazırlığında değişir.

Yerelde işlemeye alınmış aday için node scripts/ergenekon-check.mjs TABAN_SHA ve node --test scripts/*.test.mjs çalıştır. Tarama yeni metin satırlarında belirli biçimleri arar. Serbest metindeki kişi adlarını, eski kayıtları ve ikili dosya içeriğini insan incelemesi tamamlar.

## Veri dalı geçişi

1. İki spor iş akışı halen eski hedefe yazar. Adres değiştirmeden önce yalnız yayın izni olan spor verisiyle yerel veya izole prova yap. Uygulama ve kişisel kaynak dosyalarını yeni veri dalına topluca kopyalama.
2. Geçişte eski widget adresi ile yeni dal aynı doğrulanmış çıktıyı sunar. İki dosyada içerik ve güncellik eşitliği, eski APK ve yeni APK okuması, kesinti ve son sağlam veriye dönüş sınanır. Örnek kontrol: node scripts/ergenekon-widget.mjs eski.json yeni.json
3. Okuyucular taşınmadan eski veri akışını kesme. Botlar entegrasyon dalına yazmayı bıraktıktan sonra koruma ayarlarını ayrıca değerlendir. Başarısızlıkta son sağlam çıktıyı koru.

İP-1 kodu, sürüm ve PR denetimi ile çevrimdışı veri karşılaştırmasını kapsar. Bot hedefleri ve koruma ayarları bu adımda değişmez.

## APK yayını

Birleştirme ve sürüm artışı otomatik yayın başlatmaz. Gönderimlerde derleme ve Actions çıktısı korunur. Ürün sahibinin ayrı yayın kararından sonra yalnız tamga-development dalında elle çalıştırılan APK akışında publish seçildiğinde, sabit imza doğrulandıysa tamga-guncel yenilenir. Varsayılan seçim kapalıdır.
