# TAMGA — geliştirici ve yapay zekâ devir notu

Bu dosya, projeyi devralan geliştiricinin ya da yapay zekâ asistanının ilk okuması gereken yerdir. Depo **herkese açıktır**: buraya kişisel veri, parola, anahtar, kart/IBAN bilgisi yazılmaz.

## 1. Değişmez kurallar

1. `tamga-development` ortak entegrasyon dalıdır. ERGENEKON çalışmaları için §1.1’deki görev dallarını kullan. `main` dalı ve oradaki **Kafkas Kartalı** kurulumu (paket `com.bjk.takip`, `apk.yml`, `site.yml`) korunur, dokunulmaz.
2. TAMGA'nın mevcut Android ve web akışlarını koru. Özellikle **SEYİR arşivi** (telefondaki yerel IndexedDB/dosyalar) ve **Finans verileri** (Google E-Tablolar) asla silinmez, yapısı bozulmaz. Uygulamayı kaldırmayı ya da veri temizlemeyi önerme: yerel arşiv silinir.
3. Google ve imzalama sırları yalnızca GitHub Secrets'ta durur (`TAMGA_DEBUG_KEYSTORE` vb.). Koda, APK'ya, depoya sır yazılmaz.
4. Kart numarası, CVV, parola, IBAN, banka giriş bilgisi hiçbir dosyaya ya da E-Tabloya yazılmaz.
5. Kişisel veri koda girmez. Kariyer/kişisel bilgiler uygulamadaki **Hızlı giriş** (KÜNYE → aktar) ile kullanıcı tarafından girilir.
6. Arayüz dili Türkçe. Yatırım tavsiyesi verilmez. Sitelerin engellerini aşmaya çalışılmaz.
7. Drive'da "Gizli" / "Hizmete Özel" belgeler okunmaz, işlenmez. "3 - İşleme alma" klasörüne dokunulmaz.
8. Her istekte önce ilgili modülün depodaki **mevcut durumunu** incele, değişikliği mevcut yapının üzerine kur. Teslimde: ne değişti, hangi testler geçti, telefonda neyin denenmesi gerektiği açıkça yazılır.

9. Kullanıcıya hiçbir durumda uygulamayı kaldırmasını önerme. Kurulum hatası olursa önce hata metnini iste. Telefondaki şifreli arşiv ve SEYİR, `docs/yerel-yedek.js` ile günde bir kez kullanıcının Drive'ındaki "TAMGA Yedek" klasörüne yedeklenir (arşiv yedeği parolayla şifreli; SEYİR 2.26'dan beri `docs/yedek-sifre.js` kabıyla şifreli, özel anahtar arşivde `sistem/yedek-anahtari`). Saklama: son 7 + son 12 ayın her birinden bir kopya; budama çöp kutusuna taşır, kalıcı silmez; kayıt sayısı yarıdan fazla düşerse budama durur. Bu akışı bozma; yeni bir yerel veri deposu eklersen yedeğe dahil et. Yedek biçimini değiştirirsen `scripts/yedek-guvenlik.test.mjs` geri yükleme provası geçmeli.

### 1.1 ERGENEKON çalışma düzeni

Her asistan güncel `tamga-development` dalını temel alır ve yalnız kendisine ayrılan görev dalına yazar. Görev dağılımı aşağıdadır.

| Asistan | Görev dalı | Sorumluluk |
| --- | --- | --- |
| ChatGPT | `tamga-3-chatgpt` | OTAĞ, MEYDAN, DEFTERDAR, entegrasyon |
| Claude | `tamga-3-claude` | Mimari, veri bütünlüğü, KASA |
| Gemini | `tamga-3-gemini` | Android, widgetlar, BÖRÜ, VAKANÜVİS |
| Muse | `tamga-3-muse` | Ortak tasarım, OCAK, SEYİR |
| Pickle | `tamga-3-pickle` | YURT, Seul Radarı, AHVAL |
| Copilot | `tamga-3-copilot` | GARAJ, SAĞLIK, NOTLAR, testler |

- İlk aşamada analiz ve prototip hazırla. Uygulama koduna yalnızca proje sahibinin onayladığı kapsamda geç. Ortak dosyaları değiştirmeden önce koordinatörle dosya ve kapsam paylaşımını netleştir.
- Görev dalına yazamıyorsan rapor veya yama sun. Başka bir dala yazma. Dal adı erişim izni sağlamaz.
- Değişiklikleri kendi dalından yalnızca `tamga-development` hedefli bir çekme isteğiyle (PR) sun. Test sonuçlarını ve denenmeyen alanları belirt. Doğrudan entegrasyon dalına gönderme, zorla gönderme veya kendiliğinden birleştirme yapma.
- ChatGPT koordinatör olarak çakışmaları, testleri ve veri korumasını denetler. Birleştirme için proje sahibinin onayı gerekir. Uygulama ve sürüm değişikliklerini yayın öncesinde birlikte değerlendir.

## 2. Mimari

- **Android kabuğu** `android/` — Kotlin, tek `MainActivity` içinde WebView. Paket kimliği `com.tamga.otag` (namespace `com.bjk.takip`). Web dosyaları derlemede `docs/` klasöründen APK'ya kopyalanır ve `https://appassets.androidplatform.net/assets/index.html` adresinden yerel sunulur (`Config.SITE`).
- **Köprü**: `MainActivity.Bridge` içindeki `@JavascriptInterface` yöntemleri JS'te `window.Android.*` olarak görünür. Yerelden JS'e dönüşler `aiJs(fonksiyonAdı, argüman)` ile yapılır (argümanı tırnaklar).
- **Web uygulaması** `docs/` — derleme adımı yok, düz JS/CSS. `index.html` betikleri `?v=N` sürüm parametresiyle yükler; `sw.js` servis çalışanı önbellek adı `tamga-vNN`.
- **Veri**: Kullanıcının kendi Google E-Tabloları (Android'deki Google girişinden alınan belirteçle Sheets/Drive REST API). Kimlikler `docs/kisisel.js` başındaki `IDS` nesnesinde. Okuma `UNFORMATTED_VALUE` + seri tarih; yazma `USER_ENTERED`. Formüllerde ayırıcı `;` (TR yerel ayarı).
- **Yerel şifreli arşiv**: `docs/yerel-arsiv.js` → `window.TAMGA.localArchive` (`unlocked()`, `list(true)`, `save`, …). İlaçlar, sağlık kayıtları vb. burada; kilitliyken okunamaz.

### Önemli dosyalar

| Dosya | İçerik |
|---|---|
| `docs/kisisel.js` | AJANDA, DEFTERDAR (harcamalar, kartlar, onay kuyruğu, fişler, detay/dağılım, vergi iadesi), GARAJ (araç, yakıt, km), döviz kartları, tahlil paneli. `window.BJKP` dışa aktarımları |
| `docs/tamga-icerik.js` | KÜNYE (kariyer, çizelge, hızlı giriş), SAĞLIK içerikleri, ilaç programı (`ILAC_SAAT`, tekrar) |
| `docs/alt-basliklar.js` | Modül alt menüleri (test menü sayısını denetler) |
| `docs/saglik-aktivite.js` | Health Connect adım/uyku; önbellek `localStorage['tamga:hc:son']` |
| `docs/widget-veri.js` | Ana ekran widget'larına özet gönderir (`Android.setWidgetData`), `window.bjkEylem` |
| `docs/seyir*.js`, `seyir.html` | SEYİR seyahat arşivi (çok hassas, bkz. kural 2) |
| `docs/xlsx-mini.js`, `yerel-indirme.js` | Tarayıcıda .xlsx üretme ve indirme |
| `docs/tema-*.css`, `tamga-ui.css` | Temalar |
| `android/.../MainActivity.kt` | WebView, köprü, intent `hash` / `fisKamera` / `eylem` ekstraları |
| `android/.../FisAlici.kt` | Fiş/tahlil kamera ve dosya seçici; `TAHLIL:<kişi>` etiketi tahlil klasörüne yönlendirir |
| `android/.../HealthBridge.kt` | Health Connect |
| `android/.../TripService.kt`, `TripStore.kt` | Araç yolculuk kaydı (`trips.json`) |
| `android/.../TamgaWidgets.kt` | TAMGA widget'ları: Bugün, Garaj ve sağlık, Hızlı eylem |
| `android/.../BjkWidget.kt`, `ListWidgets.kt`, `WidgetWorker.kt` | Beşiktaş widget'ları (korunur) |

## 3. Her değişiklikte

1. `docs/` içinde bir dosyayı değiştirdiysen `index.html`'deki `?v=` değerini **ve** `sw.js`'deki aynı girdiyi artır; `sw.js` önbellek adını (`tamga-vNN`) bir artır. Yeni dosya eklediysen ikisine de ekle.
2. `node --check docs/<dosya>.js`
3. `node --test scripts/*.test.mjs` — hepsi geçmeli. Menü sayısı değişirse `scripts/tamga-content.test.mjs` güncellenir.
4. Onaylı PR birleşince `tamga-development` üzerinde `.github/workflows/tamga-apk.yml` dosyasındaki yol filtreleriyle eşleşen değişikliklerde GitHub Actions **TAMGA Android (ayrı test APK)** imzalı APK'yı üretir ve şuraya koyar:
   `https://github.com/yilmazibrahimtr/bjk-takip/releases/download/tamga-guncel/TAMGA.apk`
   Durum: `gh run list --branch tamga-development --limit 1`. Maven `429 Too Many Requests` hatası geçicidir: `gh run rerun <id> --failed`.
5. Commit mesajları Türkçe, modül adıyla başlar (ör. `GARAJ: …`).
6. Sürüm adı **TAMGA 2.x**: her yayınlanan güncellemede alt numara bir artar (2.1 → 2.2 → 2.3 …); köklü geçişte ana numara artar ve alt numara 1'den başlar (3.1 gibi). Hangi asistan çalışırsa çalışsın aynı dizi sürer. Yalnızca yayın hazırlığında `docs/tamga-merkez.js` içindeki `RELEASES` başına yeni girdi ekle (Ayarlar’daki etiket ondan gelir) ve Android `versionName` değerini aynı numaraya getir. CI’ın artan `versionCode` (çalıştırma numarası) düzenini koru. Yayın, sabit `TAMGA.apk` bağlantısının yanında `TAMGA-<sürüm>.apk` adıyla da yüklenir.

## 4. Modüller (özet)

**Ana yapı (sade kabuk, docs/tamga-bolum.js, 2.7 / 2.27):** Alt menü yok; sol üstteki TAMGA amblemi (ya da sol kenardan kaydırma) soldan çekmece açar. Bölümler: OTAĞ (Bugün · Vakanüvis · Seul Radarı · Ahval · Ulak · Serencebey) · DEFTERDAR (Hazine · Garaj) · OCAK (Sağlık · Aile) · ACUN (Öğrenim · Rütbeler · Görev ve atamalar · Yurt dışı ve özel görevler · Eğitimler · Koordinatörlükler · Toplantılar) · YADİGÂR (Yaşam akışı · Seyir · Kasa · Devlet kapısı · Notlar). 2.27'de YURT ikiye ayrıldı; çekmecede yalnız etkin bölüm açık, diğerleri `data-cekmece-katla` okuyla açılır. Çekmecede satırı olmayan kardeş sayfalar `KARDES` ile işaretlenir (kunye/verdigim → Eğitimler, kunye/yerler → Görev ve atamalar) ve sayfada `kardesSekme` (tamga-icerik.js) sekmesiyle geçilir. KÜNYE ve YURT adları arayüzde kullanılmaz; rotalar `kunye/*` aynen kalır. Kariyer kartları `docs/kunye-gorunum.js` (apoletler `img/rutbe/*.png`, o tarihteki rütbe, görev yerleri). BÖRÜ menüde değil, sürüklenebilir baloncuk (`docs/boru-baloncuk.js`). Yeni ekran eklemek yerine mevcut bölümün sekmesine ekle.
- **Takvim kategorileri (2.8, `docs/takvim-kategori.js`)**: Büyükelçi · dış program, Büyükelçiyle birlikte, Elçiliğe ziyaretçi, Ataşelik görevi, Şahsi plan, Doktor randevusu, Gebelik · doktor (+ kullanıcının `Listeler!A`'ya eklediği). Kâğıt program / sekreter listesi büyükelçinin programıdır. 3B simgeler `img/takvim/`. Eski kategori adları görüntüde `guncelle()` ile çevrilir.
- **2.10**: YURT'a `kunye/toplantilar`. `kunye-gorunum.rutbelerDonemde` görev süresindeki bütün rütbeleri verir. SEYİR yurt dışı seyahatleri YURT › Yurt dışı ve özel görevler'de mesleki amaçla işaretlenir: SEYİR'e dokunulmaz, `values.seyirId` taşıyan `kunye/*` kaydı oluşur. OTAĞ "Sık kullanılanlar" `localStorage['tamga:kullanim:v1']` (yalnız istatistik). Gebelik randevuları (`saglik/gebelik-randevu`) `boruMotor.takvimEsitle` ile takvime gider; Testler ve taramalar'da BÖRÜ `gebelikTestAnaliz`. 3B simgeler `scripts/simge3d/` (three.js sahnesi, Playwright ile işlenir) → `img/takvim`, `img/yurt`.
- **2.13 Devlet kapısı** (`kunye/devlet`, `devletKapisi` türü, `tamga-icerik.js`): veri `docs/data/devlet-kapisi.json` (herkese açık; `tr` ve `kr` listeleri; Kore listesi Pickle’dan). Arşiv kilidine bağlı değil. Şifre tutulmaz/otomatik doldurulmaz; siteler dış tarayıcıda, uygulamalar Play Store aramasıyla açılır. Ülke seçimi `localStorage['tamga:devlet:ulke']`.
- **2.14 Widget'lar** (`TamgaProaktif.kt`): `Program.CHIPS` 7 takvim kategorisi + spor = filtre bitleri (sıra değişmez; `kfilters:<id>`, eski `filters:<id>` bir kez çevrilir). `widget-veri.js` satırlara `kat` (takvim-kategori simge adı), maçlara `org` (superlig/uel/tbf/euroleague), özete `onayTur` ekler. Simgeler `res/drawable-nodpi/tw_kat_*`, `tw_lig_*` (docs/img'den küçültülmüş kopya). Program widget'ı yerleştirmede `ProgramConfigActivity` açar. Proaktif kart `Program.baglam`; bildirimler `TamgaAlarm.planla` (USE_EXACT_ALARM, açılış/güncellemede yeniden kurulur, `bildirim:acik`). Maç widget'ı başlığa dokununca dal döner (`mac:<id>`). 2.32: `aySpor` satırında `title` = "Ev sahibi - Konuk" (`eslesme`, matchFeed `teams`), `venue` (API `venue`); Program satırında ikinci satır stadyum, başlık/alt yazı 3 satıra kadar. 2.34: Program kaydı `widget_ay_etkinlik.xml` dört satır: `ay_ad` (3 satıra kadar) · `ay_zaman` 📅 tarih 🕒 saat (randevuda `end` varsa aralık) · `ay_yer` 📍 (randevuda `place`, maçta `venue`, gizli kipte yok) · `ay_tur` program türü; alt satırlar 8.5–9sp, sol simge 26dp, her biri 2 satıra kadar. Kayıt yüksekliği tahmini 42dp (+11 yer, +15 iki satırlı başlık); ay ızgarası altında en az 3 kayıt sığıyorsa gösterilir. 2.35 widget yığını: varsayılan boyutlar 2×2 (Hızlı, Saatler, Garaj, Defterdar) ve 4×2 (Program, Lig, Liderler, Ödeme, Fikstür). `TamgaHomeWidget.viewsForSize` genişliği de alır; `dar()` = 170dp altı → `darUygula` (Defterdar onay kartı, Garaj tek kart + adım, Hızlı 2×2 ızgara, Saatler `widget_saatler_dar`). `ListWidget.alcak` (kontrollü ve 170dp altı) başlık satırını (`head_row`) gizler. Filtre düğmeleri (`ctrl_*`, `f_donem/abone/sec`) 2 satıra kadar; Program kategori düğmeleri dar widget'ta `ay_filters2` ikinci sırasına bölünür. 2.36 TAMGA yığını (`YiginWidget.kt`, `tw_yigin`, ayar `YiginConfigActivity`): launcher yığını yoksa TAMGA widget'ları tek widget içinde; sayfa = asıl widget görünümü (`viewsForSize` / `ListWidget.views`), alt şerit ‹ ad n/N › (`Yigin.NAV` 22dp). Seçim `WidgetPrefs` `sayfalar` (virgüllü anahtarlar), açık sayfa `sayfa`; varsayılan `Yigin.DAR`/`GENIS`. İç düğmeler yığın kimliğiyle gelir: Bugün/Maç/Fatura/ListWidget `onReceive` `Yigin.icinde` ise durumu kaydedip `Yigin.yenile` çağırır. `updateAll` ve `WidgetWorker.refreshAll` yığınları da yeniler. 2.37 Çift saat havası (`HavaWorker.kt`, `Hava`): Open-Meteo, yalnız Seul ve İstanbul şehir merkezi koordinatı; saatlik periyodik iş `tamga-hava` (+ eskiyse `tamga-hava-simdi`), `Hava.planla` Saatler/Yığın `onUpdate`'te; kayıt `tamga_widget` › `hava:v1` {t, seul, ist: d, kod, gece, min, max}; `Hava.ozet` 6 saatten eskiyse "Hava güncel değil". Görünüm `s_seul_hava` / `s_ist_hava`. 2.46 Günlük pano (`GunlukWidget.kt`, `tw_gunluk` 4×4, `widget_gunluk.xml`): saatler + hava (`Hava.ozet`), kurlar (`Kur` HavaWorker.kt: open.er-api.com USD tabanı, `tamga_widget` › `kur:v1` {t, gun, usdKrw, tryKrw, usdTry, once}), bugünün `ayRandevu`+`aySpor` kayıtları `programSatiri` (TamgaHomeWidget ortak satır kurucusu; Program widget'ı da kullanır) ile `widget_gunluk_kayit.xml` (aynı kimlikler, 12–15sp). En küçük yazı 11.5sp (test denetler). 2.47: ikinci şehir Ankara (`Hava` anahtarı `ank`, eski `ist` kaydı varsa `planla` hemen yeniler); saat kartları `FrameLayout` + silik `tw_sehir_seul`/`tw_sehir_ankara` vektör silüeti (alpha 0.17); pano `viewsForSize` genişliğe göre saat boyu (`saatBoyu`) ve dar kartta havayı alt satıra (`havaAltta`) alır; `Kur.Satir.yon` → `tw_artis`/`tw_azalis`. `Program.bitti` (done, geçmiş gün ya da bitiş saati geçmiş) → `programSatiri` "✓ Bitti"; bağlam kartında yola çıkış yazılmaz (bildirimler aynı). Açılış (`docs/tamga.js`, 2.34): yalnız amblem + yazı, `tamga-stamp`/`tamga-rise` transform/opacity animasyonu (parçalı birleşme ve parlama kaldırıldı).
- **2.15 Beşiktaş liste widget'ları** (`ListWidgets.kt`): üstte filtre çubuğu (`ctrl`: dal + ‹ seçim ›, `ListWidget.controls/command`, seçim `WidgetPrefs`). `WidgetData.absUrl` göreli yolları `Config.PAGES`'e göre çözer (eskiden uygulama iç adresine ekleniyordu, foto/logo inmiyordu); indirilmemiş resim APK assets'ten okunur. Garaj widget'ı ⟳ → `WidgetYenileActivity` (görünmez; Health Connect yalnız ön planda okunur).
- **2.17 Sezonun enleri**: `widget-veri.js` `liderler()` futbol `details` + basketbol `players[].games` verisinden turnuva (`kapsam`) × kategori tablolarını hesaplar (`mod` ort/top/yuzde, ortalamada en az %30 maç); `TAMGA.sporVeri` (app.js) sezon dosyalarını verir; önbellekte `liderler`. `LeadersWidget` önce onu, yoksa widget.json `leaders`'ı kullanır; üstte dal · turnuva · ‹ kategori ›.
- **2.18 Lig merkezi** (`LigWidget`, `widget_lig.xml`): `widget-veri.js` `ligMerkezi()` lig-futbol.json (sl/uel leaders + teams.sum) ve lig-basketbol.json (el/bsl players, teamStats, standings) → ilk 8 (Beşiktaş yoksa 8. satırda gerçek sırasıyla); `TAMGA.ligVeri` (app.js); önbellekte `lig`. Seçim `WidgetPrefs` `sport`/`lig`/`lkat`. `WidgetData.logoPath` Türkçe ad eşlemesi (`ALIAS`) ve sonek eşleşmesi.
- **2.19 Düzenli ödeme listesi** (`docs/duzenli-liste.js`, `TAMGA.duzenliListe`): şifreli arşiv `finans/duzenli-liste` (tek kayıt, `values.items`), içe aktarma biçimi `tamga-duzenli-odemeler-v1` (8+ rakamlı metin reddedilir; kişisel liste depoya girmez, kullanıcıya dosya olarak verilir). `sonraki()` ayın günü/`son`/`ilk`. Takvim gündemi `bankStatement.agendaPanel` listeyi de katar. Widget `OdemeWidget` (önbellek `duzenli`), simge `Android.appIcon`/`UygulamaSimge` (kurulu uygulamanın kendi simgesi; manifest `<queries>` launcher intent), yoksa `tw_odeme_*` / `img/odeme`. Kayıtta `gecmis` (aylık fatura), `icerik` (fatura içi kalemler), `taksit` {aylik, bitis}, `tarife`, `icinde` (başka faturanın içinde ödenen; toplamda sayılmaz). `FaturaWidget` (tw_fatura, obsidyen `tw_bg_obsidyen`) `hesapla(item, bugun, pencere, aboneHaric)` = JS `fatura()`; `taksit` {bitis, baslangic?, aylik?} (taahhüt tutarsız olabilir). 2.21: kayıtta `isyeri` (ekstre işyeri adları) ve `kategori`; `duzenliListe.eslesen(satici)` BÖRÜ fiş taslağında kullanılır, listede ekstre arşivindeki son çekim gösterilir. 2.28: ekran ve `OdemeWidget` üç sınıf gösterir (`sinifOf`: kart → kart, abonelik → dijital, diğerleri → ev; kayıttaki `tur` değişmez, widget verisinde `sinif`); satırda ayın günü + kanal/kart, gün sırası. Widget seçimi `WidgetPrefs` `sinif` + `ay` (2.20'deki `tur`/`kaynak`/`yaklasan` filtreleri kaldırıldı). 2.31: bütün liste widget'larında satır başlığı ve alt yazısı en çok 2 satır (`widget_list.xml`); `ListWidget.kacSatir` yazı uzunluğu + widget genişliği/yüksekliğinden sığan satır sayısını tahmin eder (satırlar eşit yükseklikte), sığmayanlar başlıkta `+N`; `onAppWidgetOptionsChanged` yeniden çizer. TAMGA widget düzenlerinde (`widget_bugun/defterdar/garaj/mac/fatura`, `widget.xml`) asıl ve alt metinler `maxLines=2`; bölüm başlıkları, büyük sayılar, düğmeler tek satır. `FaturaWidget` `fdonem:<id>`/`fabone:<id>`.
- **2.22 Kart dönemleri** (`BJKP.kartDonemleri`, kisisel.js): Kartlar `Hesap kesim günü` (31 = ay sonu) + `Son ödeme günü`; kesim ≥ ödeme günü ise dönem önceki ayda kapanır. Tahmini ekstre = dönemdeki Harcamalar (kart adı eşleşmesi) + Taksitler aylık payı; Ödemeler'de kayıt varsa kesin tutar (Durum `Ödendi` ve `Ara ödeme` satırları okunmaz; ara ödeme = limit açmak için erken ödeme). Düzenli ödeme kaydında `kart` (Kartlar adı) ve `oneri`; içe aktarma dosyasında `sil` (kaldırılacak kimlikler). 2.23: `icerik[].son` (kalemin faturada son ayı); `fatura().abone` sıradaki fatura ayındaki kalemleri sayar (JS ve `FaturaWidget.hesapla` aynı). Harcama kategori simgeleri `img/harcama/*.webp` (`KATEGORI_3B`), sahne `scripts/simge3d/sahne.html` `h_*`.
- **2.25 Seul Radarı** (`ajanda/radar`, `docs/seul-radar.js`, `TAMGA.seulRadar`): veri `docs/data/seul-etkinlikleri.json` (herkese açık; `events[]` id, category baby/sports/tech/fashion/festival, sport?, priority 1–3, title, titleTr, startDate, endDate, hours, venue, city, fee, url, notes). Kişisel not yazılmaz (test denetler). Önbelleksiz okunur; kategori `localStorage['tamga:radar:kategori']`. “Takvime ekle” → `boruMotor.ac('randevu', alanlar)`.
- **2.44 Modül üstü tasarım** (`tamga-moduller.css`): `.oda30-rail` yuvarlak ray, `.oda30-tab` eşit bölme (seçili kabarık zemin); `secondaryNavigation` (tamga-icerik.js) `.oda30-kisayol` simgeli kutucuk (`kisayolSimge` rota adından simge seçer); DEFTERDAR `.fin-dengesi` 2×2 tek panel (`.fd-kutu` renk noktası `--nokta`), `.mod20-actions` sayı rozetli satırlar, `.mod20-months` tek parça şerit. Seul Radarı VAKANÜVİS ek başlıklarında yok (yalnız OTAĞ çekmecesinde); `ajanda/kronoloji` çekmecede YADİGÂR › Yaşam akışı sayılır (`rotaOf`), sayfada geri dönüş düğmesi.
- **2.45 Birikim hesabı**: Kartlar › Tür = `Birikim hesabı` (kredi kartı değil; bakiye formülü aynı). Hesaplar görünümünde `.hesap-ozet` (toplam net ₩ + $/₺ hapları, birikim hariç kullanılabilir net, birikimin üç para birimi) ve ülke bölümünde `.birikim-blok`. Net toplama dahildir; ayrıca gösterilir. Hangi hesabın birikim olduğu kodda değil, sayfada durur.
- **Maç logoları ve oyuncu fotoğrafı (2.8, `docs/logo-secim.js`)**: asıl kayıt şifreli arşivde `spor/logolar` (yedeğe girer); `localStorage['tamga:logo:onbellek:v1']` yalnız önbellek.
- **OTAĞ ana ekranı** (`docs/otag.js`, 2.5): ince üst bar → hava şeridi (`docs/hava.js`, Open-Meteo, anahtarsız, yalnız Seul şehir merkezi koordinatı, 30 dk önbellek, her zaman görünür) → bağlam kartları (maç günü SERENCEBEY, kontrol günü OCAK, seyahat günü SEYİR) → onay kartı (tür dağılımı; yoksa görünmez) → sıradaki iş (kalan süre, 30 dk pay ile yola çıkış, randevu notu = götürülecekler) → bugün akışı (≤5, bitenler işaretli; akşam yarın da) → göstergeler (`BJKP.otagGostergeler`, ≤3, yalnız dikkat isteyen) → AHVAL tek satır (`BJKP.otagAhval`). Üst barda takvim simgesi (`ajanda/takvim?ay=`), en altta dört bölümün bütün alt başlıkları (kullanıcı isteği, 2.6). Haftalık şerit, harcama grafiği ve modül özetleri ana ekrana konmaz.
- **Randevu düzenleme (2.31)**: `ajanda/takvim?gun=…&randevu=<satır>` açılınca `calendarEditForm` (tarih, saat ±30/60 dk kaydırma, başlık, yer, kategori, durum `CAL_DURUM`, not); `calDegisiklik` yalnız değişen hücreleri seri tarih/saat olarak RAW yazar. Eski tek alanlı kategori formu kaldırıldı.
- **Takvim kategorileri**: Takvim tablosu `Listeler!A` (kullanıcı VAKANÜVİS › Kategoriler'den ekler) + `Kişisel`, `Büyükelçilik`. Renk `BJKP.kategoriRenk`. BÖRÜ gebelik kontrolü `ocak/kontroller` arşivine ve takvime (`Gebelik / bebek`) yazılır; `boruMotor.takvimEsitle()` eski arşiv kayıtlarını bir kez takvime ekler (`values.takvim = 'Eklendi'`).

- **OTAĞ** ana ekran; **AJANDA/VAKANÜVİS** takvim; **DEFTERDAR** finans; **GARAJ** araç; **SAĞLIK** (program, ilaçlar, tahliller, aktivite); **KÜNYE** kariyer; **BÖRÜ** raporlar ve kütüphane; **AHVAL** bülten/kurlar; **SEYİR** seyahat; spor (Beşiktaş futbol/basketbol).
- KÜNYE birleştirme (`docs/kunye-birlesik.js`): KÜNYE görünümleri ve Yaşam akışı kayıtları `tekillestir` ile gösterir (aynı rütbe/görev/eğitim tekrarları tek kayıt, eksik alanlar tamamlanır); arşivde kalıcı birleştirme yalnız kullanıcı onayıyla, ekli belgesi olan tekrar silinmez. `seyirEsle` yurt dışı görev/eğitimi aynı tarih ve yerdeki SEYİR ziyaretiyle eşler; akışta tek satır olur. SEYİR verisi değiştirilmez.
- GARAJ km'si: son gösterge ya da km'li yakıt okuması (çapa) + çapadan sonraki yolculuklar. `max()` kullanılmaz.
- DEFTERDAR "Detay bekleyen": transfer olmayan ve fiş/detay işareti olmayan tüm harcamalar.

### BÖRÜ işleme motoru (`docs/boru-motor.js`)

- Girdiler: kamera (`Android.boruCamera`), dosya (`Android.boruPickAny`: fotoğraf/PDF telefonda ML Kit Korece OCR ile okunur, .xlsx/.csv/.txt ham olarak `bjkBoruDosya` ile döner), yapıştırılan yazı. Tarayıcıda yalnız Excel/CSV.
- Akış: gizlilik ibaresi → reddet; hassas numaralar silinir → kurallı tür tanıma (`siniflandir`) ve alan çıkarma → varsa Gemini Nano (`TAMGA.boruAi`) → **doğrulama**: modelin sayısı/tarihi belgede geçmiyorsa kabul edilmez → önizleme (tür değiştirilebilir, ✓ belgede bulundu, "kontrol et" tahmin) → kullanıcı onaylar → yazılır.
- Hedefler: Fiş → Onay kuyruğu (+ uygunsa Vergi iadesi, kurallar §5) · Yakıt → GARAJ `saveFuel` (Harcamalar dahil) · Tahlil → Tahlil "Sonuçlar" · Gebelik → arşiv `ocak/kontroller` (+ ödeme onay kuyruğuna) · Randevu → takvim · KÜNYE → arşiv `kunye/*` · Not → Notlar · Excel/CSV: harcama, tahlil, yakıt ve künye tabloları toplu.
- Paylaş menüsü ("TAMGA’ya ekle"): yazı → doğrudan BÖRÜ (yalnız bağlantıysa eski AHVAL/GARAJ paneli); fotoğraf/PDF → `Android.boruOcrShared` ya da "olduğu gibi ekle" (SEYİR/KASA/Fiş Gelen); .xlsx/.csv/.txt → BÖRÜ tablo okuma. Paylaşılan dosya iş bitince `discardSharedFile` ile bırakılır.
- Taksit (2.43, 할부): çözücü `TAMGA.taksit` (`docs/boru-belge.js`: `sayi` hücre değeri, `coz` serbest metin, 일시불/boş = 1, 2–60 dışı = 1). CSV `Taksit`/`할부` sütunu isteğe bağlı (`BASLIK.taksit`); fiş `taksit`, hızlı giriş "3 taksit". Onay kuyruğu S sütunu `Taksit` (`ONAY_RANGE` A1:S500), onayda Harcamalar `Taksit` (L) sütununa; boş ya da 1 = tek çekim. `kisisel.js` `taksitPayi` kart dönemi tahmininde tutarı n aya böler (k. taksit alım + k ay, kuruş farkı son taksitte); Taksitler sayfası ayrıca sayılır, aynı alımı iki yere yazma. Rozet `.taksit-rozet`.
- Satıcıdan öğrenme: `BJKP.boruSecenekler().ogren` Harcamalar'daki işyeri → son kategori/kart; fiş önizlemesinde önerilir.
- Toplu onay (`topluUygun`): Harcama, KRW, ≤150.000 ₩, kartı ve kategorisi belli, Sağlık/OCAK değil, tek kalem, uyarısız. Diğerleri tek tek onaylanır. Onayda `TAMGA.muhur()` (mühür + `Android.haptic`).
- Yeni kayıt eklemenin tek kapısı BÖRÜ: modüllerdeki harcama/randevu/yakıt/not düğmeleri (`form-exp`, `form-cal`, `form-fuel`, `note-new`), `ajanda/takvim?yeni=1`, `ekle?islem=…` ve `BORU_EKLE` bölümleri (ocak/kontroller, saglik/tahliller, kunye/egitimler·verdigim·koordinator) `TAMGA.boruMotor.bos(tur)` ile BÖRÜ formunu açar. Düzenleme/silme modülde kalır. Rütbe, görev/atama, öğrenim ve BÖRÜ'nün tanımadığı türler kendi formunu korur.
- Hızlı giriş (`hizliCoz`): kısa tek satır → harcama (tutar, kart, dün/bugün) ya da randevu (gün adı, "14 Aralık", saat). BÖRÜ / hızlı işlem widget'ı (`HizliWidget`): 2.30'dan beri kutular `HizliEylem.HEPSI` katalogundan widget başına seçilir (`WidgetPrefs` `eylemler`, virgüllü, en çok 6, varsayılan kamera,dosya,yazi,onay; ayar `HizliConfigActivity`, `reconfigurable|configuration_optional`). Düzen 2×3 (`h_s0..5`, yazı 2 satır), alçakta 4 kutu (`h_k0..3`). `boru-kamera`, `boru-dosya`, `boru-yazi`, `form-exp/cal/fuel`, `note-new` eylemleri `bjkEylem` → `boruMotor.eylem`.
- OTAĞ'da tek "Onay bekleyenler" kartı (onay kuyruğu + randevu taslakları + ULAK okunmamış).
- Yazıcılar `kisisel.js` içinde `BJKP.boru*`; hepsi mükerrer kaydı atlar. Tarih hücreleri USER_ENTERED, diğerleri RAW yazılır. Ham dosya ve okunan metin saklanmaz.

## 5. Düğmeyle çalışan işleme görevleri

Uygulamadaki `gorevBtn(k)` düğmeleri (`GOREV` nesnesi) Claude'daki zamanlanmış görevleri tetiklemek için bir mesaj hazırlar. Başka bir asistanla çalışılıyorsa bu işler elle, aşağıdaki kurallarla yapılır:

- **Fiş ve ekstre (DEFTERDAR)**: Drive "Fiş Gelen" klasöründeki fiş/ekstreleri oku → Harcamalar dosyasındaki **Onay kuyruğu** sayfasına `Durum = Onay bekliyor` ile yaz (doğrudan Harcamalar'a değil) → dosyayı "Fiş İşlendi" klasörüne taşı. Kalem dağılımı ve mevcut harcama satırıyla eşleştirme yapılır. Vergi iadesine uygun fişler aşağıdaki kurallarla "Vergi iadesi" sayfasına da yazılır.
- **Tahlil (SAĞLIK)**: Tahliller klasöründeki PDF/fotoğraflardan değerler çıkarılır → Tahlil dosyası "Sonuçlar" sayfası (Kişi, Tarih, Kurum, Grup, Test, Orijinal ad, Değer, Birim, Referans alt, Referans üst, Referans metni, Durum, Dosya, Not) → dosya "İşlendi" klasörüne.
- **Kütüphane (BÖRÜ)**: Kütüphane klasöründeki belgeler sınıflandırılır; gizlilik kuralı (madde 1.7) geçerlidir.

### Vergi iadesi kuralları (Kore, diplomatik)

- Fiş başına alt sınır 50.000 ₩. Restoran, alkol ya da sigara içeren fişin tamamı geçersizdir.
- İade tutarı fişteki 부가세 (KDV) tutarıdır.
- Yıllık tavan: 20.000.000 ₩ harcama, 2.000.000 ₩ iade.
- Dönemler takvim çeyrekleri; başvuru son günü sonraki ayın 15'i (Ocak, Nisan, Temmuz, Ekim).
- 2026 sınırı doldu: 2026 Q4 "Sınır doldu", yansıyan iade 0 gösterilir. 2027'den itibaren normal hesap.
- Sayfalar: "Vergi iadesi" (A–M: Dönem, Tarih, Satıcı Adı, Kayıt No., Açıklama, Fiyat (KDV Dahil), KDV, Uygun, Neden, Durum, Harcama satırı, Dosya, Not) ve "Vergi dönemleri" (SUMIFS formülleri).

## 6. Sık hatalar

- Sürüm numarasını artırmamak → telefon eski önbelleği gösterir.
- `docs/img/haber` adını başka amaçla kullanmak (haber logoları `img/gundem`).
- Yerel `aiJs` dışında elle JS dizesi kurmak → tırnak hataları.
- WebView yeniden oluşturulunca intent ekstralarının ikinci kez işlenmesi (`savedInstanceState` denetimi var).
