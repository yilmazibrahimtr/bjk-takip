// ERGENEKON İP-2b · Eski yol (kisisel.js) regresyon testleri: X20, X21, X22, T10 okuma sınırı.
// Gerçek kisisel.js kodu kaynaktan alınıp sahte tablolarla çalıştırılır:
// - Yardımcılar: objs, cellsFor, fuelParts, kartAnahtar …
// - İşlevler: fuelHarcama, saveFuel ve fuel-duzenle / fuel-sil olayları.
// Koordinatörün PR5-prova.cjs betiğinin kalıcı karşılığıdır. Ağ ve gerçek tablo yoktur.
// Sahte tablo davranışı (Sheets ile aynı):
// - Aralığın son satırına uyar ("A1:O1501" 1502. satırı göstermez).
// - FORMULA görünümünde formül metnini verir.
// - Yazımda null hücreyi atlar.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import vm from 'node:vm';

const oku = f => readFileSync(new URL(`../docs/${f}`, import.meta.url), 'utf8');
const src = oku('kisisel.js');
const satir = bas => { const p = src.indexOf(bas); assert.ok(p >= 0, bas); return src.slice(p, src.indexOf('\n', p)); };
const parca = (a, b) => { const p = src.indexOf(a), q = src.indexOf(b, p + 1); assert.ok(p >= 0 && q > p, a); return src.slice(p, q); };
const govde = bas => {
  const p = src.indexOf(bas); assert.ok(p >= 0, bas);
  for (let i = src.indexOf('{', p), d = 0; i < src.length; i++) { if (src[i] === '{') d++; else if (src[i] === '}' && !--d) return src.slice(p, i + 1); }
  throw Error(bas);
};
const KOD = [
  satir('  const serialDate = '), satir('  const trDate = '), satir('  const colL = '), satir('  const objs = '),
  satir('  const firstEmpty = '), satir('  const num = '), satir('  const categoryName = '),
  govde('function cellsFor('), govde('function fuelRate('), govde('function fuelParts('), govde('function kartAnahtar('),
  satir('  const fuelExpenseRef = '),
  parca('  async function fuelHarcama', '  function cexpForm'),
  govde('async function saveFuel('),
  `async function loadCar() { const [y] = await read(IDS.car, ['Yakıt!A1:AZ']); const Y = objs(y);
     const fuel = Y.list.filter(o => typeof o['Tarih'] === 'number').map(o => ({ ...o, d: serialDate(o['Tarih']) })).sort((p, q) => p.d - q.d);
     STATE.car = { info: {}, Y, fuel }; return STATE.car; }`,
  `function tikla(a, t) { if (a === '') {} ${parca("    else if (a === 'fuel-duzenle')", "    else if (a === 'form-cexp')")} }`,
].join('\n');

// Sahte tablo: satırlar dizi, formül hücresi '=' ile başlayan metin.
const harf = h => [...h].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
class Tablo {
  constructor(basliklar, satirlar) { this.t = [basliklar.slice(), ...satirlar.map(r => r.slice())]; this.yazimlar = []; this.okumalar = []; }
  aralik(a) {
    const m = /^'?([^'!]+)'?!([A-Z]+)(\d+):([A-Z]+)(\d+)?$/.exec(a); assert.ok(m, a);
    return { r1: +m[3], c1: harf(m[2]), c2: harf(m[4]), r2: m[5] ? +m[5] : Infinity };
  }
  oku(a, kip) {
    this.okumalar.push(a);
    const { r1, r2, c1, c2 } = this.aralik(a), genis = this.t[0].length;
    const out = [];
    for (let r = r1; r <= Math.min(r2, this.t.length); r++) {
      const s = []; for (let c = c1; c <= Math.min(c2, genis - 1); c++) { const v = (this.t[r - 1] || [])[c]; s.push(kip !== 'FORMULA' && typeof v === 'string' && v.startsWith('=') ? 1 : v ?? ''); }
      out.push(s);
    }
    return out;
  }
  yaz(data) {
    for (const { range, values } of data) {
      const { r1, c1 } = this.aralik(range.includes(':') ? range : `${range}:${range.split('!')[1]}`);
      values[0].forEach((v, i) => { if (v !== null) { while (this.t.length < r1) this.t.push([]); this.t[r1 - 1][c1 + i] = v; } });
      this.yazimlar.push({ range, values: values[0], hepsiBos: values[0].every(v => v === ''), tamSatirBos: values[0].length > 1 && values[0].every(v => v === '') });
    }
  }
  satir(n) { return this.t[n - 1]; }
}

const YH = ['Tarih', 'Tutar (₩)', 'Litre', 'Kart', 'Litre fiyatı', 'Ay', 'İstasyon', 'Km sayacı', 'Ekstre tutarı (₩)', 'Diplomatik indirim (₩)', 'Tam depo', 'Kaynak', 'Not'];
const HH = ['Tarih', 'Açıklama / işyeri', 'Kategori', 'Kart / hesap', '₩ karşılığı', 'Tutar (kart para birimi)', 'Ay', 'Para birimi', 'Yıl', 'Hafta', 'Kontrol', 'Kaynak', 'Not', 'Durum', 'Bakiye'];
const YF = [4, 5], HF = [4, 6, 8, 9, 10, 14];                   // Yakıt E/F, Harcamalar E/G/I/J/K/O formülleri (T10)
const GUN = 46371;
const yakitS = (tutar, ekstre, ek = {}) => YH.map((b, i) => ek[b] ?? [GUN, tutar, 40, 'Shinhan Card', '=R[0]C[-3]/R[0]C[-2]', '=MONTH(R[0]C[-5])', 'Örnek istasyon', 1000, ekstre, tutar - ekstre, 'Evet', 'Telefon', ''][i]);
const giderS = (tutar, not, ek = {}) => HH.map((b, i) => ek[b] ?? [GUN, 'Örnek istasyon', 'Yakıt', 'Shinhan Card', '=R[0]C[1]', tutar, '=MONTH(R[0]C[-6])', 'KRW', '=YEAR(R[0]C[-8])', '=WEEKNUM(R[0]C[-9])', '=IF(R[0]C[-5]>0;1;0)', 'Elle', not, '', '=SUM(R2C6:R[0]C6)'][i]);

let pencere;
function kitapliklar() {
  if (pencere) return pencere;
  const ctx = { window: {}, crypto: globalThis.crypto };
  for (const f of oku('index.html').match(/(?:sheets-yazim|merkezi-yazici|garaj-defterdar)\.js/g)) vm.runInNewContext(oku(f), ctx);
  return (pencere = ctx.window);
}
function ortam({ yakitlar, giderler, ekGider = [] }) {
  const car = new Tablo(YH, yakitlar), fin = new Tablo(HH, [...giderler, ...ekGider]);
  const env = {
    window: kitapliklar(), STATE: { form: null }, IDS: { car: 'car', fin: 'fin' }, mesajlar: [], yazimOncesi: null,
    toast(m) { env.mesajlar.push(m); }, rerender() {}, confirm: () => true, setTimeout() {}, document: { querySelector: () => null },
    fmt: String, money: String, Math, Date, Number, String, Object, Array, JSON, Error, Promise,
    read: async (id, araliklar, kip) => araliklar.map(a => (id === 'car' ? car : fin).oku(a, kip)),
    write: async (id, data) => { if (env.yazimOncesi) await env.yazimOncesi(id, data); (id === 'car' ? car : fin).yaz(data); },
  };
  vm.runInNewContext(KOD, env);
  return { car, fin, env };
}
const bekle = async () => { for (let i = 0; i < 20; i++) await new Promise(r => setImmediate(r)); };
async function sil(o, satirNo, araya) {
  await o.env.loadCar(); o.env.tikla('fuel-sil', { dataset: { v: satirNo } });
  if (araya) await araya(o);
  o.env.tikla('fuel-sil', { dataset: { v: satirNo }, disabled: false }); await bekle();
}
async function duzenle(o, satirNo, form, araya) {
  await o.env.loadCar(); o.env.tikla('fuel-duzenle', { dataset: { v: satirNo } });
  if (araya) await araya(o);
  const f = { row: { value: String(satirNo) }, amount: { value: String(form.tutar) }, date: { value: '2026-12-15' }, full: { value: 'Evet' }, station: { value: form.istasyon || 'Örnek istasyon' },
    card: { value: 'Shinhan Card' }, km: { value: '' }, lit: { value: '' }, ekstre: { value: String(form.ekstre) }, dip: { checked: true }, toexp: { checked: form.toexp ?? true } };
  try { await o.env.saveFuel(f); } catch (e) { o.env.mesajlar.push('Kaydedilemedi: ' + e.message); }
}
const yazimYok = o => assert.deepEqual([o.car.yazimlar.length, o.fin.yazimlar.length], [0, 0]);

// ---------------------------------------------------------------- PR5-prova senaryoları (gerçek kodla)
test('X20 · Seçimden sonra Yakıt sıralandı: silme seçilen kayıt yerine başkasını silmez, hiçbir yazım yok', async () => {
  const o = ortam({ yakitlar: [yakitS(100, 100), yakitS(200, 200)], giderler: [] });
  await sil(o, 2, x => { const t = x.car.t; [t[1], t[2]] = [t[2], t[1]]; });
  yazimYok(o); assert.match(o.env.mesajlar[0], /seçimden sonra değişti ya da yeri kaydı/);
});

test('X20 · Düzenleme açıldıktan sonra sıralama: saveFuel formdaki satır numarasına güvenmez, hiçbir yazım yok', async () => {
  const o = ortam({ yakitlar: [yakitS(100, 100), yakitS(200, 200)], giderler: [giderS(100, 'GARAJ yakıt #2'), giderS(200, 'GARAJ yakıt #3')] });
  await duzenle(o, 2, { tutar: 150, ekstre: 150 }, x => { const t = x.car.t; [t[1], t[2]] = [t[2], t[1]]; });
  yazimYok(o); assert.match(o.env.mesajlar[0], /seçimden sonra değişti/);
});

test('X20 · Aynı içerikte ikinci yakıt varsa seçim belirsiz: silme ve düzenleme yazmaz', async () => {
  const o = ortam({ yakitlar: [yakitS(100, 100), yakitS(100, 100)], giderler: [] });
  await sil(o, 2); yazimYok(o); assert.match(o.env.mesajlar[0], /Aynı içerikte başka yakıt/);
  const p = ortam({ yakitlar: [yakitS(100, 100), yakitS(100, 100)], giderler: [] });
  await duzenle(p, 2, { tutar: 120, ekstre: 120 }); yazimYok(p); assert.match(p.env.mesajlar[0], /Aynı içerikte başka yakıt/);
});

test('X20 · Seçim kopyası yoksa (kayıt yeniden açılmadan) düzenleme yazmaz', async () => {
  const o = ortam({ yakitlar: [yakitS(100, 100)], giderler: [] });
  await o.env.loadCar(); o.env.STATE.fuelSecim = null;
  const f = { row: { value: '2' }, amount: { value: '120' }, date: { value: '2026-12-15' }, full: { value: 'Evet' }, station: { value: 'Örnek istasyon' },
    card: { value: 'Shinhan Card' }, km: { value: '' }, lit: { value: '' }, ekstre: { value: '120' }, dip: { checked: true }, toexp: { checked: true } };
  try { await o.env.saveFuel(f); } catch (e) { o.env.mesajlar.push(e.message); }
  yazimYok(o); assert.match(o.env.mesajlar[0], /doğrulanamadı/);
});

for (const [alan, deger] of [['Ekstre tutarı (₩)', 90], ['Diplomatik indirim (₩)', 5], ['Not', 'elle not'], ['İstasyon', 'Başka istasyon'], ['Km sayacı', 1234]]) {
  test(`X21 · Seçimden sonra yakıtın ${alan} alanı değişti: silme yazmaz`, async () => {
    const o = ortam({ yakitlar: [yakitS(100, 100)], giderler: [] });
    await sil(o, 2, x => { x.car.t[1][YH.indexOf(alan)] = deger; });
    yazimYok(o); assert.equal(o.env.mesajlar.length, 1);
  });
}

test('X21 · Yeniden okuma: yakıt satırı loadCar ile silme arasında değişirse (son okuma) yazım yok', async () => {
  const o = ortam({ yakitlar: [yakitS(100, 100)], giderler: [] });
  const asil = o.car.oku.bind(o.car); let sayac = 0;
  o.car.oku = (a, k) => { const r = asil(a, k); if (/'Yakıt'!A2:/.test(a) && !sayac++) r[0][YH.indexOf('Not')] = 'arada değişti'; return r; };
  await sil(o, 2); yazimYok(o); assert.match(o.env.mesajlar[0], /okumadan sonra değişti/);
});

test('X22 · Bağlı gideri olan yakıt eski yolda silinmez; iki kayıt ve formüller korunur', async () => {
  const o = ortam({ yakitlar: [yakitS(100, 100)], giderler: [giderS(100, 'GARAJ yakıt #2')] });
  await sil(o, 2); yazimYok(o); assert.match(o.env.mesajlar[0], /bağlı silme kapalı/);
});

test('X22 · Başarılı güvenli silme: gideri olmayan yakıtın yalnız veri hücreleri boşaltılır, E/F formülleri korunur', async () => {
  const o = ortam({ yakitlar: [yakitS(100, 100), yakitS(200, 200)], giderler: [giderS(200, 'GARAJ yakıt #3')] });
  await sil(o, 2);
  assert.equal(o.fin.yazimlar.length, 0); assert.equal(o.car.yazimlar.length, 1);
  const w = o.car.yazimlar[0];
  assert.equal(w.tamSatirBos, false);
  assert.deepEqual(YF.map(i => w.values[i]), [null, null]);
  assert.deepEqual(YF.map(i => o.car.satir(2)[i]), ['=R[0]C[-3]/R[0]C[-2]', '=MONTH(R[0]C[-5])']);
  assert.equal(o.car.satir(2)[0], ''); assert.equal(o.car.satir(3)[1], 200);
  assert.match(o.env.mesajlar[0], /silindi \(formüller korundu\)/);
});

test('X21 · Başarılı güvenli düzenleme: yakıt ve bağlı gider güncellenir, Harcamalar formülleri yerinde kalır', async () => {
  const o = ortam({ yakitlar: [yakitS(100, 100)], giderler: [giderS(100, 'GARAJ yakıt #2')] });
  await duzenle(o, 2, { tutar: 150, ekstre: 150 });
  assert.match(o.env.mesajlar[0], /güncellendi · Harcamalar da güncellendi/);
  assert.equal(o.car.satir(2)[YH.indexOf('Tutar (₩)')], 150);
  assert.equal(o.fin.satir(2)[HH.indexOf('Tutar (kart para birimi)')], 150);
  assert.deepEqual(HF.map(i => String(o.fin.satir(2)[i]).startsWith('=')), HF.map(() => true));
  assert.ok([...o.fin.yazimlar, ...o.car.yazimlar].every(w => !w.tamSatirBos));
});

test('X21 · İkinci yazım kesintisi: yakıt yazıldıktan sonra gider değişti; gider güncellenmez, yarım işlem bildirilir, telafi yok', async () => {
  const o = ortam({ yakitlar: [yakitS(100, 100)], giderler: [giderS(100, 'GARAJ yakıt #2')] });
  o.env.yazimOncesi = async id => { if (id === 'car') o.fin.t[1][HH.indexOf('Not')] = 'başka cihaz düzenledi'; };
  await duzenle(o, 2, { tutar: 150, ekstre: 150 });
  assert.equal(o.car.satir(2)[YH.indexOf('Tutar (₩)')], 150);
  assert.equal(o.fin.satir(2)[HH.indexOf('Tutar (kart para birimi)')], 100);
  assert.equal(o.fin.yazimlar.length, 0);
  assert.match(o.env.mesajlar[0], /YARIM İŞLEM: Harcamalar satırı arada değişti/);
});

test('X21 · İkinci yazım kesintisi: gider yazımı hata verdi; yarım işlem bildirilir, yakıt geri alınmaz', async () => {
  const o = ortam({ yakitlar: [yakitS(100, 100)], giderler: [giderS(100, 'GARAJ yakıt #2')] });
  o.env.yazimOncesi = async id => { if (id === 'fin') throw Object.assign(Error('ağ bağlantısı koptu'), { belirsiz: true }); };
  await duzenle(o, 2, { tutar: 150, ekstre: 150 });
  assert.equal(o.car.satir(2)[YH.indexOf('Tutar (₩)')], 150);
  assert.match(o.env.mesajlar[0], /YARIM İŞLEM: Harcamalar güncellemesinin sonucu doğrulanamadı/);
  assert.equal(o.fin.satir(2)[HH.indexOf('Tutar (kart para birimi)')], 100);   // gider değişmedi, yakıt geri alınmadı (telafi yok)
});

// ---------------------------------------------------------------- T10 · okuma sınırı
const doluGiderler = n => Array.from({ length: n }, (_, i) => giderS(1000 + i, '', { 'Kategori': 'Market', 'Tarih': GUN - 1 - (i % 50) }));

test('T10 · Gider 1502. satırda: fuelHarcama görür, "yok" kararı vermez; bağlı silme durur, yakıt silinmez', async () => {
  const o = ortam({ yakitlar: [yakitS(100, 100)], giderler: doluGiderler(1500), ekGider: [giderS(100, 'GARAJ yakıt #2')] });
  assert.equal(o.fin.t.length, 1502);
  await sil(o, 2); yazimYok(o);
  assert.match(o.env.mesajlar[0], /bağlı silme kapalı/);
  assert.ok(o.fin.okumalar.some(a => a === 'Harcamalar!A1:AZ'));
  assert.ok(!o.fin.okumalar.some(a => /O1501/.test(a)));
});

test('T10 · Sınır içinde bir, sınır ötesinde ikinci birebir eşleşme: çoklu, iki kayıt korunur', async () => {
  const o = ortam({ yakitlar: [yakitS(100, 100)], giderler: [giderS(100, ''), ...doluGiderler(1500)], ekGider: [giderS(100, '')] });
  await sil(o, 2); yazimYok(o); assert.match(o.env.mesajlar[0], /birden fazla gider/);
  const p = ortam({ yakitlar: [yakitS(100, 100)], giderler: [giderS(100, ''), ...doluGiderler(1500)], ekGider: [giderS(100, '')] });
  await duzenle(p, 2, { tutar: 150, ekstre: 150 }); yazimYok(p); assert.match(p.env.mesajlar[0], /birden fazla gider/);
});

test('T10 · Yakıt okuması sağdaki yeni sütunları da kapsar (Kimlik, Bağlantı, Sürüm)', () => {
  assert.match(src, /'Yakıt!A1:AZ'/);
  assert.doesNotMatch(src, /'Yakıt!A1:M2001'/);
  const fh = parca('  async function fuelHarcama', '  function cexpForm');
  assert.match(fh, /'Harcamalar!A1:AZ'/); assert.doesNotMatch(fh, /O1501/);
});

test('X23 · Harcamalar seçimi kapalıysa yalnız yakıt güncellenir', async () => {
  const o = ortam({ yakitlar: [yakitS(100, 100)], giderler: [giderS(100, 'GARAJ yakıt #2')] });
  const once = [...o.fin.satir(2)];
  await duzenle(o, 2, { tutar: 150, ekstre: 150, toexp: false });
  assert.equal(o.car.satir(2)[YH.indexOf('Tutar (₩)')], 150);
  assert.equal(o.fin.yazimlar.length, 0);
  assert.deepEqual(o.fin.satir(2), once);
  assert.doesNotMatch(o.env.mesajlar[0], /Harcamalar da güncellendi|YARIM İŞLEM/);
});
