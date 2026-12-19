// İP-3c · Seçili modülleri geri yükleme. Yalnız yapay veri; her senaryo ayrı bellek içi telefon.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { telefon, sahteDrive } from './yedek-ortam.mjs';
import { ORNEK_PAROLA } from './ornekler/eski-yedek-uret.mjs';

const PAROLA_A = 'yapay telefon A parolası 2026';
const PAROLA_B = 'yapay telefon B parolası 2026';
const ornek = async ad => new Blob([await readFile(new URL('./ornekler/eski-yedek/' + ad, import.meta.url))]);
const dizi = x => JSON.parse(JSON.stringify(x));
const kayit = (T, scope, title, ek = {}, file) => T.localArchive.save({ scope, ...(ek.documentKey ? { documentKey: ek.documentKey } : {}), values: { title, ...ek.values } }, null, { encrypted: true, file });
const tablo = I => [...(I.dbs.get('tamga-content-v1')?.stores.get('records')?.values.entries() || [])].map(([k, v]) => `${k}:${v.revision}`).sort();
const kapsamlar = async T => Array.from(await T.localArchive.list(true), r => `${r.scope}|${r.values.title}`).sort();
const belge = n => { const b = new Blob([new Uint8Array(n).fill(7)], { type: 'application/pdf' }); Object.defineProperty(b, 'name', { value: 'yapay.pdf' }); return b; };

/** Eski telefon: birkaç modülde kayıt, bir ekli KASA belgesi, SEYİR anahtarı ve SEYİR'e bağlı bir KÜNYE kaydı. */
async function eskiYedek() {
  const A = telefon({ drive: sahteDrive() });
  await A.T.localArchive.unlock(PAROLA_A, true);
  await A.T.yedekSifre.anahtarHazirla(A.T.localArchive);
  await kayit(A.T, 'kasa/belgeler', 'Yapay sözleşme', {}, belge(2048));
  await kayit(A.T, 'kasa/kimlikler', 'Yapay kart kaydı');
  await kayit(A.T, 'kasaeski/not', 'Sınır dışı kapsam');
  await kayit(A.T, 'notlar/notlar', 'Yapay not');
  await kayit(A.T, 'kunye/toplantilar', 'Yapay toplantı', { values: { seyirId: 'gezi-bagli' } });
  await kayit(A.T, 'ajanda/boru-taslak', 'Yapay randevu taslağı', { documentKey: 'belge-1' });
  return { A, yedek: await A.T.localArchive.exportBackup() };
}
async function yeniTelefon() {
  const B = telefon();
  await B.T.localArchive.unlock(PAROLA_B, true);
  const kendi = await B.T.yedekSifre.anahtarHazirla(B.T.localArchive);
  await kayit(B.T, 'notlar/notlar', 'Bu cihazdaki not');
  return { B, kendi };
}
const planla = (T, yedek, moduller, ek = {}) => T.localArchive.geriYuklemePlani(yedek, PAROLA_A, { moduller, seyirVar: T.yedek.seyirVar, ...ek });

test('İP-3c: plan salt okunurdur; seçimsiz, boş ya da geçersiz seçim tam geri yüklemeye dönüşmez', async () => {
  const { yedek } = await eskiYedek();
  const { B } = await yeniTelefon();
  const once = tablo(B.indexedDB);
  for (const [secim, desen] of [[undefined, /modül seçilmedi/], [[], /modül seçilmedi/], [['kasa', 'yok'], /Geçersiz modül/], [['kasa/belgeler'], /Geçersiz modül/], [['KASA'], /Geçersiz modül/]]) {
    await assert.rejects(B.T.localArchive.geriYuklemePlani(yedek, PAROLA_A, { moduller: secim }), desen);
  }
  const plan = await planla(B.T, yedek, ['kasa']);
  assert.deepEqual(tablo(B.indexedDB), once, 'plan hiçbir şey yazmadı');
  assert.equal(Object.isFrozen(plan), true);
  // Kilitliyken plan yok
  B.T.localArchive.lock();
  await assert.rejects(planla(B.T, yedek, ['kasa']), /kilidini aç/);
  // Seçimsiz tam geri yükleme davranışı aynı: dolu ve başka profilli arşive reddedilir
  await B.T.localArchive.unlock(PAROLA_B);
  await assert.rejects(B.T.localArchive.restoreBackup(yedek, PAROLA_A), /kayıt var/);
  assert.deepEqual(tablo(B.indexedDB), once);
});

test('İP-3c: farklı parolalı dolu cihaza yalnız KASA eklenir; sınır tam eşleşir, ek dosya yeniden şifrelenir', async () => {
  const { yedek } = await eskiYedek();
  const { B, kendi } = await yeniTelefon();
  const plan = await planla(B.T, yedek, ['kasa']);
  assert.deepEqual(dizi(plan.sayim), { eklenecek: 2, korunacak: 0, cakisan: 0, ek: 1 });
  assert.deepEqual(Object.keys(plan.modulSayim), ['kasa'], "'kasaeski' KASA sayılmaz");
  assert.equal(plan.uygulanabilir, true);
  assert.deepEqual(dizi(plan.ekModuller.map(x => [x.modul, x.sayi])), [['sistem', 1]]);
  // Önizlemede özel anahtar ya da kayıt içeriği yok
  const metin = JSON.stringify(plan) + B.T.yedek.planHtml(plan);
  for (const iz of ['"jwk"', '"d":', 'kty', 'Yapay not']) assert.equal(metin.includes(iz), false, iz);
  const r = await B.T.localArchive.planiUygula(plan);
  assert.deepEqual({ ...r }, { eklenen: 2, ek: 1 });
  assert.deepEqual(await kapsamlar(B.T), ['kasa/belgeler|Yapay sözleşme', 'kasa/kimlikler|Yapay kart kaydı', 'notlar/notlar|Bu cihazdaki not', 'sistem/yedek-anahtari|SEYİR yedek anahtarı']);
  const b = (await B.T.localArchive.list(true)).find(x => x.scope === 'kasa/belgeler');
  assert.equal((await B.T.localArchive.attachment(b)).size, 2048);
  // Onaysız ek modül eklenmedi; cihazın anahtarı yerinde ve tek
  assert.deepEqual(Array.from((await B.T.localArchive.list(true)).filter(x => x.scope === 'sistem/yedek-anahtari'), x => x.values.kid), [kendi.kid]);
  // Parola değişmedi
  B.T.localArchive.lock(); await B.T.localArchive.unlock(PAROLA_B);
  assert.equal((await B.T.localArchive.list(true)).length, 4);
});

test('İP-3c: aynı plan ikinci kez uygulanmaz; yeni plan yalnız eksikleri gösterir, mükerrer oluşmaz', async () => {
  const { yedek } = await eskiYedek();
  const { B } = await yeniTelefon();
  const plan = await planla(B.T, yedek, ['kasa', 'notlar']);
  await B.T.localArchive.planiUygula(plan);
  const sonra = tablo(B.indexedDB);
  await assert.rejects(B.T.localArchive.planiUygula(plan), /zaten uygulandı/);
  const yine = await planla(B.T, yedek, ['kasa', 'notlar']);
  assert.deepEqual(dizi(yine.sayim), { eklenecek: 0, korunacak: 3, cakisan: 0, ek: 0 });
  assert.deepEqual(tablo(B.indexedDB), sonra);
  // Eşzamanlı iki onay: biri yazar, diğeri reddedilir
  const C = (await yeniTelefon()).B;
  const p = await planla(C.T, yedek, ['kasa']);
  const sonuc = await Promise.allSettled([C.T.localArchive.planiUygula(p), C.T.localArchive.planiUygula(p)]);
  assert.deepEqual(sonuc.map(x => x.status).sort(), ['fulfilled', 'rejected']);
  assert.equal((await C.T.localArchive.list(true)).filter(x => x.scope.startsWith('kasa/')).length, 2);
});

test('İP-3c: ek modül yalnız onayla eklenir; onaylanan anahtar eski SEYİR ve ek yedeklerini açar, F1 korunur', async () => {
  const drive = sahteDrive();
  const A = telefon({ drive });
  await A.T.localArchive.unlock(PAROLA_A, true);
  await A.T.yedekSifre.anahtarHazirla(A.T.localArchive);
  await kayit(A.T, 'notlar/notlar', 'Yapay not');
  await A.T.seyirStore.saveTrip({ id: 'g1', country: 'Örnekistan', city: 'Kurgu', scope: 'yurtdisi', start: '2025-01-02', end: '', purposes: ['gorev'], event: '', notes: '' }, false);
  A.ls.set('tamga:tema:v1', '"gece"');
  const c = A.T.yedek.yaziciBagla(async () => { throw Object.assign(Error('zaman aşımı'), { durum: 504 }); });
  await assert.rejects(c.ekle('fin', 'Harcamalar', { Kimlik: 'HR-yapay-0000000009', Tarih: 46375, 'Tutar (kart para birimi)': 10 }));
  await A.T.yedek.yedekle({ zorla: true });
  const { B } = await yeniTelefon();
  const plan = await planla(B.T, drive.yedekler('.tamgayerel')[0].blob, ['notlar']);
  await assert.rejects(B.T.localArchive.planiUygula(plan, { ekModuller: ['kasa'] }), /Planda olmayan/);
  await B.T.localArchive.planiUygula(plan, { ekModuller: ['sistem'] });
  assert.equal((await B.T.yedekSifre.seyirAc(drive.yedekler('.tamgaseyir')[0].blob)).trips.length, 1);
  const ek = await B.T.yedek.ekAc(drive.yedekler('.tamgaek')[0].blob);
  // F1: aynı istek cihazda farklı içerikle bekliyorsa ek yedekten hiçbir şey yazılmaz
  const bc = B.T.yedek.yaziciBagla(async () => { throw Object.assign(Error('zaman aşımı'), { durum: 504 }); });
  await assert.rejects(bc.ekle('fin', 'Harcamalar', { Kimlik: 'HR-yapay-0000000009', Tarih: 46375, 'Tutar (kart para birimi)': 99 }));
  await assert.rejects(B.T.yedek.ekGeriYukle(ek), e => e.kod === 'KIMLIK_ICERIK_FARKLI');
  assert.equal(B.ls.has('tamga:tema:v1'), false);
});

test('İP-3c: çakışma (farklı sürüm ya da aynı belge anahtarı) varsa yazmadan durur', async () => {
  const { yedek } = await eskiYedek();
  // Aynı kayıt cihazda farklı sürümde: eski yedek boş cihaza tam yüklenir, not düzenlenir
  const C = telefon();
  await C.T.localArchive.unlock(PAROLA_A, true);
  await C.T.yedekSifre.anahtarHazirla(C.T.localArchive);
  await C.T.localArchive.restoreBackup(yedek, PAROLA_A);
  const not = (await C.T.localArchive.list(true)).find(x => x.scope === 'notlar/notlar');
  await C.T.localArchive.save({ ...not, values: { ...not.values, title: 'Düzenlendi' } }, not, { encrypted: true });
  const p1 = await planla(C.T, yedek, ['notlar']);
  assert.deepEqual(dizi(p1.sayim), { eklenecek: 0, korunacak: 0, cakisan: 1, ek: 0 });
  assert.equal(p1.uygulanabilir, false);
  assert.match(p1.cakismalar[0].neden, /farklı sürümde/);
  await assert.rejects(C.T.localArchive.planiUygula(p1), /Çakışan/);
  // Aynı BÖRÜ belge anahtarı başka kimlikte
  const { B } = await yeniTelefon();
  await kayit(B.T, 'ajanda/boru-taslak', 'Cihazdaki taslak', { documentKey: 'belge-1' });
  const once = tablo(B.indexedDB);
  const p2 = await planla(B.T, yedek, ['ajanda', 'notlar']);
  assert.equal(p2.sayim.cakisan, 1); assert.equal(p2.sayim.eklenecek, 1);
  assert.match(p2.cakismalar[0].neden, /belge anahtarı/);
  await assert.rejects(B.T.localArchive.planiUygula(p2), /Çakışan/);
  assert.deepEqual(tablo(B.indexedDB), once, 'çakışmayan not da yazılmadı');
});

test('İP-3c: KÜNYE–SEYİR bağı eksikse ya da doğrulanamazsa yazmadan durur; SEYİR gelince uygulanır', async () => {
  const { yedek } = await eskiYedek();
  const { B } = await yeniTelefon();
  const p1 = await planla(B.T, yedek, ['kunye']);
  assert.deepEqual(dizi(p1.eksikBagimlilik.map(d => [d.tur, d.sayi])), [['seyir', 1]]);
  await assert.rejects(B.T.localArchive.planiUygula(p1), /Eksik bağımlılık/);
  const p2 = await planla(B.T, yedek, ['kunye'], { seyirVar: async () => { throw Error('okunamadı'); } });
  assert.match(p2.eksikBagimlilik[0].neden, /doğrulanamadı/);
  const p3 = await planla(B.T, yedek, ['kunye'], { seyirVar: undefined });
  assert.equal(p3.uygulanabilir, false, 'denetleyici yoksa bağ doğrulanmış sayılmaz');
  await B.T.seyirStore.saveTrip({ id: 'gezi-bagli', country: 'Örnekistan', city: 'Kurgu', scope: 'yurtdisi', start: '2024-05-02', end: '', purposes: ['gorev'], event: '', notes: '' }, false);
  const p4 = await planla(B.T, yedek, ['kunye']);
  assert.equal(p4.uygulanabilir, true);
  assert.equal((await B.T.localArchive.planiUygula(p4)).eklenen, 1);
});

test('İP-3c: plandan sonra hedef değişirse ya da arşiv kilitlenirse hiçbir şey yazılmaz', async () => {
  const { yedek } = await eskiYedek();
  const { B } = await yeniTelefon();
  const p = await planla(B.T, yedek, ['kasa']);
  await kayit(B.T, 'notlar/notlar', 'Araya giren');
  const once = tablo(B.indexedDB);
  await assert.rejects(B.T.localArchive.planiUygula(p), /plandan sonra değişti/);
  assert.deepEqual(tablo(B.indexedDB), once);
  const p2 = await planla(B.T, yedek, ['kasa']);
  B.T.localArchive.lock(); await B.T.localArchive.unlock(PAROLA_B);
  await assert.rejects(B.T.localArchive.planiUygula(p2), /kilitlendi ya da değişti/);
  assert.deepEqual(tablo(B.indexedDB), once);
});

test('İP-3c: yarım kalan uygulama hiçbir şey yazmaz ve aynı plan yeniden denenebilir', async () => {
  const { yedek } = await eskiYedek();
  const { B } = await yeniTelefon();
  const p = await planla(B.T, yedek, ['kasa']);
  const asil = B.context.crypto.subtle.encrypt.bind(B.context.crypto.subtle);
  let n = 0;
  B.context.crypto.subtle.encrypt = async (...a) => { if (++n === 2) throw Error('kesinti'); return asil(...a); };
  const once = tablo(B.indexedDB);
  try { await assert.rejects(B.T.localArchive.planiUygula(p), /kesinti/); } finally { B.context.crypto.subtle.encrypt = asil; }
  assert.deepEqual(tablo(B.indexedDB), once);
  assert.equal((await B.T.localArchive.planiUygula(p)).eklenen, 2);
});

test('İP-3c: bozuk yedek plan üretmez; 4 MB sınırına kadar büyük kayıt seçili geri yüklenir', async () => {
  const { yedek } = await eskiYedek();
  const { B } = await yeniTelefon();
  const veri = JSON.parse(await yedek.text());
  const bozuk = structuredClone(veri); bozuk.entries[1].record.data = bozuk.entries[0].record.data;
  await assert.rejects(planla(B.T, new Blob([JSON.stringify(bozuk)]), ['kasa']));
  const eksik = structuredClone(veri); eksik.entries.find(e => e.file).file = null;
  await assert.rejects(planla(B.T, new Blob([JSON.stringify(eksik)]), ['notlar']), /belge eki eksik/);
  await assert.rejects(B.T.localArchive.geriYuklemePlani(yedek, 'yanlış parola 0000', { moduller: ['kasa'] }), /parolası yanlış/);
  const A = telefon();
  await A.T.localArchive.unlock(PAROLA_A, true);
  await kayit(A.T, 'notlar/notlar', 'Büyük', { values: { note: 'x'.repeat(3 * 1024 * 1024) } });
  const p = await planla(B.T, await A.T.localArchive.exportBackup(), ['notlar']);
  assert.equal((await B.T.localArchive.planiUygula(p)).eklenen, 1);
});

test('İP-3c: kalıcı F1 örneği farklı parolalı cihaza modül modül alınır; F4 onaylı anahtarla açılır', async () => {
  const { B } = await yeniTelefon();
  const f1 = await ornek('f1-arsiv.tamgayerel');
  const p = await B.T.localArchive.geriYuklemePlani(f1, ORNEK_PAROLA, { moduller: ['notlar'], seyirVar: B.T.yedek.seyirVar });
  assert.deepEqual(dizi(p.sayim), { eklenecek: 3, korunacak: 0, cakisan: 0, ek: 0 });
  await assert.rejects(B.T.yedekSifre.seyirAc(await ornek('f4-seyir-sifreli.tamgaseyir')), /bulunamadı|kilidini/);
  await B.T.localArchive.planiUygula(p, { ekModuller: ['sistem'] });
  const k = await B.T.localArchive.geriYuklemePlani(f1, ORNEK_PAROLA, { moduller: ['kasa'] });
  assert.deepEqual(dizi(k.sayim), { eklenecek: 1, korunacak: 0, cakisan: 0, ek: 1 });
  assert.equal(k.ekModuller.length, 0, 'anahtar zaten var');
  await B.T.localArchive.planiUygula(k);
  assert.equal((await B.T.yedekSifre.seyirAc(await ornek('f4-seyir-sifreli.tamgaseyir'))).trips.length, 2);
  assert.equal((await B.T.localArchive.list(true)).length, 1 + 1 + 3 + 1 + 1, 'cihaz notu, cihaz anahtarı, 3 not, eski anahtar, belge');
});

test('C1: onayda kaybolan veya okunamayan SEYİR bağı bütün eklemeleri durdurur', async()=>{
  const {yedek}=await eskiYedek();
  const {B}=await yeniTelefon();
  const once=tablo(B.indexedDB);
  for(const hata of [false,true]){
    let ok=true;
    const p=await planla(B.T,yedek,['kunye','notlar'],{seyirVar:async()=>{
      if(ok) return new Set(['gezi-bagli']);
      if(hata) throw Error('okuma');
      return new Set();
    }});
    assert.equal(p.uygulanabilir,true);
    ok=false;
    await assert.rejects(B.T.localArchive.planiUygula(p),/SEYİR/);
    assert.deepEqual(tablo(B.indexedDB),once);
  }
});

test('C2: çakışma önizlemesinde yedek başlığı gösterilmez', async()=>{
  const {yedek}=await eskiYedek();
  const {B}=await yeniTelefon();
  await kayit(B.T,'ajanda/boru-taslak','Yerel',{documentKey:'belge-1'});
  const p=await planla(B.T,yedek,['ajanda']);
  assert.equal(p.sayim.cakisan,1);
  assert.doesNotMatch(JSON.stringify(p),/Yapay randevu taslağı/);
});
