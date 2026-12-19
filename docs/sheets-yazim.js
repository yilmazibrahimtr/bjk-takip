/* TAMGA · ERGENEKON İP-2a · Kimlikli E-Tablo yazım katmanı
   ERG-20 (sabit aralık ve üzerine yazma), ERG-61 (kısmi ve içerideki boş satırlar),
   ERG-62 (formül sütunlarının korunması), ERG-74 (kalıcı kayıt ve bağlantı kimliği).

   İlkeler
   - Satır numarası kalıcı kimlik değildir. Her yazılabilir sayfada "Kimlik" sütunu bulunur; kayıt taslak açılırken
     kimlik alır ve kimlik hiç değişmez. Türetilen kayıtlar kaynağını "Bağlantı" sütununda taşır.
   - Ekleme tek çağrıdır: values:append, RAW, INSERT_ROWS. Satırı sunucu seçer; sabit aralık ve firstEmpty yoktur.
     Tarih/saat seri sayı olarak gönderilir (tarihSeri, saatSeri), böylece iki adımlı RAW + USER_ENTERED yazım olmaz.
   - Verilmeyen sütunlara null gönderilir. Sheets null hücreyi atlar; boş metin ('') ARRAYFORMULA taşmasını bozar.
   - Yanıt kaybında (ağ, zaman aşımı, 429, 5xx) işlem kimliğiyle uzlaştırılır: önce Kimlik sütunu okunur,
     kayıt varsa yeniden gönderilmez. Kesin hatada (diğer 4xx) yeniden deneme yoktur.
   - Güncelleme ve silme kimlikle bulunur, beklenen değerler karşılaştırılır; eşleşme yoksa ya da birden fazlaysa
     hiçbir hücre yazılmaz. Silme "Durum = Silindi" işaretidir; satır boşaltılmaz, formüller korunur.
   - Bağlı işlem (ör. yakıt + gideri): bağlantı bulunamazsa ya da birden fazla eşleşme varsa İKİ kayıt da korunur.
   - Arıza durumunda eski firstEmpty yoluna dönülmez (Faz 5 R2): yazım durur, bekleyen işlem günlükte kalır.
   Bu dosya tarayıcıda window.TAMGA.sheetsYazim, Node'da module.exports olarak yüklenir. Kişisel veri içermez. */
(function (root) {
  'use strict';

  const SURUM = 1;
  const KIMLIK = 'Kimlik', BAGLANTI = 'Bağlantı', DURUM = 'Durum', SILINDI = 'Silindi';
  const GUNLUK_OMUR = 7 * 864e5;
  const KIMLIK_RE = /^[A-Z]{1,4}-[0-9a-z]{6,12}-[0-9a-z]{6,16}(?:#[1-9]\d{0,2})?$/;

  class YazimHatasi extends Error {
    constructor(kod, mesaj, ek = {}) { super(mesaj); this.name = 'YazimHatasi'; this.kod = kod; Object.assign(this, ek); }
  }
  const hata = (kod, mesaj, ek) => new YazimHatasi(kod, mesaj, ek);

  // ---------------------------------------------------------------- Yardımcılar
  function sutunHarf(i) {
    let s = '', n = i + 1;
    while (n > 0) { const m = (n - 1) % 26; s = String.fromCharCode(65 + m) + s; n = Math.floor((n - 1) / 26); }
    return s;
  }
  const sayfaAdi = ad => `'${String(ad).replace(/'/g, "''")}'`;
  const bosMu = v => v === undefined || v === null || v === '';
  const metin = v => (v === undefined || v === null) ? '' : String(v).trim();
  function esit(a, b) {
    if (bosMu(a) && bosMu(b)) return true;
    const x = metin(a), y = metin(b);
    if (x === y) return true;
    const nx = Number(x.replace(',', '.')), ny = Number(y.replace(',', '.'));
    return x !== '' && y !== '' && Number.isFinite(nx) && Number.isFinite(ny) && Math.abs(nx - ny) < 1e-9;
  }

  /** Sheets seri tarihi (1899-12-30 = 0). 'YYYY-MM-DD' ya da Date kabul eder; saat dilimi kaymasız. */
  function tarihSeri(v) {
    let y, m, d;
    if (v instanceof Date) { y = v.getFullYear(); m = v.getMonth() + 1; d = v.getDate(); }
    else {
      const r = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v || ''));
      if (!r) throw hata('TARIH_GECERSIZ', 'Tarih YYYY-MM-DD biçiminde olmalı');
      [y, m, d] = [+r[1], +r[2], +r[3]];
    }
    return Math.round((Date.UTC(y, m - 1, d) - Date.UTC(1899, 11, 30)) / 864e5);
  }
  /** Günün kesri olarak saat ('HH:MM'). */
  function saatSeri(v) {
    const r = /^(\d{1,2}):(\d{2})$/.exec(String(v || ''));
    if (!r || +r[1] > 23 || +r[2] > 59) throw hata('SAAT_GECERSIZ', 'Saat HH:MM biçiminde olmalı');
    return (+r[1] * 60 + +r[2]) / 1440;
  }

  function rastgele(n) {
    const abc = '0123456789abcdefghijklmnopqrstuvwxyz', a = new Uint8Array(n);
    const c = root.crypto || (typeof globalThis !== 'undefined' ? globalThis.crypto : null);
    if (c?.getRandomValues) c.getRandomValues(a); else for (let i = 0; i < n; i++) a[i] = Math.floor(Math.random() * 256);
    let s = ''; for (const b of a) s += abc[b % 36];
    return s;
  }
  /** Kalıcı kayıt kimliği. Taslak açılırken üretilir; çift dokunuş ve yeniden gönderim aynı kimliği taşır. */
  function yeniKimlik(onek, { saat = Date.now } = {}) {
    if (!/^[A-Z]{1,4}$/.test(String(onek || ''))) throw hata('ONEK_GECERSIZ', 'Kimlik öneki 1–4 büyük harf olmalı');
    return `${onek}-${saat().toString(36)}-${rastgele(10)}`;
  }
  const kimlikGecerli = k => typeof k === 'string' && KIMLIK_RE.test(k);
  const parcaKimligi = (kimlik, n) => `${String(kimlik).replace(/#\d+$/, '')}#${n}`;

  /** Ağ kopması, zaman aşımı, 408, 429 ve 5xx: sunucunun yazıp yazmadığı bilinmez. */
  function belirsizMi(e) {
    if (e instanceof YazimHatasi) return false;
    if (e && e.belirsiz === true) return true;
    const d = Number(e && (e.durum ?? e.status));
    if (!Number.isFinite(d) || d === 0) return true;
    return d === 408 || d === 429 || d >= 500;
  }

  // ---------------------------------------------------------------- Bekleyen işlem günlüğü
  /** Bellek içi günlük (testler ve yedek). Arayüz: al, koy, sil, liste — hepsi Promise döndürür. */
  function bellekGunlugu() {
    const m = new Map();
    return {
      al: async k => (m.has(k) ? JSON.parse(JSON.stringify(m.get(k))) : null),
      koy: async (k, v) => { m.set(k, JSON.parse(JSON.stringify(v))); },
      sil: async k => { m.delete(k); },
      liste: async () => [...m.values()].map(v => JSON.parse(JSON.stringify(v))),
    };
  }
  /** Tarayıcıda kalıcı günlük: uygulamaya özel IndexedDB 'tamga-islem'. Geçici kayıtlardır (≤ 7 gün); kart numarası,
      parola ya da KASA verisi yazılmaz. Bağlanması İP-2b'de, koordinatör onayıyla. */
  function idbGunlugu(ad = 'tamga-islem') {
    const idb = root.indexedDB;
    if (!idb) return bellekGunlugu();
    const ac = () => new Promise((res, rej) => {
      const r = idb.open(ad, 1);
      r.onupgradeneeded = () => { if (!r.result.objectStoreNames.contains('islem')) r.result.createObjectStore('islem', { keyPath: 'anahtar' }); };
      r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    });
    const tx = async (kip, fn) => {
      const db = await ac();
      return new Promise((res, rej) => {
        const t = db.transaction('islem', kip), s = t.objectStore('islem'), r = fn(s);
        t.oncomplete = () => { db.close(); res(r && 'result' in r ? r.result : undefined); };
        t.onerror = () => { db.close(); rej(t.error); };
      });
    };
    return {
      al: async k => (await tx('readonly', s => s.get(k))) || null,
      koy: (k, v) => tx('readwrite', s => s.put({ ...v, anahtar: k })),
      sil: k => tx('readwrite', s => s.delete(k)),
      liste: async () => (await tx('readonly', s => s.getAll())) || [],
    };
  }

  // ---------------------------------------------------------------- Google Sheets REST bağdaştırıcısı
  /** istek(url, {method, body}) ayrıştırılmış JSON döndürür ya da { durum: HTTP kodu } taşıyan hata fırlatır. */
  function sheetsApi({ spreadsheetId, istek, taban = 'https://sheets.googleapis.com/v4/spreadsheets/' }) {
    if (!spreadsheetId || typeof istek !== 'function') throw hata('API_EKSIK', 'Tablo kimliği ve istek işlevi gerekli');
    const kok = taban + encodeURIComponent(spreadsheetId);
    return {
      async oku(aralik) {
        const r = await istek(`${kok}/values/${encodeURIComponent(aralik)}?valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=SERIAL_NUMBER`, { method: 'GET' });
        return (r && r.values) || [];
      },
      async ekle(aralik, values) {
        const r = await istek(`${kok}/values/${encodeURIComponent(aralik)}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS&includeValuesInResponse=false`,
          { method: 'POST', body: JSON.stringify({ values }) });
        return (r && r.updates) || {};
      },
      async guncelle(data) {
        return istek(`${kok}/values:batchUpdate`, { method: 'POST', body: JSON.stringify({ valueInputOption: 'RAW', data }) });
      },
    };
  }

  // ---------------------------------------------------------------- Yazım katmanı
  function olustur({ api, gunluk = bellekGunlugu(), deneme = 3, bekle = ms => new Promise(r => setTimeout(r, ms)), saat = Date.now, onKontrol = false } = {}) {
    if (!api || typeof api.oku !== 'function' || typeof api.ekle !== 'function' || typeof api.guncelle !== 'function') throw hata('API_EKSIK', 'oku, ekle ve guncelle gerekli');
    const yolda = new Map();
    const tamamla = k => gunluk.koy(k.anahtar, { anahtar: k.anahtar, tur: k.tur, sayfa: k.sayfa, kimlikler: k.kimlikler, durum: 'tamam', t: saat() });
    const semalar = new Map();

    const tekUcus = (anahtar, fn) => {
      if (yolda.has(anahtar)) return yolda.get(anahtar);
      const p = Promise.resolve().then(fn).finally(() => yolda.delete(anahtar));
      yolda.set(anahtar, p);
      return p;
    };

    async function sema(sayfa, yenile = false) {
      if (!yenile && semalar.has(sayfa)) return semalar.get(sayfa);
      const [ilk = []] = await api.oku(`${sayfaAdi(sayfa)}!1:1`);
      const basliklar = ilk.map(metin);
      const idx = new Map(); basliklar.forEach((b, i) => { if (b && !idx.has(b)) idx.set(b, i); });
      if (!idx.has(KIMLIK)) throw hata('KIMLIK_SUTUNU_YOK', `${sayfa} sayfasında "${KIMLIK}" sütunu yok; yazım yapılmadı`);
      const s = { sayfa, basliklar, idx, son: sutunHarf(basliklar.length - 1) };
      semalar.set(sayfa, s);
      return s;
    }

    async function tablo(sayfa) {
      const s = await sema(sayfa);
      const satirlar = await api.oku(`${sayfaAdi(sayfa)}!A1:${s.son}`);
      const kayitlar = satirlar.slice(1).map((r, i) => {
        const o = { _satir: i + 2 };
        s.basliklar.forEach((b, j) => { if (b) o[b] = r[j] ?? ''; });
        return o;
      });
      return { s, kayitlar };
    }

    async function kimlikler(sayfa) {
      const s = await sema(sayfa);
      const h = sutunHarf(s.idx.get(KIMLIK));
      const v = await api.oku(`${sayfaAdi(sayfa)}!${h}2:${h}`);
      const say = new Map();
      for (const [k] of v) { const m = metin(k); if (m) say.set(m, (say.get(m) || 0) + 1); }
      return say;
    }

    function satirDegerleri(s, kayit) {
      for (const k of Object.keys(kayit)) {
        if (!s.idx.has(k)) throw hata('BILINMEYEN_SUTUN', `${s.sayfa} sayfasında "${k}" sütunu yok`);
        const v = kayit[k];
        if (v !== null && v !== undefined && !['string', 'number', 'boolean'].includes(typeof v)) throw hata('DEGER_GECERSIZ', `"${k}" için yalnız metin, sayı ya da mantıksal değer`);
      }
      return s.basliklar.map(b => (b && kayit[b] !== undefined ? kayit[b] : null));
    }

    function kimlikDenetle(k) {
      if (!kimlikGecerli(k)) throw hata('KIMLIK_GECERSIZ', 'Geçerli bir kayıt kimliği gerekli (satır numarası kimlik olamaz)');
    }

    /** Kayıt(lar)ı ekler. Hepsi tek append çağrısıdır; aynı kimlik ikinci kez eklenmez. */
    function ekle(sayfa, kayitlar) {
      const liste = Array.isArray(kayitlar) ? kayitlar : [kayitlar];
      if (!liste.length) return Promise.reject(hata('BOS', 'Eklenecek kayıt yok'));
      const ids = liste.map(k => k && k[KIMLIK]);
      try { ids.forEach(kimlikDenetle); } catch (e) { return Promise.reject(e); }
      if (new Set(ids).size !== ids.length) return Promise.reject(hata('KIMLIK_TEKRAR', 'Aynı işlemde aynı kimlik iki kez var'));
      const anahtar = `ekle|${sayfa}|${ids.join(',')}`;
      return tekUcus(anahtar, async () => {
        const eski = await gunluk.al(anahtar);
        if (eski && eski.durum === 'tamam') return { durum: 'zaten-var', kimlikler: ids };
        const s = await sema(sayfa);
        const values = liste.map(k => satirDegerleri(s, k));
        let kayit = eski || { anahtar, tur: 'ekle', sayfa, kimlikler: ids, values, durum: 'hazir', deneme: 0, t: saat() };
        if (!eski && onKontrol) kayit.durum = 'belirsiz';
        await gunluk.koy(anahtar, kayit);
        for (;;) {
          if (kayit.durum === 'belirsiz') {
            const var_ = await kimlikler(sayfa);
            const bulunan = ids.filter(k => var_.has(k));
            if (bulunan.length === ids.length) {
              await tamamla(kayit);
              return { durum: 'uzlasildi', kimlikler: ids };
            }
            if (bulunan.length) {
              await gunluk.koy(anahtar, { ...kayit, durum: 'kismi' });
              throw hata('KISMI', 'İşlemin bir kısmı tabloda var; yeniden gönderilmedi, elle kontrol gerekli', { bulunan });
            }
          }
          try {
            const r = await api.ekle(`${sayfaAdi(sayfa)}!A1:${s.son}`, kayit.values);
            await tamamla(kayit);
            return { durum: 'eklendi', kimlikler: ids, aralik: r && r.updatedRange };
          } catch (e) {
            if (!belirsizMi(e)) {
              await gunluk.koy(anahtar, { ...kayit, durum: 'hata', son: String(e && e.message || e) });
              throw hata('KESIN_HATA', 'Tablo yazımı reddetti; yeniden denenmedi', { neden: e });
            }
            kayit = { ...kayit, durum: 'belirsiz', deneme: kayit.deneme + 1, t: saat() };
            await gunluk.koy(anahtar, kayit);
            if (kayit.deneme >= deneme) throw hata('BELIRSIZ', 'Yanıt alınamadı; işlem günlükte bekliyor ve uzlaştırılacak', { anahtar });
            await bekle(250 * 2 ** (kayit.deneme - 1));
          }
        }
      });
    }

    function bul(kayitlar, kimlik) { return kayitlar.filter(o => metin(o[KIMLIK]) === kimlik); }

    function hucreler(s, satir, degisenler) {
      return Object.entries(degisenler).map(([k, v]) => {
        if (!s.idx.has(k)) throw hata('BILINMEYEN_SUTUN', `${s.sayfa} sayfasında "${k}" sütunu yok`);
        if (k === KIMLIK) throw hata('KIMLIK_DEGISMEZ', 'Kimlik değiştirilemez');
        return { range: `${sayfaAdi(s.sayfa)}!${sutunHarf(s.idx.get(k))}${satir}`, values: [[v === undefined ? null : v]] };
      });
    }
    const uygulandi = (kayit, degisenler) => Object.entries(degisenler).every(([k, v]) => esit(kayit[k], v));
    function beklenenDenetle(kayit, beklenen, ad) {
      if (!beklenen) return;
      const farkli = Object.keys(beklenen).filter(k => !esit(kayit[k], beklenen[k]));
      if (farkli.length) throw hata('CAKISMA', `${ad} başka yerde değişmiş (${farkli.join(', ')}); yazım yapılmadı`, { farkli });
    }
    async function kaymaDenetle(hedefler) {
      for (const { sayfa, satir, kimlik } of hedefler) {
        const s = await sema(sayfa), h = sutunHarf(s.idx.get(KIMLIK));
        const [[v] = []] = await api.oku(`${sayfaAdi(sayfa)}!${h}${satir}`);
        if (metin(v) !== kimlik) throw hata('KAYMA', `${sayfa} satırı okuma ile yazma arasında yer değiştirdi; elle kontrol gerekli`, { sayfa, satir, kimlik });
      }
    }

    /** Hedefleri okur, tek eşleşme ve beklenen değerleri denetler, tek batchUpdate ile yazar. Belirsiz hatada baştan uzlaştırır. */
    async function yaz(planla, anahtar) {
      return tekUcus(anahtar, async () => {
        for (let n = 1; ; n++) {
          const plan = await planla();
          if (plan.tamam) return { durum: 'degismedi' };
          try {
            await api.guncelle(plan.data);
          } catch (e) {
            if (!belirsizMi(e)) throw hata('KESIN_HATA', 'Tablo güncellemeyi reddetti; yeniden denenmedi', { neden: e });
            if (n >= deneme) throw hata('BELIRSIZ', 'Yanıt alınamadı; güncelleme bir sonraki denemede uzlaştırılacak', { anahtar });
            await bekle(250 * 2 ** (n - 1));
            continue;
          }
          await kaymaDenetle(plan.hedefler);
          return { durum: 'guncellendi' };
        }
      });
    }

    /** Tek kaydı kimliğiyle günceller. beklenen: yazımdan önce değişmemiş olması gereken alanlar. */
    function guncelle(sayfa, kimlik, degisenler, { beklenen } = {}) {
      try { kimlikDenetle(kimlik); } catch (e) { return Promise.reject(e); }
      if (!degisenler || !Object.keys(degisenler).length) return Promise.reject(hata('BOS', 'Değişiklik yok'));
      return yaz(async () => {
        const { s, kayitlar } = await tablo(sayfa);
        const es = bul(kayitlar, kimlik);
        if (!es.length) throw hata('BULUNAMADI', `${sayfa} sayfasında kayıt bulunamadı; yazım yapılmadı`);
        if (es.length > 1) throw hata('COKLU_ESLESME', `${sayfa} sayfasında aynı kimlikte ${es.length} kayıt var; yazım yapılmadı`);
        if (uygulandi(es[0], degisenler)) return { tamam: true };
        beklenenDenetle(es[0], beklenen, 'Kayıt');
        return { data: hucreler(s, es[0]._satir, degisenler), hedefler: [{ sayfa, satir: es[0]._satir, kimlik }] };
      }, `guncelle|${sayfa}|${kimlik}`);
    }

    /** Silme işareti: Durum = Silindi. Satır boşaltılmaz; formüller ve diğer hücreler korunur. */
    async function sil(sayfa, kimlik, { beklenen } = {}) {
      const s = await sema(sayfa);
      if (!s.idx.has(DURUM)) throw hata('DURUM_SUTUNU_YOK', `${sayfa} sayfasında "${DURUM}" sütunu yok; silme yapılmadı`);
      return guncelle(sayfa, kimlik, { [DURUM]: SILINDI }, { beklenen });
    }

    /** Bağlı işlem: kaynak kayıt ve ona Bağlantı ile bağlı TEK hedef kayıt birlikte yazılır.
        Bağlantı yoksa, birden fazla bağlı kayıt varsa ya da beklenen değerler uymuyorsa İKİSİ DE korunur. */
    function bagliIslem({ kaynak, hedef }) {
      try { kimlikDenetle(kaynak && kaynak.kimlik); } catch (e) { return Promise.reject(e); }
      return yaz(async () => {
        const K = await tablo(kaynak.sayfa), H = await tablo(hedef.sayfa);
        if (!H.s.idx.has(BAGLANTI)) throw hata('BAGLANTI_SUTUNU_YOK', `${hedef.sayfa} sayfasında "${BAGLANTI}" sütunu yok; işlem yapılmadı`);
        const ks = bul(K.kayitlar, kaynak.kimlik);
        if (!ks.length) throw hata('BULUNAMADI', `${kaynak.sayfa} kaydı bulunamadı; iki kayıt da korundu`);
        if (ks.length > 1) throw hata('COKLU_ESLESME', `${kaynak.sayfa} sayfasında aynı kimlikte ${ks.length} kayıt var; iki taraf da korundu`);
        // Silinmiş bağlı kayıtlar sayılmaz; yalnız aynı işlemin yarım kalmış tekrarında (zaten uygulanmış) kayıt geçerli sayılır.
        const etkin = H.kayitlar.filter(o => metin(o[BAGLANTI]) === kaynak.kimlik && (metin(o[DURUM]) !== SILINDI || uygulandi(o, hedef.degisenler)));
        if (!etkin.length) throw hata('BAGLANTI_YOK', `${hedef.sayfa} sayfasında bağlı kayıt bulunamadı; iki kayıt da korundu`);
        if (etkin.length > 1) throw hata('BAGLANTI_COKLU', `${hedef.sayfa} sayfasında ${etkin.length} bağlı kayıt var; iki kayıt da korundu`);
        const k = ks[0], h = etkin[0];
        if (uygulandi(k, kaynak.degisenler) && uygulandi(h, hedef.degisenler)) return { tamam: true };
        beklenenDenetle(k, kaynak.beklenen, 'Kaynak kayıt');
        beklenenDenetle(h, hedef.beklenen, 'Bağlı kayıt');
        return {
          data: [...hucreler(K.s, k._satir, kaynak.degisenler), ...hucreler(H.s, h._satir, hedef.degisenler)],
          hedefler: [{ sayfa: kaynak.sayfa, satir: k._satir, kimlik: kaynak.kimlik }, { sayfa: hedef.sayfa, satir: h._satir, kimlik: metin(h[KIMLIK]) }],
        };
      }, `bagli|${kaynak.sayfa}|${kaynak.kimlik}|${hedef.sayfa}`);
    }

    /** Bağlı silme (ör. yakıt ve gideri). İki sayfada da Durum sütunu gerekir. */
    async function bagliSil(kaynak, hedefSayfa, { kaynakBeklenen, hedefBeklenen } = {}) {
      for (const sayfa of [kaynak.sayfa, hedefSayfa]) {
        const s = await sema(sayfa);
        if (!s.idx.has(DURUM)) throw hata('DURUM_SUTUNU_YOK', `${sayfa} sayfasında "${DURUM}" sütunu yok; iki kayıt da korundu`);
      }
      return bagliIslem({
        kaynak: { sayfa: kaynak.sayfa, kimlik: kaynak.kimlik, degisenler: { [DURUM]: SILINDI }, beklenen: kaynakBeklenen },
        hedef: { sayfa: hedefSayfa, degisenler: { [DURUM]: SILINDI }, beklenen: hedefBeklenen },
      });
    }

    /** Günlükteki belirsiz eklemeleri uzlaştırır (açılışta ve bağlantı dönünce). Eski kayıtları budar. */
    async function bekleyenleriUzlastir() {
      const rapor = { tamam: 0, gonderildi: 0, bekliyor: 0, elle: 0 };
      for (const k of await gunluk.liste()) {
        if (k.durum === 'tamam' || k.durum === 'hata') { if (saat() - (k.t || 0) > GUNLUK_OMUR) await gunluk.sil(k.anahtar); continue; }
        if (k.tur !== 'ekle' || k.durum === 'kismi') { rapor.elle++; continue; }
        try {
          const var_ = await kimlikler(k.sayfa);
          const n = k.kimlikler.filter(x => var_.has(x)).length;
          if (n === k.kimlikler.length) { await tamamla(k); rapor.tamam++; continue; }
          if (n) { await gunluk.koy(k.anahtar, { ...k, durum: 'kismi' }); rapor.elle++; continue; }
          await gunluk.koy(k.anahtar, { ...k, durum: 'belirsiz', deneme: 0 });
          const sonuc = await ekleGunluktenDevam(k);
          if (sonuc) rapor.gonderildi++; else rapor.bekliyor++;
        } catch (e) { rapor.bekliyor++; }
      }
      return rapor;
    }
    async function ekleGunluktenDevam(k) {
      const s = await sema(k.sayfa);
      try { await api.ekle(`${sayfaAdi(k.sayfa)}!A1:${s.son}`, k.values); }
      catch (e) { await gunluk.koy(k.anahtar, { ...k, durum: belirsizMi(e) ? 'belirsiz' : 'hata', deneme: (k.deneme || 0) + 1, t: saat() }); return false; }
      await tamamla(k);
      return true;
    }

    return { ekle, guncelle, sil, bagliIslem, bagliSil, bekleyenleriUzlastir, sema, tablo, kimlikler, semaTemizle: () => semalar.clear() };
  }

  const api = {
    SURUM, KIMLIK, BAGLANTI, DURUM, SILINDI, YazimHatasi,
    olustur, sheetsApi, bellekGunlugu, idbGunlugu,
    yeniKimlik, kimlikGecerli, parcaKimligi, tarihSeri, saatSeri, sutunHarf, belirsizMi,
  };
  root.TAMGA = root.TAMGA || {};
  root.TAMGA.sheetsYazim = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
