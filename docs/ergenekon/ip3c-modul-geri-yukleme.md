# İP-3c · Seçili modülleri geri yükleme

Sahip: Claude · `tamga-3-claude` · taban `tamga-development` a7be0c7. Değişen kaynaklar: `docs/yerel-arsiv.js`, `docs/yerel-yedek.js`.

Değişmeyenler:
- Arşiv, SEYİR ve ek yedek biçimleri.
- Seçimsiz tam geri yükleme (`restoreBackup`): koduna dokunulmadı.
- KASA kayıtları, Android dosyaları ve İP-2c dosyaları.

## 1. Akış

1. **Plan** (`localArchive.geriYuklemePlani(dosya, yedekParolası, { moduller, seyirVar })`) salt okunurdur ve hiçbir şey yazmaz. Plan çıkması için:
   - Bu cihazdaki arşivin açık olması gerekir. Hem çakışmaları okumak hem kayıtları cihazın anahtarıyla yeniden şifrelemek için.
   - Yedeğin tamamı doğrulanır: parola, her kaydın şifresi, kimlik/sürüm, ekler. Bozuk tek bir kayıt varsa plan çıkmaz.
   - **Seçim** zorunludur. `undefined`, boş dizi ya da `MODULLER` dışı bir değer (ör. `kasa/belgeler`, `KASA`) hata verir; tam geri yüklemeye dönüşmez.
   - **Modül sınırı** kapsamın ilk parçasıdır ve tam eşleşir: `kasa` → `kasa` ve `kasa/…`; `kasaeski/…` dahil olmaz.
   - **Sayım:** modül başına eklenecek, korunacak (aynı kimlik ve sürüm cihazda var), çakışan ve ek dosya sayısı. Ekler kaydıyla birlikte zorunlu olarak gelir.
   - **Çakışma** iki durumda oluşur:
     - aynı kimlik cihazda farklı sürümde;
     - aynı kapsam ve `documentKey` cihazda başka bir kimlikte. BÖRÜ randevu taslakları (`ajanda/boru-taslak`) ve BÖRÜ gebelik kontrolleri bu anahtarla tekilleşir; ikinci kopya, onay ve takvim akışında mükerrer üretirdi.
   - **KÜNYE–SEYİR:** eklenecek `kunye/*` kayıtlarında `values.seyirId` varsa ziyaretin cihazdaki SEYİR'de olması gerekir. Yoksa "eksik bağımlılık" verilir; öneri önce SEYİR yedeğini geri yüklemektir. Denetleyici yoksa ya da SEYİR okunamazsa "doğrulanamadı" sayılır; boş liste sayılmaz.
   - **Ek modül:** seçilen modüllerin dışında kalıp cihazda olmayan `sistem/yedek-anahtari` kayıtları öneri olarak gösterilir; bunlar SEYİR ve ek yedekleri açan anahtarlardır. Onaysız eklenmez, cihazdaki anahtarlar ezilmez.
   - **Önizleme (C2):** yalnız sayılar, modül adları ve çakışma nedeni gösterilir. Kayıt başlıkları, içerikler ve JWK plan nesnesine girmez; çakışan kayıt da modül adıyla gösterilir. Test bunu denetler.
2. **Onay** (`planiUygula(plan, { ekModuller })`):
   - Plan bu oturumda üretilmiş, uygulanmamış ve `uygulanabilir` olmalı.
   - Onaylanan ek modül planda bulunmalı.
   - Arşiv oturumu plandakiyle aynı olmalı; kilitlenip açılmışsa yeniden plan gerekir.
   - **C1:** KÜNYE–SEYİR bağları onayda yeniden denetlenir. Bağlı ziyaret kaybolduysa ya da SEYİR okunamıyorsa hiçbir kayıt yazılmaz.
   - Tek IndexedDB işleminde hedef yeniden denetlenir: profil tuzu, kayıtların `kimlik:sürüm` izi ve ek dosya kimlikleri. Değiştiyse hiçbir şey yazılmaz.
   - Yalnız eksikler eklenir; mevcut kayıt hiçbir koşulda güncellenmez.
   - Aynı plan ikinci kez uygulanmaz; eşzamanlı ikinci onay da reddedilir. Yeni plan çıkarılırsa önceki eklemeler "korunacak" görünür, mükerrer oluşmaz.

Arayüz: Kasa › Yedekleme › Drive'daki yedekler › "Seçili modülleri geri yükle". Yedek seçilir, parola girilir, modüller işaretlenir, "Planı göster" basılır. Plan tablosu ve varsa çakışmalar, eksik bağımlılıklar ve ek modül onayı gösterilir; ardından "Onayla ve eksikleri ekle".

## 2. Atomik olmayan noktalar ve kesintiden devam

| Nokta | Durum | Devam yolu |
| --- | --- | --- |
| Plan ile onay arası | Ayrı adımlar. Arada cihaz arşivi değişebilir. | Onayda iz denetimi. Değiştiyse yazılmaz; plan yeniden çıkarılır. |
| Yeniden şifreleme (onayda, yazımdan önce) | Bellekte. Kesilirse hiçbir şey yazılmamıştır. | Aynı plan yeniden denenebilir (test). |
| SEYİR bağı denetimi ile yazım arası | SEYİR ayrı veritabanında; arşiv işlemiyle aynı işleme alınamaz. Onayda yeniden denetlenir (C1); kalan pencere milisaniyelerdir. | Bağ kopuksa KÜNYE görünümü kaydı SEYİR'siz gösterir, veri kaybolmaz; SEYİR geri yüklenince bağ kendiliğinden çözülür. |
| Kayıt ve ek yazımı | Tek IndexedDB işlemi; kesintide tarayıcı geri alır. | Yeni plan; eklenmiş bir şey yoktur. |
| Arşiv, SEYİR ve ek yedek | Üç ayrı birim; birbirine göre atomik değil. | Sıra: modüller → SEYİR → (gerekirse) KÜNYE yeniden planlanır → ek yedek. Her adım yalnız ekler; tekrar güvenlidir. |
| Uygulama kapanırsa | Plan bellektedir, kaybolur. | Yeniden plan; yalnız eksikler görünür. |

Sınama ortamı notu: `scripts/yedek-ortam.mjs` içindeki sahte IndexedDB, eşzamanlı yazma işlemlerini sıraya koymaz; gerçek IndexedDB koyar. Eşzamanlı onay koruması bu yüzden IndexedDB'ye değil, plan düzeyindeki işarete dayanır ve testi buna göre yazıldı.

## 3. Sınananlar

`scripts/ip3c-modul.test.mjs` 12 test içerir (C1 ve C2 dahil):
- salt okunur plan, seçim kuralları, kilit;
- farklı parolalı dolu cihaz, sınır eşleşmesi, ekin yeniden şifrelenmesi, önizlemede anahtar olmaması;
- tekrar ve eşzamanlı onay;
- ek modül onayı ve onaylanan anahtarla SEYİR ve ek yedeğin açılması; F1 çakışmasında ek yedekten yazım olmaması;
- sürüm ve `documentKey` çakışması;
- KÜNYE–SEYİR bağı (eksik, okunamadı, denetleyicisiz, SEYİR gelince uygulanır);
- hedef değişimi ve kilit;
- yarım kalan uygulama ve yeniden deneme;
- bozuk ve eki eksik yedek, yanlış parola, 3 MB'lık kayıt;
- kalıcı F1 ve F4 örnekleri.

Eski altı biçim, B1–B3 ve 4 MB sınırı mevcut İP-3a ve İP-3b testlerinde de sürüyor.

Bozma provası: modül sınırı, belge anahtarı, hedef izi, SEYİR bağı, tekrar uygulama ve seçim denetimi tek tek kapatıldığında ilgili testler düşüyor.

## 4. Ek yedek sözleşmesi · Gemini ile koordinasyon (öneri; bu PR'da değişiklik yok)

İP-4b'deki yolculuk okuma sözleşmesi hazır olduğunda `.tamgaek` için önerilen alan:

```json
"yolculuklar": { "tur": "tamga-yolculuklar", "surum": 1, "kayitlar": [ { "id": "…", "…": "TripStore alanları" } ] }
```

- `ek.surum` 1 kalır. Alan isteğe bağlıdır; eski okuyucu yok sayar, yeni okuyucu yoksa boş sayar.
- Yalnız `tripsBackupEnabled` açıkken yazılır.
- Okuma hatasında alan yazılmaz ve ek yedek atlanır (`ekAtlandi`); B2 gereği budama durur. Boş liste ile okunamayan dosya ayrı tutulur.
- Geri yükleme yalnız kimlik temelinde ekler. Belirsiz eşleşmeler incelemeye ayrılır; Android tarafı `Android.tripsMerge(json)` sonucunu `{ eklenen, korunan, inceleme }` olarak döndürür.
- Koordinatlar günlüğe ve önizlemeye çıkmaz.

Alan adları ve köprü imzası Gemini onaylayınca ayrı bir PR'da eklenecek.

## 5. Telefonda denenecekler

1. Dolu bir cihazda arşiv açıkken eski bir Drive yedeğinden yalnız KASA:
   - plan tablosu görünmeli;
   - onaydan sonra belgeler açılmalı;
   - diğer modüller değişmemeli.
2. Yalnız ACUN seçilip bağlı SEYİR ziyareti eksikken: "Eksik bağımlılık" görünmeli ve düğme çıkmamalı.
3. Planı gösterdikten sonra başka bir sekmede not ekleyip onaylamak: "Arşiv plandan sonra değişti" görünmeli.

## 6. Entegrasyon notu (ChatGPT)

`yerel-arsiv.js?v=5→6`, `yerel-yedek.js?v=4→5`, önbellek adı +1. Yeni script yok.
