# Merkezi yazıcı sözleşmesi (sözleşme 1)

Karar A2: TAMGA'nın E-Tablo yazımları Apps Script üzerindeki merkezi yazıcıdan geçer. Okumalar doğrudan Sheets REST ile sürer.

- İstemci: `docs/merkezi-yazici.js` (`TAMGA.merkeziYazici.istemci`).
- Kurallar: `docs/sheets-yazim.js` çekirdeği (`kilitli: true`).
- Başvuru sunucusu: `scripts/merkezi-yazici-sunucu.mjs` (sentetik). Apps Script sürümü ChatGPT sorumluluğunda.
- Testler: `scripts/sheets-yazim.test.mjs` içinde `Merkezi ·` ile başlayanlar.

## İstek

```json
{ "sozlesme": 1, "istekNo": "ekle|fin|Harcamalar|HR-…", "islem": "ekle",
  "tablo": "fin", "sayfa": "Harcamalar", "kayitlar": [{ "Kimlik": "HR-…", "Tarih": 46375 }] }
```

| islem | Alanlar |
|---|---|
| `durum` | yok. Bağlantı ve sürüm denetimi; yarım işlemleri de tamamlatır |
| `ekle` | `tablo`, `sayfa`, `kayitlar[]` (her kayıtta `Kimlik`) |
| `guncelle` | `tablo`, `sayfa`, `kimlik`, `degisenler`, **zorunlu** `surum` (tam sayı ≥ 1), isteğe bağlı `beklenen` |
| `sil` | `tablo`, `sayfa`, `kimlik`, **zorunlu** `surum`, isteğe bağlı `beklenen`. Silme `Durum = Silindi` işaretidir |
| `bagliEkle` | `kaynak {tablo, sayfa, kayit}`, `hedef {tablo, sayfa, kayit}`. Hedefin `Bağlantı` değeri kaynak kimliği olur |
| `bagliGuncelle` | `kaynak {tablo, sayfa, kimlik, surum, degisenler}`, `hedef {tablo, sayfa, surum, degisenler, kimlik?}`. İki sürüm zorunlu; `Kimlik`, `Sürüm`, `Bağlantı` değiştirilemez (İP-2b, yakıt düzenleme) |
| `bagliSil` | `kaynak {tablo, sayfa, kimlik, surum, beklenen?}`, `hedef {tablo, sayfa, surum, kimlik?, beklenen?}`. İki sürüm zorunlu; `hedef.kimlik` verilirse bağlı kaydın kimliği o olmalı |

- `tablo` sunucudaki kısa addır: `car` (IDS.car) ve `fin` (IDS.fin). Her ad ayrı bir spreadsheetId'ye bağlanır.
- Tarih ve saat seri sayı olarak gönderilir.
- `istekNo` işlemin kararlı anahtarıdır; aynı işlem her yeniden gönderimde aynı `istekNo`'yu taşır.

## Yanıt

```json
{ "sozlesme": 1, "istekNo": "…", "ok": true,  "sonuc": { "durum": "eklendi", "surum": 2 } }
{ "sozlesme": 1, "istekNo": "…", "ok": false, "kod": "CAKISMA", "mesaj": "…", "ek": { "farkli": ["Sürüm"] } }
```

- `sonuc.durum` değerleri: `eklendi`, `zaten-var`, `uzlasildi`, `guncellendi`, `degismedi`, `hazir`.
- Yanıt hiç gelmezse (zaman aşımı, yürütme kesildi) istemci isteği giden kutusunda tutar ve aynı `istekNo` ile yeniden gönderir.

| Kod | İstemci | Anlam |
|---|---|---|
| `MESGUL`, `SUNUCU_HATASI`, `BELIRSIZ`, `YARIM`, `BEKLEMEDE` | yeniden gönderir | Hiçbir şey yazılmadı ya da yarım iş sunucu günlüğünde |
| `CEVRIMDISI` | kuyrukta tutar, deneme saymaz | İstek ağa hiç çıkmadı (istemci tarafı sınıf) |
| `FORMUL_BEKLIYOR` | yeniden gönderir | Kayıt yazıldı, formül aktarımı doğrulanamadı; sunucu yeniden dener |
| `DOGRULAMA_HATASI` | göndermez | Alan doğrulaması (ör. litre ≤ 0); hiçbir şey yazılmadı |
| `KIMLIK_ICERIK_FARKLI`, `CAKISMA`, `BULUNAMADI`, `COKLU_ESLESME`, `BAGLANTI_YOK`, `BAGLANTI_COKLU`, `BAGLANTI_UYUSMAZ`, `HEDEF_KIMLIK_YOK`, `HEDEF_KIMLIK_COKLU`, `SURUM_SUTUNU_YOK`, `KAYMA`, `KISMI`, `KESIN_HATA` | göndermez, kullanıcıya gösterir | Kesin ret |
| `SOZLESME_UYUMSUZ`, `ISTEK_GECERSIZ`, `TABLO_BILINMIYOR` | göndermez | Sürüm ya da istek hatası |

## Sunucu kuralları (Apps Script'te uyulması gerekenler)

1. Her istek `LockService.getScriptLock()` altında işlenir. Kilit zamanında alınamazsa hiçbir şey yazmadan `MESGUL` döner. Kilit `finally` içinde bırakılır.
2. Kilit alınınca önce sunucu günlüğündeki yarım işlemler tamamlanır, sonra istek uygulanır. Ayrıca zamanlanmış bir tetikleyici `durum` ile aynı işi yapabilir.
3. Ekleme: kilit altında Kimlik sütunu okunur.
   - Kayıt yoksa eklenir.
   - Kayıt varsa ve gönderilen hücreler aynıysa `zaten-var` ya da `uzlasildi` döner.
   - Kayıt var ama içerik farklıysa `KIMLIK_ICERIK_FARKLI` döner.
   - Geç ulaşan bir istek de bu denetimden geçer; mükerrer satır oluşmaz.
4. Güncelleme ve tekil silme: kayıt kimlikle bulunur.
   - `surum` zorunludur; istemci dışından gelen sürümsüz istek de sunucuda `ISTEK_GECERSIZ` ile reddedilir.
   - İstekteki `surum` tablodakinden farklıysa `CAKISMA` döner; sayfada `Sürüm` sütunu yoksa `SURUM_SUTUNU_YOK`.
   - Değer zaten uygulanmışsa yazım yapılmaz.
   - Yazımda `Sürüm` bir artar.
   - Satır numarası kimlik değildir.
5. Bağlı işlem: kaynak tek, bağlı kayıt tek ve bağlı kaydın kimliği bütün hedef sayfada tek ve dolu olmalı; aksi hâlde iki tarafa da yazılmaz. Bağlı silmede iki sürüm ve verildiyse bağlı kaydın kimliği **ilk yazımdan önce birlikte** doğrulanır; biri tutmazsa iki tabloda da sıfır yazım. Yarım kalan silmenin ikinci adımı da aynı sürümle beklenir; arada değişen gider sunucu tarafından tamamlanmaz. İki tablo arası adımlar önce sunucu günlüğüne (`_TAMGA İşlem` sayfası) yazılır. Yürütme kesilirse sıradaki yürütme kaldığı yerden tamamlar.
6. **Formül aktarımı (T10).** `values:append` formül taşımaz. Sunucu, `formuller` yapılandırmasındaki sütunlar için yeni satırlara kilit altında açık formül aktarımı yapar ve doğrular.
   - Aktarma: Apps Script'te `kaynak.copyTo(hedef, SpreadsheetApp.CopyPasteType.PASTE_FORMULA, false)`. Kaynak, aynı sütunda hedefin üstündeki en yakın formüllü satırdır; yeni eklenen satırlar kaynak olamaz.
   - Doğrulama, hücre başına:
     - `hedef.getFormulaR1C1() === kaynak.getFormulaR1C1()`
     - görünen değer `#REF!`, `#N/A`, `#VALUE!`, `#DIV/0!`, `#NAME?`, `#NUM!`, `#NULL!`, `#ERROR!` ile başlamamalı
   - Doğrulanamazsa `FORMUL_BEKLIYOR` döner (`ek.hatalar`: satır, sütun, neden). Kayıt yazılmış kalır, sunucu günlüğü tamamlanmaz. Sıradaki yürütme veri satırını bulur, yeniden eklemez ve formülü tekrar dener.
   - Formül sütunlarına istemci `null` gönderir; içerik karşılaştırmasına girmezler.
   - T10 canlı kopya bulgusu: Harcamalar yeni kaydı 1502., Yakıt yeni kaydı 602. satıra yazdı, formüller kendiliğinden taşınmadı, açık aktarımla 8/8 doğru uyarlandı. Sentetik karşılığı: `T10 ·` testleri.
7. **Bağlantı onarımı (K06).** Ekleme sırasında aynı kimlikte bir satır bulunabilir. Şu koşulların hepsi tutarsa yalnız `Bağlantı` yazılır ve `Sürüm` bir artar; başka her farkta `KIMLIK_ICERIK_FARKLI` döner:
   - kayıt tektir
   - farklı tek alan `Bağlantı`'dır
   - tablodaki `Bağlantı` boştur
   - kayıt silinmemiştir
8. **Alan doğrulaması.** Sunucu, doğrudan gelen istekleri de doğrular. Yakıt için kaynak `garajDefterdar.istekDogrula`; ihlalde `DOGRULAMA_HATASI` döner.
9. Otomatik geri alma yoktur. Satır kayması raporlanır (`KAYMA`, `ek.etkilenen`); geri alma yalnız kullanıcı onayıyla yapılır.
10. Eski sabit aralık ya da `firstEmpty` yoluna hiçbir arızada dönülmez.

## İstemci kuralları

- Belirsiz sonuç körlemesine yeniden gönderilmez. Yeniden gönderim sunucunun kimlik, içerik ve sürüm denetiminden geçtiği için güvenlidir.
- Aynı `istekNo` için yoldaki ya da giden kutusunda bekleyen gövde, alan sırasından bağımsız karşılaştırılır (`kararli`). Farklıysa ilk bekleyen gövde korunur, yeni istek `KIMLIK_ICERIK_FARKLI` ile reddedilir. Aynı içerikli tekrar aynı işleme bağlanır.
- Sürümsüz güncelleme ve silme ağa çıkmadan `ISTEK_GECERSIZ` ile reddedilir.
- İstek ağa hiç çıkmadıysa (`ulasmadi`: çevrimdışı, bağlantı reddi) `CEVRIMDISI` döner. Deneme sayılmaz, istek kuyrukta bekler.
- GARAJ yakıt işlemi (`garajDefterdar.yakitIslemi`) istemciyi `deneme: 1` ile kullanır; gizli yeniden gönderim yoktur. Sonucu doğrulanamamış işlem yalnız açık doğrulamayla sürdürülür, deneme sınırından sonra hiç gönderilmez (K14, K17). Ayrıntı: `ip2b-kabul-testleri.md`.
- Giden kutusu (`yedekVerisi` / `yedektenYukle`, tür `tamga-giden-kutusu`, sürüm 1) şifreli yedeğe girer (karar C). `yedekVerisi` çıktısı kayıt değerleri taşır; yalnız şifreli yedek katmanına (`yedek-sifre.js` kabı, `yerel-yedek.js`) verilir, düz metin olarak saklanmaz. Bağlantısı İP-2b'de yapılır; `yedek-guvenlik.test.mjs` geri yükleme provası geçmelidir.
- `yedektenYukle` önce bütün içeriği denetler: desteklenmeyen sürüm, gövdeyle uyuşmayan anahtar ya da geçersiz istek varsa hiçbir şey yazmadan `YEDEK_GECERSIZ` döner.
- `kisisel.js` bağlantısı İP-2b'dedir.

## Mutlak güvence verilemeyenler

- Sheets arayüzünden elle düzenleme, sıralama, satır ekleme ve silme kilide uğramaz. Filtre görünümü ve korumalı aralık uyarısı yardımcı önlem olarak kalır.
- Merkezi yazıcıyı kullanmayan yazıcılar (Claude zamanlanmış görevleri dahil) kilide uğramaz.
- Kilit altında bulma ile yazma arasında arayüzden sıralama yapılırsa kayma olasılığı çok küçük bir pencerede sürer. Durum raporlanır.
- Apps Script kotası ya da hizmet kesintisinde yazım durur. Veri kaybı olmaz, istek giden kutusunda bekler.

## Açık konular (ChatGPT pilotu)

- Uygulamanın Google girişiyle çağrı yolu: web uygulaması adresi mi, Apps Script API (`scripts.run`) mı.
- Çekirdeğin Apps Script V8'de doğrudan kullanılması (async/await davranışı) ya da kuralların aynen taşınması.
- Sunucu günlüğünün biçimi ve budaması (`_TAMGA İşlem`).
