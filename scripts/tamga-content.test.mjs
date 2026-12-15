import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { createContext, runInContext } from 'node:vm';
import test from 'node:test';

const filenames = ['seyir-dates.js', 'seyir-visits.js', 'alt-basliklar.js', 'yerel-arsiv.js', 'tamga-icerik.js'];
const scripts = await Promise.all(filenames.map(name => readFile(new URL(`../docs/${name}`, import.meta.url), 'utf8')));

// Transaction-shaped in-memory storage. Cryptography still uses the real Web Crypto implementation.
function memoryDatabase() {
  const maps = new Map();
  const db = {
    createObjectStore: (name, options) => maps.set(name, { keyPath: options?.keyPath, values: new Map() }),
    transaction(names) {
      const stores = [names].flat();
      const snapshots = new Map(stores.map(name => [name, new Map(maps.get(name).values)]));
      let pending = 0, aborted = false;
      const tx = {
        abort() {
          aborted = true;
          for (const [name, snapshot] of snapshots) maps.get(name).values = snapshot;
          queueMicrotask(() => tx.onabort());
        },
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
          try { output.result = operation(); output.onsuccess?.(); }
          catch (error) { tx.error = error; tx.abort(); }
          if (--pending === 0 && !aborted) queueMicrotask(() => { if (!aborted) tx.oncomplete(); });
        });
        return output;
      }
      return tx;
    },
  };
  const indexedDB = {
    open() {
      const request = { result: db };
      queueMicrotask(() => {
        if (!maps.size) request.onupgradeneeded();
        request.onsuccess();
      });
      return request;
    },
  };
  return { indexedDB, maps };
}

function setup() {
  const { indexedDB, maps } = memoryDatabase();
  const context = createContext({ indexedDB, crypto: webcrypto, TextEncoder, TextDecoder, URL, Blob, atob, btoa });
  scripts.forEach((script, i) => runInContext(script, context, { filename: filenames[i] }));
  return { ...context.TAMGA, maps };
}

const pass = 'deneme parolası 1234';

test('keeps existing subsections reachable while shortening the primary navigation', () => {
  const { content, contentPlan } = setup();
  const accessible = Object.entries(contentPlan.modules).flatMap(([id, module]) => {
    const menu = content.navigation(id, content.defaultSection(id));
    assert.match(menu, /aria-current="page"/);
    const other = content.secondaryNavigation(id, content.defaultSection(id));
    for (const [route] of content.moduleSections(id)) {
      assert.equal((menu + other).split('data-go="' + route + '"').length, 2, route);
    }
    return Object.entries(module.sections).filter(([section]) => menu.includes(`data-go="${id}/${section}"`));
  });
  assert.equal(accessible.length, 31);
  assert.match(content.secondaryNavigation('seyahat', 'ziyaretler'), /data-go="seyahat\/yedek"/);
  assert.match(content.secondaryNavigation('arac', 'gecmis'), /data-go="arac\/gecmis" aria-current="page"/);
  assert.doesNotMatch(content.secondaryNavigation('kasa', 'belgeler'), /kasa\/tarayici/);
  assert.deepEqual(Array.from(content.sectionLinks('ulak'), ([route]) => route), ['ulak/gelen', 'ulak/aramalar', 'ulak/ayarlar']);
  // Varlıklar ve projeksiyon menüde ayrı görünmez ama rotaları korunur.
  assert.deepEqual(Object.entries(contentPlan.modules.finans.sections).filter(([s]) => content.navigation('finans', 'odemeler').includes(`data-go="finans/${s}"`)).map(([, v]) => v[0]), ['Bu ay', 'Harcamalar', 'Düzenli ödemeler']);
  assert.equal(content.defaultSection('finans'), 'odemeler');
  assert.deepEqual(Array.from(content.sectionLinks('ajanda'), ([route]) => route), ['ajanda/takvim', 'ajanda/gorevler', 'ajanda/uyarilar']);
  // 2.44: Seul Radarı yalnız OTAĞ çekmecesinde; Hayat kronolojisi YADİGÂR › Yaşam akışı'nda — VAKANÜVİS ek başlıklarında ikisi de yok
  assert.doesNotMatch(content.secondaryNavigation('ajanda', 'takvim'), /ajanda\/(?:radar|kronoloji)/);
  assert.ok(content.definition('ajanda', 'radar') && content.definition('ajanda', 'kronoloji'));
  assert.ok(content.definition('finans', 'varliklar'));
  assert.equal(content.definition('arac', 'surusler')[0], 'Sürüşler');
  assert.equal(content.definition('bilge', 'dokumantasyon')[2].files, true);
  assert.equal(content.definition('__proto__', 'filter'), null);
  assert.equal(content.definition('finans', 'toString'), null);
});

test('manages both reminder scopes from one screen without rewriting old records', async () => {
  const { localArchive, content } = setup();
  await localArchive.unlock(pass, true);
  const old = await localArchive.save({ scope: 'ajanda/bugun', values: { title: 'Eski hatırlatma', due: '2026-12-10' } }, null, { encrypted: true });
  const recent = await localArchive.save({ scope: 'ajanda/uyarilar', values: { title: 'Yeni hatırlatma', due: '2026-12-11', status: 'Tamamlandı' } }, null, { encrypted: true });
  const html = await content.agendaRegister('uyarilar');
  assert.match(html, /Hatırlatmalar/);
  assert.match(html, /Açık hatırlatmalar[\s\S]*Eski hatırlatma[\s\S]*Tamamlananlar[\s\S]*Yeni hatırlatma/);
  assert.ok(html.includes('data-key="ajanda/bugun" data-id="' + old.id + '"'));
  assert.ok(html.includes('data-key="ajanda/uyarilar" data-id="' + recent.id + '"'));
  assert.equal(await content.agendaRegister('bugun'), html);
  assert.equal((await localArchive.list(true)).find(row => row.id === old.id).revision, old.revision);
  localArchive.lock();
  assert.doesNotMatch(await content.agendaRegister('uyarilar'), /Eski hatırlatma|Yeni hatırlatma/);
});

test('keeps private content and document names encrypted, locks reads and rejects stale edits', async () => {
  const { localArchive, maps } = setup();
  assert.equal(await localArchive.hasProfile(), false);
  await localArchive.unlock(pass, true);
  const file = Object.assign(new Blob(['gizli dosya']), { name: 'özel belge.txt' });
  const record = await localArchive.save({ scope: 'bilge/dokumantasyon', values: { title: 'Özel başlık' } }, null, { encrypted: true, file });
  const stored = maps.get('records').values.get(record.id);
  assert.equal(stored.encrypted, true);
  assert(!JSON.stringify(stored).includes('Özel başlık'));
  assert(!JSON.stringify(stored).includes('özel belge.txt'));
  assert.equal(await (await localArchive.attachment(record)).text(), 'gizli dosya');
  const edited = await localArchive.save({ scope: record.scope, values: { title: 'Yeni başlık' } }, record, { encrypted: true });
  await assert.rejects(localArchive.save({ scope: record.scope, values: { title: 'Eski form' } }, record, { encrypted: true }), /başka bir pencerede/);
  localArchive.lock();
  assert.equal((await localArchive.list()).length, 0);
  await assert.rejects(localArchive.attachment(edited), /kilidini aç/);
  await assert.rejects(localArchive.unlock('yanlış parola'), /Parola yanlış/);
  await localArchive.unlock(pass);
  assert.equal((await localArchive.list(true))[0].values.title, 'Yeni başlık');
  await localArchive.remove(edited);
  assert.equal(maps.get('files').values.size, 0);
});

test('exports only allowed archive record metadata to global search and hides it when locked', async () => {
  const { content, localArchive } = setup();
  await localArchive.unlock(pass, true);
  const stored = await localArchive.save({ scope: 'kasa/belgeler', values: { title: 'Deneme belgesi', due: '2029-03-01', note: 'Özel not içeriği' } }, null, { encrypted: true });
  await localArchive.save({ scope: 'bilge/arama', values: { title: 'Özel hafıza' } }, null, { encrypted: true });
  const result = await content.recordEntries();
  assert.equal(result.length, 1);
  assert.equal(result[0].id, stored.id);
  assert.equal(result[0].route, 'kasa/belgeler');
  assert.equal(result[0].due, '2029-03-01');
  assert.doesNotMatch(JSON.stringify(result), /Özel not içeriği|Özel hafıza/);
  localArchive.lock();
  assert.equal((await content.recordEntries()).length, 0);
  assert.equal(await content.openRecord(stored.id, stored.scope), false);
});

test('restores encrypted backups and files without overwriting edits or accepting changed ciphertext', async () => {
  const first = setup().localArchive;
  const second = setup().localArchive;
  await first.unlock(pass, true);
  const file = Object.assign(new Blob(['belge içeriği']), { name: 'belge.txt' });
  await first.save({ scope: 'bilge/dokumantasyon', values: { title: 'Dosya' } }, null, { encrypted: true, file });
  await first.save({ scope: 'gundem/arsiv', values: { title: 'Haber' } }, null, { encrypted: false });
  const blob = await first.exportBackup();
  assert.doesNotMatch(await blob.text(), /belge içeriği|belge\.txt|gundem\/arsiv/);
  await assert.rejects(second.restoreBackup(blob, 'yanlış parola'), /Yedek parolası/);
  assert.equal(await second.hasProfile(), false);
  assert.equal(await second.restoreBackup(blob, pass), 1);
  const [record] = await second.list(true);
  assert.equal(await (await second.attachment(record)).text(), 'belge içeriği');
  await second.save({ scope: record.scope, values: { title: 'Mevcut kayıt' } }, record, { encrypted: true });
  assert.equal(await second.restoreBackup(blob, pass), 0);
  assert.equal((await second.list(true))[0].values.title, 'Mevcut kayıt');
  const damaged = JSON.parse(await blob.text());
  damaged.entries[0].record.data = (damaged.entries[0].record.data[0] === 'A' ? 'B' : 'A') + damaged.entries[0].record.data.slice(1);
  await assert.rejects(second.restoreBackup(new Blob([JSON.stringify(damaged)]), pass));
  assert.equal((await second.list(true)).length, 1);
});

test('aggregates balances without treating another currency or credit as cash', () => {
  const { content } = setup();
  const key = 'finans/varliklar';
  const row = (currency, amount, kind, scope = key) => ({ scope, values: { currency, amount, kind } });
  const balances = Object.fromEntries(content.totals([
    row('TRY', '800', 'Varlık'), row('TRY', '70', 'Alacak'), row('TRY', '100', 'Borç'), row('USD', '50', 'Borç'), row('TRY', '99', 'Varlık', 'arac/bakim'),
  ], key));
  assert.equal(balances.TRY.asset + balances.TRY.receivable - balances.TRY.debt, 770);
  assert.equal(balances.USD.debt, 50);
});

test('searches Turkish text locally and sorts timelines with partial travel dates', () => {
  const { content, seyirVisits } = setup();
  const journeys = [
    { id: '1', scope: 'yurtdisi', city: 'Seul', country: 'Güney Kore', start: '2026-10', end: '2026-10-12' },
    { id: '2', scope: 'yurtdisi', city: 'Seul', country: 'Güney Kore', start: '2025-04-01', end: '2025-04-03' },
    { id: '3', scope: 'yurtici', city: 'İzmir', country: 'Türkiye', start: '2024-02-29', end: '2024-02-29' },
  ];
  const stats = seyirVisits.summary(journeys);
  assert.equal(stats.visits, 3);
  assert.equal(stats.countries, 1);
  assert.equal(stats.cities, 2);
  assert.equal(stats.days, 4);
  assert.equal(stats.dated, 2);
  assert.equal(content.chronology(journeys.map(row => ({ ...row, date: row.start })))[0].id, '1');
  assert.equal(content.search([{ title: 'İrtibat', body: 'Seul toplantısı' }], 'irtibat toplantisi').length, 1);
  assert.match(content.makeDraft('Toplantı notu', '', [{ title: 'Yerel belge', excerpt: 'Seul’de çalışma toplantısı yapıldı.' }]), /çalışma toplantısı/);
});
