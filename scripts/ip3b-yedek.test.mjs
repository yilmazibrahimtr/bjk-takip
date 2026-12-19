// İP-3b · Yedek kapsamı, veri bütünlüğü ve kurtarma zinciri. Yalnız yapay veri; her senaryo ayrı bellek içi telefon ve Drive.
import assert from 'node:assert/strict';
import { readFile, readdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import test from 'node:test';
import { telefon, sahteDrive } from './yedek-ortam.mjs';
import { ORNEK_PAROLA } from './ornekler/eski-yedek-uret.mjs';

const require = createRequire(import.meta.url);
const { budamaPlani, TERCIHLER, DISARIDA } = require('../docs/yerel-yedek.js');
const PAROLA_A = 'yapay telefon A parolası 2026';
const PAROLA_B = 'yapay telefon B parolası 2026';
const LS_ANAHTAR = 'tamga:yedek:anahtar:v1';
const dizi = x => JSON.parse(JSON.stringify(x));

async function kurulu({ drive = sahteDrive(), anahtar = true } = {}) {
  const A = telefon({ drive });
  await A.T.localArchive.unlock(PAROLA_A, true);
  if (anahtar) await A.T.yedekSifre.anahtarHazirla(A.T.localArchive);
  return { A, drive };
}
const notEkle = (T, title, ek = {}) => T.localArchive.save({ scope: 'notlar/notlar', values: { title, ...ek } }, null, { encrypted: true });
const json = async blob => JSON.parse(await blob.text());

// Giden kutusuna (IndexedDB 'tamga-islem') belirsiz kalmış bir istek bırakır: sunucuya ulaşıp ulaşmadığı bilinmiyor.
async function bekleyenIstek(T, kimlik, tutar) {
  const c = T.merkeziYazici.istemci({ gonder: async () => { throw Object.assign(Error('zaman aşımı'), { durum: 504 }); }, gunluk: T.sheetsYazim.idbGunlugu(), deneme: 1, bekle: async () => { } });
  await assert.rejects(c.ekle('fin', 'Harcamalar', { Kimlik: kimlik, Tarih: 46375, 'Açıklama / işyeri': 'Yapay market', 'Tutar (kart para birimi)': tutar }), e => e.kod === 'BELIRSIZ');
  return c;
}
const gidenler = async T => dizi((await T.merkeziYazici.istemci({ gonder: async () => { throw Error('gönderilmez'); }, gunluk: T.sheetsYazim.idbGunlugu() }).yedekVerisi()).istekler);

// ───────────────────────── ERG-03 · kayıt boyutu ve sayım tutarlılığı ─────────────────────────

test('ERG-03: 128 KB’tan büyük kayıt yedekten geri yüklenir; 4 MB üstü kaydedilmez', async () => {
  const { A } = await kurulu({ anahtar: false });
  await notEkle(A.T, 'Büyük ekstre', { note: 'x'.repeat(300 * 1024) });
  await assert.rejects(notEkle(A.T, 'Çok büyük', { note: 'x'.repeat(4 * 1024 * 1024 + 1) }), /Kayıt çok büyük/);
  const yedek = await A.T.localArchive.exportBackup();
  assert.deepEqual({ ...A.T.localArchive.disaAktarimOzeti(yedek) }, { kayit: 1, ek: 0, acik: 0, sinirAsan: 0 });
  const B = telefon();
  assert.equal(await B.T.localArchive.restoreBackup(yedek, PAROLA_A), 1);
  assert.equal((await B.T.localArchive.list(true))[0].values.note.length, 300 * 1024);
});

test('ERG-03: Drive’daki kayıt sayısı yüklenen dosyanın içeriğiyle aynı (araya yazım girse bile)', async () => {
  const { A, drive } = await kurulu();
  for (let i = 0; i < 3; i++) await notEkle(A.T, 'Kayıt ' + i);
  const asil = A.T.localArchive.exportBackup;
  A.T.localArchive.exportBackup = async () => { const b = await asil(); await notEkle(A.T, 'Araya giren'); return b; };
  await A.T.yedek.yedekle({ zorla: true });
  const [f] = drive.yedekler('.tamgayerel');
  assert.equal(+f.appProperties.kayit, (await json(f.blob)).entries.length);
  assert.equal(+f.appProperties.kayit, 4, '3 not + anahtar; araya giren dosyada yok');
  assert.equal(A.T.yedek.durum().yerelKayit, 4);
});

test('ERG-03: geri yükleme sayımı: eklenen + korunan = yedekteki; ikinci yüklemede hepsi korunur', async () => {
  const { A } = await kurulu();
  for (let i = 0; i < 3; i++) await notEkle(A.T, 'Kayıt ' + i);
  const yedek = await A.T.localArchive.exportBackup();
  const B = telefon();
  await B.T.localArchive.restoreBackup(yedek, PAROLA_A);
  assert.deepEqual({ ...B.T.localArchive.sonGeriYukleme() }, { eklenen: 4, korunan: 0, yedekteki: 4, yenidenSifrelendi: false });
  await B.T.localArchive.restoreBackup(yedek, PAROLA_A);
  assert.deepEqual({ ...B.T.localArchive.sonGeriYukleme() }, { eklenen: 0, korunan: 4, yedekteki: 4, yenidenSifrelendi: false });
});

// ───────────────────────── ERG-04 · yedek dışındaki tercihler ─────────────────────────

const OLAYLAR = new Set(['tamga:archive-unlocked', 'tamga:archive-locked', 'tamga:google-ready', 'tamga:onay-sayisi']);
test('ERG-04: depodaki her kalıcı tercih anahtarı ya yedekte ya bilerek dışarıda (yeni anahtar sınıflandırılmadan geçemez)', async () => {
  const kaynak = new URL('../docs/', import.meta.url);
  const anahtarlar = new Set();
  for (const ad of (await readdir(kaynak)).filter(a => a.endsWith('.js'))) {
    const metin = await readFile(new URL(ad, kaynak), 'utf8');
    for (const [, k] of metin.matchAll(/['"`]((?:tamga|bjk):[\w:.-]*)['"`]/g)) if (!OLAYLAR.has(k)) anahtarlar.add(k);
  }
  assert.ok(anahtarlar.size >= 25, 'envanter taraması çalıştı');
  const sinifli = k => [...Object.keys(TERCIHLER), ...Object.keys(DISARIDA)].some(s => s === k || (s.endsWith(':') && k.startsWith(s)) || (k.endsWith(':') && s.startsWith(k)));
  assert.deepEqual([...anahtarlar].filter(k => !sinifli(k)).sort(), []);
  assert.deepEqual(Object.keys(TERCIHLER).filter(k => k in DISARIDA), []);
  // Yedek durumu, anahtar kopyası ve önbellekler hiçbir zaman yedeğe girmez
  for (const k of ['tamga:yedek:v1', LS_ANAHTAR, 'tamga:hc:son', 'tamga:logo:onbellek:v1']) assert.equal(k in TERCIHLER, false, k);
});

test('ERG-04: tercihler, açık kayıtlar ve giden kutusu şifreli ek yedekle yeni telefona taşınır', async () => {
  const { A, drive } = await kurulu();
  await notEkle(A.T, 'Şifreli not');
  A.ls.set('tamga:tema:v1', '"gece"');
  A.ls.set('tamga:yerler:v1', JSON.stringify([{ ad: 'Yapay durak', adres: 'Örnek cadde 1' }]));
  A.ls.set('tamga:hc:son', '{"adim":1}');
  const acik = await A.T.localArchive.save({ scope: 'gundem/arsiv', values: { title: 'Yapay haber', url: 'https://example.invalid/h' } }, null, { encrypted: false });
  await bekleyenIstek(A.T, 'HR-yapay-0000000001', 4500);
  const r = await A.T.yedek.yedekle({ zorla: true });
  assert.equal(r.ekIstek, 1); assert.equal(r.ekAcik, 1);
  const [ek] = drive.yedekler('.tamgaek');
  assert.equal(ek.appProperties.sifreli, '1');
  assert.equal(ek.appProperties.cift, drive.yedekler('.tamgayerel')[0].appProperties.cift);
  const ham = Buffer.from(await ek.blob.arrayBuffer());
  for (const iz of ['Yapay durak', 'Yapay haber', 'HR-yapay', 'gece']) assert.equal(ham.includes(Buffer.from(iz)), false, iz);

  const B = telefon();
  await assert.rejects(B.T.yedek.ekAc(ek.blob), /kilidini açın/);
  await B.T.localArchive.restoreBackup(drive.yedekler('.tamgayerel')[0].blob, PAROLA_A);
  B.ls.set('tamga:tema:v1', '"gunduz"');                                   // cihazdaki tercih korunur
  const sonuc = await B.T.yedek.ekGeriYukle(await B.T.yedek.ekAc(ek.blob));
  assert.deepEqual({ ...sonuc }, { istek: 1, acik: 1, tercih: 1, korunanTercih: 1 });
  assert.equal(B.ls.get('tamga:tema:v1'), '"gunduz"');
  assert.equal(B.ls.get('tamga:yerler:v1'), A.ls.get('tamga:yerler:v1'));
  assert.equal(B.ls.has('tamga:hc:son'), false, 'önbellek taşınmaz');
  assert.deepEqual(dizi((await B.T.localArchive.list(false)).map(x => x.id)), [acik.id]);
  assert.deepEqual((await gidenler(B.T)).map(x => x.anahtar), ['ekle|fin|Harcamalar|HR-yapay-0000000001']);
  // Aynı ek yedeği yeniden yüklemek bir şey eklemez
  assert.deepEqual({ ...(await B.T.yedek.ekGeriYukle(await B.T.yedek.ekAc(ek.blob))) }, { istek: 0, acik: 0, tercih: 0, korunanTercih: 1 });
});

test('F1: yedekten dönen istek cihazdaki bekleyen istekle çakışırsa ek yedekten hiçbir şey yazılmaz', async () => {
  const { A, drive } = await kurulu();
  A.ls.set('tamga:tema:v1', '"gece"');
  await A.T.localArchive.save({ scope: 'gundem/arsiv', values: { title: 'Yapay haber' } }, null, { encrypted: false });
  await bekleyenIstek(A.T, 'HR-yapay-0000000002', 100);
  await A.T.yedek.yedekle({ zorla: true });
  const B = telefon();
  await B.T.localArchive.restoreBackup(drive.yedekler('.tamgayerel')[0].blob, PAROLA_A);
  await bekleyenIstek(B.T, 'HR-yapay-0000000002', 200);                  // aynı işlem, farklı tutar
  const once = { giden: await gidenler(B.T), acik: (await B.T.localArchive.list(false)).length };
  await assert.rejects(B.T.yedek.ekGeriYukle(await B.T.yedek.ekAc(drive.yedekler('.tamgaek')[0].blob)), e => e.kod === 'KIMLIK_ICERIK_FARKLI');
  assert.deepEqual(await gidenler(B.T), once.giden);
  assert.equal((await B.T.localArchive.list(false)).length, once.acik);
  assert.equal(B.ls.has('tamga:tema:v1'), false, 'tercih de yazılmadı');
});

test('ERG-04: bağlanan giden kutusu kaynağı önceliklidir; bekleyen işlem yokken ek yedek yine tercihleri taşır', async () => {
  const { A, drive } = await kurulu();
  let istendi = 0;
  A.T.yedek.kaynakEkle('gidenKutusu', { al: async () => { istendi++; return { tur: 'tamga-giden-kutusu', surum: 1, istekler: [] }; }, yukle: async () => 0 });
  assert.throws(() => A.T.yedek.kaynakEkle('baska', { al() { }, yukle() { } }), /tanınmadı/);
  A.ls.set('tamga:adim:hedef', '9000');
  await A.T.yedek.yedekle({ zorla: true });
  assert.equal(istendi, 1);
  assert.equal(drive.yedekler('.tamgaek')[0].appProperties.tercih, '1');
});

test('ERG-04: geçersiz ek yedek (bilinmeyen anahtar, sürüm 2, bozuk giden kutusu) hiçbir şey yazmaz', async () => {
  const { A } = await kurulu();
  const ek = await A.T.yedek.ekTopla();
  const dene = async (bozuk, desen) => {
    const ls = new Map(A.ls);
    await assert.rejects(A.T.yedek.ekGeriYukle(bozuk), desen);
    assert.deepEqual(new Map(A.ls), ls);
  };
  await dene({ ...ek, tercihler: { 'tamga:yedek:v1': '{}' } }, /tanınmayan/);
  await dene({ ...ek, tercihler: { 'tamga:tema:v1': 5 } }, /tanınmayan/);
  await dene({ ...ek, surum: 2 }, /sürümü desteklenmiyor/);
  await dene({ ...ek, format: 'baska' }, /tanınmadı/);
  await dene({ ...ek, gidenKutusu: { istekler: 'x' } }, /giden kutusu geçersiz/);
  await dene({ ...ek, tercihler: { 'tamga:tema:v1': '"x"' }, acikKayitlar: [{ id: 'kisa', revision: 1, encrypted: false, scope: 's', values: { title: 't' } }] }, /geçersiz açık kayıt/);
  await dene({ ...ek, tercihler: { 'tamga:tema:v1': '"x"' }, gidenKutusu: { tur: 'tamga-giden-kutusu', surum: 9, istekler: [{}] } }, e => e.kod === 'YEDEK_GECERSIZ');
});

test('ERG-04: anahtar yoksa ek yedek alınmaz ve eski ek yedekler budanmaz', async () => {
  const { A, drive } = await kurulu();
  A.ls.set('tamga:tema:v1', '"gece"');
  await A.T.yedek.yedekle({ zorla: true });
  const [ilk] = drive.yedekler('.tamgaek');
  for (let i = 1; i <= 12; i++) drive.dosyalar.set('ek' + i, { ...ilk, id: 'ek' + i, appProperties: { ...ilk.appProperties, cift: 'eski' + i }, createdTime: new Date(Date.UTC(2025, 0, i)).toISOString() });
  const once = drive.yedekler('.tamgaek').map(f => f.id).sort();
  A.ls.delete(LS_ANAHTAR); A.T.localArchive.lock();
  const r = await A.T.yedek.yedekle({ zorla: true });
  assert.match(r.uyari, /Ek yedek .* alınmadı/);
  assert.deepEqual(drive.yedekler('.tamgaek').map(f => f.id).sort(), once);
});

// ───────────────────────── Kurtarma zinciri ve budama ─────────────────────────

const gunluk = (tur, gun, ek = {}) => ({ id: `${tur}-${gun}`, tur, createdTime: new Date(Date.UTC(2026, 0, 1) + gun * 864e5 + (tur === 'yerel' ? 0 : 60e3)).toISOString(), appProperties: { sifreli: '1', ...ek } });
test('Zincir: tutulan şifreli SEYİR/ek yedeğinin aynı çalıştırmadaki arşiv yedeği budanmaz', () => {
  const dosyalar = [];
  for (let g = 0; g < 40; g++) dosyalar.push(gunluk('yerel', g, { cift: 'c' + g, kayit: '10' }));
  dosyalar.push(gunluk('seyir', 12, { cift: 'c12', ziyaret: '5' }));           // SEYİR yalnız 12. gün
  dosyalar.push(gunluk('ek', 15, { cift: 'c15' }));
  const { sil, durdu } = budamaPlani(dosyalar);
  assert.equal(durdu, '');
  const kalan = new Set(dosyalar.filter(f => !sil.includes(f)).map(f => f.id));
  for (const id of ['yerel-12', 'yerel-15', 'seyir-12', 'ek-15']) assert.ok(kalan.has(id), id);
  // Zincir kuralı olmadan 12. ve 15. günün arşivi budanırdı (ne son 7 ne ay çapası)
  assert.equal([...kalan].filter(id => id.startsWith('yerel')).length, 7 + 2 + 2);
});

test('Zincir: cift bilgisi olmayan eski dosyalarda aynı gün, öncesindeki arşiv tutulur; şifresiz SEYİR zincir istemez', () => {
  const dosyalar = [];
  for (let g = 0; g < 30; g++) dosyalar.push({ id: 'y' + g, tur: 'yerel', createdTime: new Date(Date.UTC(2026, 2, 1) + g * 864e5).toISOString() });
  dosyalar.push({ id: 's-eski', tur: 'seyir', createdTime: new Date(Date.UTC(2026, 2, 1) + 10 * 864e5 + 5e3).toISOString(), appProperties: { sifreli: '1' } });
  dosyalar.push({ id: 's-duz', tur: 'seyir', createdTime: new Date(Date.UTC(2026, 2, 1) + 11 * 864e5 + 5e3).toISOString(), appProperties: { sifreli: '0' } });
  const kalan = new Set(dosyalar.filter(f => !budamaPlani(dosyalar).sil.includes(f)).map(f => f.id));
  assert.ok(kalan.has('y10'));
  assert.equal(kalan.has('y11'), false);
});

test('Zincir uçtan uca: SEYİR seyrek alınsa da en yeni SEYİR yedeği o günün arşiviyle açılabilir kalır', async () => {
  const { A, drive } = await kurulu();
  await A.T.seyirStore.saveTrip({ id: 'g1', country: 'Örnekistan', city: 'Kurgu', scope: 'yurtdisi', start: '2025-01-02', end: '', purposes: ['gorev'], event: '', notes: '' }, false);
  await A.T.yedek.yedekle({ zorla: true });
  // Sonraki 12 gün SEYİR değişmedi ama arşiv yedeği alındı; SEYİR dosyası yerinde, zinciri bozacak budama olmamalı
  const [seyir] = drive.yedekler('.tamgaseyir');
  const ilkYerel = drive.yedekler('.tamgayerel')[0];
  // Aynı ay içinde daha eski bir arşiv yedeği: ay çapası onu tutar, çifti tutmaz
  drive.dosyalar.set('y-once', { ...ilkYerel, id: 'y-once', appProperties: { sifreli: '1', cift: 'once', kayit: '1' }, createdTime: new Date(Date.parse(ilkYerel.createdTime) - 500).toISOString() });
  for (let i = 1; i <= 12; i++) drive.dosyalar.set('y-sonra' + i, { ...drive.yedekler('.tamgayerel')[0], id: 'y-sonra' + i, appProperties: { sifreli: '1', cift: 's' + i, kayit: '1' }, createdTime: new Date(Date.parse(seyir.createdTime) + i * 864e5).toISOString() });
  await A.T.seyirStore.removeTrip('g1');                                     // listede gezi yok: SEYİR atlanmaz, budama çalışır
  await A.T.yedek.yedekle({ zorla: true });
  const es = drive.yedekler('.tamgayerel').find(f => f.appProperties.cift === seyir.appProperties.cift);
  assert.ok(es, 'SEYİR yedeğinin çifti budanmadı');
  const B = telefon();
  await B.T.localArchive.restoreBackup(es.blob, PAROLA_A);
  assert.equal((await B.T.yedekSifre.seyirAc(seyir.blob)).trips.length, 1);
});

// ───────────────────────── Bozuk, eksik, yarım ve eski sürüm yedekler ─────────────────────────

test('Bozuk ve eksik: kesik ek yedek, oynanmış ek yedek ve SEYİR’i ek yedek diye açma reddedilir', async () => {
  const { A, drive } = await kurulu();
  A.ls.set('tamga:tema:v1', '"gece"');
  await A.T.seyirStore.saveTrip({ id: 'g1', country: 'Örnekistan', city: 'Kurgu', scope: 'yurtdisi', start: '2025-01-02', end: '', purposes: ['gorev'], event: '', notes: '' }, false);
  await A.T.yedek.yedekle({ zorla: true });
  const ham = new Uint8Array(await drive.yedekler('.tamgaek')[0].blob.arrayBuffer());
  await assert.rejects(A.T.yedek.ekAc(new Blob([ham.slice(0, ham.length - 3)])), /eksik ya da fazla/);
  const oyna = ham.slice(); oyna[oyna.length - 20] ^= 1;
  await assert.rejects(A.T.yedek.ekAc(new Blob([oyna])), /parça/);
  await assert.rejects(A.T.yedek.ekAc(drive.yedekler('.tamgaseyir')[0].blob), /ek yedek değil/);
  await assert.rejects(A.T.yedek.ekAc(new Blob(['{"format":"tamga-ek"}'])), /şifreli TAMGA ek yedeği değil/);
});

test('Bozuk ve eksik: eki eksik, sürümü ileri ya da biçimi yabancı arşiv yedeği hiçbir şey yazmaz', async () => {
  const yedek = await json(new Blob([await readFile(new URL('./ornekler/eski-yedek/f1-arsiv.tamgayerel', import.meta.url))]));
  const B = telefon();
  const dene = async (veri, desen) => {
    await assert.rejects(B.T.localArchive.restoreBackup(new Blob([JSON.stringify(veri)]), ORNEK_PAROLA), desen);
    assert.equal(await B.T.localArchive.hasProfile(), false);
  };
  const eksik = structuredClone(yedek); eksik.entries.find(e => e.file).file = null;
  await dene(eksik, /belge eki eksik/);
  await dene({ ...yedek, version: 2 }, /yerel arşiv yedeği değil/);
  await dene({ ...yedek, format: 'tamga-seyir-backup-v1' }, /yerel arşiv yedeği değil/);
  const yinelenen = structuredClone(yedek); yinelenen.entries.push(yinelenen.entries[0]);
  await dene(yinelenen, /geçersiz/);
  assert.equal(await B.T.localArchive.restoreBackup(new Blob([JSON.stringify(yedek)]), ORNEK_PAROLA), 5);
});

test('Yarım kalan yükleme: Drive’daki boyut tutmazsa yedek başarılı sayılmaz, budama yapılmaz', async () => {
  const { A, drive } = await kurulu();
  await A.T.yedek.yedekle({ zorla: true });
  const ilkSon = A.T.yedek.durum().son;
  for (let i = 1; i <= 12; i++) drive.dosyalar.set('eski' + i, { ...drive.yedekler('.tamgayerel')[0], id: 'eski' + i, createdTime: new Date(Date.UTC(2025, 0, i)).toISOString() });
  const once = drive.yedekler('.tamgayerel').length;
  const asil = drive.fetch;
  A.context.fetch = async (url, opt) => { const r = await asil(url, opt); if (/upload\.sahte/.test(url)) { const f = drive.dosyalar.get(new URL(url).pathname.slice(1)); f.size = String(+f.size - 1); } return r; };
  await assert.rejects(A.T.yedek.yedekle({ zorla: true }), /eksik görünüyor/);
  assert.equal(A.T.yedek.durum().son, ilkSon, 'son başarılı yedek zamanı değişmedi');
  assert.match(A.T.yedek.durum().hata, /eksik görünüyor/);
  assert.equal(drive.yedekler('.tamgayerel').length, once + 1, 'eskiler çöpe taşınmadı (yarım dosya da silinmez, insan incelemesine kalır)');
});

test('Eski sürüm: İP-3b öncesi arşiv modülü (özet ve açık kayıt API’si yok) ile yedek yine alınır', async () => {
  const { A, drive } = await kurulu();
  await notEkle(A.T, 'Kayıt');
  delete A.T.localArchive.disaAktarimOzeti; delete A.T.localArchive.acikKayitlar;
  A.ls.set('tamga:tema:v1', '"gece"');
  const r = await A.T.yedek.yedekle({ zorla: true });
  assert.equal(r.hata, '');
  assert.equal(drive.yedekler('.tamgayerel')[0].appProperties.kayit, '2');
  assert.equal(drive.yedekler('.tamgaek')[0].appProperties.acik, '0');
});

test('B2 · Ek kaynak okunamazsa eski ek yedeğinin arşiv çifti korunur', async () => {
  const { A, drive } = await kurulu();
  A.ls.set('tamga:adim:hedef', '9000');
  await A.T.yedek.yedekle({ zorla: true });
  const [ilk] = drive.yedekler('.tamgayerel');
  const [ek] = drive.yedekler('.tamgaek');
  assert.equal(ilk.appProperties.cift, ek.appProperties.cift);
  ilk.createdTime = '2025-03-02T00:00:00Z';
  for (let i = 1; i <= 12; i++) {
    const id = 'demo' + i;
    drive.dosyalar.set(id, { ...ilk, id, createdTime: new Date(Date.UTC(2025, 2, i * 2 - 1)).toISOString(),
      appProperties: { ...ilk.appProperties, cift: id } });
  }
  A.T.yedek.kaynakEkle('gidenKutusu', { al: async () => { throw Error('okuma'); }, yukle() {} });
  const r = await A.T.yedek.yedekle({ zorla: true });
  assert.match(r.uyari, /Ek yedek alınamadı/);
  assert.ok(drive.yedekler('.tamgaek').some(f => f.id === ek.id));
  assert.ok(drive.yedekler('.tamgayerel').some(f => f.id === ilk.id), 'Ek yedeğin eş arşivi çöpe taşındı');
});

test('B3 · Bağlı istemcide uçuşta kalan istek F1 ile korunur', async () => {
  const { A } = await kurulu();
  let basla, bitir;
  const basladi = new Promise(r => { basla = r; });
  const yanit = new Promise(r => { bitir = r; });
  const gonder = async g => { basla(g); return yanit; };
  const y = A.T.yedek, c = y.yaziciBagla(gonder);
  assert.equal(y.yaziciBagla(gonder), c);
  assert.throws(() => y.yaziciBagla(async () => {}));
  const p = c.ekle('fin', 'Harcamalar', { Kimlik: 'HR-yapay-0000000001', Tarih: 46375, 'Tutar (kart para birimi)': 100 });
  const g = await basladi;
  try {
    const ek = dizi(await y.ekTopla());
    assert.equal(ek.gidenKutusu.istekler.length, 1);
    ek.gidenKutusu.istekler[0].govde.kayitlar[0]['Tutar (kart para birimi)'] = 200;
    await A.T.sheetsYazim.idbGunlugu().sil(g.istekNo);
    await assert.rejects(y.ekGeriYukle(ek), e => e.kod === 'KIMLIK_ICERIK_FARKLI');
  } finally {
    bitir({ sozlesme: 1, istekNo: g.istekNo, ok: true, sonuc: { durum: 'eklendi' } });
    await p;
  }
});
