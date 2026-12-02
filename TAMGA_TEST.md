# TAMGA ayrı Android uygulaması

Bu geliştirme dalındaki TAMGA, mevcut Kafkas Kartalı uygulamasının üzerine kurulmaz.

- Kafkas Kartalı paket kimliği: `com.bjk.takip`
- TAMGA paket kimliği: `com.tamga.otag`
- TAMGA Android simgesi: `drawable/tamga_launcher.xml`
- TAMGA web arayüzü: APK içine `docs/` dosyalarından kopyalanır ve `https://appassets.androidplatform.net/assets/` üzerinden yerel sunulur.
- Spor verileri: derleme sırasında `docs/data/` içindeki anlık kopya. Bu ilk test sürümü otomatik canlı güncelleme garantisi vermez.

## Test APK'sı

GitHub Actions > **TAMGA Android (ayrı test APK)** > son başarılı çalışma > **Artifacts** > **TAMGA-Test-APK**.

Bu dosya, Android'in debug anahtarıyla imzalanmış **test APK'sıdır**. GitHub'ın geçici çalıştırıcılarında debug anahtarı değişebilir. Sonraki test sürümü aynı paket adıyla güncellenemeyebilir; eski TAMGA test sürümünü kaldırıp yeniden yüklemek gerekebilir. Bu durum Kafkas Kartalı'nı etkilemez.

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
