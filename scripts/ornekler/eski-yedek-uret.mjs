// İP-3a · ERG-65 · Altı eski yedek biçiminin kalıcı yapay örneklerini üretir.
// Örnekler depoya bir kez yazılır ve SHA-256 özetleriyle sabitlenir; testler bu betiği ÇALIŞTIRMAZ, yalnız dosyaları okur.
// Yeniden üretmek (yalnız biçim bilinçli olarak değişirse): node scripts/ornekler/eski-yedek-uret.mjs
// İçerik tamamen uydurmadır: kişi, yer, not ve parola yapaydır; kart, IBAN, gerçek parola yoktur.
import { webcrypto } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { telefon, ozet } from '../yedek-ortam.mjs';

const KLASOR = new URL('./eski-yedek/', import.meta.url);
export const ORNEK_PAROLA = 'yapay örnek arşiv parolası 2026';
export const KASA_PAROLA = 'yapay örnek kasa parolası 2026';

const bayt = (n, tohum) => Uint8Array.from({ length: n }, (_, i) => (i * 31 + tohum * 17) & 255);
const b64 = u => Buffer.from(u).toString('base64');

const GEZILER = [
  { id: 'ornek-gezi-1', country: 'Örnekistan', city: 'Kurgukent', scope: 'yurtdisi', start: '2024-05-02', end: '2024-05-05', purposes: ['gorev'], event: 'Yapay çalıştay', notes: 'Yapay not', companions: ['Kişi A'] },
  { id: 'ornek-gezi-2', country: 'Türkiye', city: 'Deneme', scope: 'yurtici', start: '2023-08', end: '', purposes: ['turistik'], event: '', notes: '' },
];
const FOTOLAR = [
  { id: 'ornek-foto-1', tripId: 'ornek-gezi-1', name: 'a.jpg', added: 1, tip: 'image/jpeg', n: 1500, tohum: 1 },
  { id: 'ornek-foto-2', tripId: 'ornek-gezi-2', name: 'b.png', added: 2, tip: 'image/png', n: 700, tohum: 2 },
];

async function uret() {
  await mkdir(KLASOR, { recursive: true });
  const P = telefon();
  const { localArchive: A, yedekSifre: YS, seyirArchive: SA } = P.T;

  // F1 · .tamgayerel {format:'tamga-yerel', version:1}: 3 not + 1 ekli belge + SEYİR yedek anahtarı
  await A.unlock(ORNEK_PAROLA, true);
  const acik = await YS.anahtarHazirla(A);
  for (let i = 1; i <= 3; i++) await A.save({ scope: 'notlar/notlar', values: { title: 'Örnek not ' + i, note: 'Yapay içerik ' + i } }, null, { encrypted: true });
  const ek = new Blob([bayt(2048, 9)], { type: 'application/pdf' });
  Object.defineProperty(ek, 'name', { value: 'ornek-belge.pdf' });
  await A.save({ scope: 'kasa/belgeler', values: { title: 'Örnek belge' } }, null, { encrypted: true, file: ek });
  const f1 = await A.exportBackup();

  // F2 · .tamgaseyir TAMGASY2, şifresiz (2.26 öncesi)
  const seyir = { trips: GEZILER, photos: FOTOLAR.map(f => ({ id: f.id, tripId: f.tripId, name: f.name, added: f.added, blob: new Blob([bayt(f.n, f.tohum)], { type: f.tip }) })) };
  const f2 = SA.pack(seyir);

  // F3 · tek seyahatlik eski JSON (tamga-seyir-backup-v1, fotoğraflar data: URL)
  const f3 = new Blob([JSON.stringify({ format: 'tamga-seyir-backup-v1', trip: GEZILER[0],
    photos: FOTOLAR.filter(f => f.tripId === GEZILER[0].id).map(f => ({ id: f.id, name: f.name, added: f.added, type: f.tip, data: `data:${f.tip};base64,${b64(bayt(f.n, f.tohum))}` })) })]);

  // F4 · TAMGAYK1 v1 içinde TAMGASY2; özel anahtar F1 arşivinde
  const ak = await YS.acikAnahtar();
  const f4 = await YS.sifrele(f2, ak.key, ak.kid, { tur: 'seyir', icerik: 'TAMGASY2', uygulama: '2.26' });

  // F5 · KASA vault.json v1 (VaultActivity.kt: PBKDF2WithHmacSHA256 iter, 256 bit, AES/GCM/NoPadding, 128 bit etiket)
  const salt = bayt(16, 5), iv = bayt(12, 6), ITER = 210000;
  const malzeme = await webcrypto.subtle.importKey('raw', new TextEncoder().encode(KASA_PAROLA), 'PBKDF2', false, ['deriveKey']);
  const anahtar = await webcrypto.subtle.deriveKey({ name: 'PBKDF2', salt, iterations: ITER, hash: 'SHA-256' }, malzeme, { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
  const items = [
    { id: 'ornek-kasa-1', type: 'Diğer', title: 'Örnek kasa kaydı 1', user: 'ornek-kullanici', note: 'Yapay' },
    { id: 'ornek-kasa-2', type: 'Diğer', title: 'Örnek kasa kaydı 2', user: 'deneme', note: '' },
  ];
  const ct = new Uint8Array(await webcrypto.subtle.encrypt({ name: 'AES-GCM', iv, tagLength: 128 }, anahtar, new TextEncoder().encode(JSON.stringify({ items }))));
  const f5 = new Blob([JSON.stringify({ salt: b64(salt), iter: ITER, v: 1, iv: b64(iv), ct: b64(ct) })]);

  // F6 · localStorage 'tamga:seyir:trips:v1' (seyir-store.js eski kayıt; fotoğrafsız dizi)
  const f6 = new Blob([JSON.stringify(GEZILER)]);

  const dosyalar = {
    'f1-arsiv.tamgayerel': { blob: f1, bicim: 'tamga-yerel v1', okuyucu: 'docs/yerel-arsiv.js restoreBackup', kayit: 5, ek: 1 },
    'f2-seyir-sifresiz.tamgaseyir': { blob: f2, bicim: 'TAMGASY2 (şifresiz, 2.26 öncesi)', okuyucu: 'docs/seyir-archive.js unpack', gezi: 2, foto: 2 },
    'f3-seyir-tek-gezi.json': { blob: f3, bicim: 'tamga-seyir-backup-v1', okuyucu: 'docs/seyir-archive.js unpackLegacy', gezi: 1, foto: 1 },
    'f4-seyir-sifreli.tamgaseyir': { blob: f4, bicim: 'TAMGAYK1 v1 + TAMGASY2', okuyucu: 'docs/yedek-sifre.js seyirAc', gezi: 2, foto: 2, kid: acik.kid },
    'f5-kasa-vault.json': { blob: f5, bicim: 'vault.json v1 (iter)', okuyucu: 'android/.../VaultActivity.kt (JS başvuru çözücüsüyle denetlenir)', kayit: 2 },
    'f6-seyir-localstorage.json': { blob: f6, bicim: "localStorage 'tamga:seyir:trips:v1'", okuyucu: 'docs/seyir-store.js open() göçü', gezi: 2 },
  };
  const manifest = { aciklama: 'ERG-65 yapay eski yedek örnekleri. Elle değiştirmeyin; özetler testte denetlenir.', dosyalar: {} };
  for (const [ad, { blob, ...bilgi }] of Object.entries(dosyalar)) {
    await writeFile(new URL(ad, KLASOR), Buffer.from(await blob.arrayBuffer()));
    manifest.dosyalar[ad] = { ...bilgi, boyut: blob.size, sha256: await ozet(blob) };
  }
  await writeFile(new URL('ozet.json', KLASOR), JSON.stringify(manifest, null, 2) + '\n');
  console.log(Object.keys(manifest.dosyalar).join('\n'));
}

if (import.meta.url === `file://${process.argv[1]}`) await uret();
