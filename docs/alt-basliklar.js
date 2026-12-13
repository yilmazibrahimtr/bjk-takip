(function (root) {
  'use strict';

  const field = (key, label, type = 'text', options) => ({ key, label, type, ...options });
  const name = label => field('title', label, 'text', { required: true });
  const date = (label = 'Tarih') => field('date', label, 'date');
  const due = label => field('due', label, 'date');
  const note = (label = 'Not') => field('note', label, 'textarea');
  const pick = (key, label, options) => field(key, label, 'select', { options });
  const number = (key, label, extra) => field(key, label, 'number', extra);
  const url = label => field('url', label, 'url');
  const document = label => ({ fields: [name(label), date(), field('category', 'Kategori'), note('Açıklama veya aranabilir metin')], files: true });
  const local = (fields, extra) => ({ fields, ...extra });
  const sources = [
    ['Güney Kore · İngilizce', [['Yonhap', 'https://en.yna.co.kr/'], ['The Korea Herald', 'https://www.koreaherald.com/']]],
    ['Türkiye · İngilizce', [['Anadolu Agency', 'https://www.aa.com.tr/en'], ['Hürriyet Daily News', 'https://www.hurriyetdailynews.com/']]],
    ['Dünya · İngilizce', [['AP World News', 'https://apnews.com/world-news'], ['BBC World', 'https://www.bbc.com/news/world']]],
    ['Türkiye · Türkçe', [['TRT Haber', 'https://www.trthaber.com/'], ['NTV', 'https://www.ntv.com.tr/']]],
  ];

  const modules = {
    ulak: { title: 'ULAK', sections: {
      gelen: ['Gelen kutusu', 'ulak'],
      aramalar: ['Aramalar', 'ulak'],
      ayarlar: ['Ayarlar', 'ulak'],
    } },
    gundem: { title: 'AHVAL', sections: {
      bulten: ['Bülten', 'news'],
      piyasa: ['Kurlar', 'market'],
      arsiv: ['Gündem', 'newsArchive', local([name('Haber başlığı'), date(), field('url', 'Haber bağlantısı', 'url', { required: true }), pick('tag', 'Konu', ['Türkiye', 'Kore', 'Dünya', 'Güvenlik', 'Ekonomi', 'Spor', 'Diğer']), note('Kısa not')], { public: true })],
      tarih: ['Tarihte bugün', 'onThisDay'],
      'bulten-arsivi': ['Seoul Gündem arşivi', 'bulletinArchive'],
      acikkaynak: ['Açık kaynak özeti', 'local', local([
        name('Başlık'), date(), url('Paylaşım bağlantısı'), field('tags', 'Hashtag ve konular'), note('Kısa özet'),
      ], { public: true, help: 'Sosyal medyada takip etmek istediğin paylaşım ve etiketleri kaynak bağlantısıyla kaydet.' })],
    } },
    finans: { title: 'DEFTERDAR', sections: {
      odemeler: ['Bu ay', 'finance'],
      harcamalar: ['Harcamalar', 'finance'],
      duzenli: ['Düzenli ödemeler', 'finance'],
      hesaplar: ['Hesaplar ve hareketler', 'finance'],
      onay: ['Onay ve hareketler', 'finance'],
      iade: ['Geri ödemeler', 'finance'],
      fisler: ['Fiş ve ekstre', 'finance'],
      vergi: ['Vergi iadesi', 'finance'],
      // Aşağıdakiler menüde ayrı görünmez; eski bağlantılar ve kayıtlar korunur
      // (varlıklar "Hesaplar ve borçlar"da, projeksiyon "Bu ay"da, grafikler "Harcamalar"da gösterilir).

      varliklar: ['Varlıklar ve borçlar', 'portfolio', local([
        name('Kayıt adı'), pick('kind', 'Tür', ['Varlık', 'Alacak', 'Borç']),
        pick('currency', 'Birim', ['TRY', 'KRW', 'USD', 'EUR', 'Gram altın']), number('amount', 'Tutar', { min: 0, required: true }), date(), note(),
      ])],
      analiz: ['Birikim senaryosu', 'projection'],
      grafikler: ['Harcama grafikleri', 'financeStats'],
    } },
    arac: { title: 'GARAJ', sections: {
      guncel: ['Güncel araç', 'garage'],
      gecmis: ['Araç geçmişi', 'garage'],
      giderler: ['Yakıt ve giderler', 'garage'],
      bakim: ['Bakım ve sigorta', 'carMaintenance', local([
        name('Bakım veya sigorta kaydı'), pick('kind', 'Tür', ['Bakım', 'Sigorta', 'Muayene', 'Diğer']), date('İşlem tarihi'), due('Sonraki tarih'), number('km', 'Kilometre', { min: 0 }), note(),
      ])],
      'bakim-drive': ['Drive bakım kayıtları', 'garage'],
      surusler: ['Sürüşler', 'garage'],
      yol: ['Yol tarifi', 'navigation'],
    } },
    saglik: { title: 'SAĞLIK', sections: {
      randevular: ['Randevular ve hazırlık', 'life'],
      'gebelik-randevu': ['Randevular', 'local', local([name('Randevu adı'), field('date', 'Randevu tarihi', 'date', { required: true }),
        field('time', 'Saat', 'time'), field('place', 'Hastane / doktor'), pick('status', 'Durum', ['Planlandı', 'Yapıldı', 'İptal']), note()])],
      'gebelik-tarama': ['Testler ve taramalar', 'local', local([name('Test veya tarama adı'),
        pick('kind', 'Tarama', ['NIPT', 'İkili tarama', 'Üçlü tarama', 'Dörtlü tarama', 'Entegre tarama', 'Ayrıntılı ultrason', 'Diğer']),
        date('Tarih'), pick('status', 'Durum', ['Bekliyor', 'Yapıldı']), pick('result', 'Sonuç', ['', 'Düşük risk', 'Yüksek risk', 'Kontrol et']), field('place', 'Hastane / laboratuvar'), note('Sonuç notu / BÖRÜ analizi')],
        { files: true, help: 'Sonuç raporunu (PDF ya da fotoğraf) “PDF sonucu ekle” ile ver; BÖRÜ telefonda okur, risk sonuçlarını çıkarır ve buraya yazar. Raporu kayda ek olarak da saklayabilirsin.' })],
      'gebelik-odeme': ['Ödemeler ve geri ödemeler', 'local', local([name('Ödeme açıklaması'), date(),
        number('amount', 'Tutar', { min: 0, required: true }), pick('currency', 'Para birimi', ['KRW', 'TRY', 'USD']),
        pick('status', 'Ödeme', ['Bekliyor', 'Ödendi']), pick('refund', 'Geri ödeme', ['Yok', 'Bekleniyor', 'Alındı']), note()])],
      tahliller: ['Tahliller', 'local', local([pick('kisi', 'Kişi', ['Ben', 'Zeynep']), name('Test adı'), date(), field('value', 'Sonuç'), field('unit', 'Birim'), field('range', 'Rapordaki referans aralığı'), note()])],
      ilaclar: ['İlaçlar', 'local', local([
        pick('kisi', 'Kişi', ['Ben', 'Zeynep']), name('İlaç adı'), field('instructions', 'Reçetedeki kullanım notu'),
        pick('repeat', 'Hatırlatma', ['Her sabah', 'Her öğlen', 'Her akşam', 'Her gün', 'Tek sefer (tarihli)']), due('Hatırlatma tarihi (yalnızca tek seferde)'), field('time', 'Hatırlatma saati (boşsa sabah 08:00, öğlen 12:30, akşam 20:00)', 'time'), note(),
      ], { help: 'Her sabah, öğlen, akşam ve her gün seçenekleri her gün tekrarlanır; hatırlatmalar VAKANÜVİS içindeki Hatırlatmalar ekranında ve İlaç programında görünür.' })],
      olcumler: ['Ölçümler', 'local', local([pick('kisi', 'Kişi', ['Ben', 'Zeynep']), name('Ölçüm adı'), date(), field('value', 'Değer'), field('unit', 'Birim'), note()])],
      aktivite: ['Aktivite ve uyku', 'healthConnect'],
      program: ['İlaç programı', 'medSchedule'],
      ozet: ['Doktor özeti', 'doctorSummary'],
      gebelik: ['Gebelik', 'pregnancyHealth'],
      belgeler: ['Sağlık belgeleri', 'local', { fields: [pick('kisi', 'Kişi', ['Ben', 'Zeynep']), name('Belge başlığı'), date(), field('category', 'Kategori'), note('Açıklama veya aranabilir metin')], files: true }],
    } },
    ajanda: { title: 'VAKANÜVİS', sections: {
      takvim: ['Takvim ve randevular', 'calendar'],
      radar: ['Seul Radarı', 'seulRadar'],
      bugun: ['Bugün', 'today', local([name('Hatırlatma'), field('due', 'Tarih', 'date', { required: true })])],
      gorevler: ['Görevler', 'life', 'gorevler'],
      uyarilar: ['Hatırlatmalar', 'alerts', local([name('Hatırlatma'), field('due', 'Tarih', 'date', { required: true }), field('time', 'Saat', 'time'), pick('status', 'Durum', ['Açık', 'Tamamlandı']), note()])],
      kronoloji: ['Hayat kronolojisi', 'timeline', local([name('Olay'), date(), pick('kind', 'Alan', ['Kişisel', 'Kariyer', 'Aile', 'Garaj', 'Seyahat', 'Diğer']), note()])],
    } },
    kasa: { title: 'KASA', sections: {
      belgeler: ['Belgeler ve süreler', 'documents', { fields: [
        name('Belge başlığı'), pick('kind', 'Belge türü', ['Pasaport', 'Diplomatik kimlik', 'Yabancı kimlik kartı (ARC)', 'Ehliyet', 'Nüfus cüzdanı', 'Sigorta', 'Sözleşme', 'Diğer']),
        field('owner', 'Kime ait'), date('Düzenlenme tarihi'), due('Geçerlilik bitiş tarihi'), field('category', 'Kategori'), note('Açıklama veya aranabilir metin'),
      ], files: true, capture: true, help: 'Belgeyi fotoğrafla ya da dosya olarak ekle; bitiş tarihini girersen süre sayacı ve uyarı kendiliğinden kurulur.' }],
      sifreler: ['Şifreler', 'vault'],
      yedekleme: ['Yedekleme ve geri yükleme', 'vaultBackup'],
      teknoloji: ['Teknoloji envanteri', 'local', { fields: [
        name('Cihaz veya abonelik'), pick('kind', 'Tür', ['Telefon', 'Tablet', 'Bilgisayar', 'Saat', 'Araç içi', 'Ev elektroniği', 'Abonelik', 'Diğer']),
        field('serial', 'Seri numarası'), date('Alış veya başlangıç tarihi'), due('Garanti veya yenileme bitişi'),
        number('amount', 'Alış tutarı', { min: 0 }), pick('currency', 'Para birimi', ['KRW', 'TRY', 'USD', 'EUR']), field('place', 'Nerede / kimde'), note('Servis veya yenileme notları'),
      ], files: true, capture: true, help: 'Faturayı ya da garanti belgesini ekleyebilirsin; garanti bitişi uyarı merkezine düşer.' }],
      // Menüde ayrı görünmez; eski kayıtlar korunur ve "Belgeler ve süreler"de gösterilir.
      sureler: ['Belge süreleri (eski kayıtlar)', 'local', local([name('Belge adı'), date('Düzenlenme tarihi'), due('Geçerlilik bitiş tarihi'), note()])],
      tarayici: ['Taranan belgeler (eski kayıtlar)', 'local', { ...document('Belge başlığı'), capture: true }],
      drive: ['Google Drive belgeleri', 'drive'],
    } },
    ocak: { title: 'OCAK', sections: {
      tarihler: ['Önemli tarihler', 'local', local([name('Tarih adı'), date(), due('Hatırlatma tarihi'), note()])],
      kontroller: ['Gebelik ve kontroller', 'pregnancy', local([name('Kontrol veya tetkik'),
        pick('kind', 'Tür', ['Rutin kontrol', 'Ultrason', 'Kan tahlili', 'NIPT / tarama', 'Aşı', 'Acil / ek muayene', 'Diğer']),
        date(), field('time', 'Saat', 'time'), number('week', 'Gebelik haftası', { min: 0, max: 45, step: 1 }), field('place', 'Hastane / doktor'),
        due('Sonraki kontrol'), field('result', 'Sonuç / doktorun notu'), number('amount', 'Ödenen tutar', { min: 0 }), pick('currency', 'Para birimi', ['KRW', 'TRY', 'USD']),
        pick('refund', 'Kurumdan iade', ['Yok', 'Bekleniyor', 'Alındı']), note()], { files: true, capture: true, help: 'Ultrason görüntüsünü ya da raporu ekleyebilirsin. Ödediğin tutarı DEFTERDAR’a aşağıdaki düğmeyle işleyebilirsin.' })],
      // Gebelik sayacının temel bilgisi (menüde ayrı görünmez)
      gebelik: ['Gebelik bilgisi', 'local', local([name('Ad'), field('lmp', 'Son adet tarihi', 'date'), field('edd', 'Doktorun verdiği tahmini doğum tarihi', 'date'), note()])],
      hazirlik: ['Bebek hazırlıkları', 'local', local([name('Hazırlık veya alışveriş'), pick('cat', 'Kategori', ['Bebek odası', 'Giyim', 'Bakım ve hijyen', 'Beslenme', 'Araç ve puset', 'Sağlık', 'Hastane çantası', 'Resmî işlem', 'Diğer']), pick('status', 'Durum', ['Listede', 'Alındı', 'Tamamlandı']), number('amount', 'Bütçe', { min: 0 }), pick('currency', 'Para birimi', ['KRW', 'TRY', 'USD']), field('shop', 'Nereden (mağaza / bağlantı)'), due('Hedef tarih'), note()])],
      resmi: ['Doğum ve resmî işlemler', 'life', 'dogum'],
      anilar: ['Gelişim ve anılar', 'local', { ...document('Anı veya dönüm noktası'), capture: true }],
    } },
    seyahat: { title: 'SEYİR', sections: {
      ziyaretler: ['Ziyaretler', 'seyir'],
      haritalar: ['Haritalar', 'seyir'],
      fotograflar: ['Fotoğraflar ve anılar', 'seyir'],
      istatistik: ['Seyahat istatistikleri', 'seyir'],
      yedek: ['Yedek ve aktarım', 'seyir'],
      planlar: ['Seyahat planları', 'tripPlan', local([name('Gidilecek yer'), date('Gidiş'), field('end', 'Dönüş', 'date'),
        pick('purpose', 'Amaç', ['Tatil', 'Görev', 'Aile ziyareti', 'Toplantı / eğitim', 'Diğer']), field('people', 'Kimlerle'),
        field('transport', 'Ulaşım (uçuş, tren, araç)'), field('stay', 'Konaklama'),
        number('budget', 'Bütçe', { min: 0 }), number('spent', 'Harcanan', { min: 0 }), pick('currency', 'Para birimi', ['KRW', 'TRY', 'USD', 'EUR', 'JPY']),
        pick('visa', 'Vize', ['Gerekmiyor', 'Kontrol edilecek', 'Başvurulacak', 'Başvuruldu', 'Alındı']), due('Vize / evrak son tarihi'), note('Program ve notlar')],
        { help: 'Pasaport, vize ve bilet görsellerini KASA › Belgeler’de sakla; burada yalnızca planı tut.' })],
      plan: ['Hazırlık listesi', 'life', 'seyahat'],
    } },
    notlar: { title: 'NOTLAR', sections: {
      notlarim: ['Notlarım', 'notes'],
      baglantilar: ['Şifreli notlar', 'local', local([name('Not başlığı'), date(), field('tags', 'Etiketler'), field('related', 'İlgili kayıt veya kişi'), url('Bağlantı'), note('Not metni')])],
      kutuphane: ['Kütüphane ve araştırma', 'local', local([name('Eser veya araştırma başlığı'), pick('kind', 'Tür', ['Kitap', 'Makale', 'Film', 'Dizi', 'Araştırma']), field('author', 'Yazar veya yapımcı'), date(), pick('status', 'Durum', ['Listede', 'Devam ediyor', 'Tamamlandı']), number('rating', 'Puan / 10', { min: 0, max: 10 }), url('Kaynak'), note()])],
      kore: ['Kore yaşam rehberi', 'life', 'kore'],
    } },
    kunye: { title: 'YURT', sections: {
      ogrenim: ['Öğrenim', 'local', local([name('Okul'), pick('level', 'Düzey', ['İlköğretim', 'İlkokul', 'Ortaokul', 'Lise', 'Ön lisans', 'Lisans', 'Meslek eğitimi', 'Yüksek lisans', 'Doktora', 'Diğer']),
        field('dept', 'Bölüm / program'), field('lang', 'Eğitim dili'), field('place', 'Şehir / ülke'), field('date', 'Başlangıç', 'donem'), field('end', 'Mezuniyet', 'donem'), field('grade', 'Derece / not'), note('Tez, burs, başarılar')])],
      rutbe: ['Rütbeler', 'local', local([pick('title', 'Rütbe', ['Komiser Yardımcısı', 'Komiser', 'Başkomiser', 'Emniyet Amiri', 'Emniyet Müdürü (4. sınıf)', 'Emniyet Müdürü (3. sınıf)', 'Emniyet Müdürü (2. sınıf)', 'Emniyet Müdürü (1. sınıf)', 'Emniyet Müdürü (sınıf üstü)']),
        field('date', 'Rütbe tarihi', 'donem'), note('Not (terfi kurulu, kıdem vb.)')], { help: 'Yeni bir rütbe aldığında yalnızca rütbeyi ve tarihini gir; önceki rütbe çizelgede otomatik olarak o tarihte biter.' })],
      meslek: ['Görev ve atamalar', 'local', local([name('Unvan'), field('institution', 'Kurum'), field('unit', 'Birim'), field('place', 'Şehir / ülke'),
        pick('kind', 'Görev türü', ['Asli görev', 'Vekâlet', 'Yurt dışı görevlendirme', 'Geçici görevlendirme', 'Diğer']), field('date', 'Başlangıç', 'donem'), field('end', 'Bitiş', 'donem'), note('Sorumluluklar ve başarılar')],
        { help: 'Kartta o tarihteki rütbe, görev yeri ve unvan birlikte görünür; rütbe, Rütbeler kayıtlarından kendiliğinden bulunur. Yeni bir yere atandığında yeni kayıt ekle. Asli görevde bitiş tarihini boş bırakabilirsin; bir sonraki asli görev başlayınca önceki çizelgede kendiliğinden kapanır. Yurt dışı ve geçici görevlendirmeler ayrı şeritte gösterilir.' })],
      yerler: ['Görev yerleri', 'local', local([name('Görev yeri (şehir / ülke)'), field('institution', 'Kurum ve birim'), field('role', 'Görev'),
        field('date', 'Başlangıç', 'donem'), field('end', 'Bitiş', 'donem'), note('Öne çıkan işler')])],
      gorevler: ['Yurt dışı ve özel görevler', 'local', local([name('Görev / program adı'), field('place', 'Ülke / şehir'), field('org', 'Düzenleyen kurum (UNODC, OSCE…)'),
        pick('kind', 'Tür', ['Eğitim verdim', 'Toplantı', 'Konferans / seminer', 'Çalışma ziyareti', 'Operasyonel', 'Misyon', 'Diğer']),
        field('date', 'Başlangıç', 'donem'), field('end', 'Bitiş', 'donem'), note('Konu, katılımcılar, sonuç')])],
      toplantilar: ['Katıldığım toplantılar', 'local', local([name('Toplantı adı'), field('org', 'Düzenleyen'), field('place', 'Nerede (şehir / ülke)'),
        field('kapsam', 'Kapsam (konu, program)'), pick('rol', 'Rolüm', ['Katılımcı', 'Konuşmacı', 'Heyet başkanı', 'Heyet üyesi', 'Gözlemci']),
        field('date', 'Başlangıç', 'donem'), field('end', 'Bitiş', 'donem'), note('Gündem, sonuç, notlar')], { help: 'Yurt içi ve yurt dışı toplantılar. SEYİR’de mesleki amaçla işaretlediğin toplantı seyahatleri de burada görünür.' })],
      egitimler: ['Aldığım eğitimler', 'local', local([name('Eğitim adı'), field('org', 'Kimden (veren kurum / eğitmen)'), field('kapsam', 'Kapsam (program, proje, işbirliği)'), field('place', 'Nerede (şehir / ülke)'),
        pick('kind', 'Tür', ['Kurs', 'Sertifika programı', 'Seminer', 'Dil', 'Uzaktan eğitim', 'Diğer']), field('date', 'Başlangıç', 'donem'), field('end', 'Bitiş', 'donem'),
        number('hours', 'Süre (saat)', { min: 0 }), pick('cert', 'Sertifika', ['Var', 'Yok']), note()], { files: true, help: 'Sertifikanın fotoğrafını ya da PDF’ini ekleyebilirsin; şifreli tutulur.' })],
      verdigim: ['Verdiğim eğitimler', 'local', local([name('Eğitim / program adı'), field('audience', 'Kime (ülke, kurum)'), field('place', 'Nerede (şehir / ülke)'),
        field('kapsam', 'Kapsam (program, proje)'), field('org', 'Düzenleyen kurum (TİKA, UNODC…)'), field('topic', 'Verdiğim ders / modül'), number('participants', 'Katılımcı sayısı', { min: 0 }),
        field('date', 'Başlangıç', 'donem'), field('end', 'Bitiş', 'donem'), note('Konu ve sonuç')], { files: true, help: 'Eğitmen olarak katıldığın programlar. Hızlı girişte “Eğitmen” veya “Eğitim verdim” geçen program satırları buraya gelir.' })],
      koordinator: ['Koordinatörlükler', 'local', local([name('Program adı'), field('org', 'Düzenleyen / donör kurum'), field('place', 'Ülke / şehir'),
        field('audience', 'Katılımcı kurum ve ülkeler'), number('participants', 'Katılımcı sayısı', { min: 0 }),
        field('date', 'Başlangıç', 'donem'), field('end', 'Bitiş', 'donem'), note('Görevin, program sonucu')], { files: true, help: 'Koordinatör olarak yürüttüğün programlar. Hızlı girişte “Koordinatör” geçen program satırları buraya gelir.' })],
      aktar: ['Hızlı giriş', 'kunyeImport'],
      cv: ['CV oluşturucu', 'cvBuilder'],
      cizelge: ['Kariyer çizelgesi', 'lifeTimeline'],
      devlet: ['Devlet kapısı', 'devletKapisi'],
    } },
    bilge: { title: 'BÖRÜ', sections: {
      arama: ['BÖRÜ’ye sor', 'assistant', local([name('Hatırlanacak bilgi'), note('Ayrıntı')], { help: 'BÖRÜ’nün hafızası: “hatırla: …” diye yazdıkların burada tutulur.' })],
      oneriler: ['Öneriler', 'suggestions'],
      kariyer: ['Meslek hayatım', 'career', local([name('Görev, eğitim veya başarı'), pick('kind', 'Tür', ['Görev', 'Eğitim', 'Sertifika', 'Başarı']), field('institution', 'Kurum'), field('place', 'Görev yeri'), date('Başlangıç'), field('end', 'Bitiş', 'date'), note('Açıklama')])],
      dokumantasyon: ['Raporlar ve belgeler', 'local', { ...document('Belge başlığı'), capture: true, help: 'Mesleki belgelerin; aranabilir metin eklersen “Kayıtlarım hakkında sor” ve “Özet ve taslak” bunları kullanır.' }],
      isbirligi: ['İş birliği dosyaları', 'cooperation', local([
        name('Dosya / proje adı'), field('partner', 'Karşı kurum'), field('topic', 'Konu'),
        pick('status', 'Durum', ['Fikir', 'Hazırlık', 'Yazışmada', 'Toplantı planlandı', 'Devam ediyor', 'Askıda', 'Tamamlandı']),
        field('owner', 'Sorumlu'), date('Başlangıç'), due('Son tarih / sonraki adım tarihi'), field('next', 'Sonraki adım'), note('Notlar ve yazışma özeti'),
      ], { files: true, help: 'Türkiye–Kore dolandırıcılık çalışması gibi dosyaları durum ve son tarihleriyle izle; son tarihler Uyarı merkezine düşer.' })],
      taslak: ['Özet ve taslak', 'draft'],
      terimler: ['Diplomatik terminoloji', 'local', local([name('Türkçe terim'), field('en', 'İngilizce'), field('ko', 'Korece'), note('Anlamı ve kullanım örneği')])],
      kisiler: ['Kurum ve kişi rehberi', 'directory', local([name('Ad ve soyad'), field('role', 'Unvan ve görev'), field('institution', 'Kurum'),
        pick('group', 'Kurum grubu', ['KNPA', 'SMPA', 'Diğer Kore polisi', 'Kore kamu kurumu', 'Büyükelçilik', 'Türk kurumu', 'Yabancı misyon', 'Uluslararası kuruluş', 'Diğer']),
        field('phone', 'Telefon', 'tel'), field('email', 'E-posta', 'email'), pick('lang', 'İletişim dili', ['Korece', 'İngilizce', 'Türkçe', 'Diğer']),
        date('Son görüşme'), due('Sonraki temas'), note('Görüşme notu')], { files: true, capture: true, help: 'Kartvizit fotoğrafını ekleyebilirsin. Kayıtlar yalnız bu cihazda, şifreli tutulur.' })],
    } },
  };

  root.TAMGA ||= {};
  root.TAMGA.contentPlan = { modules, sources };
})(globalThis);
