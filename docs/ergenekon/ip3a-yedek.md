# İP-3a · Yedek güvenliği (ERG-01, ERG-63, ERG-64, ERG-65)

Sahip: Claude · `tamga-3-claude`. Yedek dosya biçimleri değişmedi; eski okuyucuların hiçbiri kaldırılmadı.

## Değişiklikler

| Kod | Dosya | Davranış |
| --- | --- | --- |
| ERG-01 | `docs/yerel-yedek.js` | Şifreleme anahtarı yoksa (ya da `yedekSifre` yüklenmemişse) SEYİR **şifresiz yüklenmez**. O gün SEYİR yedeği atlanır, Drive'daki önceki SEYİR yedekleri korunur, `uyari` OTAĞ yedek göstergesinde ve Kasa › Yedekleme kartında görünür. Arşiv yedeği her durumda alınır. |
| ERG-63 | `docs/yerel-yedek.js` | `anahtarHazirla`, `exportBackup`'tan **önce** çağrılır. Arşiv açıkken SEYİR'i şifreleyecek açık anahtarın özel yarısının arşivde kayıtlı olduğu doğrulanır; değilse SEYİR atlanır. |
| ERG-64 | `docs/yerel-arsiv.js` | Başka profile ait yedek, yalnız **boş** arşive alınır: dosya eki ve şifresiz kayıt yok, şifreli kayıtların hepsi kendiliğinden üretilen `sistem/yedek-anahtari`. Arşivin açık olması gerekir. Yedekteki kayıtlar ve ekler bu cihazın oturum anahtarıyla yeniden şifrelenir; profil, parola ve cihazın kendi anahtarı değişmez. Okuma ile yazma arasında arşiv değişirse hiçbir şey yazılmaz. Dolu arşivde eski ret sürer. `localArchive.sonGeriYukleme()` → `{ eklenen, yenidenSifrelendi }`. |
| ERG-65 | `scripts/ornekler/eski-yedek/` | Altı eski biçimin kalıcı yapay örnekleri ve `ozet.json` (SHA-256). Üretici `scripts/ornekler/eski-yedek-uret.mjs`; testler üreticiyi çalıştırmaz. |

## Örnekler

| Dosya | Biçim | Okuyucu |
| --- | --- | --- |
| `f1-arsiv.tamgayerel` | `tamga-yerel` v1 (3 not, 1 ekli belge, SEYİR anahtarı) | `yerel-arsiv.js` `restoreBackup` |
| `f2-seyir-sifresiz.tamgaseyir` | TAMGASY2, şifresiz (2.26 öncesi) | `seyir-archive.js` `unpack` |
| `f3-seyir-tek-gezi.json` | `tamga-seyir-backup-v1` | `seyir-archive.js` `unpackLegacy` |
| `f4-seyir-sifreli.tamgaseyir` | TAMGAYK1 v1 + TAMGASY2, anahtar F1'de | `yedek-sifre.js` `seyirAc` |
| `f5-kasa-vault.json` | KASA `vault.json` v1 (`iter`) | `VaultActivity.kt` (JS başvuru çözücüsü + kaynak sözleşme denetimi) |
| `f6-seyir-localstorage.json` | `tamga:seyir:trips:v1` dizisi | `seyir-store.js` ilk açılış göçü |

F5 yalnız biçim örneğidir; KASA kayıtlarına ve Kotlin okuyucusuna dokunulmadı.

## Testler

`scripts/ip3a-yedek.test.mjs` (15 test) ve ortak sahte ortam `scripts/yedek-ortam.mjs` (sürüm yükseltmeli IndexedDB, Drive). Eski `yerel-yedek.js` ile ERG-01/63 testlerinin dördü, eski `yerel-arsiv.js` ile ERG-64 testlerinin dördü düşer.

## Telefonda denenecekler

1. Arşiv kilitliyken ve `tamga:yedek:anahtar:v1` yokken “Şimdi Drive'a yedekle”: yalnız `.tamgayerel` yüklenmeli, kartta “SEYİR yedeği bugün alınmadı” uyarısı görünmeli.
2. Arşiv açıkken yedek: `.tamgaseyir` şifreli (`sifreli=1`).
3. Yeni kurulumda önce parola oluşturup sonra Kasa › Yedekleme'den eski arşiv yedeğini geri yükleme: kayıtlar gelmeli, kilit yine yeni parolayla açılmalı, eski SEYİR yedeği açılmalı.

## Entegrasyon notu (ChatGPT)

`docs/yerel-yedek.js` ve `docs/yerel-arsiv.js` değişti: `index.html` / `sw.js` içindeki `?v=` değerleri ve önbellek adı entegrasyonda artırılmalı. `docs/tamga-icerik.js` içindeki yerel yedek formu (`case 'restore'`) değiştirilmedi; ERG-64 yolunda parola değişmediği için mevcut ileti doğru kalır.
