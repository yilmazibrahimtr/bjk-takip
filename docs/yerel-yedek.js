/* TAMGA · Otomatik Drive yedeği
   - Şifreli yerel arşiv (.tamgayerel) günde bir kez kullanıcının kendi Drive'ındaki "TAMGA Yedek" klasörüne yüklenir.
     Dosya arşiv parolasıyla şifrelidir; Google dahil kimse içeriği okuyamaz. Yedek almak için arşivin açık olması gerekmez.
   - SEYİR arşivi (.tamgaseyir) aynı klasöre ayrıca yüklenir. 2.26'dan itibaren yedek-sifre.js ile şifrelenir
     (anahtar arşivde; arşiv bir kez açılınca hazırlanır). İP-3a (ERG-01): anahtar yoksa SEYİR şifresiz YÜKLENMEZ; o gün SEYİR
     yedeği atlanır, Drive'daki önceki SEYİR yedekleri korunur ve uyarı gösterilir. Eski şifresiz yedekler okunmaya devam eder.
   - İP-3a (ERG-63): anahtar, arşiv yedeği dışa aktarılmadan ÖNCE hazırlanır; böylece SEYİR'i şifreleyen özel anahtar aynı günün
     arşiv yedeğinde bulunur. Arşiv açıksa anahtarın o arşivde kayıtlı olduğu da doğrulanır.
   - 2.26: yükleme sonrası boyut doğrulanır; Drive appProperties'e yalnız sayılar yazılır (kayıt/fotoğraf adedi, şifreli mi).
   - Budama: her türden son 7 yedek + son 12 ayın her birinden bir yedek tutulur; eskiler kalıcı silinmez, Drive çöp kutusuna
     taşınır (30 gün geri alınabilir). Yeni yedek öncekilere göre çok küçükse (veri kaybı belirtisi) hiçbir yedek budanmaz.
   - Uygulama yeniden kurulduğunda "Arşiv oluştur" ekranında Drive'daki yedekten geri yükleme sunulur.
   - İP-3b (ERG-04): ek yedek (.tamgaek, yedek-sifre.js kabı, SEYİR ile aynı anahtar): beyaz listedeki tercihler ve cihazda
     duran kullanıcı içerikleri, şifresiz arşiv kayıtları ve merkezi yazıcının giden kutusu. Anahtar yoksa ek yedek de alınmaz.
     Geri yüklemede giden kutusu yedektenYukle ile (F1: çakışmada hiçbir şey yazılmaz), tercihler yalnız cihazda yoksa yazılır.
   - İP-3b: kurtarma zinciri. Aynı çalıştırmanın dosyaları `cift` ile bağlanır; tutulan her şifreli SEYİR/ek yedeğinin
     anahtarını taşıyan arşiv yedeği budanmaz. */
(function (root) {
  'use strict';
  const KLASOR = 'TAMGA Yedek', LS = 'tamga:yedek:v1', ARALIK = 20 * 3600e3, SAKLA = 7, AYLIK = 12, SURUM = '2.26';
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const durum = () => { try { return JSON.parse(root.localStorage.getItem(LS) || '{}'); } catch (e) { return {}; } };
  const yaz = o => { try { root.localStorage.setItem(LS, JSON.stringify({ ...durum(), ...o })); } catch (e) { } };
  const archive = () => root.TAMGA?.localArchive;
  const ymd = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const boyut = n => n > 1e6 ? (n / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1e3)) + ' KB';
  const zaman = t => t ? new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).format(new Date(t)) : '';

  async function token(etkilesimli) {
    const b = root.BJKP?.driveToken;
    if (!b) throw Error('Google bağlantısı hazır değil.');
    const t = await b(etkilesimli);
    if (!t) throw Error('Google girişi yok.');
    return t;
  }
  async function api(t, url, opt = {}) {
    const r = await fetch(url, { ...opt, headers: { Authorization: 'Bearer ' + t, ...(opt.headers || {}) } });
    if (!r.ok) { const j = await r.json().catch(() => ({})); throw Error((j.error && j.error.message) || 'Drive hatası ' + r.status); }
    return r;
  }
  const q = s => encodeURIComponent(s);
  const turOf = ad => /\.tamgaseyir$/i.test(ad) ? 'seyir' : /\.tamgayerel$/i.test(ad) ? 'yerel' : /\.tamgaek$/i.test(ad) ? 'ek' : '';

  async function klasor(t) {
    const kayitli = durum().klasor;
    if (kayitli) {
      try { const r = await api(t, `https://www.googleapis.com/drive/v3/files/${kayitli}?fields=id,trashed`); const j = await r.json(); if (!j.trashed) return kayitli; } catch (e) { }
    }
    const r = await api(t, `https://www.googleapis.com/drive/v3/files?q=${q(`name='${KLASOR}' and mimeType='application/vnd.google-apps.folder' and trashed=false and 'root' in parents`)}&fields=files(id)`);
    let id = ((await r.json()).files || [])[0]?.id;
    if (!id) {
      const c = await api(t, 'https://www.googleapis.com/drive/v3/files?fields=id', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: KLASOR, mimeType: 'application/vnd.google-apps.folder', description: 'TAMGA şifreli yerel arşiv ve SEYİR yedekleri. Silme.' }) });
      id = (await c.json()).id;
    }
    yaz({ klasor: id });
    return id;
  }

  // Büyük dosyalar için kesintiye dayanıklı (resumable) yükleme
  async function yukle(t, ad, blob, klasorId, ozellik = {}) {
    const appProperties = Object.fromEntries(Object.entries({ tamga: '1', surum: SURUM, ...ozellik }).map(([k, v]) => [k, String(v)]));
    const r = await api(t, 'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id', { method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': 'application/octet-stream', 'X-Upload-Content-Length': String(blob.size) },
      body: JSON.stringify({ name: ad, parents: [klasorId], mimeType: 'application/octet-stream', appProperties }) });
    const yer = r.headers.get('Location');
    if (!yer) throw Error('Drive yükleme adresi alınamadı.');
    const p = await fetch(yer, { method: 'PUT', headers: { 'Content-Type': 'application/octet-stream' }, body: blob });
    if (!p.ok) throw Error('Drive yüklemesi tamamlanamadı (' + p.status + ').');
    const id = (await p.json()).id;
    // Yükleme doğrulaması: Drive'daki boyut gönderilenle aynı olmalı
    const m = await (await api(t, `https://www.googleapis.com/drive/v3/files/${id}?fields=id,size`)).json();
    if (+m.size !== blob.size) throw Error(`Drive'a yüklenen ${ad} eksik görünüyor (${m.size} / ${blob.size} bayt).`);
    return id;
  }

  async function listele(t, klasorId) {
    const r = await api(t, `https://www.googleapis.com/drive/v3/files?q=${q(`'${klasorId}' in parents and trashed=false`)}&orderBy=createdTime desc&pageSize=200&fields=files(id,name,size,createdTime,appProperties)`);
    return ((await r.json()).files || []).map(f => ({ ...f, tur: turOf(f.name) })).filter(f => f.tur);
  }

  /** Budanacak yedekleri seçer (saf işlev, test edilir). dosyalar: yeniden eskiye. Dönüş: { sil: [...], durdu: 'neden' | '' } */
  function budamaPlani(dosyalar, { sakla = SAKLA, aylik = AYLIK } = {}) {
    const tut = new Set();
    const sirala = l => l.sort((a, b) => String(b.createdTime).localeCompare(String(a.createdTime)));
    for (const tur of ['yerel', 'seyir', 'ek']) {
      const liste = sirala(dosyalar.filter(x => x.tur === tur));
      if (!liste.length) continue;
      // Veri kaybı belirtisi: en yeni yedekteki kayıt sayısı, sayısı bilinen önceki yedeklerin en büyüğünün yarısından azsa budama yapılmaz
      const sayi = f => { const v = +(f.appProperties?.kayit ?? f.appProperties?.ziyaret); return Number.isFinite(v) ? v : null; };
      const yeni = sayi(liste[0]), enCok = Math.max(0, ...liste.slice(1).map(sayi).filter(v => v !== null));
      if (yeni !== null && enCok >= 4 && yeni < enCok / 2) return { sil: [], durdu: `${tur === 'yerel' ? 'Arşiv' : 'SEYİR'} yedeğindeki kayıt sayısı birden düştü (${yeni} / ${enCok}); eski yedekler korunuyor` };
      liste.slice(0, sakla).forEach(f => tut.add(f.id));
      // Ay çapası: her ayın en eski yedeği; son `aylik` ay için tutulur
      const capa = new Map();
      for (const f of liste) capa.set(String(f.createdTime).slice(0, 7), f.id);
      [...capa.keys()].sort().reverse().slice(0, aylik).forEach(ay => tut.add(capa.get(ay)));
    }
    // İP-3b kurtarma zinciri: tutulan her şifreli SEYİR/ek yedeğini açacak özel anahtar, aynı çalıştırmada (cift) ondan önce
    // yüklenen arşiv yedeğindedir (ERG-63). O arşiv yedeği budanmaz. cift'i olmayan eski dosyalarda aynı gün, öncesindeki en yeni arşiv.
    const yereller = sirala(dosyalar.filter(x => x.tur === 'yerel'));
    for (const f of dosyalar) {
      if (!tut.has(f.id) || f.tur === 'yerel' || String(f.appProperties?.sifreli) !== '1') continue;
      const cift = f.appProperties?.cift;
      const es = cift ? yereller.find(y => y.appProperties?.cift === cift)
        : yereller.find(y => String(y.createdTime).slice(0, 10) === String(f.createdTime).slice(0, 10) && String(y.createdTime) <= String(f.createdTime));
      if (es) tut.add(es.id);
    }
    return { sil: dosyalar.filter(f => ['yerel', 'seyir', 'ek'].includes(f.tur) && !tut.has(f.id)), durdu: '' };
  }

  async function budama(t, dosyalar) {
    const plan = budamaPlani(dosyalar);
    // Kalıcı silme yok: Drive çöp kutusuna taşınır (30 gün içinde geri alınabilir)
    for (const f of plan.sil) {
      try { await api(t, `https://www.googleapis.com/drive/v3/files/${f.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ trashed: true }) }); } catch (e) { }
    }
    return plan;
  }

  const SEYIR_ATLANDI = 'SEYİR yedeği bugün alınmadı: şifreleme anahtarı hazır değil. Arşivin kilidini bir kez açın; Drive’daki önceki SEYİR yedekleri korunuyor.';
  /** ERG-01/63: SEYİR'i şifreleyecek açık anahtar. Anahtar yoksa ya da (arşiv açıkken) özel anahtarı arşivde bulunamazsa null döner. */
  async function seyirAnahtari(A, YS) {
    const acik = await YS.acikAnahtar().catch(() => null);
    if (!acik) return null;
    if (A.unlocked?.()) {
      const kayitli = await A.list(true).then(l => l.some(r => r.scope === YS.SCOPE && r.values?.kid === acik.kid), () => false);
      if (!kayitli) return null;
    }
    return acik;
  }

  // ---------- ERG-04 · Ek yedek ----------
  /** Yedeğe giren localStorage anahtarları: tercihler ve yalnız bu cihazda duran kullanıcı içerikleri.
      Yeni bir kalıcı localStorage anahtarı eklenirse ya buraya ya DISARIDA'ya yazılmalı (test denetler, AGENTS kural 9). */
  const TERCIHLER = Object.freeze({
    'tamga:tema:v1': 'Tema', 'tamga:merkez:v1': 'Sabitlenen kısayollar', 'tamga:kurultay-kisayollari:v1': 'Kurultay kısayolları',
    'tamga:devlet:ulke': 'Devlet kapısı ülkesi', 'tamga:radar:kategori': 'Seul Radarı kategorisi', 'tamga:cv:v1': 'Özgeçmiş seçenekleri',
    'tamga:tb': 'Tarihte bugün seçenekleri', 'bjk:sport': 'Spor dalı', 'bjk:season:f': 'Futbol sezonu', 'bjk:season:b': 'Basketbol sezonu',
    'tamga:saglik:kisi': 'Sağlık kişisi', 'tamga:adim:hedef': 'Adım hedefi', 'tamga:baloncuk:v1': 'BÖRÜ baloncuk konumu',
    'tamga:skart-sira:v1': 'İstatistik sıralaması', 'tamga:harcamalar:gorsel:v1': 'Harcama görünümü',
    'tamga:life:v1': 'Yaşam merkezi listeleri', 'tamga:yerler:v1': 'Kayıtlı yerler', 'tamga:spor:kayitlar:v1': 'Spor takip kayıtları',
    'tamga:radar:gecmis:v1': 'Radar geçmişi (futbol)', 'tamga:radar:gecmis:basketbol:v1': 'Radar geçmişi (basketbol)',
    'tamga:defterdar:otomatik-odemeler:v1': 'Elle kaydedilen otomatik ödemeler', 'tamga:garaj:ozel-fotograflar:v1': 'GARAJ araç fotoğrafları',
  });
  /** Bilerek yedeğe alınmayanlar (anahtar ya da önek → neden). */
  const DISARIDA = Object.freeze({
    'tamga:yedek:v1': 'Bu cihazın yedek durumu', 'tamga:yedek:anahtar:v1': 'Arşivdeki anahtardan yeniden üretilir',
    'tamga:hc:son': 'Health Connect önbelleği', 'tamga:hc:gun': 'Health Connect önbelleği', 'tamga:hava:v1': 'Hava önbelleği',
    'tamga:spor:haberler:v1': 'Haber önbelleği', 'tamga:piyasa:v1': 'Kur önbelleği', 'tamga:logo:onbellek:v1': 'Önbellek (asıl kayıt arşivde)',
    'tamga:kullanim:v1': 'Bu cihazın kullanım istatistiği', 'tamga:seyir:trips:v1': 'Eski SEYİR listesi (IndexedDB’ye taşındı, SEYİR yedeğinde)',
    'tamga:ilac:': 'Günlük ilaç işareti', 'tamga:tb:': 'Oturum önbelleği (sessionStorage)', 'tamga:splash:played': 'Oturum işareti (sessionStorage)',
  });
  const EK_FORMAT = 'tamga-ek', EK_SURUM = 1, EK_ANAHTAR_SINIR = 4 * 1024 * 1024, EK_SINIR = 32 * 1024 * 1024;
  const EK_ATLANDI = 'Ek yedek (tercihler ve bekleyen işlemler) bugün alınmadı: şifreleme anahtarı hazır değil.';

  /** Yedek kaynakları. Uygulama canlı merkezi yazıcıyı yaziciBagla(gonder) ile bağlar (aşağıda); bu, giden kutusunu da kaynak olarak
      kaydeder. kaynakEkle yalnız test ve özel kaynak içindir; canlı istemci bağlandıktan sonra reddedilir. */
  const kaynaklar = new Map();
  function kaynakEkle(ad, kaynak) {
    if (ad !== 'gidenKutusu' || typeof kaynak?.al !== 'function' || typeof kaynak?.yukle !== 'function') throw Error('Yedek kaynağı tanınmadı.');
    if (canliIstemci) throw Error('Canlı giden kutusu değiştirilemez.');
    kaynaklar.set(ad, kaynak);
  }
  // İP-2c: yalnız uygulama bir gönderici sağladığında etkinleşir. Tek canlı kuyruk.
  let canliIstemci = null;
  function yaziciBagla(gonder) {
    if (typeof gonder !== 'function') throw Error('Gönderici gerekli.');
    if (canliIstemci) {
      if (canliIstemci.gonder !== gonder) throw Error('Başka bir gönderici bağlı.');
      return canliIstemci.istemci;
    }
    if (kaynaklar.has('gidenKutusu')) throw Error('Giden kutusu zaten bağlı.');
    const istemci = root.TAMGA.merkeziYazici.istemci({ gonder, gunluk: root.TAMGA.sheetsYazim.idbGunlugu() });
    kaynakEkle('gidenKutusu', { al: () => istemci.yedekVerisi(), yukle: v => istemci.yedektenYukle(v) });
    canliIstemci = { gonder, istemci };
    return istemci;
  }
  /** İP-3c: KÜNYE–SEYİR bağı. Okuma hatası boş liste sayılmaz (plan "doğrulanamadı" der ve durur). */
  async function seyirVar(kimlikler) {
    const S = root.TAMGA.seyirStore;
    if (!S) throw Error('SEYİR modülü hazır değil.');
    const var_ = new Set((await S.listTrips()).map(t => t.id));
    return new Set(kimlikler.filter(k => var_.has(k)));
  }
  let pasifIstemci = null;
  /** Kaynak bağlanmadıysa giden kutusu IndexedDB 'tamga-islem' günlüğünden okunur. Bu istemci hiçbir isteği göndermez. */
  function gidenKaynagi() {
    if (kaynaklar.has('gidenKutusu')) return kaynaklar.get('gidenKutusu');
    const MY = root.TAMGA?.merkeziYazici, SY = root.TAMGA?.sheetsYazim;
    if (!MY?.istemci || !SY?.idbGunlugu) return null;
    pasifIstemci ||= MY.istemci({ gonder: async () => { throw Object.assign(Error('Yedek istemcisi gönderim yapmaz.'), { ulasmadi: true }); }, gunluk: SY.idbGunlugu() });
    return { al: () => pasifIstemci.yedekVerisi(), yukle: v => pasifIstemci.yedektenYukle(v) };
  }

  async function ekTopla(A = archive()) {
    const tercihler = {};
    for (const k of Object.keys(TERCIHLER)) {
      let v = null; try { v = root.localStorage?.getItem(k); } catch (e) { }
      if (typeof v === 'string' && v.length <= EK_ANAHTAR_SINIR) tercihler[k] = v;
    }
    const acikKayitlar = A?.acikKayitlar ? await A.acikKayitlar() : [];
    const g = gidenKaynagi();
    const gidenKutusu = g ? await g.al() : null;
    return { format: EK_FORMAT, surum: EK_SURUM, olusturma: new Date().toISOString(), tercihler, acikKayitlar, gidenKutusu };
  }
  const ekSayim = ek => ({ tercih: Object.keys(ek.tercihler).length, acik: ek.acikKayitlar.length, istek: ek.gidenKutusu?.istekler?.length || 0 });

  function ekDenetle(ek) {
    if (!ek || ek.format !== EK_FORMAT || !Array.isArray(ek.acikKayitlar) || !ek.tercihler || typeof ek.tercihler !== 'object' || Array.isArray(ek.tercihler)) throw Error('Ek yedek tanınmadı.');
    if (ek.surum !== EK_SURUM) throw Error(`Ek yedek sürümü desteklenmiyor (${ek.surum}).`);
    for (const [k, v] of Object.entries(ek.tercihler)) {
      if (!Object.prototype.hasOwnProperty.call(TERCIHLER, k) || typeof v !== 'string' || v.length > EK_ANAHTAR_SINIR) throw Error('Ek yedekte tanınmayan ya da geçersiz tercih var; hiçbir şey yüklenmedi.');
    }
    if (ek.gidenKutusu != null && (typeof ek.gidenKutusu !== 'object' || !Array.isArray(ek.gidenKutusu.istekler))) throw Error('Ek yedekteki giden kutusu geçersiz; hiçbir şey yüklenmedi.');
    return ek;
  }

  async function ekAc(dosya) {
    const YS = root.TAMGA.yedekSifre;
    if (!YS || !(await YS.sifreliMi(dosya))) throw Error('Bu dosya şifreli TAMGA ek yedeği değil.');
    const { blob, baslik } = await YS.coz(dosya, k => YS.ozelBulArsiv(k));
    if (baslik.tur !== 'ek') throw Error('Bu şifreli yedek ek yedek değil.');
    if (blob.size > EK_SINIR) throw Error('Ek yedek çok büyük.');
    let ek; try { ek = JSON.parse(await blob.text()); } catch (e) { throw Error('Ek yedek okunamadı.'); }
    return ekDenetle(ek);
  }

  /** Geri yükleme sırası: (1) bütün içerik denetlenir, (2) giden kutusu yedektenYukle ile yüklenir; F1 çakışmasında hiçbir şey
      yazılmaz ve işlem durur, (3) açık kayıtlar yalnız eklenir, (4) tercihler yalnız cihazda yoksa yazılır, var olan korunur. */
  async function ekGeriYukle(ek, secim = { tercihler: true, acik: true, giden: true }) {
    ekDenetle(ek);
    const A = archive(), r = { istek: 0, acik: 0, tercih: 0, korunanTercih: 0 };
    if (secim.acik && ek.acikKayitlar.length) await A.acikKayitlariYukle(ek.acikKayitlar, { yalnizDenetle: true });
    const g = gidenKaynagi();
    if (secim.giden && ek.gidenKutusu?.istekler?.length) {
      if (!g) throw Error('Bekleyen işlemler bu sürümde yüklenemiyor; ek yedekten hiçbir şey yüklenmedi.');
      r.istek = await g.yukle(ek.gidenKutusu);
    }
    if (secim.acik && ek.acikKayitlar.length) r.acik = await A.acikKayitlariYukle(ek.acikKayitlar);
    if (secim.tercihler) {
      for (const [k, v] of Object.entries(ek.tercihler)) {
        const m = root.localStorage.getItem(k);
        if (m === null) { root.localStorage.setItem(k, v); r.tercih++; } else if (m !== v) r.korunanTercih++;
      }
    }
    return r;
  }

  let calisiyor = null;
  async function yedekle({ zorla = false, etkilesimli = false } = {}) {
    if (calisiyor) return calisiyor;
    calisiyor = (async () => {
      const A = archive();
      if (!A?.available?.() || !(await A.hasProfile())) return { atlandi: 'arşiv yok' };
      if (!zorla && Date.now() - (durum().son || 0) < ARALIK) return { atlandi: 'yakın zamanda alındı' };
      if (root.navigator?.onLine === false) return { atlandi: 'çevrimdışı' };
      try {
        const t = await token(etkilesimli);
        const kid = await klasor(t);
        const gun = ymd(), sonuc = { son: Date.now(), hata: '', uyari: '' };
        const S = root.TAMGA.seyirStore, SA = root.TAMGA.seyirArchive, YS = root.TAMGA.yedekSifre;
        // ERG-63: anahtar arşiv yedeğinden önce hazırlanır (ilk gün de SEYİR'in özel anahtarı aynı günün arşiv yedeğine girer)
        if (YS && A.unlocked?.()) await YS.anahtarHazirla(A).catch(() => null);
        const yerel = await A.exportBackup();
        // ERG-03: sayılar dışa aktarılan dosyanın kendisinden (eski arşiv modülünde stats'a düşülür)
        const say = A.disaAktarimOzeti?.(yerel) || (A.stats ? await A.stats().catch(() => null) : null);
        const cift = sonuc.son.toString(36);
        await yukle(t, `TAMGA-YEREL-${gun}.tamgayerel`, yerel, kid, { tur: 'yerel', sifreli: 1, cift, ...(say ? { kayit: say.kayit, ek: say.ek } : {}) });
        sonuc.yerelBoyut = yerel.size; sonuc.yerelKayit = say?.kayit ?? null;
        const uyar = m => { sonuc.uyari = [sonuc.uyari, m].filter(Boolean).join(' · '); };
        if (say?.sinirAsan) uyar(`${say.sinirAsan} kayıt geri yükleme sınırını (4 MB) aşıyor; bu kayıtlar yedekten geri yüklenemez.`);
        let geziler = null;
        try {
          if (S && SA) geziler = await S.listTrips();
        } catch { /* Okuma hatası boş liste sayılmaz. */ }
        if (!Array.isArray(geziler)) {
          Object.assign(sonuc, { seyirAtlandi: true, seyirBoyut: 0, seyirSayi: null, seyirFoto: null, seyirSifreli: null,
            uyari: 'SEYİR yedeği bugün alınmadı. Gezi listesi okunamadı veya arşiv modülü hazır değil. Önceki yedekler korundu.' });
        } else if (geziler.length) {
          const acik = YS ? await seyirAnahtari(A, YS) : null;
          if (!acik) {
            // ERG-01: şifresiz SEYİR yüklenmez; önceki SEYİR yedekleri Drive'da kalır
            Object.assign(sonuc, { seyirAtlandi: true, seyirBoyut: 0, seyirSayi: geziler.length, seyirFoto: null, seyirSifreli: null, uyari: SEYIR_ATLANDI });
          } else {
            const anlik = await S.snapshot();
            const paket = await YS.sifrele(SA.pack(anlik), acik.key, acik.kid, { tur: 'seyir', icerik: 'TAMGASY2', uygulama: SURUM });
            await yukle(t, `TAMGA-SEYIR-${gun}.tamgaseyir`, paket, kid, { tur: 'seyir', sifreli: 1, cift, kid: acik.kid, ziyaret: anlik.trips.length, foto: anlik.photos.length });
            sonuc.seyirBoyut = paket.size; sonuc.seyirSayi = anlik.trips.length; sonuc.seyirFoto = anlik.photos.length; sonuc.seyirSifreli = true; sonuc.seyirAtlandi = false;
          }
        }
        // ERG-04: ek yedek (tercihler, cihazdaki içerikler, açık kayıtlar, giden kutusu). Şifresiz yüklenmez.
        let ekAtlandi = false;
        try {
          const ek = await ekTopla(A), n = ekSayim(ek);
          if (n.tercih || n.acik || n.istek) {
            const acik = YS ? await seyirAnahtari(A, YS) : null;
            const metin = new Blob([JSON.stringify(ek)]);
            if (!acik) { ekAtlandi = true; uyar(EK_ATLANDI); }
            else if (metin.size > EK_SINIR) { ekAtlandi = true; uyar('Ek yedek 32 MB sınırını aşıyor; bugün alınmadı.'); }
            else {
              const paket = await YS.sifrele(metin, acik.key, acik.kid, { tur: 'ek', icerik: 'tamga-ek-v1', uygulama: SURUM });
              await yukle(t, `TAMGA-EK-${gun}.tamgaek`, paket, kid, { tur: 'ek', sifreli: 1, cift, kid: acik.kid, ...n });
              Object.assign(sonuc, { ekBoyut: paket.size, ekTercih: n.tercih, ekAcik: n.acik, ekIstek: n.istek });
            }
          }
        } catch (e) { ekAtlandi = true; uyar('Ek yedek alınamadı: ' + e.message); }
        // SEYİR atlandıysa anahtar eski arşivlerden birinde olabilir: hiçbir tür budanmaz (B1). Ek atlandıysa eş arşivleri de koru (B2).
        const plan = (sonuc.seyirAtlandi || ekAtlandi) ? { sil: [], durdu: '' } : await budama(t, await listele(t, kid));
        if (plan.durdu) uyar(plan.durdu);
        yaz(sonuc);
        return sonuc;
      } catch (e) {
        yaz({ hata: e.message, hataZaman: Date.now() });
        if (zorla) throw e;
        return { hata: e.message };
      }
    })().finally(() => { calisiyor = null; });
    return calisiyor;
  }

  async function indir(t, id) {
    const r = await api(t, `https://www.googleapis.com/drive/v3/files/${id}?alt=media`);
    return await r.blob();
  }

  // ---------- Arayüz ----------
  function durumKarti() {
    const d = durum();
    const satir = d.son ? `Son yedek: <b>${esc(zaman(d.son))}</b> · arşiv ${esc(boyut(d.yerelBoyut || 0))}${d.yerelKayit != null ? ` (${d.yerelKayit} kayıt)` : ''}${d.seyirBoyut ? ` · SEYİR ${esc(boyut(d.seyirBoyut))} (${d.seyirSayi} ziyaret${d.seyirFoto != null ? `, ${d.seyirFoto} fotoğraf` : ''}${d.seyirSifreli ? ', şifreli' : d.seyirSifreli === false ? ', şifresiz' : ''})` : ''}${d.ekBoyut ? ` · ek yedek (${d.ekTercih} tercih${d.ekIstek ? `, ${d.ekIstek} bekleyen işlem` : ''})` : ''}` : 'Henüz Drive yedeği alınmadı.';
    const s = saglik();
    const hata = d.hata && (!d.son || (d.hataZaman || 0) > d.son) ? `<p class="small neg">Son deneme başarısız: ${esc(d.hata)}</p>` : '';
    const uyari = [d.uyari, s && s.kod === 'eski' ? s.alt.split(':')[0] + '.' : ''].filter(Boolean).map(u => `<p class="small neg">${esc(u)}</p>`).join('');
    return `<div class="card yedek-drive" data-yedek-kart><h3>Otomatik Drive yedeği</h3>
      <p class="small mute">Şifreli arşiv ve SEYİR, günde bir kez Google Drive'ındaki “${KLASOR}” klasörüne kendiliğinden yedeklenir. Arşiv ve SEYİR yedekleri şifrelidir. Son ${SAKLA} yedek ve son ${AYLIK} ayın her birinden bir yedek saklanır; eskiler Drive çöp kutusuna taşınır (30 gün geri alınabilir).</p>
      <p class="small">${satir}</p>${hata}${uyari}
      <div class="inline"><button type="button" class="btn" data-yedek="simdi">Şimdi Drive'a yedekle</button><button type="button" class="btn ghost" data-yedek="liste">Yedekleri göster</button></div>
      <p class="small" role="status" data-yedek-durum></p><div data-yedek-liste></div></div>`;
  }

  function geriYukleKarti() {
    return `<div class="card yedek-drive" data-yedek-kart><h3>Drive'daki yedekten geri yükle</h3>
      <p class="small mute">TAMGA'yı yeniden kurduysan Drive'daki son yedeği eski arşiv parolanla geri yükle. Yeni parolayı önce oluşturduysan da olur: boş arşivin kilidini açıp Kasa › Yedekleme'den geri yükle.</p>
      <button type="button" class="btn" data-yedek="liste">Drive'daki yedekleri bul</button>
      <p class="small" role="status" data-yedek-durum></p><div data-yedek-liste></div></div>`;
  }

  function listeHtml(dosyalar) {
    if (!dosyalar.length) return '<p class="small mute">Drive’da TAMGA yedeği bulunamadı.</p>';
    const yerel = dosyalar.filter(f => f.tur === 'yerel'), seyir = dosyalar.filter(f => f.tur === 'seyir'), ekler = dosyalar.filter(f => f.tur === 'ek');
    const ilk = { yerel: yerel[0], seyir: seyir[0], ek: ekler[0] };
    const satir = (f, ad = f.tur) => `<label class="yedek-satir"><input type="radio" name="yedek-${ad}" value="${esc(f.id)}"${f === ilk[f.tur] ? ' checked' : ''}><span><b>${esc(zaman(f.createdTime))}</b><small>${esc(f.name)} · ${esc(boyut(+f.size || 0))}</small></span></label>`;
    return `${yerel.length ? `<form class="content-form" data-yedek-geri="yerel"><h4>Şifreli arşiv</h4>${yerel.map(satir).join('')}
        <div class="field"><label for="yedek-parola">Arşiv parolası (yedeği aldığın parola)</label><input id="yedek-parola" name="parola" type="password" autocomplete="current-password" required></div>
        <button type="submit" class="btn">Arşivi geri yükle</button></form>` : ''}
      ${yerel.length && archive()?.geriYuklemePlani ? `<form class="content-form" data-yedek-geri="modul"><h4>Seçili modülleri geri yükle</h4>
        <p class="small mute">Önce plan gösterilir; onaylamadan hiçbir şey yazılmaz. Bu cihazdaki arşiv açık olmalı. Yalnız eksik kayıtlar eklenir.</p>
        ${yerel.map(f => satir(f, 'modul')).join('')}
        <div class="field"><label for="yedek-modul-parola">Yedeğin arşiv parolası</label><input id="yedek-modul-parola" name="parola" type="password" autocomplete="current-password" required></div>
        <div class="yedek-moduller">${Object.entries(archive().MODULLER).filter(([m]) => m !== 'sistem').map(([m, ad]) => `<label class="yedek-satir"><input type="checkbox" name="modul" value="${esc(m)}"><span>${esc(ad)}</span></label>`).join('')}</div>
        <button type="submit" class="btn ghost">Planı göster</button><div data-yedek-plan></div></form>` : ''}
      ${seyir.length ? `<form class="content-form" data-yedek-geri="seyir"><h4>SEYİR</h4>${seyir.map(satir).join('')}
        <button type="submit" class="btn ghost">SEYİR'i geri yükle</button><small class="mute">Mevcut seyahatler korunur, yalnızca eksikler eklenir.</small></form>` : ''}
      ${ekler.length ? `<form class="content-form" data-yedek-geri="ek"><h4>Tercihler ve bekleyen işlemler</h4>${ekler.map(satir).join('')}
        <label class="yedek-satir"><input type="checkbox" name="tercihler" checked><span>Tercihler ve bu cihazda tutulan listeler (cihazdakiler korunur)</span></label>
        <label class="yedek-satir"><input type="checkbox" name="acik" checked><span>Şifresiz arşiv kayıtları (yalnız eksikler)</span></label>
        <label class="yedek-satir"><input type="checkbox" name="giden" checked><span>Gönderilmeyi bekleyen tablo işlemleri</span></label>
        <button type="submit" class="btn ghost">Ek yedeği geri yükle</button><small class="mute">Önce arşivi geri yükle; ek yedek arşivdeki anahtarla açılır.</small></form>` : ''}`;
  }

  let bekleyenPlan = null;
  /** İP-3c: planın özeti. Özel anahtar ve kayıt içerikleri gösterilmez; yalnız sayılar ve (anahtar dışı) başlıklar. */
  function planHtml(plan) {
    const ad = m => archive().MODULLER[m] || m;
    const satirlar = Object.entries(plan.modulSayim).map(([m, x]) => `<tr><td>${esc(ad(m))}</td><td>${x.eklenecek}</td><td>${x.korunacak}</td><td>${x.cakisan}</td><td>${x.ek}</td></tr>`).join('')
      || '<tr><td colspan="5">Seçilen modüllerde yedekte kayıt yok.</td></tr>';
    const cak = plan.cakismalar.length ? `<p class="small"><b>Çakışan kayıtlar:</b> ${plan.cakismalar.slice(0, 10).map(c => esc(`${c.baslik} (${c.neden})`)).join(' · ')}${plan.cakismalar.length > 10 ? ' …' : ''}</p>` : '';
    const eksik = plan.eksikBagimlilik.map(d => `<p class="small"><b>Eksik bağımlılık:</b> ${d.sayi} kayıt · ${esc(d.neden)}</p>`).join('');
    const ekm = plan.ekModuller.map(x => `<label class="yedek-satir"><input type="checkbox" name="ek-modul" value="${esc(x.modul)}"><span>${esc(x.ad)} da eklensin (${x.sayi}) · ${esc(x.neden)}</span></label>`).join('');
    return `<table class="yedek-plan"><thead><tr><th>Modül</th><th>Eklenecek</th><th>Korunacak</th><th>Çakışan</th><th>Ek dosya</th></tr></thead><tbody>${satirlar}</tbody></table>
      ${cak}${eksik}${ekm}
      ${plan.uygulanabilir && plan.sayim.eklenecek + plan.ekModuller.length ? '<button type="button" class="btn" data-yedek="plan-uygula">Onayla ve eksikleri ekle</button>'
        : `<p class="small">${plan.uygulanabilir ? 'Eklenecek kayıt yok.' : 'Bu plan uygulanamaz; hiçbir şey yazılmayacak.'}</p>`}`;
  }

  const kartOf = el => el.closest('[data-yedek-kart]');
  const bildir = (kart, m) => { const s = kart?.querySelector('[data-yedek-durum]'); if (s) s.textContent = m; };

  root.document?.addEventListener('click', async e => {
    const b = e.target.closest('[data-yedek]'); if (!b) return;
    const kart = kartOf(b); b.disabled = true;
    try {
      if (b.dataset.yedek === 'simdi') {
        bildir(kart, 'Drive’a yedekleniyor…');
        const r = await yedekle({ zorla: true, etkilesimli: true });
        bildir(kart, r.atlandi ? 'Yedek alınmadı: ' + r.atlandi + '.' : 'Yedek Drive’a yüklendi.');
        const yeni = root.document.createElement('div'); yeni.innerHTML = durumKarti(); kart.replaceWith(yeni.firstElementChild);
      } else if (b.dataset.yedek === 'plan-uygula') {
        const f = b.closest('form');
        const ekModuller = [...f.querySelectorAll('input[name="ek-modul"]:checked')].map(x => x.value);
        bildir(kart, 'Plan uygulanıyor…');
        const r = await archive().planiUygula(bekleyenPlan, { ekModuller });
        bekleyenPlan = null; f.querySelector('[data-yedek-plan]').innerHTML = '';
        bildir(kart, `${r.eklenen} kayıt eklendi${r.ek ? ` (${r.ek} ek dosyayla)` : ''}. Var olan kayıtlara dokunulmadı.`);
        setTimeout(() => root.bjkRender?.(), 1200);
        return;
      } else if (b.dataset.yedek === 'liste') {
        bildir(kart, 'Drive’daki yedekler aranıyor…');
        const t = await token(true);
        kart.querySelector('[data-yedek-liste]').innerHTML = listeHtml(await listele(t, await klasor(t)));
        bildir(kart, '');
      }
    } catch (err) { bildir(kart, err.message); } finally { b.disabled = false; }
  });

  root.document?.addEventListener('submit', async e => {
    const f = e.target.closest('[data-yedek-geri]'); if (!f) return;
    e.preventDefault();
    const kart = kartOf(f), tur = f.dataset.yedekGeri, id = f.querySelector(`input[name="yedek-${tur}"]:checked`)?.value;
    if (!id) return;
    const btn = f.querySelector('button[type="submit"]'); btn.disabled = true;
    try {
      bildir(kart, 'Yedek indiriliyor…');
      const blob = await indir(await token(true), id);
      if (tur === 'modul') {
        const moduller = [...f.querySelectorAll('input[name="modul"]:checked')].map(x => x.value);
        if (!moduller.length) throw Error('En az bir modül seç.');
        bildir(kart, 'Yedek doğrulanıyor, plan çıkarılıyor (hiçbir şey yazılmıyor)…');
        bekleyenPlan = await archive().geriYuklemePlani(blob, f.elements.parola.value, { moduller, seyirVar });
        f.querySelector('[data-yedek-plan]').innerHTML = planHtml(bekleyenPlan);
        bildir(kart, 'Planı incele; onaylamadan hiçbir şey yazılmaz.');
        btn.disabled = false;
        return;
      } else if (tur === 'yerel') {
        bildir(kart, 'Yedek doğrulanıyor ve geri yükleniyor…');
        const n = await archive().restoreBackup(blob, f.elements.parola.value);
        const g = archive().sonGeriYukleme?.();
        bildir(kart, g?.yenidenSifrelendi ? `${n} kayıt geri yüklendi ve bu cihazın arşiv parolasıyla şifrelendi. Kilidi bu cihazdaki parolanla açmaya devam et.` : `${n} kayıt geri yüklendi. Arşiv açıldı.`);
      } else if (tur === 'ek') {
        const r = await ekGeriYukle(await ekAc(blob), { tercihler: f.elements.tercihler.checked, acik: f.elements.acik.checked, giden: f.elements.giden.checked });
        bildir(kart, `${r.tercih} tercih, ${r.acik} açık kayıt ve ${r.istek} bekleyen işlem geri yüklendi${r.korunanTercih ? `; cihazdaki ${r.korunanTercih} tercih korundu` : ''}.`);
      } else {
        const veri = root.TAMGA.yedekSifre ? await root.TAMGA.yedekSifre.seyirAc(blob) : await root.TAMGA.seyirArchive.unpack(blob);
        const r = await root.TAMGA.seyirStore.merge(veri);
        bildir(kart, `${r.trips} seyahat ve ${r.photos} fotoğraf eklendi; ${r.kept} mevcut seyahat korundu.`);
      }
      setTimeout(() => root.bjkRender?.(), 1200);
    } catch (err) { bildir(kart, err.message); btn.disabled = false; }
  });

  // Kendiliğinden yedek: açılıştan bir süre sonra, arka plana geçerken ve uygulama açık kaldıkça saatte bir denetlenir (günde en çok bir yedek)
  const dene = () => yedekle().catch(() => { });
  if (root.document) {
    setTimeout(dene, 45e3);
    root.document.addEventListener('visibilitychange', () => { if (root.document.visibilityState === 'hidden') dene(); });
    setInterval(dene, 3600e3);
  }

  /** OTAĞ göstergesi için yedek sağlığı: sorun yoksa null. */
  function saglik(simdi = Date.now()) {
    const d = durum();
    if (!d.son && !d.hata) return null;
    const gun = d.son ? Math.floor((simdi - d.son) / 864e5) : null;
    if (d.son == null || gun >= 3) return { kod: 'eski', baslik: 'Drive yedeği', deger: d.son ? gun + ' gün' : 'yok', alt: d.son ? `Son başarılı yedek ${gun} gün önce${d.hata ? ': ' + d.hata : ''}` : 'Henüz başarılı yedek yok', rota: 'kasa/yedekleme', seviye: gun >= 7 || !d.son ? 'kritik' : 'uyari' };
    if (d.uyari) return { kod: 'uyari', baslik: 'Drive yedeği', deger: '!', alt: d.uyari, rota: 'kasa/yedekleme', seviye: 'uyari' };
    return null;
  }

  root.TAMGA ||= {};
  root.TAMGA.yedek = { yedekle, durum, durumKarti, geriYukleKarti, listeHtml, saglik, budamaPlani, yaziciBagla, kaynakEkle, seyirVar, planHtml, ekTopla, ekAc, ekGeriYukle, ekDenetle, TERCIHLER, DISARIDA };
  if (typeof module === 'object' && module.exports) module.exports = { budamaPlani, TERCIHLER, DISARIDA };
})(typeof window !== 'undefined' ? window : globalThis);
