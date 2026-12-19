// İP-3a · ERG-01, ERG-63, ERG-64, ERG-65 kabul testleri. Yalnız yapay veri; her senaryo ayrı bellek içi telefon ve Drive.
import assert from 'node:assert/strict';
import { webcrypto } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { telefon, sahteDrive, ozet } from './yedek-ortam.mjs';
import { ORNEK_PAROLA, KASA_PAROLA } from './ornekler/eski-yedek-uret.mjs';

const ORNEK = new URL('./ornekler/eski-yedek/', import.meta.url);
const manifest = JSON.parse(await readFile(new URL('ozet.json', ORNEK), 'utf8'));
const ornek = async ad => new Blob([await readFile(new URL(ad, ORNEK))]);
const LS_ANAHTAR = 'tamga:yedek:anahtar:v1';
const PAROLA_A = 'yapay telefon A parolası 2026';
const PAROLA_B = 'yapay telefon B parolası 2026';

const gezi = (id, sehir) => ({ id, country: 'Örnekistan', city: sehir, scope: 'yurtdisi', start: '2025-03-01', end: '', purposes: ['gorev'], event: '', notes: 'Yapay not ' + sehir });
async function seyirKur(T, n = 2) {
  for (let i = 1; i <= n; i++) {
    await T.seyirStore.saveTrip(gezi('gezi-' + i, 'Kurgu' + i), false);
    await T.seyirStore.addPhotos('gezi-' + i, [{ id: 'foto-' + i, tripId: 'gezi-' + i, name: i + '.jpg', added: i, blob: new Blob([new Uint8Array(300 + i).fill(i)], { type: 'image/jpeg' }) }]);
  }
}
async function notEkle(T, n, on = 'Yapay kayıt') {
  for (let i = 0; i < n; i++) await T.localArchive.save({ scope: 'notlar/notlar', values: { title: `${on} ${i}`, note: 'içerik' } }, null, { encrypted: true });
}
const basliklar = async T => Array.from((await T.localArchive.list(true)).filter(r => r.scope === 'notlar/notlar'), r => r.values.title).sort();
const anahtarlar = async T => Array.from((await T.localArchive.list(true)).filter(r => r.scope === 'sistem/yedek-anahtari'), r => r.values.kid).sort();
const tablo = I => [...(I.dbs.get('tamga-content-v1')?.stores.get('records')?.values.keys() || [])].sort();

// ───────────────────────── ERG-65 · altı eski biçimin kalıcı örnekleri ─────────────────────────

test('ERG-65: örnek dosyaları değişmemiş (SHA-256 ve boyut sabit)', async () => {
  assert.deepEqual(Object.keys(manifest.dosyalar).sort(), ['f1-arsiv.tamgayerel', 'f2-seyir-sifresiz.tamgaseyir', 'f3-seyir-tek-gezi.json', 'f4-seyir-sifreli.tamgaseyir', 'f5-kasa-vault.json', 'f6-seyir-localstorage.json']);
  for (const [ad, bilgi] of Object.entries(manifest.dosyalar)) {
    const b = await ornek(ad);
    assert.equal(b.size, bilgi.boyut, ad);
    assert.equal(await ozet(b), bilgi.sha256, ad);
  }
});

test('ERG-65: örneklerde gerçek kişisel veri kalıbı yok (kart, IBAN, e-posta alanı, uzun rakam dizisi)', async () => {
  for (const ad of Object.keys(manifest.dosyalar)) {
    const ham = Buffer.from(await (await ornek(ad)).arrayBuffer()).toString('latin1');
    assert.doesNotMatch(ham, /TR\d{24}/, ad);
    assert.doesNotMatch(ham, /(?<![A-Za-z0-9+/])\d{13,19}(?![A-Za-z0-9+/])/, ad);
    assert.doesNotMatch(ham, /[\w.+-]+@[\w-]+\.[a-z]{2,}/i, ad);
  }
});

test('ERG-65 F1: eski arşiv yedeği boş telefona geri yüklenir (kayıt, ek ve anahtar)', async () => {
  const B = telefon();
  await assert.rejects(B.T.localArchive.restoreBackup(await ornek('f1-arsiv.tamgayerel'), 'yanlış parola 0000'), /parolası yanlış/);
  assert.equal(await B.T.localArchive.hasProfile(), false);
  assert.equal(await B.T.localArchive.restoreBackup(await ornek('f1-arsiv.tamgayerel'), ORNEK_PAROLA), manifest.dosyalar['f1-arsiv.tamgayerel'].kayit);
  assert.deepEqual(await basliklar(B.T), ['Örnek not 1', 'Örnek not 2', 'Örnek not 3']);
  assert.deepEqual(await anahtarlar(B.T), [manifest.dosyalar['f4-seyir-sifreli.tamgaseyir'].kid]);
  const belge = (await B.T.localArchive.list(true)).find(r => r.scope === 'kasa/belgeler');
  assert.equal((await B.T.localArchive.attachment(belge)).size, 2048);
  assert.deepEqual({ ...(await B.T.localArchive.stats()) }, { kayit: 5, acik: 0, ek: 1 });
});

test('ERG-65 F2 ve F3: şifresiz TAMGASY2 ve tek gezilik eski JSON okunur', async () => {
  const B = telefon();
  const f2 = await B.T.seyirArchive.unpack(await ornek('f2-seyir-sifresiz.tamgaseyir'));
  assert.deepEqual([...f2.trips.map(t => t.id)], ['ornek-gezi-1', 'ornek-gezi-2']);
  assert.deepEqual([...f2.photos.map(p => [p.id, p.blob.size])].flat(), ['ornek-foto-1', 1500, 'ornek-foto-2', 700]);
  assert.deepEqual([...f2.trips[0].companions], ['Kişi A']);
  // seyirAc şifresiz eski yedekleri de açar (eski okuyucu korunur)
  assert.equal((await B.T.yedekSifre.seyirAc(await ornek('f2-seyir-sifresiz.tamgaseyir'))).photos.length, 2);
  const f3 = await B.T.seyirArchive.unpack(await ornek('f3-seyir-tek-gezi.json'));
  assert.deepEqual([...f3.trips.map(t => t.id)], ['ornek-gezi-1']);
  assert.equal(f3.photos.length, 1);
  assert.equal(await ozet(f3.photos[0].blob), await ozet(f2.photos[0].blob), 'F3 fotoğrafı F2 ile aynı baytlar');
  // SEYİR'e birleştirme: eksikler eklenir, var olan korunur
  assert.deepEqual({ ...(await B.T.seyirStore.merge(f3)) }, { trips: 1, photos: 1, kept: 0, skippedPhotos: 0, peopleAdded: 0 });
  const r = await B.T.seyirStore.merge(f2);
  assert.equal(r.trips, 1); assert.equal(r.kept, 1); assert.equal(r.photos, 1); assert.equal(r.skippedPhotos, 1);
});

test('ERG-65 F4: şifreli SEYİR kilitliyken açılmaz; F1 geri yüklenince birebir açılır', async () => {
  const B = telefon();
  const f4 = await ornek('f4-seyir-sifreli.tamgaseyir');
  assert.equal(await B.T.yedekSifre.sifreliMi(f4), true);
  const { baslik } = await B.T.yedekSifre.baslikOku(f4);
  assert.equal(baslik.v, 1); assert.equal(baslik.tur, 'seyir'); assert.equal(baslik.icerik, 'TAMGASY2');
  await assert.rejects(B.T.yedekSifre.seyirAc(f4), /kilidini açın/);
  await assert.rejects(B.T.seyirArchive.unpack(f4), /şifreli/);
  await B.T.localArchive.restoreBackup(await ornek('f1-arsiv.tamgayerel'), ORNEK_PAROLA);
  const veri = await B.T.yedekSifre.seyirAc(f4);
  const duz = await B.T.seyirArchive.unpack(await ornek('f2-seyir-sifresiz.tamgaseyir'));
  assert.deepEqual(JSON.parse(JSON.stringify(veri.trips)), JSON.parse(JSON.stringify(duz.trips)));
  for (let i = 0; i < duz.photos.length; i++) assert.equal(await ozet(veri.photos[i].blob), await ozet(duz.photos[i].blob));
});

// VaultActivity.kt ile aynı adımlar: derive(pw, salt, optInt("iter", 210000)) → AES/GCM/NoPadding, 128 bit etiket
async function kasaCoz(metin, parola) {
  const m = JSON.parse(metin);
  if (!m.salt || !m.ct) throw Error('Bu bir kasa yedeği değil');
  const iter = Number.isInteger(m.iter) ? m.iter : 210000;
  const malzeme = await webcrypto.subtle.importKey('raw', new TextEncoder().encode(parola), 'PBKDF2', false, ['deriveKey']);
  const k = await webcrypto.subtle.deriveKey({ name: 'PBKDF2', salt: Buffer.from(m.salt, 'base64'), iterations: iter, hash: 'SHA-256' }, malzeme, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
  const duz = await webcrypto.subtle.decrypt({ name: 'AES-GCM', iv: Buffer.from(m.iv, 'base64'), tagLength: 128 }, k, Buffer.from(m.ct, 'base64'));
  return JSON.parse(new TextDecoder().decode(duz)).items;
}

test('ERG-65 F5: KASA vault.json v1 biçimi Kotlin okuyucusunun beklediği alanları taşır ve başvuru çözücüsüyle açılır', async () => {
  const metin = await (await ornek('f5-kasa-vault.json')).text();
  const m = JSON.parse(metin);
  assert.deepEqual(Object.keys(m).sort(), ['ct', 'iter', 'iv', 'salt', 'v']);
  assert.equal(m.v, 1); assert.equal(m.iter, 210000);
  assert.equal(Buffer.from(m.salt, 'base64').length, 16);
  assert.equal(Buffer.from(m.iv, 'base64').length, 12);
  const items = await kasaCoz(metin, KASA_PAROLA);
  assert.deepEqual(items.map(x => x.id), ['ornek-kasa-1', 'ornek-kasa-2']);
  await assert.rejects(kasaCoz(metin, 'yanlış kasa parolası'));
  // Kotlin okuyucu kaynağı hâlâ aynı sözleşmeyi uyguluyor (okuyucu kaldırılmadı, iter alanı okunuyor)
  const kt = await readFile(new URL('../android/app/src/main/java/com/bjk/takip/VaultActivity.kt', import.meta.url), 'utf8');
  assert.match(kt, /PBKDF2WithHmacSHA256/);
  assert.match(kt, /m\.optInt\("iter", ITER\)/);
  assert.match(kt, /!m\.has\("salt"\) \|\| !m\.has\("ct"\)/);
  assert.match(kt, /GCMParameterSpec\(128, iv\)/);
});

test('ERG-65 F6: localStorage’daki eski SEYİR listesi ilk açılışta IndexedDB’ye taşınır, kaynak silinmez', async () => {
  const ls = new Map([['tamga:seyir:trips:v1', await (await ornek('f6-seyir-localstorage.json')).text()]]);
  const B = telefon({ ls });
  const geziler = await B.T.seyirStore.listTrips();
  assert.deepEqual(geziler.map(t => t.id).sort(), ['ornek-gezi-1', 'ornek-gezi-2']);
  assert.ok(ls.has('tamga:seyir:trips:v1'), 'eski kayıt yerinde kalır');
  // Taşınan kayıtlar bugünkü SEYİR yedeğine girebilir (biçim doğrulamasından geçer)
  assert.equal((await B.T.seyirArchive.unpack(B.T.seyirArchive.pack(await B.T.seyirStore.snapshot()))).trips.length, 2);
  // Bozuk eski kayıt: göç iptal, açık hata, veri korunur
  const bozuk = new Map([['tamga:seyir:trips:v1', '{bozuk']]);
  const C = telefon({ ls: bozuk });
  await assert.rejects(C.T.seyirStore.listTrips(), /Eski SEYİR kayıtları okunamadı/);
  assert.equal(bozuk.get('tamga:seyir:trips:v1'), '{bozuk');
});

// ───────────────────────── ERG-63 · ilk anahtar günü ─────────────────────────

test('ERG-63: ilk gün SEYİR’i şifreleyen anahtar aynı günün arşiv yedeğinde bulunur', async () => {
  const drive = sahteDrive();
  // Arşiv açık ama anahtar henüz üretilmemiş (açılış olayı kaçırılmış oturum)
  const A = telefon({ drive, kilitOlayiYok: true });
  await A.T.localArchive.unlock(PAROLA_A, true);
  await notEkle(A.T, 2);
  await seyirKur(A.T);
  assert.equal(A.ls.get(LS_ANAHTAR), undefined, 'başlangıçta anahtar yok');
  const r = await A.T.yedek.yedekle({ zorla: true });
  assert.equal(r.seyirSifreli, true);
  const [yerel] = drive.yedekler('.tamgayerel'), [seyir] = drive.yedekler('.tamgaseyir');
  assert.equal(yerel.appProperties.kayit, '3', '2 not + o gün üretilen anahtar');
  // Yeni telefon: yalnız o günün iki dosyası
  const B = telefon();
  assert.equal(await B.T.localArchive.restoreBackup(yerel.blob, PAROLA_A), 3);
  const veri = await B.T.yedekSifre.seyirAc(seyir.blob);
  assert.deepEqual(Array.from(veri.trips, t => t.id).sort(), ['gezi-1', 'gezi-2']);
  assert.equal(veri.photos.length, 2);
});

test('ERG-63: arşiv açıkken özel anahtarı arşivde olmayan açık anahtarla SEYİR şifrelenmez', async () => {
  const drive = sahteDrive();
  const A = telefon({ drive, kilitOlayiYok: true });
  await A.T.localArchive.unlock(PAROLA_A, true);
  await seyirKur(A.T, 1);
  // Başka bir arşive ait (yabancı) açık anahtar localStorage'da; anahtar hazırlama bu sefer çalışmıyor
  const yabanci = await A.T.yedekSifre.yeniCift();
  A.ls.set(LS_ANAHTAR, JSON.stringify({ kid: yabanci.kid, jwk: { kty: 'RSA', n: yabanci.acik.n, e: yabanci.acik.e } }));
  A.T.yedekSifre.anahtarHazirla = async () => null;
  const r = await A.T.yedek.yedekle({ zorla: true });
  assert.equal(r.seyirAtlandi, true);
  assert.equal(drive.yedekler('.tamgaseyir').length, 0);
  assert.equal(drive.yedekler('.tamgayerel').length, 1, 'arşiv yedeği yine alınır');
});

// ───────────────────────── ERG-01 · şifresiz SEYİR yüklemesi yok ─────────────────────────

test('ERG-01: anahtar yoksa SEYİR şifresiz yüklenmez, önceki SEYİR yedekleri korunur, uyarı görünür', async () => {
  const drive = sahteDrive();
  const A = telefon({ drive });
  await A.T.localArchive.unlock(PAROLA_A, true);
  await A.T.yedekSifre.anahtarHazirla(A.T.localArchive);
  await seyirKur(A.T);
  await A.T.yedek.yedekle({ zorla: true });
  const once = drive.yedekler('.tamgaseyir');
  assert.equal(once.length, 1);
  // Anahtar kaydı localStorage'dan düştü, arşiv kilitli
  A.ls.delete(LS_ANAHTAR);
  A.T.localArchive.lock();
  const r = await A.T.yedek.yedekle({ zorla: true });
  assert.equal(r.seyirAtlandi, true);
  assert.match(r.uyari, /SEYİR yedeği bugün alınmadı/);
  assert.deepEqual(drive.yedekler('.tamgaseyir').map(f => f.id), once.map(f => f.id), 'yeni SEYİR dosyası yok, eskisi yerinde');
  assert.equal(drive.yedekler('.tamgayerel').length, 2, 'arşiv yedeği alınmaya devam eder');
  for (const f of drive.dosyalar.values()) if (f.name?.endsWith('.tamgaseyir')) assert.equal(await A.T.yedekSifre.sifreliMi(f.blob), true, 'Drive’da şifresiz SEYİR yok');
  assert.equal(A.T.yedek.saglik().kod, 'uyari');
  const kart = A.T.yedek.durumKarti();
  assert.match(kart, /SEYİR yedeği bugün alınmadı/);
  assert.doesNotMatch(kart, /şifresiz\)/);
});

test('ERG-01: şifreleme modülü yoksa da SEYİR yüklenmez', async () => {
  const drive = sahteDrive();
  const A = telefon({ drive });
  await A.T.localArchive.unlock(PAROLA_A, true);
  await seyirKur(A.T, 1);
  delete A.T.yedekSifre;
  const r = await A.T.yedek.yedekle({ zorla: true });
  assert.equal(r.seyirAtlandi, true);
  assert.equal(drive.yedekler('.tamgaseyir').length, 0);
});

// ───────────────────────── ERG-64 · yeni cihazda eski yedek ─────────────────────────

async function eskiTelefon() {
  const drive = sahteDrive();
  const A = telefon({ drive });
  await A.T.localArchive.unlock(PAROLA_A, true);
  await A.T.yedekSifre.anahtarHazirla(A.T.localArchive);
  await notEkle(A.T, 3);
  await seyirKur(A.T);
  await A.T.yedek.yedekle({ zorla: true });
  return { arsiv: drive.yedekler('.tamgayerel')[0].blob, seyir: drive.yedekler('.tamgaseyir')[0].blob };
}
async function parolasiOnceKurulmus() {
  const B = telefon();
  await B.T.localArchive.unlock(PAROLA_B, true);
  const kendi = await B.T.yedekSifre.anahtarHazirla(B.T.localArchive); // açılışta kendiliğinden üretilen anahtar
  return { B, kendi };
}

test('ERG-64: önce parola kurulmuş boş arşive eski yedek alınır; kayıtlar bu cihazın parolasıyla şifrelenir', async () => {
  const { arsiv, seyir } = await eskiTelefon();
  const { B, kendi } = await parolasiOnceKurulmus();
  assert.equal(await B.T.localArchive.restoreBackup(arsiv, PAROLA_A), 4, '3 not + eski anahtar');
  assert.equal(B.T.localArchive.sonGeriYukleme().yenidenSifrelendi, true);
  assert.deepEqual(await basliklar(B.T), ['Yapay kayıt 0', 'Yapay kayıt 1', 'Yapay kayıt 2']);
  assert.equal((await anahtarlar(B.T)).length, 2, 'cihazın kendi anahtarı da korunur');
  assert.ok((await anahtarlar(B.T)).includes(kendi.kid));
  // Eski SEYİR yedeği açılır
  assert.equal((await B.T.yedekSifre.seyirAc(seyir)).trips.length, 2);
  // Parola değişmedi: kilitle, B parolasıyla aç, her şey okunur; A parolası bu arşivi açmaz
  B.T.localArchive.lock();
  await assert.rejects(B.T.localArchive.unlock(PAROLA_A), /Parola yanlış/);
  await B.T.localArchive.unlock(PAROLA_B);
  assert.equal((await B.T.localArchive.list(true)).length, 5);
  // Bu cihazın yeni yedeği B parolasıyla başka bir boş telefona geri yüklenir ve eski SEYİR’i de açar
  const C = telefon();
  assert.equal(await C.T.localArchive.restoreBackup(await B.T.localArchive.exportBackup(), PAROLA_B), 5);
  assert.equal((await C.T.yedekSifre.seyirAc(seyir)).photos.length, 2);
  // Arşiv artık dolu: aynı eski yedeği yeniden yüklemek reddedilir, hiçbir şey değişmez
  const sonra = tablo(B.indexedDB);
  await assert.rejects(B.T.localArchive.restoreBackup(arsiv, PAROLA_A), /kayıt var/);
  assert.deepEqual(tablo(B.indexedDB), sonra);
});

test('ERG-64: kalıcı F1 örneği parolası önce kurulmuş telefona alınır ve F4 açılır', async () => {
  const { B } = await parolasiOnceKurulmus();
  assert.equal(await B.T.localArchive.restoreBackup(await ornek('f1-arsiv.tamgayerel'), ORNEK_PAROLA), 5);
  const belge = (await B.T.localArchive.list(true)).find(r => r.scope === 'kasa/belgeler');
  assert.equal((await B.T.localArchive.attachment(belge)).size, 2048, 'ek de bu cihazın anahtarıyla yeniden şifrelendi');
  assert.equal((await B.T.yedekSifre.seyirAc(await ornek('f4-seyir-sifreli.tamgaseyir'))).trips.length, 2);
});

test('ERG-64: kilitli arşive alınmaz; dolu arşiv, ekli kayıt ve şifresiz kayıt varken hiçbir şey yazılmaz', async () => {
  const { arsiv } = await eskiTelefon();
  // Kilitli: önce kilidi açması istenir
  const { B } = await parolasiOnceKurulmus();
  B.T.localArchive.lock();
  const once = tablo(B.indexedDB);
  await assert.rejects(B.T.localArchive.restoreBackup(arsiv, PAROLA_A), /kilidini aç/);
  assert.deepEqual(tablo(B.indexedDB), once);
  // Hiç kaydı olmayan ama kilitli profil de aynı
  const Z = telefon({ kilitOlayiYok: true });
  await Z.T.localArchive.unlock(PAROLA_B, true); Z.T.localArchive.lock();
  await assert.rejects(Z.T.localArchive.restoreBackup(arsiv, PAROLA_A), /kilidini aç/);
  assert.deepEqual(tablo(Z.indexedDB), []);
  // Kullanıcı kaydı olan arşiv: reddedilir, kayıtlar değişmez
  const { B: D } = await parolasiOnceKurulmus();
  await notEkle(D.T, 1, 'Bu cihazdaki not');
  const dOnce = tablo(D.indexedDB);
  await assert.rejects(D.T.localArchive.restoreBackup(arsiv, PAROLA_A), /başka bir şifreli arşive ait ve bu cihazdaki arşivde kayıt var/);
  assert.deepEqual(tablo(D.indexedDB), dOnce);
  assert.deepEqual(await basliklar(D.T), ['Bu cihazdaki not 0']);
  // Şifresiz kayıt olan arşiv
  const { B: E } = await parolasiOnceKurulmus();
  await E.T.localArchive.save({ scope: 'notlar/notlar', values: { title: 'açık kayıt' } }, null, { encrypted: false });
  await assert.rejects(E.T.localArchive.restoreBackup(arsiv, PAROLA_A), /kayıt var/);
  // Yanlış yedek parolası: önce o reddedilir
  await assert.rejects(B.T.localArchive.restoreBackup(arsiv, 'yanlış parola 0000'), /parolası yanlış/);
});

test('ERG-64: okuma ile yazma arasında arşiv değişirse geri yükleme yazmaz', async () => {
  const { arsiv } = await eskiTelefon();
  const { B } = await parolasiOnceKurulmus();
  // Yeniden şifreleme sürerken başka pencere not ekler
  const asil = B.context.crypto.subtle.encrypt.bind(B.context.crypto.subtle);
  let bir = false;
  B.context.crypto.subtle.encrypt = async (...a) => {
    const r = await asil(...a);
    if (!bir) { bir = true; B.context.crypto.subtle.encrypt = asil; await notEkle(B.T, 1, 'Araya giren'); }
    return r;
  };
  await assert.rejects(B.T.localArchive.restoreBackup(arsiv, PAROLA_A), /bu sırada değişti/);
  assert.deepEqual(await basliklar(B.T), ['Araya giren 0']);
  B.context.crypto.subtle.encrypt = asil;
});

for (const neden of ['anahtar', 'okuma']) test('B1 · SEYİR atlanınca budama durur · ' + neden, async () => {
  const drive = sahteDrive(), A = telefon({ drive });
  await A.T.localArchive.unlock(PAROLA_A, true);
  await seyirKur(A.T);
  await A.T.yedek.yedekle({ zorla: true });
  const [ilk] = drive.yedekler('.tamgaseyir');
  assert.ok(ilk);
  for (let i = 1; i <= 10; i++) {
    const id = 'demo' + i;
    drive.dosyalar.set(id, { ...ilk, id, createdTime: new Date(Date.UTC(2025, 0, i)).toISOString() });
  }
  const once = drive.yedekler('.tamgaseyir').map(f => f.id);
  if (neden === 'anahtar') {
    A.ls.delete(LS_ANAHTAR);
    A.T.localArchive.lock();
  } else {
    A.T.seyirStore = { ...A.T.seyirStore, listTrips: async () => { throw Error('okunamadı'); } };
  }
  const r = await A.T.yedek.yedekle({ zorla: true });
  assert.equal(drive.yedekler('.tamgayerel').length, 2);
  assert.equal(r.seyirAtlandi, true);
  assert.match(r.uyari, /SEYİR/);
  assert.deepEqual(drive.yedekler('.tamgaseyir').map(f => f.id), once);
});
