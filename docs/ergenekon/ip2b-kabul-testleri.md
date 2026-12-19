# İP-2b kabul testleri: K01–K18 ve X19

- **Kaynak:** Copilot Faz 3 uzmanlık raporu ve Faz 6 sentetik test çalışması.
- **Koordinatör:** ChatGPT.
- **Testler:** `scripts/ip2b-kabul.test.mjs`. Test adları senaryo koduyla başlar.
- Bu kodlar Faz 5 program kararlarından (K01–K08) bağımsızdır.

## Ortak sentetik veri

- Araç `CAR-DEMO`, 40 litre, 4.500 KRW, işlem `OP-001`.
- Her senaryo bağımsız başlangıç verisiyle çalışır. Gerçek tabloya bağlanılmaz.

| Sayaç | Anlamı |
|---|---|
| G | Yakıt sayfasında bu işlemin kaydı (Silindi sayılmaz) |
| D | Harcamalar sayfasında bu işlemin gider kaydı |
| B | Doğrulanmış mantıksal bağlantı: gider satırında `Bağlantı = yakıt Kimlik`'i. Ayrı fiziksel tablo değildir. |

## Mevcut mimariyle eşleme

PR #4 sütunları esas alınır: `Kimlik`, `Bağlantı`, `Durum`, `Sürüm`. Yeni sütun yoktur.

- **İşlem kimliği:** `operationId`, yakıt kaydının kalıcı `Kimlik`'idir (`YK-<zaman>-<rastgele>`).
- **Gider kimliği:** Yakıt kimliğinden türetilir: `YK-…` → `HR-…` (`garajDefterdar.giderKimligi`). İşlemi yeniden kuran her cihaz aynı gider kimliğine ulaşır.
- **Gider bağlantısı:** Gider satırında `Bağlantı = yakıt kimliği`.
- **"Gider istendi" işareti:** Yakıt satırındaki `Bağlantı` hücresi beklenen gider kimliğini tutar. Gider istenmeyen yakıtta bu hücre boştur ve böyle bir yakıt eksik işlem sayılmaz.
- **Ağ isteği kimliği:** Sunucu idempotentliği `istekNo`'ya değil kayıt kimliğine dayanır (K16).
- **Adımlar:** Önce yakıt eklenir, sonra gider. İkisi de merkezi yazıcıda kilit altında kimlik ve içerik denetiminden geçer.
- **Gider içeriği:** Gider, yakıttan belirlenimli olarak kurulur (`giderOlustur`). Günlüğü olmayan yeni cihaz eksik gideri yalnız tablodan bulup tamamlayabilir (`tablodanKurtar`).

### Durum kodları

Kaynak: `garajDefterdar.islemDurumu`.

| Kod | Koşul |
|---|---|
| `COMPLETED` | 1,1,1. Ya da gider istenmemiş ve 1,0,0 |
| `EXPENSE_PENDING` | 1,0,0, gider istendi, istek ağa çıkmadı (çevrimdışı) ya da henüz denenmedi. Güvenle sürdürülür |
| `RECONCILING` | 1,1,0: gider var, bağlantı yok |
| `REQUIRES_ACTION` | Sonuç doğrulanamadı (zaman aşımı), deneme sınırı aşıldı, kesin ret ya da sayaçlar 1'i aşıyor |
| `CONFLICT` | Aynı kimlik, farklı içerik. Orijinal korunur |
| `FAILED_VALIDATION` | Alan doğrulaması başarısız. Hiçbir şey kuyruğa girmez ve yazılmaz |
| `PENDING` | 0,0,0, çevrimdışı kuyrukta |

## Senaryolar

| Kod | Senaryo | Beklenen | Test |
|---|---|---|---|
| K01 | Normal işlem | 1,1,1 COMPLETED | `K01 ·` |
| K02 | Gider yazılır, yanıt kaybolur; aynı işlem yeniden gönderilir | 1,1,1 COMPLETED | `K02 ·` |
| K03 | Yakıt yazılır, gider isteği ulaşmaz | 1,0,0 EXPENSE_PENDING | `K03 ·`, `K03/K04 ·` (günlüksüz cihaz) |
| K04 | 1,0,0'dan aynı içerikle sürdürme | 1,1,1 COMPLETED | `K04 ·`, `K03/K04 ·` |
| K05 | Gider yazılmış, bağlantı kurulmadan kapanma | 1,1,0 RECONCILING | `K05 ·` (aşağıdaki gerekçe) |
| K06 | 1,1,0'dan uzlaştırma | 1,1,1 COMPLETED | `K06 ·`, `K06b ·` (dar onarım) |
| K07 | Tamamlanmış işlem iki kez yeniden gönderilir | 1,1,1 | `K07 ·` |
| K08 | Çift dokunma: eşzamanlı iki istek | 1,1,1 | `K08 ·` |
| K09 | Eşzamanlı iki çalışan aynı gideri yazar | 1,1,1 | `K09 ·` |
| K10 | Tamamlanmış işlem 4.700 KRW ile | 1,1,1 CONFLICT, 4.500 korunur | `K10 ·`, `K10b ·` (yerel kuyrukta) |
| K11 | Aynı içerik, yeni OP-002 | 2,2,2 | `K11 ·` |
| K12 | −1 litre | 0,0,0 FAILED_VALIDATION | `K12 ·` (istemci ve sunucu) |
| K13 | Yakıt yazımı başarısız | 0,0,0 REQUIRES_ACTION | `K13 ·` |
| K14 | 1,0,0'dan gider zaman aşımı, sonuç doğrulanamaz | 1,0,0 REQUIRES_ACTION, körlemesine gönderim yok | `K14 ·` |
| K15 | Uygulama kapanıp açıldıktan sonra tamamlanmış işlem | 1,1,1 | `K15 ·` |
| K16 | Yeni requestId, aynı operationId | 1,1,1 | `K16 ·` |
| K17 | 1,0,0'dan deneme sınırı aşılır | 1,0,0 REQUIRES_ACTION, yakıt korunur | `K17 ·` |
| K18 | Çevrimdışı iki kez kuyruğa ekleme, bağlantı gelince gönderim | 1,1,1 COMPLETED | `K18 ·` |
| X19 | İki sayfada sıralama, satır ekleme ve silme | Doğru kayıt Kimlik ve Bağlantı ile bulunur. Başka finans kaydı değişmez. Belirsiz eşleşmede işlem durur | `X19 ·` (kimlikli, kimlikli belirsiz, yeni yol kapalı, eski yol × 4, `kisisel.js`) |

### K05 ve K06 gerekçesi (koordinasyon notu 4)

K05 mevcut mimaride bağımsız olarak oluşamaz. Gider satırı `Bağlantı` hücresiyle birlikte **tek ekleme isteğinde** yazılır; bağlantının sonradan ayrıca kurulduğu bir adım yoktur. Kapanma gider öncesinde olursa 1,0,0 (K03), sonrasında olursa 1,1,1 kalır. `K05 ·` testi iki kesinti noktasını da sınar ve bağlantısız gider satırı oluşmadığını doğrular.

1,1,0 durumu yalnız bu katmanın dışından gelebilir: elle giriş, eski yol ya da başka bir araç. Böyle bir satır `RECONCILING` olarak tespit edilir.

K06 onarımı dardır ve yalnız merkezi yazıcıda, kilit altında yapılır. Hepsi sağlanmalıdır:
- tek kayıt
- farklı tek alan `Bağlantı`
- tablodaki `Bağlantı` boş
- kayıt silinmemiş

Bu koşullarda `Bağlantı` yazılır ve `Sürüm` bir artar. Başka bir alan farklıysa onarım yapılmaz, sonuç `CONFLICT` olur (`K06b ·`).

### X19 eski yol (göç öncesi, `kisisel.js`)

- `GARAJ yakıt #N` notu tek başına bağlantı değildir. Gider, yalnız tarih, kart ve ekstre tutarı birebir tutan **tek** adaysa yakıtın karşılığıdır.
- Başka satırı gösteren not iki durumda engeldir: o satırdaki yakıt bu gidere de birebir uyuyorsa ya da diğer yakıtlar bilinmiyorsa. Aksi hâlde not eskimiştir ve yok sayılır.
- Tarih, kart ve tutarı aynı başka bir yakıt varsa sonuç `coklu` olur.
- `belirsiz` ve `coklu` durumlarında silme ve düzenleme durur; yakıt da gider de korunur.
- Yazımdan hemen önce hedef satırlar yeniden okunur. Satır değişmişse hiçbir şey yazılmaz.

## X20–X22 ve T10 okuma sınırı

ChatGPT'nin İP-2b ilk denetimi gerçek silme kodunun sentetik provasında (`PR5-prova.cjs`) bu sorunları buldu.

Kalıcı testler `scripts/ip2b-eski-yol.test.mjs` dosyasındadır. Testler gerçek `kisisel.js` kodunu (yardımcılar, `fuelHarcama`, `saveFuel`, `fuel-duzenle` ve `fuel-sil`) kaynaktan alıp sahte tablolarla çalıştırır. Sahte tablo:
- aralık sınırına uyar
- FORMULA görünümünü destekler
- yazımda boş (null) hücreyi atlar

| Kod | Güvence | Test |
|---|---|---|
| X20 | Düzenleme açılırken ya da silme ilk onaylanırken seçili yakıtın değişmez kopyası alınır (`secimKopyasi`). Onay satır numarasına bağlanmaz. Yazmadan önce güncel veri kopyayla karşılaştırılır (`secimDogrula`). Aşağıdaki durumlarda hiçbir yazım yapılmaz: sıralama, farklı kayıt, aynı içerikte ikinci kayıt, kopyanın olmaması. Formdaki satır numarası kanıt sayılmaz. | `X20 ·` (4) |
| X21 | Yeniden okuma kaydı belirleyen bütün alanları karşılaştırır. Yakıtta: tarih, tutar, kart, ekstre, indirim, istasyon, km, litre, tam depo, kaynak, not, durum ve varsa kimlik, bağlantı, sürüm. Giderde de karşılığı olan alanlar karşılaştırılır. Yakıt yazıldıktan sonra gider, değiştirilmeden hemen önce yeniden doğrulanır. Arada değiştiyse ya da yazım hata verdiyse "YARIM İŞLEM" bildirilir; otomatik telafi yapılmaz. | `X21 ·` (9) |
| X22 | Tam satır boşaltma kaldırıldı. Gideri olmayan yakıt silinirken satır FORMULA görünümüyle okunur. Formül hücreleri `null` (Sheets atlar), diğer hücreler boş metin gönderilir; böylece Yakıt E/F ve Harcamalar E/G/I/J/K/O formülleri korunur. Güvenli bağlı silme ve iki dosya arası kesinti kurtarması merkezi yazıcıyla gelecek; o zamana kadar eski yolda bağlı gideri olan yakıt silinmez. | `X22 ·` (2) |
| T10 | `fuelHarcama` ve yeni yakıttaki finans okuması `Harcamalar!A1:AZ`, `loadCar` ise `Yakıt!A1:AZ` okur: sabit 1501/2001 satır sınırı yok, sağdaki Kimlik/Bağlantı/Sürüm sütunları da okunur. Harcamalar okunamazsa işlem durur. 1502. satırdaki gider görülür. Sınır içinde bir, sınır dışında ikinci birebir eşleşme varsa sonuç `coklu` olur ve işlem durur. | `T10 ·` (3) |

## Ek sınamalar (aynı dosyada)

- **T10 sentetik:**
  - Append formül taşımaz.
  - Açık aktarımla Harcamalar'daki yeni kayıt 1502., Yakıt'taki 602. satıra gider ve 8/8 formül doğru uyarlanır.
  - Doğrulanamazsa `FORMUL_BEKLIYOR` döner ve sıradaki yürütme formülü tamamlar.
  - Kaynak formül yoksa durum açıkça raporlanır.
- **Göç:**
  - Kuru çalıştırma.
  - Uygulama ve ikinci planın boş çıkması.
  - Plandan sonra değişen satırın atlanması.
  - İki yakıtın aynı gideri göstermesi durumunda inceleme listesi.
