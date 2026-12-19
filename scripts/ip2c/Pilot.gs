// Yalnız sentetik pilot. Dışarıya açık uç nokta yok.
function ip2cDeneme() {
  try { ip2cYurut_(ip2cOrnek_(), true); }
  catch (e) { if (e.message !== 'PILOT_KESINTI') throw e; }
  const kurtarma = ip2cYurut_(ip2cOrnek_());
  const tekrar = ip2cYurut_(ip2cOrnek_());
  console.log(JSON.stringify({kurtarma, tekrar}));
  return {kurtarma, tekrar};
}

// Ayrı yürütmeler arasında yalnız sabit örneğin adımı saklanır.
function ip2cYurut_(g, kes = false) {
  ip2cDogrula_(g);
  const kilit = LockService.getScriptLock();
  kilit.waitLock(10000);
  try {
    const ayar = PropertiesService.getScriptProperties();
    function tablo(ad) {
      const key = 'ip2c_demo_' + ad;
      const id = ayar.getProperty(key);
      const isim = 'TAMGA IP2c DEMO ' + ad;
      if (!id) {
        const dosya = SpreadsheetApp.create(isim);
        const sayfa = dosya.getSheets()[0].setName(ad);
        sayfa.appendRow(['Kimlik','Bağlantı','Tutar','Sürüm']);
        SpreadsheetApp.flush();
        ayar.setProperty(key, dosya.getId());
        return sayfa;
      }
      const dosya = SpreadsheetApp.openById(id);
      if (dosya.getName() !== isim) throw Error('Pilot dosyası uyuşmuyor');
      return dosya.getSheetByName(ad);
    }
    const sayfalar = {car: tablo('Yakıt'), fin: tablo('Harcamalar')};
    const key = 'ip2c_adim_' + g.istekNo;
    const adim = ayar.getProperty(key);
    if (adim && !['BASLADI','YAKIT','TAMAM'].includes(adim)) throw Error('ADIM');
    if (!adim) ayar.setProperty(key, 'BASLADI');
    const sonuc = ip2cEkle_(g, {
      oku: ad => sayfalar[ad].getDataRange().getValues(),
      ekle: (ad, satir) => {
        if (adim === 'TAMAM' || (adim === 'YAKIT' && ad === 'car')) throw Error('KAYIT_EKSIK');
        sayfalar[ad].appendRow(satir);
        SpreadsheetApp.flush();
        if (ad === 'car') {
          ayar.setProperty(key, 'YAKIT');
          if (kes) throw Error('PILOT_KESINTI');
        }
      }
    });
    if (adim !== 'TAMAM') ayar.setProperty(key, 'TAMAM');
    return sonuc;
  } finally { kilit.releaseLock(); }
}

function ip2cOrnek_() {
  const y = 'YK-test-001', h = 'HR-test-001';
  return {sozlesme:1, islem:'bagliEkle', istekNo:'bagliEkle|car|'+y+'|fin|'+h,
    kaynak:{tablo:'car',sayfa:'Yakıt',kayit:{Kimlik:y,Bağlantı:h,'Ekstre tutarı (₩)':20000}},
    hedef:{tablo:'fin',sayfa:'Harcamalar',kayit:{Kimlik:h,Bağlantı:y,'Tutar (kart para birimi)':20000}}};
}

// Sadece sabit örnek kabul edilir. İki ayrı dosyada işlem atomik değildir.
function ip2cDogrula_(g) {
  function ayni(a, b) {
    if (a === b) return true;
    if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a)) return false;
    return Object.keys(a).length === Object.keys(b).length &&
      Object.keys(b).every(k => Object.prototype.hasOwnProperty.call(a,k) && ayni(a[k], b[k]));
  }
  if (!ayni(g, ip2cOrnek_())) throw Error('PILOT_DISI');
}

function ip2cEkle_(g, io) {
  ip2cDogrula_(g);
  const y = g.kaynak.kayit, h = g.hedef.kayit;
  const satirlar = {car:[y.Kimlik,y.Bağlantı,y['Ekstre tutarı (₩)'],1],
    fin:[h.Kimlik,h.Bağlantı,h['Tutar (kart para birimi)'],1]};
  function varMi(ad) {
    const [baslik,...kayitlar] = io.oku(ad);
    if (JSON.stringify(baslik) !== JSON.stringify(['Kimlik','Bağlantı','Tutar','Sürüm'])) throw Error('SEMA');
    if (kayitlar.length > 1 || (kayitlar.length && JSON.stringify(kayitlar[0]) !== JSON.stringify(satirlar[ad]))) throw Error('CAKISMA');
    return kayitlar.length === 1;
  }
  const car = varMi('car'), fin = varMi('fin');
  if (fin && !car) throw Error('YETIM_GIDER');
  for (const ad of ['car','fin']) {
    if (!varMi(ad)) io.ekle(ad,satirlar[ad]);
    if (!varMi(ad)) throw Error('BELIRSIZ');
  }
  return {sozlesme:1,istekNo:g.istekNo,ok:true,sonuc:{durum:fin?'zaten-var':car?'uzlasildi':'eklendi',surum:1}};
}
