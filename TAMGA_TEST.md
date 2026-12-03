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

Arşivde şehir, ülke veya yıl ile arama yapılabilir. Fotoğrafı olan seyahatler albümden bir görselle gösterilir. Albümü boş olan bir kayıtta uygun şehir için yapay zekâ ile hazırlanmış **Temsili görsel** kapağı gösterilebilir. Atina, Budapeşte, Ljubljana, Viyana, Seul, Graz, Almaty, Tunis, Buhara, Zagreb, Madrid, Brüksel ve Rotterdam kapakları çevrimdışı pakettedir. Yedek komutları arşiv ekranındaki **Yedekleme ve aktarım** menüsünde bulunur.

İmza uyuşmazlığında **TAMGA-SEYIR-Yan-Yana** çıktısını kullanabilirsiniz. `com.tamga.otag.seyirpreview` paket kimliğiyle **TAMGA SEYİR Test** olarak ayrı kurulur ve yeni bir yerel arşiv açar. Eski TAMGA arşivi eski uygulamada durur. Elinizdeki SEYİR yedek dosyalarını PC arayüzüne ve bu test uygulamasına aktarabilirsiniz. Test uygulamasında yalnızca SEYİR ekranı açılır.

1. Aynı Actions çalışmasından **TAMGA-SEYIR-PC** arşivini indirip ZIP'ten çıkarın. `TAMGA-SEYIR.html` dosyasını güncel Chrome veya Edge ile açın. Aynı dosya yolunu ve tarayıcı profilini kullanın. Kayıtlar tarayıcıda saklanır.
2. **Geçmiş seyahat ekle** ile bilgileri kaydedin, ardından seyahatin albümünde fotoğrafları seçin.
3. **Arşivi dışa aktar** ile bütün arşivi veya **Seyahati dışa aktar** ile tek seyahati kaydedin. Android konum seçicisinde Drive görünüyorsa doğrudan seçin. Aksi durumda İndirilenler'e kaydedip Drive uygulamasıyla yükleyin. Bilgisayarda tarayıcıya inen dosyayı kendi Drive hesabınıza yükleyebilirsiniz.
4. Diğer cihazda **Yedek içe aktar** ile `.tamgaseyir` dosyasını seçip onaylayın. Drive seçicide görünmüyorsa önce dosyayı cihaza indirin. Eski tek-seyahat `.json` yedekleri de açılabilir.
5. Aynı dosyayı tekrar açınca aynı kimlikteki kayıtlar tekrar eklenmez. Mevcut seyahat bilgileri korunur, eksik fotoğraflar ve kişi listelerindeki yeni adlar eklenir. Diğer düzenlemeler ve silmeler dosya aktarımıyla diğer cihaza uygulanmaz. Arşiv dosyası başına sınır 512 MB, fotoğraf başına sınır 15 MB'dır.

Yedek dosyası, fotoğraflar, seyahat notları ve eklenen kişi adları dâhil kişisel bilgiler içerir. Dosyayı Drive'da **Kısıtlı** erişimle saklayın. SEYİR aktarımı yalnızca seçtiğiniz dosyaya erişir ve Android'in yerel SEYİR kayıtlarını aynı uygulama veri alanında taşır.

### Google OAuth

SEYİR bu aşamada iki yönlü dosya aktarımı kullanır. Otomatik Drive erişimi için aynı Google Cloud projesinde Drive API, izin ekranı, web istemcisi ve yetkili web origin'i, Android istemcisi ve `com.tamga.otag` paketinin sabit imza SHA-1'i gerekir. İzin, kullanıcı onayıyla ve yalnızca SEYİR verisine yönelik `drive.appdata` gibi dar kapsamla verilmelidir. Mevcut Finans ve diğer Android modüllerinin Google yetkilendirmesi ayrı kalır. İstemci sırrı veya yenileme belirteci tarayıcıya, APK'ya ya da depoya eklenmemelidir.

### Seyahat yerini haritadan seçme

Seyahat ekleme ve düzenleme ekranında önce kapsamı seçin. Türkiye haritasından il seçildiğinde ülke ve şehir doldurulur. Dünya haritasından ülke veya bölge seçildiğinde ülke doldurulur ve şehir elle yazılabilir. Haritalar çevrimdışı çalışır. Küçük yerler ve klavye kullanımı için harita üzerindeki liste de kullanılabilir.

Arşivdeki **Türkiye seyahatlerim** ve **Dünya seyahatlerim** haritalarında kayıtlı yerler seyahat amacına göre renklenir. Bir yerde birden fazla amaç varsa renkler çizgili olarak birlikte görünür. Haritadaki yere dokunarak o yerin seyahatlerini açabilirsiniz. Eski kayıtlar il veya ülke adına göre eşleşir. Eşleşmeyen eski bir kaydı düzenleyip yeri haritadan seçebilirsiniz.

Başlangıç ve bitiş tarihleri boş bırakılabilir veya yıl, yıl ve ay, ya da tam tarih olarak saklanabilir. Yeni sürüm eski SEYİR yedeklerini açar. Kısmi tarih içeren yedekleri iki cihazda da güncel SEYİR sürümüyle açın.

Seyahat ekleme ve düzenleme ekranındaki **Kişiler** bölümünde birlikte gittiğiniz kişileri ve ziyaret ettiğiniz kişileri ayrı ayrı yazabilirsiniz. Her satır bir addır ve iki alan da isteğe bağlıdır. Kişi listelerini diğer cihazda görmek için güncel SEYİR sürümünü kullanın.

**Ülkelere göre** görünümü yurt dışı seyahatlerini, ziyaret sayısını ve ziyaret yıllarını ülke altında gösterir. Bir ülkeyi açınca ziyaretler en yeniden en eskiye sıralanır. **Bu ülkeye ziyaret ekle** ile ülke hazır gelir ve yeni bir seyahat kaydı oluşturulur. Tarih, kişiler, notlar ve fotoğraflar her ziyarete ayrı kaydedilir.

- Türkiye il sınırlarının [kaynağı](https://github.com/theaiagent/turkiye_iller_geojson/tree/31d266493c7093f1be484b181bb91ec4bf0a232b) OpenStreetMap katkıcılarıdır. [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) koşullarıyla yayımlanan [türetilmiş il sınırları](docs/seyir-map-tr.js), WGS 84 geometrilerinin SEYİR haritasına göre izdüşümünü ve yuvarlanmış koordinatlarını içerir.
- Dünya sınırları ve küçük yer işaretleri [Natural Earth 5.1.2](https://github.com/nvkelso/natural-earth-vector/tree/v5.1.2/geojson) verisinden gelir. [Kamu malı](https://www.naturalearthdata.com/about/terms-of-use/) olarak yayımlanmıştır.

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
