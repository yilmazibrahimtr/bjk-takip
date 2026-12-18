# TAMGA 3.0 — ERGENEKON FAZ 1
## Tasarım Konsepti, Kore Otomasyonları ve Teknik Entegrasyon Raporu (Pickle)

**Sorumluluk Alanı:** Güney Kore Dijital Hizmetleri, YURT, Seul Radarı, AHVAL ve Günlük Yaşam Otomasyonları  
**Hedef Branch:** `tamga-3-pickle` (mevcut uygulama dosyalarına dokunulmadan bağımsız teslimat)  
**Prototip:** `ergenekon/faz-1-pickle/tamga-3-prototip.html` (tek dosya, çevrimdışı çalışır)

---

## 1. Özgün Tasarım Konsepti: "Hızlı Karar, Sıfır Karışıklık"

Güney Kore'nin günlük yaşam hızında kullanılan **Toss**, **KakaoTalk**, **Naver** ve **Samsung One UI** uygulamalarının ortak gücü, kullanıcıyı menü ağacında gezdirmek yerine **tek bakışta durumu göstermesi** ve **minimum dokunuşla** işlemi tamamlamasıdır.

- **Z Fold 7 Çift Ekran Mimarisi (`<html data-wide>`):**
  - *Kapak Ekranı (< 768 px):* Tek elle başparmak erişimi için 5'li alt navigasyon barı (`OTAĞ`, `Finans`, `BÖRÜ`, `YURT`, `Modüller`), ≥ 44 px dokunma alanları ve yatay taşmayı sıfırlayan `min-width: 0` düzeni.
  - *İç Geniş Ekran (≥ 768 px):* Sol tarafta sabit `248 px` modül rayı (7 ana ekran + bekleyen onay sayaçları), sağ tarafta 2 sütunlu bento kart ızgarası.
- **Yüksek Kontrastlı Çift Tema (≥ 4.5:1 WCAG AA+):**
  - *Açık Tema (Chalk Elit):* `#F1F3F5` zemin, `#FFFFFF` kart, `#111827` ana metin, `#0F766E` koyu petrol vurgusu; kart sınırları `#C5CDD6` ile net ayrıştırılmıştır.
  - *Koyu Tema (Nardo Elit):* `#0E1014` zemin, `#181C23` kart, `#222732` alt satır, `#F9FAFB` metin; Theme Park deneyiminden çıkarılan dersle metin ve kart katmanları birbirine karışmayacak şekilde ton farkıyla ayrılmıştır.

---

## 2. Güney Kore'ye Özel Otomasyon Önerileri (YURT · Seul Radarı · AHVAL)

1. **Seul Radarı Haftalık JSON Hattı:** Pazartesi ve Perşembe `09:30`'da bebek/aile fuarları, Seongsu/COEX pop-up'ları ve KBL/K-League maçlarını otomatik tarayıp `docs/data/seul-etkinlikleri.json` üzerinden TAMGA'ya aktaran hat.
2. **KMF Helal & Domuzsuz İçerik Denetimi:** Restoran veya paketli gıda önerilerinde Korece içindekiler (`원재료명`) metnini tarayarak domuz, jambon, salam ve sığır jelatini riskini otomatik işaretleyen ön kontrol.
3. **ARC'siz Kamu & Sağlık Yolları (YURT):** Diplomatik statü nedeniyle `본인인증` (PASS/ARC) duvarına takılan servisler için HIRA fiyat karşılaştırma, e-posta/telefon üzerinden randevu ve doğrudan klinik portalları rehberi.
4. **Korece Telefon Görüşmesi Görevleri:** Kullanıcının açık onayıyla klinik fiyat/fatura teyidi, apartman/tamir randevusu veya kargo sorunları için Korece telefon görüşmesi açıp sonucu onay kartına düşüren asistan akışı.
5. **Coupang & Kargo Gecikme Koruması:** Teslimat penceresi aşıldığında veya eksik ürün geldiğinde müşteri hizmetleri başvuru taslağını hazırlama.
6. **Diplomatik KDV İadesi (부가세) Ön Elemesi:** DEFTERDAR onay kuyruğunda `≥ 50.000 ₩` ve restoran/alkol/sigara hariç kurallarını otomatik süzerek dönem sonu iade kaybını önleme.

---

## 3. TAMGA İletişim & Entegrasyon Teknik Raporu

### 3.1 Mevcut TAMGA Android Altyapısında Bulunan Giriş Noktaları
Depodaki `AndroidManifest.xml` ve `MainActivity.kt` incelemesine göre mevcut uygulamada şu girişler aktiftir:
- **Paylaşım Menüsü (`ACTION_SEND`):** `.Paylasim` (`"TAMGA’ya ekle"`) metin, görsel, PDF, `.xlsx` ve `.csv` dosyalarını kabul eder; `.UlakShareActivity` (`"ULAK’a mesaj ekle"`) düz metin alır.
- **Intent Ekstraları:** `MainActivity`, `hash`, `fisKamera` ve `eylem` ekstralarıyla belirli ekranı veya BÖRÜ kamerasını doğrudan açabilir.
- **WebView İçi `intent://` Desteği:** Naver Map ve Kakao Map bağlantıları için `intent://` şeması yakalanır, uygulama yoksa web adresine düşer.
- **Eksik Parça:** `AndroidManifest.xml` içinde henüz özel bir `tamga://` Deep Link şeması (`ACTION_VIEW` + `<data android:scheme="tamga" />`) tanımlı değildir.

### 3.2 Pickle ↔ TAMGA İletişim Yolları, Gerçek Yetenekler ve Sınırlamalar

| İletişim Kanalı | Gerçekte Desteklenen Yetenek | Teknik Sınırlama |
| --- | --- | --- |
| **GitHub Veri Hattı (`docs/data/*.json`)** | Pickle, kullanıcının yetki verdiği repo dallarına (örn. `tamga-development` / `tamga-3-pickle`) JSON/kod PR'ı veya commit gönderebilir; TAMGA bu statik JSON'ları çevrimdışı önbellek veya fetch ile okur. | Doğrudan `main` veya korumalı dallara onaysız birleştirme yapılmaz; GitHub App izni gerektirir. |
| **Google E-Tablolar / Drive API** | Kullanıcının bağladığı Google hesabıyla Drive'daki fiş/tahlil dosyalarını okuyup Sheets'teki `Onay kuyruğu` sayfasına taslak satır yazabilir. | Kişisel veri erişimi görev bazlı kullanıcı iznine bağlıdır; `Gizli / Hizmete Özel` ve `3 - İşleme alma` klasörleri işlenmez. |
| **Android Paylaşım Menüsü (`TAMGA’ya ekle`)** | Kullanıcı herhangi bir uygulamadan metin, fiş fotoğrafı veya CSV'yi paylaş menüsüyle TAMGA'daki BÖRÜ'ye iletebilir. | Harici bir bulut asistanı kullanıcının telefonundaki Android Share Sheet'i uzaktan tetikleyemez; kullanıcı dokunuşu gerekir. |
| **Deep Link (`tamga://...`) & Intent** | Eklenecek bir `<intent-filter>` ile `tamga://otag`, `tamga://yurt`, `tamga://defterdar?onay=1` gibi bağlantılar doğrudan ilgili modülü açabilir. | Şu an manifestte `tamga://` tanımlı olmadığı için dışarıdan tek tıkla uygulama içi rotaya atlama henüz çalışmaz (Faz 2'de eklenmesi önerilir). |
| **Bankacılık İşlemleri** | Ödeme/fatura özeti hazırlanır, son tarih izlenir ve kullanıcıya banka uygulamasına geçiş bağlantısı/uyarısı sunulur. | Banka uygulamaları içine doğrudan para transferi veya kimlik doğrulama (`본인인증`) aşımı yapılmaz; kontrollü kullanıcı aktarımı esastır. |
| **Korece Telefon & Web Otomasyonu** | Pickle, kullanıcının açık onayıyla Korece telefon görüşmesi yapabilir ve herkese açık web sayfalarını tarayabilir. | Gerçek zamanlı telefon araması ve harici hesap işlemleri yalnızca açık kullanıcı seçimiyle başlatılır. |
