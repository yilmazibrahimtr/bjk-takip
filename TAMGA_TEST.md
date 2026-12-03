# TAMGA ayrı Android uygulaması

Bu geliştirme dalındaki TAMGA, mevcut Kafkas Kartalı uygulamasının üzerine kurulmaz.

- Kafkas Kartalı paket kimliği: `com.bjk.takip`
- TAMGA paket kimliği: `com.tamga.otag`
- TAMGA Android simgesi: `drawable/tamga_launcher.xml`
- TAMGA web arayüzü: APK içine `docs/` dosyalarından kopyalanır ve `https://appassets.androidplatform.net/assets/` üzerinden yerel sunulur.
- Spor verileri: derleme sırasında `docs/data/` içindeki anlık kopya. Bu ilk test sürümü otomatik canlı güncelleme garantisi vermez.

## Test APK'sı

GitHub Actions > **TAMGA Android (ayrı test APK)** > son başarılı çalışma > **Artifacts** > **TAMGA-Test-APK**.

Bu dosya Android'in debug anahtarıyla imzalanmış **test APK'sıdır**. GitHub'ın geçici çalıştırıcılarında debug anahtarı değişebilir. Mevcut TAMGA arşivini koruyarak güncellemek için aynı paket adı ve imzalama sertifikası gerekir. İmza uyuşmazlığında mevcut kurulumu ve verilerini koruyun. Uygulamayı kaldırmak veya verisini temizlemek yerel SEYİR arşivini siler. Actions günlüğündeki **APK imzasını doğrula** adımı sertifika özetini gösterir.

## Bilgisayarda SEYİR ve dosya aktarımı

İmza uyuşmazlığında **TAMGA-SEYIR-Yan-Yana** çıktısını kullanabilirsiniz. `com.tamga.otag.seyirpreview` paket kimliğiyle **TAMGA SEYİR Test** olarak ayrı kurulur ve yeni bir yerel arşiv açar. Eski TAMGA arşivi eski uygulamada durur. Elinizdeki SEYİR yedek dosyalarını PC arayüzüne ve bu test uygulamasına aktarabilirsiniz. Test uygulamasında yalnızca SEYİR ekranı açılır.

1. Aynı Actions çalışmasından **TAMGA-SEYIR-PC** arşivini indirip ZIP'ten çıkarın. `TAMGA-SEYIR.html` dosyasını güncel Chrome veya Edge ile açın. Aynı dosya yolunu ve tarayıcı profilini kullanın. Kayıtlar tarayıcıda saklanır.
2. **Geçmiş seyahat ekle** ile bilgileri kaydedin, ardından seyahatin albümünde fotoğrafları seçin.
3. **Arşivi dışa aktar** ile bütün arşivi veya **Seyahati dışa aktar** ile tek seyahati kaydedin. Android konum seçicisinde Drive görünüyorsa doğrudan seçin. Aksi durumda İndirilenler'e kaydedip Drive uygulamasıyla yükleyin. Bilgisayarda tarayıcıya inen dosyayı kendi Drive hesabınıza yükleyebilirsiniz.
4. Diğer cihazda **Yedek içe aktar** ile `.tamgaseyir` dosyasını seçip onaylayın. Drive seçicide görünmüyorsa önce dosyayı cihaza indirin. Eski tek-seyahat `.json` yedekleri de açılabilir.
5. Aynı dosyayı tekrar açınca aynı kimlikteki kayıtlar tekrar eklenmez. Mevcut seyahat bilgileri korunur ve eksik fotoğraflar eklenir. Cihazdaki düzenlemeler ve silmeler dosya aktarımıyla diğer cihaza uygulanmaz. Arşiv dosyası başına sınır 512 MB, fotoğraf başına sınır 15 MB'dır.

Yedek dosyası, fotoğraflar ve seyahat notları dâhil kişisel bilgiler içerir. Dosyayı Drive'da **Kısıtlı** erişimle saklayın. SEYİR aktarımı yalnızca seçtiğiniz dosyaya erişir ve Android'in yerel SEYİR kayıtlarını aynı uygulama veri alanında taşır.

### Google OAuth

SEYİR bu aşamada iki yönlü dosya aktarımı kullanır. Otomatik Drive erişimi için aynı Google Cloud projesinde Drive API, izin ekranı, web istemcisi ve yetkili web origin'i, Android istemcisi ve `com.tamga.otag` paketinin sabit imza SHA-1'i gerekir. İzin, kullanıcı onayıyla ve yalnızca SEYİR verisine yönelik `drive.appdata` gibi dar kapsamla verilmelidir. Mevcut Finans ve diğer Android modüllerinin Google yetkilendirmesi ayrı kalır. İstemci sırrı veya yenileme belirteci tarayıcıya, APK'ya ya da depoya eklenmemelidir.

## İlk kurulum kontrolü

1. TAMGA ve Kafkas Kartalı simgelerinin ayrı göründüğünü doğrula.
2. TAMGA'yı aç, OTAĞ ve spor modüllerine gir.
3. Ajanda / Finans / Notlar / Garaj ekranlarını aç.
4. Google ile giriş gerektiren modüller için **yeni paket adı ve imza SHA-1'i** Google Cloud OAuth Android istemcisinde ayrıca yetkilendirilmeli. Aksi takdirde Google erişimi hata verebilir.
5. Araç yolculuk kayıtları ve yerel Kasa verileri uygulamalar arasında otomatik aktarılmaz. Ayrı Android veri alanları kullanılır.

## Güvenlik

Eski depoda yayımlanmış `android/bjk.keystore` ve parolalar yeni TAMGA derlemesinde **kullanılmıyor**. Eski uygulamanın imzalama anahtarını tehlikeye girmiş kabul ederek değiştirme/yenileme planı yapılmalıdır. Gelecekteki TAMGA release imzalama anahtarı ve parolaları GitHub'a eklenmemeli; güvenli secrets mekanizmasında tutulmalıdır.

## Üretim sürümü öncesi

- Sabit, gizli release imza anahtarı
- Google OAuth istemcisi ve SHA-1 eşleştirmesi
- Canlı veri güncelleme stratejisi
- Gerçek Android cihazda fonksiyon testleri
- Ayrı TAMGA APK release akışı
