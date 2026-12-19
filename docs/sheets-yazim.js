/* TAMGA · ERGENEKON İP-2a · Kimlikli E-Tablo yazım katmanı (sürüm 3, PR #4 ikinci revizyon)
   Uygulamada yazımlar merkezi yazıcıdan geçer (docs/merkezi-yazici.js, Apps Script + LockService, karar A2).
   Bu çekirdek kuralların tek kaynağıdır: sunucu kilit altında kilitli:true ile, doğrudan yol ise başvuru ve test için kullanır.
   ERG-20 (sabit aralık ve üzerine yazma), ERG-61 (kısmi ve içerideki boş satırlar),
   ERG-62 (formül sütunlarının korunması), ERG-74 (kalıcı kayıt ve bağlantı kimliği).

   İlkeler
   - Satır numarası kalıcı kimlik değildir. Her yazılabilir sayfada "Kimlik" sütunu bulunur; kayıt taslak açılırken
     kimlik alır ve kimlik hiç değişmez. Türetilen kayıtlar kaynağını "Bağlantı" sütununda taşır.
   - Ekleme tek çağrıdır: values:append, RAW, INSERT_ROWS. Satırı sunucu seçer; sabit aralık ve firstEmpty yoktur.
   - Cihazlar arası tekillik (R1, R2): her tablodaki "_TAMGA İşlem" defterine önce sahiplik satırı eklenir. Sheets
     eklemeleri sıraya koyduğu için defterdeki ilk satır bütün okuyucular için aynıdır; yalnız o satırın sahibi veriyi
     yazar. Aynı kimliğe farklı içerik gelirse KIMLIK_ICERIK_FARKLI ile reddedilir.
   - Yanıt kaybında (ağ, zaman aşımı, 408, 429, 5xx) işlem kimliğiyle uzlaştırılır. Kesin hatada yeniden deneme yoktur.
   - Belirsiz ekleme körlemesine yeniden gönderilmez (D2): boş okuma tek başına izin vermez; doğrudan yolda bekleme
     süresi dolmadan yeniden gönderim yoktur. Kilit altında (sunucu) tablo başka yazıcı tarafından eklenmediği için
     uzlaştırma okuması güvenilirdir.
   - Güncelleme ve silme kimlikle bulunur; "Sürüm" sütunu varsa her yazımda bir artar, eski sürümle yazım CAKISMA olur.
     Yazımdan hemen önce hedef satır yeniden okunur (R4). Satır kaymışsa ya da değer değişmişse hiçbir hücre yazılmaz.
     Yazım penceresinde kayma olursa yalnız raporlanır; otomatik geri alma yoktur (D1: bizim yazımımız olduğu kanıtlanamaz).
   - Bağlı işlem (yakıt + gideri): kaynak tek, bağlı kayıt tek ve bağlı kaydın kimliği bütün sayfada tek ve dolu olmalı (R3).
     İki ayrı tabloda (IDS.car, IDS.fin) bağlı işlem tek atomik yazım olamaz; adımlar günlüğe yazılır ve yarım kalırsa
     tamamlanan adım korunarak sürdürülür (R5).
   - Arıza durumunda eski firstEmpty yoluna dönülmez (Faz 5 R2).
   Tarayıcıda window.TAMGA.sheetsYazim, Node'da module.exports olarak yüklenir. Kişisel veri içermez. */
(function (root) {
  'use strict';

  const SURUM = 3;
  const KIMLIK = 'Kimlik', BAGLANTI = 'Bağlantı', DURUM = 'Durum', SILINDI = 'Silindi', SURUM_S = 'Sürüm';
  const BEKLEME = 10 * 60e3;                       // belirsiz eklemeden sonra doğrudan yolda yeniden gönderim için en kısa süre
  const ISLEM_SAYFASI = '_TAMGA İşlem';            // A Kimlik · B Özet · C İstemci · D İşlem no · E Zaman · F Sayfa
  const GUNLUK_OMUR = 7 * 864e5;
  const KIMLIK_RE = /^[A-Z]{1,4}-[0-9a-z]{6,12}-[0-9a-z]{6,16}(?:#[1-9]\d{0,2})?$/;
  const SURDURULUR = new Set(['BELIRSIZ', 'BEKLEMEDE', 'FORMUL_BEKLIYOR']);
  const HATA_DEGERI = /^#(?:REF!|N\/A|VALUE!|DIV\/0!|NAME\?|NUM!|NULL!|ERROR!|SPILL!|CALC!)/;

  class YazimHatasi extends Error {
    constructor(kod, mesaj, ek = {}) { super(mesaj); this.name = 'YazimHatasi'; this.kod = kod; Object.assign(this, ek); }
  }
  const hata = (kod, mesaj, ek) => new YazimHatasi(kod, mesaj, ek);
  const icerikFarkli = ek => hata('KIMLIK_ICERIK_FARKLI', 'Bu kimlikle farklı içerikte bir kayıt var; yazım yapılmadı', ek);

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
  /** Kısa içerik özeti (güvenlik amaçlı değildir; aynı kimliğe farklı içerik gelip gelmediğini ayırt eder). */
  function cyrb53(str) {
    let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (let i = 0; i < str.length; i++) { const c = str.charCodeAt(i); h1 = Math.imul(h1 ^ c, 2654435761); h2 = Math.imul(h2 ^ c, 1597334677); }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507); h1 ^= Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507); h2 ^= Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
  }
  const ozet = (sayfa, basliklar, satir) => cyrb53(JSON.stringify([sayfa, basliklar.map((b, i) => [b, satir[i]]).filter(([b, v]) => b && v !== null && v !== undefined)]));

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
    if (e instanceof YazimHatasi) return SURDURULUR.has(e.kod);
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
  /** istek(url, {method, body}) ayrıştırılmış JSON döndürür ya da { durum: HTTP kodu } taşıyan hata fırlatır.
      Her spreadsheetId için ayrı bağdaştırıcı kurulur (IDS.car, IDS.fin). */
  function sheetsApi({ spreadsheetId, istek, taban = 'https://sheets.googleapis.com/v4/spreadsheets/' }) {
    if (!spreadsheetId || typeof istek !== 'function') throw hata('API_EKSIK', 'Tablo kimliği ve istek işlevi gerekli');
    const kok = taban + encodeURIComponent(spreadsheetId);
    const ekleUrl = aralik => `${kok}/values/${encodeURIComponent(aralik)}:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS&includeValuesInResponse=false`;
    const okuUrl = aralik => `${kok}/values/${encodeURIComponent(aralik)}?valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=SERIAL_NUMBER`;
    return {
      async oku(aralik) { const r = await istek(okuUrl(aralik), { method: 'GET' }); return (r && r.values) || []; },
      async ekle(aralik, values) { const r = await istek(ekleUrl(aralik), { method: 'POST', body: JSON.stringify({ values }) }); return (r && r.updates) || {}; },
      async guncelle(data) { return istek(`${kok}/values:batchUpdate`, { method: 'POST', body: JSON.stringify({ valueInputOption: 'RAW', data }) }); },
      async islemOku() { const r = await istek(okuUrl(`${sayfaAdi(ISLEM_SAYFASI)}!A2:F`), { method: 'GET' }); return (r && r.values) || []; },
      async islemEkle(values) { const r = await istek(ekleUrl(`${sayfaAdi(ISLEM_SAYFASI)}!A1:F`), { method: 'POST', body: JSON.stringify({ values }) }); return (r && r.updates) || {}; },
    };
  }

  // ---------------------------------------------------------------- Yazım katmanı
  /** ad: bu tablonun kısa adı ('car', 'fin'); ortak günlükte kayıtları ayırır ve yarım bağlı işlemleri sürdürmeye yarar.
      kilitli: çağıran bütün yazımları tek kilitle sıraya koyuyor (merkezi yazıcı). İşlem defteri ve bekleme süresi gerekmez.
      onKontrol eski seçenektir: her ekleme öncesinde Kimlik sütunu zaten denetlenir. */
  /** formuller (yalnız kilitli): { [sayfa]: [formül sütunları] }. append formül taşımadığı için (T10) yeni satırlara kilit altında
      açık formül aktarımı yapılır ve doğrulanır: hücrenin R1C1 biçimi kaynak satırınkiyle aynı olmalı, değer hata olmamalı. */
  function olustur({ api, ad = 'tablo', gunluk = bellekGunlugu(), deneme = 3, bekle = ms => new Promise(r => setTimeout(r, ms)), saat = Date.now, kilitli = false, beklemeSuresi = BEKLEME, formuller = {} } = {}) {
    if (!api || typeof api.oku !== 'function' || typeof api.ekle !== 'function' || typeof api.guncelle !== 'function') throw hata('API_EKSIK', 'oku, ekle ve guncelle gerekli');
    const ISTEMCI = rastgele(12);
    const yolda = new Map();
    const semalar = new Map();
    let self;

    const tekUcus = (anahtar, fn) => {
      if (yolda.has(anahtar)) return yolda.get(anahtar);
      const p = Promise.resolve().then(fn).finally(() => yolda.delete(anahtar));
      yolda.set(anahtar, p);
      return p;
    };
    const tamamla = k => gunluk.koy(k.anahtar, { anahtar: k.anahtar, tur: k.tur, ad: k.ad, sayfa: k.sayfa, kimlikler: k.kimlikler, ozetler: k.ozetler, durum: 'tamam', t: saat() });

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
    const nesne = (s, r, satir) => { const o = { _satir: satir }; s.basliklar.forEach((b, j) => { if (b) o[b] = r[j] ?? ''; }); return o; };

    async function tablo(sayfa) {
      const s = await sema(sayfa);
      const satirlar = await api.oku(`${sayfaAdi(sayfa)}!A1:${s.son}`);
      return { s, kayitlar: satirlar.slice(1).map((r, i) => nesne(s, r, i + 2)) };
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
    const bul = (kayitlar, kimlik) => kayitlar.filter(o => metin(o[KIMLIK]) === kimlik);

    // ---- Ekleme
    /** Tablodaki durum: hepsi var mı, bir kısmı mı, içerik farklı mı. Önce yalnız Kimlik sütunu okunur. */
    async function veriDurumu(sayfa, ids, values) {
      const say = await kimlikler(sayfa);
      if (!ids.some(id => say.has(id))) return { hepsi: false, bazi: false };
      const { s, kayitlar } = await tablo(sayfa);
      let var_ = 0;
      for (let i = 0; i < ids.length; i++) {
        const es = bul(kayitlar, ids[i]);
        if (es.length > 1) throw hata('COKLU_ESLESME', `${sayfa} sayfasında aynı kimlikte ${es.length} kayıt var; elle kontrol gerekli`);
        if (!es.length) continue;
        var_++;
        const farkli = s.basliklar.filter((b, j) => b && values[i][j] !== null && values[i][j] !== undefined && !esit(es[0][b], values[i][j]));
        if (farkli.length) return { farkli, mevcut: es[0], i };
      }
      return { hepsi: var_ === ids.length, bazi: var_ > 0 && var_ < ids.length };
    }

    async function defterOku() {
      if (typeof api.islemOku !== 'function' || typeof api.islemEkle !== 'function') throw hata('ISLEM_DEFTERI_YOK', `"${ISLEM_SAYFASI}" defteri tanımlı değil; ekleme yapılmadı`);
      try { return (await api.islemOku()).map(r => r.map(metin)); }
      catch (e) {
        if (belirsizMi(e)) throw e;
        throw hata('ISLEM_DEFTERI_YOK', `"${ISLEM_SAYFASI}" defteri okunamadı; ekleme yapılmadı`, { neden: e });
      }
    }

    /** Sahiplik: işlemin ilk kimliği için defterdeki ilk satırın sahibi veriyi yazar. 'biz' | 'baskasi' | 'farkli'. */
    async function sahiplen(kayit) {
      const bizim = r => !!r && r[2] === kayit.istemci && r[3] === kayit.no;
      const ilk = (defter, id) => defter.find(r => r[0] === id && r[5] === kayit.sayfa);
      let defter = await defterOku();
      for (let n = 1; !kayit.kimlikler.every(id => defter.some(r => r[0] === id && bizim(r))); n++) {
        if (n > deneme) throw hata('BELIRSIZ', 'İşlem defterine yazılamadı; ekleme yapılmadı, işlem günlükte bekliyor', { anahtar: kayit.anahtar });
        try { await api.islemEkle(kayit.kimlikler.map((id, i) => [id, kayit.ozetler[i], kayit.istemci, kayit.no, saat(), kayit.sayfa])); }
        catch (e) {
          if (!belirsizMi(e)) throw hata('ISLEM_DEFTERI_YOK', `"${ISLEM_SAYFASI}" defterine yazılamadı; ekleme yapılmadı`, { neden: e });
          await bekle(250 * 2 ** (n - 1));
        }
        defter = await defterOku();
      }
      for (let i = 0; i < kayit.kimlikler.length; i++) {
        const r = ilk(defter, kayit.kimlikler[i]);
        if (r && !bizim(r) && r[1] !== kayit.ozetler[i]) return 'farkli';
      }
      return bizim(ilk(defter, kayit.kimlikler[0])) ? 'biz' : 'baskasi';
    }

    /** T10 · Yeni satırlara formül aktarımı ve doğrulama (yalnız kilitli). Doğrulanamazsa FORMUL_BEKLIYOR: kayıt yazılmış kalır,
        günlük tamamlanmaz ve sıradaki yürütme yeniden dener. */
    async function formulTamamla(sayfa, ids) {
      const sutunlar = (kilitli && formuller[sayfa]) || [];
      if (!sutunlar.length) return;
      if (typeof api.formulAktar !== 'function' || typeof api.formulDurumu !== 'function') throw hata('FORMUL_DESTEGI_YOK', 'Sunucu formül aktarımını desteklemiyor');
      const { kayitlar } = await tablo(sayfa);
      const satirlar = ids.map(id => (bul(kayitlar, id)[0] || {})._satir).filter(Boolean);
      let durum = await api.formulDurumu(sayfa, satirlar, sutunlar);
      const eksik = durum.filter(h => !h.r1c1);
      if (eksik.length) {
        await api.formulAktar(sayfa, [...new Set(eksik.map(h => h.satir))], [...new Set(eksik.map(h => h.sutun))]);
        durum = await api.formulDurumu(sayfa, satirlar, sutunlar);
      }
      const hatalar = durum.filter(h => !h.kaynakR1c1 || h.r1c1 !== h.kaynakR1c1 || HATA_DEGERI.test(String(h.deger)))
        .map(h => ({ satir: h.satir, sutun: h.sutun, neden: !h.kaynakR1c1 ? 'kaynak formül yok' : h.r1c1 !== h.kaynakR1c1 ? 'formül uyarlanmadı' : 'hata değeri' }));
      if (hatalar.length) throw hata('FORMUL_BEKLIYOR', 'Formül aktarımı doğrulanamadı; kayıt yazıldı, formül sunucuda yeniden denenecek', { hatalar });
    }

    async function ekleCalis(k) {
      let kayit = k;
      const s = await sema(kayit.sayfa), ids = kayit.kimlikler;
      const koy = ek => { kayit = { ...kayit, ...ek }; return gunluk.koy(kayit.anahtar, kayit); };
      for (;;) {
        const d = await veriDurumu(kayit.sayfa, ids, kayit.values);
        // K06 · Kilit altında dar onarım: tek kayıt, yalnız Bağlantı farklı ve tablodaki Bağlantı boş, kayıt silinmemiş.
        if (d.farkli && kilitli && ids.length === 1 && d.farkli.length === 1 && d.farkli[0] === BAGLANTI
          && !metin(d.mevcut[BAGLANTI]) && metin(d.mevcut[DURUM]) !== SILINDI) {
          await guncelle(kayit.sayfa, ids[0], { [BAGLANTI]: kayit.values[0][s.idx.get(BAGLANTI)] }, { beklenen: { [BAGLANTI]: '' } });
          await formulTamamla(kayit.sayfa, ids);
          await tamamla(kayit); return { durum: 'onarildi', kimlikler: ids };
        }
        if (d.farkli) { await koy({ durum: 'cakisma' }); throw icerikFarkli({ farkli: d.farkli }); }
        if (d.hepsi) { await formulTamamla(kayit.sayfa, ids); await tamamla(kayit); return { durum: 'uzlasildi', kimlikler: ids }; }
        if (d.bazi) { await koy({ durum: 'kismi' }); throw hata('KISMI', 'İşlemin bir kısmı tabloda var; yeniden gönderilmedi, elle kontrol gerekli'); }
        if (!kayit.sahip && kilitli) await koy({ sahip: true });
        if (!kayit.sahip) {
          const sh = await sahiplen(kayit);
          if (sh === 'farkli') { await koy({ durum: 'cakisma' }); throw icerikFarkli({ kaynak: 'defter' }); }
          if (sh === 'baskasi') {
            for (let n = 0; n < deneme; n++) {
              await bekle(250 * 2 ** n);
              const d2 = await veriDurumu(kayit.sayfa, ids, kayit.values);
              if (d2.farkli) { await koy({ durum: 'cakisma' }); throw icerikFarkli({ farkli: d2.farkli }); }
              if (d2.hepsi) { await tamamla(kayit); return { durum: 'uzlasildi', kimlikler: ids }; }
            }
            await koy({ durum: 'beklemede' });
            throw hata('BEKLEMEDE', 'Aynı kayıt başka bir cihazda yazılıyor; bu cihaz yazmadı, sonra uzlaştırılacak', { anahtar: kayit.anahtar });
          }
          await koy({ sahip: true });
        }
        // D2 · Önceki gönderim belirsizse boş okuma yeniden gönderme izni vermez: istek hâlâ yolda olabilir.
        if (!kilitli && kayit.belirsizT && saat() - kayit.belirsizT < beklemeSuresi) {
          throw hata('BELIRSIZ', 'Önceki gönderimin sonucu belirsiz; bekleme süresi dolmadan yeniden gönderilmez, işlem günlükte bekliyor',
            { anahtar: kayit.anahtar, kalan: beklemeSuresi - (saat() - kayit.belirsizT) });
        }
        try {
          const r = await api.ekle(`${sayfaAdi(kayit.sayfa)}!A1:${s.son}`, kayit.values);
          await koy({ durum: 'belirsiz', gonderildi: true });          // formül adımı düşerse kurtarma veriyi bulur, yeniden eklemez
          await formulTamamla(kayit.sayfa, ids);
          await tamamla(kayit);
          return { durum: 'eklendi', kimlikler: ids, aralik: r && r.updatedRange };
        } catch (e) {
          if (e instanceof YazimHatasi && e.kod === 'FORMUL_BEKLIYOR') throw e;
          if (!belirsizMi(e)) {
            await koy({ durum: 'hata', son: String(e && e.message || e) });
            throw hata('KESIN_HATA', 'Tablo yazımı reddetti; yeniden denenmedi', { neden: e });
          }
          await koy({ durum: 'belirsiz', deneme: (kayit.deneme || 0) + 1, belirsizT: saat(), t: saat() });
          if (kilitli) {
            if (kayit.deneme >= deneme) throw hata('BELIRSIZ', 'Yanıt alınamadı; işlem günlükte bekliyor ve uzlaştırılacak', { anahtar: kayit.anahtar });
            await bekle(250 * 2 ** (kayit.deneme - 1));
          }
        }
      }
    }

    /** Kayıt(lar)ı ekler. Hepsi tek append çağrısıdır; aynı kimlik ikinci kez eklenmez, farklı içerikle reddedilir. */
    function ekle(sayfa, kayitlar) {
      const liste = Array.isArray(kayitlar) ? kayitlar : [kayitlar];
      if (!liste.length) return Promise.reject(hata('BOS', 'Eklenecek kayıt yok'));
      const ids = liste.map(k => k && k[KIMLIK]);
      try { ids.forEach(kimlikDenetle); } catch (e) { return Promise.reject(e); }
      if (new Set(ids).size !== ids.length) return Promise.reject(hata('KIMLIK_TEKRAR', 'Aynı işlemde aynı kimlik iki kez var'));
      const anahtar = `ekle|${ad}|${sayfa}|${ids.join(',')}`;
      return tekUcus(anahtar, async () => {
        const s = await sema(sayfa);
        const values = liste.map(k => satirDegerleri(s, s.idx.has(SURUM_S) && k[SURUM_S] === undefined ? { ...k, [SURUM_S]: 1 } : k));
        const ozetler = values.map(v => ozet(sayfa, s.basliklar, v));
        const eski = await gunluk.al(anahtar);
        if (eski && eski.ozetler && eski.ozetler.join('|') !== ozetler.join('|')) throw icerikFarkli({ kaynak: 'gunluk' });
        if (eski && eski.durum === 'tamam') return { durum: 'zaten-var', kimlikler: ids };
        if (eski && eski.durum === 'cakisma') throw icerikFarkli({ kaynak: 'gunluk' });
        if (eski && eski.durum === 'kismi') throw hata('KISMI', 'İşlemin bir kısmı tabloda var; elle kontrol gerekli');
        const kayit = eski ? { ...eski, durum: 'belirsiz' }
          : { anahtar, tur: 'ekle', ad, sayfa, kimlikler: ids, values, ozetler, istemci: ISTEMCI, no: rastgele(10), sahip: false, durum: 'belirsiz', deneme: 0, t: saat() };
        await gunluk.koy(anahtar, kayit);
        return ekleCalis(kayit);
      });
    }

    // ---- Güncelleme
    function hucreler(s, satir, degisenler) {
      return Object.entries(degisenler).map(([k, v]) => {
        if (!s.idx.has(k)) throw hata('BILINMEYEN_SUTUN', `${s.sayfa} sayfasında "${k}" sütunu yok`);
        if (k === KIMLIK) throw hata('KIMLIK_DEGISMEZ', 'Kimlik değiştirilemez');
        return { range: `${sayfaAdi(s.sayfa)}!${sutunHarf(s.idx.get(k))}${satir}`, values: [[v === undefined ? null : v]] };
      });
    }
    const uygulandi = (kayit, degisenler) => Object.entries(degisenler || {}).every(([k, v]) => esit(kayit[k], v));
    function beklenenDenetle(kayit, beklenen, adi) {
      if (!beklenen) return;
      const farkli = Object.keys(beklenen).filter(k => !esit(kayit[k], beklenen[k]));
      if (farkli.length) throw hata('CAKISMA', `${adi} başka yerde değişmiş (${farkli.join(', ')}); yazım yapılmadı`, { farkli });
    }
    /** "Sürüm" sütunu varsa yazılacak değişikliklere bir artmış sürüm eklenir. */
    const surumlu = (s, kayit, d) => (s.idx.has(SURUM_S) ? { ...d, [SURUM_S]: (Number(kayit[SURUM_S]) || 0) + 1 } : d);
    const anlikHaritasi = kayitlar => new Map(kayitlar.filter(o => metin(o[KIMLIK])).map(o => [metin(o[KIMLIK]), o]));

    /** R4 · Yazımdan hemen önce hedef satırlar yeniden okunur. Kimlik ya da değişecek hücreler planlamadan farklıysa
        hiçbir hücre yazılmaz. Kalan pencere tek istek süresidir; o pencerede kayma sonDenetim ile yakalanır. */
    async function onDenetim(hedefler) {
      for (const h of hedefler) {
        const s = await sema(h.sayfa);
        const [satir = []] = await api.oku(`${sayfaAdi(h.sayfa)}!A${h.satir}:${s.son}${h.satir}`);
        const o = nesne(s, satir, h.satir);
        if (metin(o[KIMLIK]) !== h.kimlik) throw hata('KAYMA', `${h.sayfa} sayfasında satırlar okumadan sonra yer değiştirdi; yazım yapılmadan durduruldu`, { asama: 'yazim-oncesi', yazildi: false, sayfa: h.sayfa, kimlik: h.kimlik });
        const farkli = Object.keys(h.degisenler).filter(k => !esit(o[k], h.anlik[k]));
        if (farkli.length) throw hata('CAKISMA', `${h.sayfa} kaydı okumadan sonra değişti (${farkli.join(', ')}); yazım yapılmadı`, { farkli });
      }
    }

    /** Yazımdan sonra hedef satırın kimliği denetlenir. Satır kaymışsa hiçbir telafi yazımı yapılmaz (D1): bizim
        yazdığımız değer ile başka bir kullanıcının aynı değerli düzenlemesi tabloda ayırt edilemez. Olası etkilenen
        kayıtlar ve planlama anındaki değerleri raporlanır; geri alma yalnız kullanıcı onayıyla yapılır. */
    async function sonDenetim(plan) {
      const sorunlu = [];
      for (const h of plan.hedefler) {
        const s = await sema(h.sayfa), hc = sutunHarf(s.idx.get(KIMLIK));
        const [[v] = []] = await api.oku(`${sayfaAdi(h.sayfa)}!${hc}${h.satir}`);
        if (metin(v) !== h.kimlik) sorunlu.push(h);
      }
      if (!sorunlu.length) return;
      const etkilenen = []; let hedefYazildi = true;
      for (const h of sorunlu) {
        const { kayitlar } = await tablo(h.sayfa);
        const biz = bul(kayitlar, h.kimlik);
        if (!(biz.length === 1 && uygulandi(biz[0], h.degisenler))) hedefYazildi = false;
        const anlik = plan.anliklar[h.sayfa];
        for (const o of kayitlar) {
          const k = metin(o[KIMLIK]); if (!k || k === h.kimlik) continue;
          const eski = anlik.get(k); if (!eski) continue;
          const alanlar = Object.entries(h.degisenler).filter(([c, yeni]) => c !== SURUM_S && esit(o[c], yeni) && !esit(eski[c], yeni)).map(([c]) => c);
          if (alanlar.length) etkilenen.push({ sayfa: h.sayfa, kimlik: k, alanlar, onceki: Object.fromEntries(alanlar.map(c => [c, eski[c] ?? ''])) });
        }
      }
      if (hedefYazildi && !etkilenen.length) return;   // satır yazımdan sonra kaydı; yazım doğru yere gitti
      throw hata('KAYMA', 'Satırlar yazım sırasında yer değiştirdi; otomatik geri alma yapılmadı, olası etkilenen kayıtlar elle kontrol edilmeli',
        { asama: 'yazim-sonrasi', yazildi: true, hedefYazildi, etkilenen });
    }

    /** Hedefleri okur, tek eşleşme ve beklenen değerleri denetler, tek batchUpdate ile yazar. Belirsiz hatada baştan uzlaştırır. */
    function yaz(planla, anahtar) {
      return tekUcus(anahtar, async () => {
        for (let n = 1; ; n++) {
          const plan = await planla();
          if (plan.tamam) return { durum: 'degismedi', surum: plan.surum };
          await onDenetim(plan.hedefler);
          try {
            await api.guncelle(plan.data);
          } catch (e) {
            if (!belirsizMi(e)) throw hata('KESIN_HATA', 'Tablo güncellemeyi reddetti; yeniden denenmedi', { neden: e });
            if (n >= deneme) throw hata('BELIRSIZ', 'Yanıt alınamadı; güncelleme bir sonraki denemede uzlaştırılacak', { anahtar });
            await bekle(250 * 2 ** (n - 1));
            continue;
          }
          await sonDenetim(plan);
          return { durum: 'guncellendi', surum: plan.surum };
        }
      });
    }

    /** Tek kaydı kimliğiyle günceller. beklenen: yazımdan önce değişmemiş olması gereken alanlar.
        surum: okunan "Sürüm" değeri; tablodaki sürüm farklıysa CAKISMA (kilit altında kesin, doğrudan yolda M1 sınırı). */
    function guncelle(sayfa, kimlik, degisenler, { beklenen, surum } = {}) {
      try { kimlikDenetle(kimlik); } catch (e) { return Promise.reject(e); }
      if (!degisenler || !Object.keys(degisenler).length) return Promise.reject(hata('BOS', 'Değişiklik yok'));
      if (SURUM_S in degisenler) return Promise.reject(hata('SURUM_DEGISMEZ', 'Sürüm yazım katmanınca artırılır'));
      return yaz(async () => {
        const { s, kayitlar } = await tablo(sayfa);
        const es = bul(kayitlar, kimlik);
        if (!es.length) throw hata('BULUNAMADI', `${sayfa} sayfasında kayıt bulunamadı; yazım yapılmadı`);
        if (es.length > 1) throw hata('COKLU_ESLESME', `${sayfa} sayfasında aynı kimlikte ${es.length} kayıt var; yazım yapılmadı`);
        if (uygulandi(es[0], degisenler)) return { tamam: true, surum: es[0][SURUM_S] };
        if (surum !== undefined && !s.idx.has(SURUM_S)) throw hata('SURUM_SUTUNU_YOK', `${sayfa} sayfasında "${SURUM_S}" sütunu yok`);
        beklenenDenetle(es[0], surum !== undefined ? { ...(beklenen || {}), [SURUM_S]: surum } : beklenen, 'Kayıt');
        const d = surumlu(s, es[0], degisenler);
        return {
          data: hucreler(s, es[0]._satir, d),
          hedefler: [{ sayfa, satir: es[0]._satir, kimlik, degisenler: d, anlik: es[0] }],
          anliklar: { [sayfa]: anlikHaritasi(kayitlar) },
          surum: d[SURUM_S],
        };
      }, `guncelle|${sayfa}|${kimlik}`);
    }

    async function durumSutunu(y, sayfa, mesaj) {
      const s = await y.sema(sayfa);
      if (!s.idx.has(DURUM)) throw hata('DURUM_SUTUNU_YOK', `${sayfa} sayfasında "${DURUM}" sütunu yok; ${mesaj}`);
    }

    /** Silme işareti: Durum = Silindi. Satır boşaltılmaz; formüller ve diğer hücreler korunur. */
    async function sil(sayfa, kimlik, { beklenen, surum } = {}) {
      await durumSutunu(self, sayfa, 'silme yapılmadı');
      return guncelle(sayfa, kimlik, { [DURUM]: SILINDI }, { beklenen, surum });
    }

    // ---- Bağlı işlemler
    /** İki tarafı okur ve bütün koşulları denetler; koşul tutmazsa hiçbir yazım olmadan hata fırlatır. */
    async function bagliDogrula(kaynak, hedef, hy) {
      const K = await tablo(kaynak.sayfa), H = await hy.tablo(hedef.sayfa);
      if (!H.s.idx.has(BAGLANTI)) throw hata('BAGLANTI_SUTUNU_YOK', `${hedef.sayfa} sayfasında "${BAGLANTI}" sütunu yok; işlem yapılmadı`);
      const ks = bul(K.kayitlar, kaynak.kimlik);
      if (!ks.length) throw hata('BULUNAMADI', `${kaynak.sayfa} kaydı bulunamadı; iki kayıt da korundu`);
      if (ks.length > 1) throw hata('COKLU_ESLESME', `${kaynak.sayfa} sayfasında aynı kimlikte ${ks.length} kayıt var; iki taraf da korundu`);
      // Silinmiş bağlı kayıtlar sayılmaz; yalnız aynı işlemin yarım kalmış tekrarında (zaten uygulanmış) kayıt geçerli sayılır.
      const etkin = H.kayitlar.filter(o => metin(o[BAGLANTI]) === kaynak.kimlik && (metin(o[DURUM]) !== SILINDI || uygulandi(o, hedef.degisenler)));
      if (!etkin.length) throw hata('BAGLANTI_YOK', `${hedef.sayfa} sayfasında bağlı kayıt bulunamadı; iki kayıt da korundu`);
      if (etkin.length > 1) throw hata('BAGLANTI_COKLU', `${hedef.sayfa} sayfasında ${etkin.length} bağlı kayıt var; iki kayıt da korundu`);
      const k = ks[0], h = etkin[0], hk = metin(h[KIMLIK]);
      // R3 · Bağlı kaydın kimliği dolu, geçerli ve bütün hedef sayfada tek olmalı.
      if (!kimlikGecerli(hk)) throw hata('HEDEF_KIMLIK_YOK', `${hedef.sayfa} sayfasındaki bağlı kaydın kimliği boş ya da geçersiz; iki kayıt da korundu`);
      const ayni = bul(H.kayitlar, hk).length;
      if (ayni !== 1) throw hata('HEDEF_KIMLIK_COKLU', `${hedef.sayfa} sayfasında bağlı kaydın kimliği ${ayni} satırda var; iki kayıt da korundu`);
      if (hedef.kimlik !== undefined && hedef.kimlik !== hk) throw hata('BAGLANTI_UYUSMAZ', `${hedef.sayfa} sayfasındaki bağlı kayıt beklenen kayıt değil; iki kayıt da korundu`);
      if (uygulandi(k, kaynak.degisenler) && uygulandi(h, hedef.degisenler)) return { tamam: true };
      beklenenDenetle(k, kaynak.beklenen, 'Kaynak kayıt');
      beklenenDenetle(h, hedef.beklenen, 'Bağlı kayıt');
      return { K, H, k, h, hk };
    }

    /** Bağlı işlem: kaynak kayıt ve ona Bağlantı ile bağlı TEK hedef kayıt birlikte yazılır.
        hedef.katman verilmezse ya da aynı tablo ise tek batchUpdate; başka tablo ise (IDS.car → IDS.fin) günlüklü iki adım. */
    function bagliIslem({ kaynak, hedef }) {
      try { kimlikDenetle(kaynak && kaynak.kimlik); } catch (e) { return Promise.reject(e); }
      const hy = hedef.katman || self;
      if (hy !== self) return bagliCoklu(kaynak, hedef, hy);
      return yaz(async () => {
        const v = await bagliDogrula(kaynak, hedef, self);
        if (v.tamam) return v;
        const kd = surumlu(v.K.s, v.k, kaynak.degisenler), hd = surumlu(v.H.s, v.h, hedef.degisenler);
        return {
          data: [...hucreler(v.K.s, v.k._satir, kd), ...hucreler(v.H.s, v.h._satir, hd)],
          hedefler: [
            { sayfa: kaynak.sayfa, satir: v.k._satir, kimlik: kaynak.kimlik, degisenler: kd, anlik: v.k },
            { sayfa: hedef.sayfa, satir: v.h._satir, kimlik: v.hk, degisenler: hd, anlik: v.h },
          ],
          anliklar: { [kaynak.sayfa]: anlikHaritasi(v.K.kayitlar), [hedef.sayfa]: anlikHaritasi(v.H.kayitlar) },
        };
      }, `bagli|${kaynak.sayfa}|${kaynak.kimlik}|${hedef.sayfa}`);
    }

    /** R5 · İki ayrı tablo: önce iki taraf doğrulanır, adımlar günlüğe yazılır, sonra kaynak ve hedef sırayla yazılır.
        Hedef adımında bağlantının hâlâ aynı kaynağı gösterdiği ayrıca beklenir. Yarım kalırsa tamamlanan adım korunur. */
    function bagliCoklu(kaynak, hedef, hy) {
      const anahtar = `bagli|${ad}|${kaynak.sayfa}|${kaynak.kimlik}|${hy.ad}|${hedef.sayfa}`;
      return tekUcus(anahtar, async () => {
        let is = await gunluk.al(anahtar);
        if (!is || is.durum === 'tamam') {
          const v = await bagliDogrula(kaynak, hedef, hy);
          if (v.tamam) return { durum: 'degismedi' };
          is = {
            anahtar, tur: 'bagli', durum: 'yarim', t: saat(), adimlar: [
              { ad, tur: 'guncelle', sayfa: kaynak.sayfa, kimlik: kaynak.kimlik, degisenler: kaynak.degisenler, beklenen: kaynak.beklenen || null, bitti: false },
              { ad: hy.ad, tur: 'guncelle', sayfa: hedef.sayfa, kimlik: v.hk, degisenler: hedef.degisenler, beklenen: { ...(hedef.beklenen || {}), [BAGLANTI]: kaynak.kimlik }, bitti: false },
            ],
          };
          await gunluk.koy(anahtar, is);
        }
        return sagaCalis(is, { [ad]: self, [hy.ad]: hy });
      });
    }

    async function sagaCalis(is, katmanlar) {
      for (let i = 0; i < is.adimlar.length; i++) {
        const a = is.adimlar[i];
        if (a.bitti) continue;
        const y = katmanlar[a.ad];
        try {
          if (!y) throw hata('KATMAN_YOK', `"${a.ad}" tablosu bu oturumda bağlı değil`);
          if (a.tur === 'ekle') await y.ekle(a.sayfa, a.kayit);
          else await y.guncelle(a.sayfa, a.kimlik, a.degisenler, { beklenen: a.beklenen || undefined });
        } catch (e) {
          const hicbiri = !is.adimlar.some(x => x.bitti);
          if (hicbiri && !belirsizMi(e) && e.kod !== 'KATMAN_YOK') { await gunluk.sil(is.anahtar); throw e; } // hiçbir şey yazılmadı
          await gunluk.koy(is.anahtar, { ...is, durum: 'yarim', son: e.kod || String(e && e.message || e), t: saat() });
          throw hata('YARIM', `İlişkili işlemin ${i + 1}. adımı tamamlanamadı; tamamlanan adımlar korunuyor ve işlem günlükte bekliyor`,
            { anahtar: is.anahtar, adim: i + 1, tamamlanan: is.adimlar.filter(x => x.bitti).length, neden: e });
        }
        is = { ...is, adimlar: is.adimlar.map((x, j) => (j === i ? { ...x, bitti: true } : x)) };
        await gunluk.koy(is.anahtar, is);
      }
      await gunluk.koy(is.anahtar, { anahtar: is.anahtar, tur: is.tur, durum: 'tamam', t: saat() });
      return { durum: is.tur === 'bagli-ekle' ? 'eklendi' : 'guncellendi' };
    }

    /** Bağlı silme (ör. yakıt ve gideri). İki sayfada da Durum sütunu gerekir. hedefKatman: gider başka tablodaysa. */
    async function bagliSil(kaynak, hedefSayfa, { kaynakBeklenen, hedefBeklenen, hedefKatman, hedefKimlik } = {}) {
      await durumSutunu(self, kaynak.sayfa, 'iki kayıt da korundu');
      await durumSutunu(hedefKatman || self, hedefSayfa, 'iki kayıt da korundu');
      return bagliIslem({
        kaynak: { sayfa: kaynak.sayfa, kimlik: kaynak.kimlik, degisenler: { [DURUM]: SILINDI }, beklenen: kaynakBeklenen },
        hedef: { katman: hedefKatman, sayfa: hedefSayfa, kimlik: hedefKimlik, degisenler: { [DURUM]: SILINDI }, beklenen: hedefBeklenen },
      });
    }

    /** Bağlı ekleme (ör. yakıt + gideri). Önce kaynak, sonra Bağlantı = kaynak kimliği taşıyan hedef eklenir. */
    function bagliEkle({ kaynak, hedef }) {
      const hy = hedef.katman || self;
      const kk = kaynak && kaynak.kayit && kaynak.kayit[KIMLIK];
      try { kimlikDenetle(kk); kimlikDenetle(hedef.kayit && hedef.kayit[KIMLIK]); } catch (e) { return Promise.reject(e); }
      if (hedef.kayit[BAGLANTI] !== undefined && hedef.kayit[BAGLANTI] !== kk) return Promise.reject(hata('BAGLANTI_UYUSMAZ', 'Bağlı kaydın Bağlantı değeri kaynak kimliğiyle aynı değil'));
      const anahtar = `bagli-ekle|${ad}|${kaynak.sayfa}|${kk}|${hy.ad}|${hedef.sayfa}`;
      return tekUcus(anahtar, async () => {
        let is = await gunluk.al(anahtar);
        if (!is || is.durum === 'tamam') {
          is = {
            anahtar, tur: 'bagli-ekle', durum: 'yarim', t: saat(), adimlar: [
              { ad, tur: 'ekle', sayfa: kaynak.sayfa, kayit: kaynak.kayit, bitti: false },
              { ad: hy.ad, tur: 'ekle', sayfa: hedef.sayfa, kayit: { ...hedef.kayit, [BAGLANTI]: kk }, bitti: false },
            ],
          };
          await gunluk.koy(anahtar, is);
        }
        return sagaCalis(is, { [ad]: self, [hy.ad]: hy });
      });
    }

    /** D3 · Sunucudaki izden yarım işlem tespiti: defterde sahiplenilmiş ama tabloda bulunmayan kimlikler.
        Gider istenmeden eklenen yakıt için gider kimliği hiç sahiplenilmediğinden eksik sayılmaz. */
    async function defterTara() {
      if (kilitli || typeof api.islemOku !== 'function') return [];
      const ilkler = new Map();
      for (const r of await defterOku()) {
        if (!r[0] || !r[5]) continue;
        const a = `${r[5]}\u0000${r[0]}`;
        if (!ilkler.has(a)) ilkler.set(a, r);
      }
      const say = new Map(), eksik = [];
      for (const r of ilkler.values()) {
        if (!say.has(r[5])) { try { say.set(r[5], await kimlikler(r[5])); } catch (e) { say.set(r[5], null); } }
        const m = say.get(r[5]);
        if (m && !m.has(r[0])) eksik.push({ ad, sayfa: r[5], kimlik: r[0], zaman: Number(r[4]) || 0 });
      }
      return eksik;
    }

    /** Günlükteki bekleyen işlemleri uzlaştırır (açılışta ve bağlantı dönünce). katmanlar: { car, fin } gibi diğer tablolar. */
    async function bekleyenleriUzlastir({ katmanlar = {} } = {}) {
      const rapor = { tamam: 0, gonderildi: 0, bekliyor: 0, elle: 0 };
      const hepsi = { ...katmanlar, [ad]: self };
      for (const k of await gunluk.liste()) {
        if (k.durum === 'tamam' || k.durum === 'hata') { if (saat() - (k.t || 0) > GUNLUK_OMUR) await gunluk.sil(k.anahtar); continue; }
        if (k.tur === 'ekle') {
          if (k.ad !== ad) continue;
          if (k.durum === 'kismi' || k.durum === 'cakisma') { rapor.elle++; continue; }
          try {
            const r = await ekleCalis({ ...k, durum: 'belirsiz' });
            if (r.durum === 'eklendi') rapor.gonderildi++; else rapor.tamam++;
          } catch (e) { if (belirsizMi(e)) rapor.bekliyor++; else rapor.elle++; }
          continue;
        }
        if (k.tur === 'bagli' || k.tur === 'bagli-ekle') {
          if (!k.adimlar.some(a => a.ad === ad) || !k.adimlar.every(a => hepsi[a.ad])) { rapor.bekliyor++; continue; }
          try { await sagaCalis(k, hepsi); rapor.tamam++; }
          catch (e) { if (e.kod === 'YARIM' && belirsizMi(e.neden)) rapor.bekliyor++; else rapor.elle++; }
          continue;
        }
        rapor.elle++;
      }
      // Yerel günlük kaybolmuş olsa da tablolardaki izden yarım işlemleri raporla (otomatik işlem yapılmaz).
      const yerel = new Set();
      for (const k of await gunluk.liste()) if (k.tur === 'ekle' && k.durum !== 'tamam') (k.kimlikler || []).forEach(x => yerel.add(x));
      rapor.eksik = [];
      for (const y of new Set(Object.values(hepsi))) {
        let liste = [];
        try { liste = await y.defterTara(); } catch (e) { continue; }
        for (const e of liste) {
          if (yerel.has(e.kimlik)) continue;
          rapor.eksik.push(e);
          if (saat() - e.zaman > beklemeSuresi) rapor.elle++; else rapor.bekliyor++;
        }
      }
      return rapor;
    }

    self = { ad, istemci: ISTEMCI, kilitli, defterTara, ekle, guncelle, sil, bagliIslem, bagliSil, bagliEkle, bekleyenleriUzlastir, sema, tablo, kimlikler, semaTemizle: () => semalar.clear() };
    return self;
  }

  const api = {
    SURUM, KIMLIK, BAGLANTI, DURUM, SILINDI, SURUM_SUTUNU: SURUM_S, ISLEM_SAYFASI, BEKLEME, YazimHatasi, ozetMetin: cyrb53,
    olustur, sheetsApi, bellekGunlugu, idbGunlugu,
    yeniKimlik, kimlikGecerli, parcaKimligi, tarihSeri, saatSeri, sutunHarf, belirsizMi,
  };
  root.TAMGA = root.TAMGA || {};
  root.TAMGA.sheetsYazim = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
