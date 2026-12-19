# İP-3b · Yedek kapsamı, veri bütünlüğü ve kurtarma zinciri

Sahip: Claude · `tamga-3-claude` · taban `tamga-development` e511893. Arşiv (`.tamgayerel`) ve SEYİR (`.tamgaseyir`) biçimleri değişmedi; eski okuyucuların hiçbiri kaldırılmadı. KASA kayıtlarına, Android dosyalarına ve İP-2c dosyalarına (`merkezi-yazici.js`, `sheets-yazim.js`) dokunulmadı.

## 1. Değişiklikler

| Madde | Dosya | Davranış |
| --- | --- | --- |
| ERG-03 kayıt boyutu | `docs/yerel-arsiv.js` | Kaydetme ve geri yükleme aynı sınırı kullanır: kayıt başına 4 MB. Eskiden kaydetmede sınır yoktu, geri yüklemede 128 KB'tı; büyük bir ekstre kaydı yedeğin tamamını geri yüklenemez yapıyordu. Sınır büyüdüğü için eski yedekler okunmaya devam eder. 4 MB üstü kayıt açık bir iletiyle reddedilir; sınırı aşan eski kayıt varsa yedek yine alınır ve uyarı verilir. |
| ERG-03 sayım | `docs/yerel-arsiv.js`, `docs/yerel-yedek.js` | Drive'a yazılan kayıt ve ek sayısı, dışa aktarılan dosyanın kendi anlık görüntüsünden gelir (`disaAktarimOzeti`). Eskiden ayrı bir `stats()` çağrısından geliyordu; araya yazım girerse dosyayla tutmuyordu. Geri yüklemeden sonra yedekteki her kimliğin arşivde olduğu doğrulanır. `sonGeriYukleme()` şunu döndürür: `{ eklenen, korunan, yedekteki, yenidenSifrelendi }`. SEYİR sayısı paketlenen anlık görüntüden alınır. |
| ERG-04 | `docs/yerel-yedek.js` | Yeni **ek yedek** `TAMGA-EK-<gün>.tamgaek` olarak yüklenir. `yedek-sifre.js` kabını ve SEYİR ile aynı anahtarı kullanır; anahtar yoksa alınmaz. İçeriği: beyaz listedeki tercihler, yalnız cihazda duran kullanıcı içerikleri, arşivin şifresiz ("public") kayıtları ve giden kutusu. Envanter §2'de. |
| Giden kutusu | `docs/yerel-yedek.js` | Uygulama, canlı merkezi yazıcıyı `TAMGA.yedek.yaziciBagla(gonder)` ile bağlar (B3). Bu çağrı tek canlı istemciyi kurar ve giden kutusu kaynağı olarak kaydeder; aynı gönderici ikinci kez bağlanırsa aynı istemci döner, başka bir gönderici reddedilir. Canlı istemci bağlandıktan sonra `kaynakEkle` reddedilir. `kaynakEkle` yalnız test ve özel kaynak içindir. Hiçbiri bağlanmamışsa IndexedDB `tamga-islem` günlüğü, hiç gönderim yapmayan pasif bir istemciyle okunur. |
| F1 | `docs/yerel-yedek.js` | Ek yedeğin geri yükleme sırası: önce bütün içerik denetlenir, sonra giden kutusu `yedektenYukle` ile yüklenir. Bu adım çakışmada `KIMLIK_ICERIK_FARKLI` verir ve hiçbir şey yazmaz; ek yedeğin geri kalanı da yazılmaz. Ardından açık kayıtlar yalnız eklenir. Tercihler yalnız cihazda yoksa yazılır; cihazdaki değer korunur. |
| Kurtarma zinciri | `docs/yerel-yedek.js` `budamaPlani` | Bir çalıştırmanın üç dosyası `cift` ile bağlanır. Tutulan her şifreli SEYİR ya da ek yedeğinin anahtarı, aynı çalıştırmanın arşiv yedeğindedir (ERG-63); o arşiv yedeği budanmaz. `cift` bilgisi olmayan eski dosyalarda aynı gün, öncesindeki en yeni arşiv tutulur. Ek yedek alınamayan gün ek yedekler budanmaz. B1 kuralı (SEYİR atlanınca hiç budama yok) sürer. |

## 2. ERG-04 envanteri

Yedekte: `tamga:tema:v1`, `tamga:merkez:v1`, `tamga:kurultay-kisayollari:v1`, `tamga:devlet:ulke`, `tamga:radar:kategori`, `tamga:cv:v1`, `tamga:tb`, `bjk:sport`, `bjk:season:f|b`, `tamga:saglik:kisi`, `tamga:adim:hedef`, `tamga:baloncuk:v1`, `tamga:skart-sira:v1`, `tamga:harcamalar:gorsel:v1`.

Yedekte, yalnız cihazda duran kullanıcı içeriği olarak: `tamga:life:v1`, `tamga:yerler:v1`, `tamga:spor:kayitlar:v1`, `tamga:radar:gecmis:*`, `tamga:defterdar:otomatik-odemeler:v1`, `tamga:garaj:ozel-fotograflar:v1`. Bunlar şifreli kaba girer.

Bilerek dışarıda:
- Cihaza özgü durum: yedek durumu, yedek anahtarının açık kopyası.
- Önbellekler: Health Connect, hava, haber, kur, logo önbelleği (logoların asıl kaydı arşivde).
- Kullanım istatistiği.
- Eski SEYİR listesi: IndexedDB'ye taşındı, SEYİR yedeğinde.
- Günlük ilaç işareti.
- `sessionStorage` anahtarları.

`scripts/ip3b-yedek.test.mjs`, `docs/*.js` içindeki her `tamga:`/`bjk:` anahtarının sınıflandırıldığını denetler. Sınıflandırılmamış yeni bir anahtar testi düşürür (AGENTS kural 9).

**Ek yedeğin kapsamadığı yerel depolar (bilgi; başka sahipler):**
- Android `trips.json` (GARAJ yolculuk kaydı, `TripStore.kt`) ve `WidgetPrefs`: Gemini. Kullanıcı verisi olan `trips.json` hiçbir yedekte değil. Öneri: `Android.tripsJson()` köprüsü ve aynı kaynak kaydıyla ek yedeğe katılması.
- KASA `vault.json`: kendi şifreli dışa aktarımı var. Bilerek dışarıda.
- `tamga-islem` içindeki doğrudan yol (merkezi olmayan) kayıtları: bugün bağlı değil. Bağlanırsa aynı kaynak kaydıyla eklenmeli.

## 3. Modül bazlı ve tam geri yükleme değerlendirmesi

Bugün üç bağımsız birim var:
1. **Arşiv:** parolayla açılır. Önce bütün kayıtlar denetlenir, sonra tek işlemde yalnız eksikler eklenir. Boş arşive başka profilin yedeği yeniden şifrelenerek alınır (ERG-64).
2. **SEYİR:** birleştirir. Eksik gezi ve fotoğraf eklenir, kişi listeleri birleşir.
3. **Ek yedek:** tercihler, açık kayıtlar ve giden kutusu ayrı ayrı seçilebilir.

Tam geri yükleme sırası arşiv → SEYİR → ek yedektir. Arayüz bu sırayı yazıyor; SEYİR ve ek yedek, arşivdeki anahtarla açılır.

- **Modül bazlı arşiv geri yüklemesi uygulanabilir.** Kayıtlar `scope` taşır ve geri yükleme zaten her kaydı çözüp denetliyor. `restoreBackup(dosya, parola, { scope: ['kasa/'] })` biçiminde bir süzgeç, yalnız ekleme kuralıyla güvenlidir. Dikkat edilecek bağımlılıklar:
  - `kunye/*` kayıtlarındaki `values.seyirId` (SEYİR),
  - BÖRÜ belgelerinin `documentKey` bağları,
  - `sistem/yedek-anahtari`: SEYİR ve ek yedek için her modül geri yüklemesinde birlikte alınmalı,
  - ekler (kaydıyla birlikte).

  Öneri: süzgeçli geri yükleme, anahtar kaydını her zaman katan bir bağımlılık haritasıyla gelsin (İP-3c adayı).
- **"Geri sarma" (cihazdakini yedekteki duruma döndürme) önerilmez.** Daha yeni kayıtları siler; kural 2 ve 9 ile çelişir. Tam geri dönüş yalnız boş profile geri yüklemeyle yapılır.
- Google E-Tabloları bu yedeğin kapsamında değil; tablolar Google'da ve Drive sürüm geçmişinde durur. Yedeğe yalnız gönderilmemiş işlemler (giden kutusu) girer.

## 4. ERG-02 / ERG-52 · Parçalı ve artımlı yedek: sonraki aşama planı

**Sorun.** Her gün tam dosya yükleniyor (arşiv ≤ 64 MB, SEYİR ≤ 512 MB). Fotoğraf arttıkça süre, kota ve yarıda kesilme riski büyüyor. Yarım yükleme bugün güvenli: dosya başarılı sayılmıyor, budama yapılmıyor. Ama her gün baştan başlıyor.

**Tasarım.**
1. **Paket deposu.** Drive'daki "TAMGA Yedek/parcalar/" altında değişmeyen şifreli paketler durur. Arşiv kayıtları zaten kayıt başına şifreli olduğundan bir kaydın `(id, revision)` çifti doğal bir artım birimidir. Fotoğraflar değişmez, kimlikle bir kez yüklenir. Küçük kayıtlar 4 MB'lık paketlerde toplanır; Drive'da dosya sayısı patlamaz.
2. **Paket adı.** İçerik özeti doğrudan ad olmaz; yoksa aynı içerik dışarıdan tanınabilir. Ad, yedek anahtarından türetilen bir anahtarla HMAC-SHA256 olur. `appProperties` içine yalnız boyut ve sayı yazılır.
3. **Günlük manifest** (`.tamgaman`, TAMGAYK1 kabında). Her kayıt ya da fotoğraf için paket adı, ofset ve uzunluk tutar. Manifest **en son** yüklenir ve işlemin onay noktasıdır. Manifesti yazılmamış bir çalıştırma geçersizdir; artık paketleri sonraki budama toplar.
4. **Kesintiden dönüş.** Paket yüklemesi idempotenttir: aynı ad ve boyut Drive'da varsa atlanır. Kesintili (resumable) oturum yarıda kalırsa ertesi çalıştırma eksik paketlerden devam eder.
5. **Budama (işaretle ve süpür).** Tutulan manifestlerin başvurduğu paketler tutulur, diğerleri çöp kutusuna taşınır; kalıcı silme yok. Bugünkü kurallar (son 7 + 12 ay, veri kaybı belirtisinde dur, B1, `cift` zinciri) manifestlere uygulanır.
6. **Geçiş.** İkili yazım dönemi olur: haftada bir tam `.tamgayerel` v1 ve `.tamgaseyir` yazılmaya devam eder; eski uygulama ve kurtarma yolu bozulmaz. v1 okuyucuları hiç kaldırılmaz.
7. **Kabul testleri.**
   - Yeni biçimler için altın örnekler (F7 manifest, F8 paket).
   - Kesinti provası: her adımda kesip yeniden başlatma.
   - Paket bozulması: yalnız etkilenen kayıtlar raporlanır, geri kalanı geri yüklenir.
   - İkili yazımda v1 ve v2'nin aynı içeriği verdiğinin denetimi.
   - Budamanın, tutulan bir manifestin paketini asla silmediği denetimi.
   - `yedek-guvenlik.test.mjs` geri yükleme provası.

**Aşamalar.** (A) sentetik prototip ve testler; (B) ikili yazım, varsayılan v1; (C) varsayılan v2, haftalık v1 sürer. Sahip Claude; sürüm ve yayın entegrasyonu ChatGPT. Android değişikliği gerekmez.

## 5. Testler

- `scripts/ip3b-yedek.test.mjs`: 16 test.
  - ERG-03 (3), ERG-04 (5), F1 (1), zincir (3), bozuk/eksik/yarım/eski sürüm (4).
  - Sahte ortama `sheets-yazim.js` ve `merkezi-yazici.js` eklendi.
- Tüm takım: 378 test. Mevcut 362 testin hiçbiri değiştirilmedi.
- Bozma provası:
  - İP-3b öncesi `yerel-arsiv.js` ile 5 test düşüyor.
  - İP-3b öncesi `yerel-yedek.js` ile 12 test düşüyor.
  - Zincir kuralı kapatılınca 3 test düşüyor.
  - Açık kayıtlar giden kutusundan önce yazılınca F1 dahil 2 test düşüyor.

## 6. Telefonda denenecekler

1. Arşiv açıkken "Şimdi Drive'a yedekle": `.tamgaek` yüklenmeli, kartta "ek yedek (n tercih)" görünmeli.
2. Yeni kurulum. Önce arşiv, sonra SEYİR, sonra "Tercihler ve bekleyen işlemler" geri yüklenir. Tema, kayıtlı yerler ve yaşam listeleri gelmeli; cihazda önceden seçilmiş tema korunmalı.
3. Büyük bir ekstre kaydı (150 KB üstü) olan arşivin yedeği yeni profile geri yüklenmeli.

## 7. Entegrasyon notu (ChatGPT)

- `docs/yerel-arsiv.js` ve `docs/yerel-yedek.js` değişti. `index.html` ve `sw.js` içinde `yerel-arsiv.js?v=4→5`, `yerel-yedek.js?v=3→4` olmalı; önbellek adı +1.
- Yeni script yok.
- İP-2c, merkezi yazıcıyı etkinleştirdiğinde istemciyi kendisi kurmaz; `const istemci = TAMGA.yedek.yaziciBagla(gonder)` çağırır (B3, PR #8). Böylece uçuştaki istekler de F1 denetimine girer. Bağlanmazsa pasif okuyucu `tamga-islem` günlüğünü kullanır; ama yoldaki istekleri göremez.
