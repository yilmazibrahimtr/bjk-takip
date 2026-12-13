// TAMGA 2.26 · Yedekleme ve geri yükleme provası.
// Gerçek kullanıcı verisi kullanılmaz: yapay kayıtlar ve rastgele "fotoğraf" baytları, her senaryoda ayrı bellek içi veritabanları.
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { createContext, runInContext } from 'node:vm';
import test from 'node:test';

const require = createRequire(import.meta.url);
const filenames = ['seyir-dates.js', 'seyir-archive.js', 'yerel-arsiv.js', 'yedek-sifre.js'];
const scripts = await Promise.all(filenames.map(name => readFile(new URL(`../docs/${name}`, import.meta.url), 'utf8')));

function memoryDatabase() {
  const maps = new Map();
  const db = {
    createObjectStore: (name, options) => maps.set(name, { keyPath: options?.keyPath, values: new Map() }),
    transaction(names) {
      const stores = [names].flat();
      const snapshots = new Map(stores.map(name => [name, new Map(maps.get(name).values)]));
      let pending = 0, aborted = false;
      const tx = {
        abort() { aborted = true; for (const [name, snapshot] of snapshots) maps.get(name).values = snapshot; queueMicrotask(() => tx.onabort()); },
        objectStore(name) {
          const store = maps.get(name);
          const sorted = () => [...store.values.keys()].sort();
          const put = (value, key, add) => request(() => {
            const id = key ?? value[store.keyPath];
            if (add && store.values.has(id)) throw Error('Duplicate key');
            store.values.set(id, structuredClone(value));
          });
          return {
            get: key => request(() => structuredClone(store.values.get(key))),
            getAll: () => request(() => sorted().map(key => structuredClone(store.values.get(key)))),
            getAllKeys: () => request(sorted),
            count: () => request(() => store.values.size),
            add: (value, key) => put(value, key, true),
            put: (value, key) => put(value, key, false),
            delete: key => request(() => store.values.delete(key)),
          };
        },
      };
      function request(operation) {
        pending++;
        const output = {};
        queueMicrotask(() => {
          if (aborted) return;
          try { output.result = operation(); output.onsuccess?.(); } catch (error) { tx.error = error; tx.abort(); }
          if (--pending === 0 && !aborted) queueMicrotask(() => { if (!aborted) tx.oncomplete(); });
        });
        return output;
      }
      return tx;
    },
  };
  const indexedDB = { open() { const request = { result: db }; queueMicrotask(() => { if (!maps.size) request.onupgradeneeded(); request.onsuccess(); }); return request; } };
  return { indexedDB, maps };
}

// Her çağrı ayrı bir "telefon": ayrı veritabanı, ayrı localStorage
function cihaz() {
  const { indexedDB, maps } = memoryDatabase();
  const ls = new Map();
  const localStorage = { getItem: k => ls.has(k) ? ls.get(k) : null, setItem: (k, v) => ls.set(k, String(v)), removeItem: k => ls.delete(k) };
  const events = new Map();
  const context = createContext({ indexedDB, crypto: webcrypto, TextEncoder, TextDecoder, URL, Blob, atob, btoa, localStorage,
    Event: class { constructor(type) { this.type = type; } },
    addEventListener: (t, f) => events.set(t, [...(events.get(t) || []), f]),
    dispatchEvent: e => { (events.get(e.type) || []).forEach(f => f(e)); return true; } });
  scripts.forEach((script, i) => runInContext(script, context, { filename: filenames[i] }));
  return { T: context.TAMGA, maps, ls };
}

const PAROLA = 'yapay deneme parolası 2026';
const rastgele = n => { const b = new Uint8Array(n); for (let i = 0; i < n; i += 65536) webcrypto.getRandomValues(b.subarray(i, Math.min(n, i + 65536))); return b; };
const ozet = async blob => Buffer.from(await webcrypto.subtle.digest('SHA-256', await blob.arrayBuffer())).toString('hex');

function yapaySeyir() {
  const trips = [
    { id: 'trip-1', country: 'Örnekistan', city: 'Deneme', scope: 'yurtdisi', start: '2025-03-01', end: '2025-03-04', purposes: ['gorev'], event: 'Yapay toplantı', notes: 'Yapay not', companions: ['Kişi A'] },
    { id: 'trip-2', country: 'Türkiye', city: 'Kurgu', scope: 'yurtici', start: '2024-07', end: '', purposes: ['turistik'], event: '', notes: '' },
  ];
  const photos = [
    { id: 'p1', tripId: 'trip-1', name: 'a.jpg', added: 1, blob: new Blob([rastgele(5 * 1024 * 1024 + 123)], { type: 'image/jpeg' }) },
    { id: 'p2', tripId: 'trip-1', name: 'b.png', added: 2, blob: new Blob([rastgele(777)], { type: 'image/png' }) },
    { id: 'p3', tripId: 'trip-2', name: 'c.webp', added: 3, blob: new Blob([rastgele(3 * 1024 * 1024)], { type: 'image/webp' }) },
  ];
  return { trips, photos };
}

async function arsivKur(T, kayitSayisi = 3) {
  await T.localArchive.unlock(PAROLA, true);
  for (let i = 0; i < kayitSayisi; i++) await T.localArchive.save({ scope: 'notlar/notlar', values: { title: 'Yapay kayıt ' + i, note: 'içerik ' + i } }, null, { encrypted: true });
}

test('encrypted container round-trips across chunk boundaries and rejects tampering', async () => {
  const { T } = cihaz();
  const YS = T.yedekSifre;
  const c = await YS.yeniCift();
  const acik = await webcrypto.subtle.importKey('jwk', { ...c.acik, key_ops: undefined, alg: 'RSA-OAEP-256' }, { name: 'RSA-OAEP', hash: 'SHA-256' }, false, ['wrapKey']);
  const ozel = await webcrypto.subtle.importKey('jwk', { ...c.ozel, key_ops: undefined, alg: 'RSA-OAEP-256' }, { name: 'RSA-OAEP', hash: 'SHA-256' }, false, ['unwrapKey']);
  for (const boyut of [0, 1, YS.PARCA, YS.PARCA * 2 + 5]) {
    const duz = new Blob([rastgele(boyut)]);
    const sifreli = await YS.sifrele(duz, acik, c.kid, { tur: 'seyir' });
    assert.equal(await YS.sifreliMi(sifreli), true);
    const { blob, baslik } = await YS.coz(sifreli, kid => kid === c.kid ? ozel : null);
    assert.equal(baslik.tur, 'seyir');
    assert.equal(await ozet(blob), await ozet(duz), 'boyut ' + boyut);
  }
  const duz = new Blob([rastgele(YS.PARCA * 2 + 5)]);
  const s = new Uint8Array(await (await YS.sifrele(duz, acik, c.kid, { tur: 'seyir' })).arrayBuffer());
  const { ofset } = await YS.baslikOku(new Blob([s]));
  const bul = kid => kid === c.kid ? ozel : null;
  // İkinci parçada tek bayt değişikliği
  const bozuk = s.slice(); bozuk[ofset + YS.PARCA + 16 + 10] ^= 1;
  await assert.rejects(YS.coz(new Blob([bozuk]), bul), /parça 2\/3/);
  // Kesilmiş dosya ve fazladan bayt
  await assert.rejects(YS.coz(new Blob([s.slice(0, s.length - 1)]), bul), /eksik ya da fazla/);
  await assert.rejects(YS.coz(new Blob([s, new Uint8Array(1)]), bul), /eksik ya da fazla/);
  // Başlıkla oynama (ör. tarih) bütün parçaları geçersiz kılar
  const baslikBozuk = s.slice(); const i = Buffer.from(baslikBozuk).indexOf('"olusturma":"') + 14; baslikBozuk[i] = baslikBozuk[i] === 0x31 ? 0x32 : 0x31;
  await assert.rejects(YS.coz(new Blob([baslikBozuk]), bul), /parça 1/);
  // Yanlış anahtar
  const baska = await YS.yeniCift();
  const baskaOzel = await webcrypto.subtle.importKey('jwk', { ...baska.ozel, key_ops: undefined, alg: 'RSA-OAEP-256' }, { name: 'RSA-OAEP', hash: 'SHA-256' }, false, ['unwrapKey']);
  await assert.rejects(YS.coz(new Blob([s]), () => baskaOzel), /başka bir arşive/);
  await assert.rejects(YS.coz(new Blob([s]), () => null), /anahtarı arşivde bulunamadı/);
  // Şifreli başlıkta kişisel alan yok
  const b = (await YS.baslikOku(new Blob([s]))).baslik;
  assert.deepEqual(Object.keys(b).sort(), ['alg', 'anahtar', 'boyut', 'format', 'icerik', 'kid', 'nonce', 'olusturma', 'parca', 'parcaSayisi', 'tur', 'uygulama', 'v']);
});

test('restore rehearsal: encrypted SEYİR backup and archive backup restore on a separate device', async () => {
  // Telefon A: yapay arşiv + SEYİR
  const A = cihaz();
  await arsivKur(A.T, 4);
  const acikBilgi = await A.T.yedekSifre.anahtarHazirla(A.T.localArchive);
  assert.ok(acikBilgi.kid);
  assert.equal((await A.T.yedekSifre.anahtarHazirla(A.T.localArchive)).kid, acikBilgi.kid, 'anahtar bir kez üretilir');
  const seyir = yapaySeyir();
  const paket = A.T.seyirArchive.pack(seyir);
  const acik = await A.T.yedekSifre.acikAnahtar();
  const sifreliSeyir = await A.T.yedekSifre.sifrele(paket, acik.key, acik.kid, { tur: 'seyir', icerik: 'TAMGASY2' });
  // Şifreli dosyada düz metin (şehir, not, kişi) geçmez
  const ham = Buffer.from(await sifreliSeyir.arrayBuffer());
  for (const iz of ['Deneme', 'Yapay not', 'Kişi A', 'trip-1']) assert.equal(ham.includes(Buffer.from(iz)), false, iz);
  const arsivYedegi = await A.T.localArchive.exportBackup();
  assert.deepEqual({ ...(await A.T.localArchive.stats()) }, { kayit: 5, acik: 0, ek: 0 }); // 4 kayıt + anahtar kaydı

  // Telefon B (ayrı depo): arşiv yokken şifreli SEYİR açılamaz, veri değişmez
  const B = cihaz();
  await assert.rejects(B.T.yedekSifre.seyirAc(sifreliSeyir), /kilidini açın/);
  // Yanlış parola: hiçbir şey yazılmaz
  await assert.rejects(B.T.localArchive.restoreBackup(arsivYedegi, 'yanlış parola 0000'), /parolası yanlış/);
  assert.equal(await B.T.localArchive.hasProfile(), false);
  // Doğru parola: bütün kayıtlar ve anahtar gelir
  assert.equal(await B.T.localArchive.restoreBackup(arsivYedegi, PAROLA), 5);
  const kayitlar = await B.T.localArchive.list(true);
  assert.deepEqual([...kayitlar.filter(r => r.scope === 'notlar/notlar').map(r => r.values.title).sort()], ['Yapay kayıt 0', 'Yapay kayıt 1', 'Yapay kayıt 2', 'Yapay kayıt 3']);
  // Şifreli SEYİR açılır: seyahatler ve fotoğraf baytları birebir
  const veri = await B.T.yedekSifre.seyirAc(sifreliSeyir);
  assert.deepEqual([...veri.trips.map(t => t.id)], ['trip-1', 'trip-2']);
  assert.deepEqual([...veri.trips[0].companions], ['Kişi A']);
  assert.equal(veri.photos.length, 3);
  for (const p of seyir.photos) assert.equal(await ozet(veri.photos.find(x => x.id === p.id).blob), await ozet(p.blob), p.id);
  // Eski şifresiz SEYİR yedekleri okunmaya devam eder
  assert.equal((await B.T.yedekSifre.seyirAc(paket)).photos.length, 3);
  // Eski SEYİR sayfası (anahtarsız) şifreli dosyayı açık bir mesajla reddeder
  await assert.rejects(B.T.seyirArchive.unpack(sifreliSeyir), /şifreli/);
});

test('a corrupted archive backup writes nothing; restore never overwrites existing records', async () => {
  const A = cihaz();
  await arsivKur(A.T, 3);
  const yedek = JSON.parse(await (await A.T.localArchive.exportBackup()).text());
  // Ortadaki kaydın şifreli verisini boz
  const bozuk = structuredClone(yedek);
  const veri = Buffer.from(bozuk.entries[1].record.data, 'base64'); veri[5] ^= 1; bozuk.entries[1].record.data = veri.toString('base64');
  const B = cihaz();
  await assert.rejects(B.T.localArchive.restoreBackup(new Blob([JSON.stringify(bozuk)]), PAROLA));
  assert.equal(await B.T.localArchive.hasProfile(), false);
  assert.equal(B.maps.get('records').values.size, 0, 'yarım geri yükleme olmadı');
  // Kesik JSON
  await assert.rejects(B.T.localArchive.restoreBackup(new Blob([JSON.stringify(yedek).slice(0, 200)]), PAROLA));
  assert.equal(B.maps.get('records').values.size, 0);
  // Aynı arşive tekrar geri yükleme: mevcut kayıtlar korunur, eksik olanlar eklenir
  const tam = new Blob([JSON.stringify(yedek)]);
  assert.equal(await B.T.localArchive.restoreBackup(tam, PAROLA), 3);
  const once = await B.T.localArchive.list(true);
  const ilk = once[0];
  await B.T.localArchive.save({ scope: ilk.scope, values: { ...ilk.values, title: 'Telefonda düzenlendi' } }, ilk, { encrypted: true });
  assert.equal(await B.T.localArchive.restoreBackup(tam, PAROLA), 0);
  assert.ok((await B.T.localArchive.list(true)).some(r => r.values.title === 'Telefonda düzenlendi'), 'düzenleme ezilmedi');
  // Başka bir arşivin yedeği mevcut arşive karışmaz
  const C = cihaz(); await arsivKur(C.T, 1);
  await assert.rejects(B.T.localArchive.restoreBackup(await C.T.localArchive.exportBackup(), PAROLA), /parolası yanlış|başka bir şifreli arşive/);
});

test('Drive pruning keeps the newest 7 plus one backup per month and stops when the data shrinks', () => {
  const { budamaPlani } = require('../docs/yerel-yedek.js');
  const dosyalar = [];
  for (let i = 0; i < 70; i++) {
    const d = new Date(Date.UTC(2026, 9, 1) + i * 864e5).toISOString();
    dosyalar.push({ id: 'y' + i, tur: 'yerel', createdTime: d, appProperties: { kayit: String(100 + i) } });
  }
  const { sil, durdu } = budamaPlani(dosyalar);
  assert.equal(durdu, '');
  const kalan = dosyalar.filter(f => !sil.includes(f)).map(f => f.id).sort();
  // Son 7 gün + Ekim, Kasım, Aralık'ın ilk yedeği
  assert.deepEqual(kalan, ['y0', 'y31', 'y61', 'y63', 'y64', 'y65', 'y66', 'y67', 'y68', 'y69'].sort());
  // Ay çapası en çok 12 ay
  const uzun = Array.from({ length: 20 }, (_, i) => ({ id: 's' + i, tur: 'seyir', createdTime: new Date(Date.UTC(2025, i, 3)).toISOString() }));
  assert.equal(uzun.length - budamaPlani(uzun).sil.length, 12);
  // En yeni yedekte kayıt sayısı yarıdan fazla düştüyse hiçbir şey silinmez
  const dusen = [{ id: 'n', tur: 'yerel', createdTime: '2026-12-31T00:00:00Z', appProperties: { kayit: '3' } }, ...dosyalar];
  const p = budamaPlani(dusen);
  assert.equal(p.sil.length, 0);
  assert.match(p.durdu, /birden düştü/);
  // Sayısı bilinmeyen (2.25 öncesi) yedekler budamayı durdurmaz
  assert.ok(budamaPlani(dosyalar.map(f => ({ ...f, appProperties: undefined }))).sil.length > 0);
});
