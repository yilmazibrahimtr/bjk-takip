# Eski kayıtların kimlikli yapıya güvenli göçü (İP-2b)

**Kapsam:** IDS.car › `Yakıt` ve IDS.fin › `Harcamalar`. Aynı yöntem sonra Onay kuyruğu, Randevular ve diğer yazılabilir sayfalara uygulanır.
**Araç:** `scripts/goc-plani.mjs` içinde planlayıcı `gocPlani` ve uygulayıcı `gocUygula`. Sentetik testler `scripts/ip2b-kabul.test.mjs` içinde `Göç ·` ile başlar.
**Uygulama:** Merkezi yazıcı kilidi altında, Apps Script'te. Pilot ChatGPT sorumluluğundadır. Gerçek veriye ancak ürün sahibi onayından sonra uygulanır.

## İlkeler

- **Sütunlar yalnız sona eklenir:** `Durum`, `Kimlik`, `Bağlantı`, `Sürüm`. Araya sütun girmez, var olan formül başvuruları kaymaz.
- **Kimlik yalnız boş hücreye yazılır.** Ön ekler: `YK` (Yakıt), `HR` (Harcamalar). Kimlik alan satıra `Sürüm = 1` de yazılır.
- **Parmak izi:** Her satır için kimlik dışı içeriğin özeti planda saklanır. Uygulamada satır değişmişse o satır atlanır ve raporlanır.
- **Eski not bağlantı değildir:** `GARAJ yakıt #N` notu bağlantı sayılmaz. Bağlantı yalnız şu durumda kurulur:
  - `giderEsle` sonucu `tam`, yani tarih, kart ve ekstre tutarı birebir tutan tek aday var
  - eşleşme bire birdir: bir gider tek yakıta gider
  - tarih, kart ve tutarı aynı başka bir yakıt yoktur
- **Elle inceleme:** Aşağıdaki durumlar inceleme listesine düşer; hiçbiri otomatik bağlanmaz:
  - `belirsiz`
  - `coklu`
  - iki yakıtın aynı gideri göstermesi (`cift-sahip`)
  - yinelenen kimlik (`kimlik-tekrar`)
- **Bağlantı iki yönlüdür:**
  - Gider satırında `Bağlantı = yakıt Kimlik`'i.
  - Yakıt satırında `Bağlantı = gider Kimlik`'i; bu "gider istendi" işaretidir.
  - Gideri olmayan eski yakıt işaretsiz kalır ve eksik işlem sayılmaz.
- **Tekrar güvenli:** İkinci kez çalıştırılan plan boş çıkar.

## Adımlar

1. **Yedek:** Her iki tablonun Drive kopyası alınır. Telefon yedeği akışı değişmez.
2. **Kuru çalıştırma:** `gocPlani` yalnız okur. Çıktı:
   - eklenecek sütunlar
   - kimlik atanacak satırlar
   - kurulacak bağlantılar
   - inceleme listesi ve sayısal özet

   Çıktı ürün sahibine sunulur.
3. **Onay:** Ürün sahibi planı ve inceleme listesini onaylar. İnceleme satırları için karar elle verilir.
4. **Kopyada prova:** Gerçek tablo kopyasında uygulanır (T10 ile aynı yöntem). Sonra doğrulanır:
   - satır sayısı aynı
   - formüller etkilenmemiş
   - ikinci plan boş
   - bağlantılar `sayim` ile tutarlı
5. **Sessiz pencere:** Uygulama sırasında tabloda elle sıralama, ekleme ya da silme yapılmaz. Gerekirse filtre görünümü kullanılır. Bu adım yardımcı önlemdir; asıl güvence parmak izidir.
6. **Uygulama:** `gocUygula` merkezi yazıcı kilidi altında çalışır, sırayla:
   - başlıklar sona yazılır
   - kimlikler yazılır (`Sürüm` boşsa 1)
   - bağlantılar yazılır: önce gider `Bağlantı`'sı, sonra yakıt işareti

   Uymayan satır atlanır; atlananlar raporlanır.
7. **Doğrulama:**
   - Plan yeniden çalıştırılır ve boş çıkmalıdır; kalan maddeler inceleme listesidir.
   - Kimlik tekrarı olmamalıdır.
   - Gider `Bağlantı`'ları tek yakıtı göstermelidir.
   - Formül sütunlarında hata değeri olmamalıdır.
8. **Geçiş:** Göç doğrulandıktan ve merkezi yazıcı hazır olduktan sonra koordinatör kararıyla GARAJ yeni yolu açılır (`TAMGA.ERG_MERKEZI_YAZICI`). O zamana kadar `kisisel.js` eski yolu yalnız birebir eşleşmede siler ya da düzenler.

## Geri dönüş

- **Kimlik ve bağlantılar:** Yalnız boş hücrelere yazılır; başka hücreye dokunulmaz. Geri almak gerekirse eklenen sütunlar boşaltılır, veri satırları değişmez.
- **Sütun ekleme:** Sona eklendiği için mevcut formülleri ve uygulama okumalarını bozmaz.
- **Yarıda kesilme:** Uygulayıcı tekrar güvenlidir; kaldığı yerden yeniden çalıştırılır.

## Bilinen sınırlar

- Sessiz pencerede bile Sheets arayüzünden yapılan düzenleme kilide uğramaz. Plan ile uygulama arasında değişen satır atlanır ama okuma ile yazma arasındaki çok kısa pencere sıfır değildir. Uygulamadan sonraki doğrulama adımı bu yüzden zorunludur.
- Eski notu eskimiş ve alanları eşleşmeyen giderler (örneğin elle değiştirilmiş tutar) otomatik bağlanmaz; inceleme listesinden elle karar verilir.
