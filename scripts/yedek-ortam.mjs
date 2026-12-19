// İP-3 · Yedek testleri için ortak sahte ortam: sürüm yükseltmeli IndexedDB, Drive ve "telefon" kurucusu.
// Gerçek kullanıcı verisi yoktur; her çağrı ayrı bir bellek içi cihazdır.
import { webcrypto } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createContext, runInContext } from 'node:vm';

const kopya = v => structuredClone(v);

/** IndexedDB'nin TAMGA'nın kullandığı alt kümesi: sürüm yükseltme (oldVersion, iptal), dizinler, işlem geri alma. */
export function sahteIndexedDB() {
  const dbs = new Map();
  const anahtarOf = (store, value, key) => key ?? value?.[store.keyPath];

  function istek(tx, is) {
    const r = { onsuccess: null, onerror: null, result: undefined, error: null };
    tx._bekleyen++;
    queueMicrotask(() => {
      if (tx._bitti) return;
      try { r.result = is(); r.onsuccess?.({ target: r }); } catch (e) { r.error = e; tx.error = e; r.onerror?.({ target: r }); tx.abort(); }
      tx._bekleyen--;
      tx._denet();
    });
    return r;
  }

  function islem(db, adlar, yukseltme) {
    const calisma = new Map();
    const al = ad => {
      if (!calisma.has(ad)) {
        const s = db.stores.get(ad);
        if (!s) throw Error('NotFoundError: ' + ad);
        calisma.set(ad, { ...s, values: new Map(s.values) });
      }
      return calisma.get(ad);
    };
    const tx = {
      _bekleyen: 0, _bitti: false, error: null, oncomplete: null, onabort: null, onerror: null,
      _denet() {
        if (tx._bekleyen || tx._bitti || tx._zamanli) return;
        tx._zamanli = true;
        setTimeout(() => {
          tx._zamanli = false;
          if (tx._bekleyen || tx._bitti) return tx._denet();
          tx._bitti = true;
          for (const [ad, s] of calisma) db.stores.set(ad, s);
          tx.oncomplete?.();
        }, 0);
      },
      abort() {
        if (tx._bitti) throw Error('InvalidStateError');
        tx._bitti = true;
        if (!tx.error) tx.error = Object.assign(Error('İşlem iptal edildi.'), { name: 'AbortError' });
        queueMicrotask(() => tx.onabort?.());
      },
      objectStore(ad) {
        if (!yukseltme && !adlar.includes(ad)) throw Error('NotFoundError: ' + ad);
        const s = al(ad);
        const sirali = () => [...s.values.keys()].sort();
        const yaz = (value, key, ekle) => istek(tx, () => {
          const id = anahtarOf(s, value, key);
          if (id === undefined) throw Error('DataError');
          if (ekle && s.values.has(id)) throw Object.assign(Error('Anahtar zaten var'), { name: 'ConstraintError' });
          s.values.set(id, kopya(value));
          return id;
        });
        const dizin = adi => {
          const yol = s.indexes.get(adi);
          const eslesen = k => sirali().filter(id => k === undefined || k === null || s.values.get(id)?.[yol] === k);
          return {
            getAll: k => istek(tx, () => eslesen(k).map(id => kopya(s.values.get(id)))),
            get: k => istek(tx, () => { const id = eslesen(k)[0]; return id === undefined ? undefined : kopya(s.values.get(id)); }),
            getAllKeys: k => istek(tx, () => eslesen(k)),
          };
        };
        return {
          get: k => istek(tx, () => s.values.has(k) ? kopya(s.values.get(k)) : undefined),
          getKey: k => istek(tx, () => s.values.has(k) ? k : undefined),
          getAll: () => istek(tx, () => sirali().map(k => kopya(s.values.get(k)))),
          getAllKeys: () => istek(tx, sirali),
          count: () => istek(tx, () => s.values.size),
          add: (v, k) => yaz(v, k, true),
          put: (v, k) => yaz(v, k, false),
          delete: k => istek(tx, () => { s.values.delete(k); }),
          createIndex(adi, yol) { s.indexes.set(adi, yol); return {}; },
          index: dizin,
        };
      },
    };
    return { tx, calisma };
  }

  function veritabani(kayit) {
    return {
      get objectStoreNames() { return { contains: ad => kayit.stores.has(ad) }; },
      onversionchange: null,
      close() { },
      transaction(adlar) { return islem(kayit, [adlar].flat(), false).tx; },
      createObjectStore(ad, secenek = {}) {
        if (kayit.stores.has(ad)) throw Object.assign(Error('Depo zaten var'), { name: 'ConstraintError' });
        kayit.stores.set(ad, { keyPath: secenek.keyPath, indexes: new Map(), values: new Map() });
        return kayit._yukseltme.objectStore(ad);
      },
    };
  }

  return {
    dbs,
    open(ad, surum = 1) {
      const r = { result: null, error: null, transaction: null, onsuccess: null, onerror: null, onupgradeneeded: null, onblocked: null };
      setTimeout(() => {
        const mevcut = dbs.get(ad);
        const eski = mevcut?.version || 0;
        if (surum < eski) { r.error = Error('VersionError'); r.onerror?.(); return; }
        if (surum === eski) { r.result = veritabani(mevcut); r.onsuccess?.(); return; }
        // Yükseltme: şema ve veri kopyası üzerinde çalışılır; iptalde eski hali kalır
        const yeni = { version: eski, stores: new Map([...(mevcut?.stores || new Map())].map(([k, s]) => [k, { ...s, indexes: new Map(s.indexes), values: new Map(s.values) }])) };
        const { tx } = islem(yeni, [], true);
        yeni._yukseltme = tx;
        r.result = veritabani(yeni);
        r.transaction = tx;
        tx.oncomplete = () => { yeni.version = surum; delete yeni._yukseltme; dbs.set(ad, yeni); r.onsuccess?.(); };
        tx.onabort = () => { r.error = tx.error; r.onerror?.(); };
        try { r.onupgradeneeded?.({ oldVersion: eski, newVersion: surum }); } catch (e) { if (!tx._bitti) { tx.error = e; tx.abort(); } }
        tx._denet();
      }, 0);
      return r;
    },
  };
}

/** Bellek içi Drive: klasör, kesintisiz yükleme, listeleme, çöp kutusuna taşıma. */
export function sahteDrive() {
  const dosyalar = new Map();
  let sira = 0;
  const yanit = (govde, durum = 200, baslik = {}) => ({ ok: durum < 400, status: durum, json: async () => govde, headers: { get: k => baslik[k] ?? null } });
  async function fetch(url, opt = {}) {
    const u = new URL(url), yontem = opt.method || 'GET';
    if (u.hostname === 'upload.sahte') {
      const f = dosyalar.get(u.pathname.slice(1));
      f.blob = opt.body; f.size = String(opt.body.size);
      return yanit({ id: f.id });
    }
    if (u.pathname === '/upload/drive/v3/files' && yontem === 'POST') {
      const m = JSON.parse(opt.body), id = 'd' + (++sira);
      dosyalar.set(id, { id, name: m.name, parents: m.parents, appProperties: m.appProperties, createdTime: new Date(Date.UTC(2026, 11, 1) + sira * 1000).toISOString(), trashed: false });
      return yanit({}, 200, { Location: 'https://upload.sahte/' + id });
    }
    const tek = /^\/drive\/v3\/files\/([^/]+)$/.exec(u.pathname);
    if (tek) {
      const f = dosyalar.get(tek[1]);
      if (!f) return yanit({ error: { message: 'yok' } }, 404);
      if (yontem === 'PATCH') { Object.assign(f, JSON.parse(opt.body)); return yanit({ id: f.id }); }
      return yanit({ id: f.id, size: f.size, trashed: f.trashed });
    }
    if (u.pathname === '/drive/v3/files' && yontem === 'POST') {
      const m = JSON.parse(opt.body), id = 'k' + (++sira);
      dosyalar.set(id, { id, name: m.name, klasor: true, trashed: false });
      return yanit({ id });
    }
    if (u.pathname === '/drive/v3/files') {
      const q = u.searchParams.get('q') || '';
      const ust = /'([^']+)' in parents/.exec(q)?.[1];
      if (/mimeType='application\/vnd.google-apps.folder'/.test(q)) return yanit({ files: [...dosyalar.values()].filter(f => f.klasor && !f.trashed) });
      return yanit({ files: [...dosyalar.values()].filter(f => !f.klasor && !f.trashed && f.parents?.includes(ust)).sort((a, b) => b.createdTime.localeCompare(a.createdTime)) });
    }
    return yanit({ error: { message: 'beklenmeyen ' + yontem + ' ' + url } }, 500);
  }
  return { fetch, dosyalar, yedekler: tur => [...dosyalar.values()].filter(f => !f.klasor && !f.trashed && f.name.endsWith(tur)) };
}

const DOSYALAR = ['seyir-dates.js', 'seyir-archive.js', 'seyir-store.js', 'yerel-arsiv.js', 'yedek-sifre.js', 'sheets-yazim.js', 'merkezi-yazici.js', 'yerel-yedek.js'];
const kaynak = new Map(await Promise.all(DOSYALAR.map(async ad => [ad, await readFile(new URL(`../docs/${ad}`, import.meta.url), 'utf8')])));

/** Ayrı bir "telefon": ayrı IndexedDB, ayrı localStorage, isteğe bağlı sahte Drive.
    secenek.kilitOlayiYok: 'tamga:archive-unlocked' dinleyicisi çalışmaz (2.26 öncesi açılmış oturum benzetimi). */
export function telefon({ drive = null, kilitOlayiYok = false, ls = new Map() } = {}) {
  const indexedDB = sahteIndexedDB();
  const localStorage = { getItem: k => ls.has(k) ? ls.get(k) : null, setItem: (k, v) => ls.set(k, String(v)), removeItem: k => ls.delete(k) };
  const olaylar = new Map();
  const context = createContext({
    indexedDB, crypto: webcrypto, TextEncoder, TextDecoder, URL, Blob, atob, btoa, localStorage, setTimeout, clearTimeout, queueMicrotask, structuredClone, Intl,
    fetch: drive ? drive.fetch : async () => { throw Error('ağ yok'); },
    navigator: { onLine: true },
    BJKP: { driveToken: async () => 'sahte-belirtec' },
    Event: class { constructor(type) { this.type = type; } },
    addEventListener: (t, f) => { if (kilitOlayiYok && t === 'tamga:archive-unlocked') return; olaylar.set(t, [...(olaylar.get(t) || []), f]); },
    dispatchEvent: e => { (olaylar.get(e.type) || []).forEach(f => f(e)); return true; },
  });
  for (const ad of DOSYALAR) runInContext(kaynak.get(ad), context, { filename: ad });
  return { T: context.TAMGA, indexedDB, ls, context };
}

export const ozet = async blob => Buffer.from(await webcrypto.subtle.digest('SHA-256', await blob.arrayBuffer())).toString('hex');
