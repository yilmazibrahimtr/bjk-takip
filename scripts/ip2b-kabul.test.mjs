// ERGENEKON İP-2b · Kabul testleri: K01–K18, X19, T10 formül provası (sentetik), eski kayıt göçü.
// Senaryo kaynağı: docs/ergenekon/ip2b-kabul-testleri.md (Copilot Faz 3 raporu, Faz 6 sentetik çalışma, koordinatör ChatGPT).
// Ortak sentetik veri: Araç CAR-DEMO · 40 litre · 4.500 KRW · İşlem OP-001.
// G = Yakıt kaydı, D = gider kaydı, B = doğrulanmış bağlantı (gider.Bağlantı = yakıt.Kimlik). Her senaryo bağımsız başlangıçla çalışır.
// operationId = yakıt Kimlik'i; gider Kimlik'i ondan türetilir (YK-… → HR-…). Gerçek tabloya bağlanmaz.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';
import { SahteSheets, agHatasi } from './sahte-sheets.mjs';
import * as S from './merkezi-yazici-sunucu.mjs';
import { gocPlani, gocUygula } from './goc-plani.mjs';

const require = createRequire(import.meta.url);
const Y = require('../docs/sheets-yazim.js');
const M = require('../docs/merkezi-yazici.js');
const GD = require('../docs/garaj-defterdar.js');

const YB = ['Tarih', 'Araç', 'İstasyon', 'Litre', 'Tutar (₩)', 'Kart', 'Ekstre tutarı (₩)', 'Diplomatik indirim (₩)', 'Durum', 'Kimlik', 'Bağlantı', 'Sürüm'];
const HB = ['Tarih', 'Açıklama / işyeri', 'Kategori', 'Kart / hesap', 'Tutar (kart para birimi)', 'Para birimi', 'Kaynak', 'Not', 'Durum', 'Kimlik', 'Bağlantı', 'Sürüm'];
const OP1 = 'YK-op00001-0000000001', OP2 = 'YK-op00002-0000000002';
const GUN = Y.tarihSeri('2026-12-15');
const yakit = (kimlik = OP1, ek = {}) => ({ Kimlik: kimlik, Tarih: GUN, 'Araç': 'CAR-DEMO', 'İstasyon': 'Örnek istasyon', Litre: 40, 'Tutar (₩)': 4500, Kart: 'Örnek kart', 'Ekstre tutarı (₩)': 4500, 'Diplomatik indirim (₩)': 0, ...ek });

function ortam(ek = {}) {
  const car = new SahteSheets().sayfa('Yakıt', YB);
  const fin = new SahteSheets().sayfa('Harcamalar', HB);
  const sunucu = S.sentetikSunucu({ apiler: { car, fin }, dogrula: GD.istekDogrula, ...ek });
  const oku = async () => ({ yakitlar: car.kayitlar('Yakıt'), harcamalar: fin.kayitlar('Harcamalar'), yakitBasliklari: YB, giderBasliklari: HB });
  return { car, fin, sunucu, oku };
}
/** Ulaşım: plan sırasıyla adım başına undefined (normal), 'ulasmadi' (ağa çıkmadı), 'once' (zaman aşımı, ulaşmadı),
    'sonra' (işlendi, yanıt kayboldu), 'gecikme' (yolda kaldı; sonra elle işlenir). */
function ulasim(sunucu, plan = []) {
  const p = [...plan], gecikenler = [];
  const g = async govde => {
    g.sayac++;
    const a = p.shift();
    if (a === 'ulasmadi') throw Object.assign(Error('çevrimdışı'), { ulasmadi: true });
    if (a === 'once') throw agHatasi();
    if (a === 'gecikme') { gecikenler.push(() => sunucu.isle(govde)); throw agHatasi(); }
    let y;                                                       // kesinti, sunucuda tetiklenene kadar sonraki isteklere de verilir
    try { y = await sunucu.isle(govde, { kesinti: g.kesinti }); } catch (e) { if (e instanceof S.Kesinti) { g.kesinti = null; throw agHatasi(); } throw e; }
    if (a === 'sonra') throw agHatasi();
    return y;
  };
  g.sayac = 0; g.gecikenler = gecikenler;
  return g;
}
const islem = (o, gonder, ek = {}) => GD.yakitIslemi({ istemci: M.istemci({ gonder, bekle: async () => {}, deneme: 1, gunluk: ek.gunluk }), oku: o.oku, gunluk: ek.gunluk });
const gdb = (o, k = OP1) => { const s = GD.sayim({ yakitKimlik: k, yakitlar: o.car.kayitlar('Yakıt'), harcamalar: o.fin.kayitlar('Harcamalar') }); return [s.G, s.D, s.B]; };
const toplam = o => {
  const ys = o.car.kayitlar('Yakıt').filter(x => x.Durum !== 'Silindi'), gs = o.fin.kayitlar('Harcamalar').filter(x => x.Durum !== 'Silindi');
  return [ys.length, gs.length, gs.filter(g => ys.some(y => y.Kimlik === g['Bağlantı'] && y['Bağlantı'] === g.Kimlik)).length];
};

// ---------------------------------------------------------------- K01–K18
test('K01 · Normal işlem: yakıt, gider ve bağlantı oluşur → 1,1,1 COMPLETED', async () => {
  const o = ortam(), r = await islem(o, ulasim(o.sunucu)).baslat({ yakit: yakit() });
  assert.equal(r.durum, 'COMPLETED'); assert.deepEqual(gdb(o), [1, 1, 1]);
  const g = o.fin.kayitlar('Harcamalar')[0];
  assert.deepEqual([g.Kimlik, g['Bağlantı'], g['Tutar (kart para birimi)'], g.Kategori], [GD.giderKimligi(OP1), OP1, 4500, 'Yakıt']);
  assert.equal(o.car.kayitlar('Yakıt')[0]['Bağlantı'], GD.giderKimligi(OP1));
});

test('K02 · Gider yazılır, yanıt kaybolur; aynı işlem yeniden gönderilir → 1,1,1 COMPLETED', async () => {
  const o = ortam(), A = islem(o, ulasim(o.sunucu, [undefined, 'sonra']));
  assert.equal((await A.baslat({ yakit: yakit() })).durum, 'COMPLETED');   // yanıt kayboldu ama tablo doğrulaması tamamlandığını gösterir
  assert.equal((await A.baslat({ yakit: yakit() })).durum, 'COMPLETED');
  assert.deepEqual(gdb(o), [1, 1, 1]); assert.equal(o.fin.cagri.ekle, 1);
});

test('K03 · Yakıt yazılır, gider isteği ulaşmaz → 1,0,0 EXPENSE_PENDING', async () => {
  const o = ortam(), r = await islem(o, ulasim(o.sunucu, [undefined, 'ulasmadi'])).baslat({ yakit: yakit() });
  assert.equal(r.durum, 'EXPENSE_PENDING'); assert.equal(r.hata.kod, 'CEVRIMDISI'); assert.deepEqual(gdb(o), [1, 0, 0]);
});

test('K04 · Eksik gider aynı içerikle sürdürülür: 1,0,0 → 1,1,1 COMPLETED', async () => {
  const o = ortam(), gunluk = Y.bellekGunlugu(), A = islem(o, ulasim(o.sunucu, [undefined, 'ulasmadi']), { gunluk });
  await A.baslat({ yakit: yakit() });
  assert.deepEqual(gdb(o), [1, 0, 0]);
  const [r] = await A.surdur();
  assert.equal(r.durum, 'COMPLETED'); assert.deepEqual(gdb(o), [1, 1, 1]);
  assert.equal(o.car.cagri.ekle, 1);                                         // yakıt yeniden yazılmadı
  assert.deepEqual(await gunluk.liste(), []);
});

test('K05 · Bağlantı kurulmadan kapanma: mimaride bağımsız oluşamaz; dışarıdan oluşan 1,1,0 RECONCILING olarak tespit edilir', async () => {
  // Eşdeğer güvence 1: gider satırı Bağlantı ile TEK eklemede yazılır; kapanma gider öncesinde 1,0,0, sonrasında 1,1,1 bırakır.
  for (const [zaman, beklenen] of [['once', [1, 0, 0]], ['sonra', [1, 1, 1]]]) {
    const o = ortam(), g = ulasim(o.sunucu), A = islem(o, g);
    await A.baslat({ yakit: yakit(), giderIste: false });                    // yakıt (işaretsiz) yazıldı
    const B = islem(o, g); g.kesinti = { ad: 'fin', islem: 'ekle', zaman };
    await B.baslat({ yakit: yakit(OP2) }).catch(() => {});
    assert.deepEqual(gdb(o, OP2).slice(1), beklenen.slice(1), zaman);
    assert.ok(o.fin.kayitlar('Harcamalar').every(x => x['Bağlantı']), 'Bağlantısız gider satırı oluşmadı');
  }
  // Eşdeğer güvence 2: başka yazıcıdan (elle, eski yol) gelen Bağlantısız gider RECONCILING olarak görülür.
  const o = ortam();
  await islem(o, ulasim(o.sunucu, [undefined, 'ulasmadi'])).baslat({ yakit: yakit() });
  o.fin.s.get('Harcamalar').push(HB.map(b => ({ ...GD.giderOlustur({ ...yakit(), 'Bağlantı': GD.giderKimligi(OP1) }, HB), 'Bağlantı': '', 'Sürüm': 1 })[b]));
  assert.deepEqual(gdb(o), [1, 1, 0]);
  assert.equal((await islem(o, ulasim(o.sunucu)).durumOku(OP1)).durum, 'RECONCILING');
});

test('K06 · Eksik bağlantı aynı işlemle uzlaştırılır: 1,1,0 → 1,1,1 COMPLETED; başka alan değişmez', async () => {
  const o = ortam();
  await islem(o, ulasim(o.sunucu, [undefined, 'ulasmadi'])).baslat({ yakit: yakit() });
  const satir = { ...GD.giderOlustur({ ...yakit(), 'Bağlantı': GD.giderKimligi(OP1) }, HB), 'Bağlantı': '', 'Sürüm': 1 };
  o.fin.s.get('Harcamalar').push(HB.map(b => satir[b]));
  const once = { ...o.fin.kayitlar('Harcamalar')[0] };
  const r = await islem(o, ulasim(o.sunucu)).baslat({ yakit: yakit() });
  assert.equal(r.durum, 'COMPLETED'); assert.deepEqual(gdb(o), [1, 1, 1]);
  const sonra = o.fin.kayitlar('Harcamalar')[0];
  assert.deepEqual({ ...sonra, 'Bağlantı': '', 'Sürüm': 1 }, once);          // yalnız Bağlantı yazıldı, sürüm arttı
  assert.equal(sonra['Sürüm'], 2); assert.equal(o.fin.cagri.ekle, 0);
});

test('K06b · Onarım dar: Bağlantı dışında bir alan farklıysa onarılmaz, CONFLICT', async () => {
  const o = ortam();
  await islem(o, ulasim(o.sunucu, [undefined, 'ulasmadi'])).baslat({ yakit: yakit() });
  const satir = { ...GD.giderOlustur({ ...yakit(), 'Bağlantı': GD.giderKimligi(OP1) }, HB), 'Bağlantı': '', 'Sürüm': 1, 'Tutar (kart para birimi)': 9999 };
  o.fin.s.get('Harcamalar').push(HB.map(b => satir[b]));
  const r = await islem(o, ulasim(o.sunucu)).baslat({ yakit: yakit() });
  assert.equal(r.durum, 'CONFLICT'); assert.deepEqual(gdb(o), [1, 1, 0]);
  assert.equal(o.fin.kayitlar('Harcamalar')[0]['Tutar (kart para birimi)'], 9999);
});

test('K07 · Tamamlanmış işlem iki kez yeniden gönderilir → 1,1,1', async () => {
  const o = ortam(), A = islem(o, ulasim(o.sunucu));
  for (let i = 0; i < 3; i++) assert.equal((await A.baslat({ yakit: yakit() })).durum, 'COMPLETED');
  assert.deepEqual(gdb(o), [1, 1, 1]); assert.deepEqual([o.car.cagri.ekle, o.fin.cagri.ekle], [1, 1]);
});

test('K08 · Çift dokunma: aynı işlem kimliğiyle eşzamanlı iki istek → 1,1,1', async () => {
  const o = ortam(), g = ulasim(o.sunucu), A = islem(o, g);
  const [a, b] = await Promise.all([A.baslat({ yakit: yakit() }), A.baslat({ yakit: yakit() })]);
  assert.deepEqual([a.durum, b.durum], ['COMPLETED', 'COMPLETED']);
  assert.deepEqual(gdb(o), [1, 1, 1]); assert.deepEqual([o.car.cagri.ekle, o.fin.cagri.ekle], [1, 1]);
  assert.equal(g.sayac, 2);                                                  // istemci yoldaki aynı isteği birleştirdi
});

test('K09 · Eşzamanlı çalışanlar aynı işlemin giderini yazmaya çalışır → 1,1,1', async () => {
  const o = ortam(); await islem(o, ulasim(o.sunucu, [undefined, 'ulasmadi'])).baslat({ yakit: yakit() });
  const [a, b] = await Promise.all([islem(o, ulasim(o.sunucu)).baslat({ yakit: yakit() }), islem(o, ulasim(o.sunucu)).baslat({ yakit: yakit() })]);
  assert.deepEqual([a.durum, b.durum], ['COMPLETED', 'COMPLETED']);
  assert.deepEqual(gdb(o), [1, 1, 1]); assert.equal(o.fin.cagri.ekle, 1);
});

test('K10 · Aynı kimlik, farklı içerik (4.700 KRW) → 1,1,1 CONFLICT; orijinal tutar korunur', async () => {
  const o = ortam(), A = islem(o, ulasim(o.sunucu));
  await A.baslat({ yakit: yakit() });
  const r = await A.baslat({ yakit: yakit(OP1, { 'Tutar (₩)': 4700, 'Ekstre tutarı (₩)': 4700 }) });
  assert.equal(r.durum, 'CONFLICT'); assert.deepEqual(gdb(o), [1, 1, 1]);
  assert.equal(o.car.kayitlar('Yakıt')[0]['Tutar (₩)'], 4500);
  assert.equal(o.fin.kayitlar('Harcamalar')[0]['Tutar (kart para birimi)'], 4500);
});

test('K10b · Farklı içerik yerel kuyrukta beklerken: ilk içerik korunur → CONFLICT', async () => {
  const o = ortam(), gunluk = Y.bellekGunlugu(), A = islem(o, ulasim(o.sunucu, ['ulasmadi', 'ulasmadi']), { gunluk });
  await A.baslat({ yakit: yakit() });
  const r = await A.baslat({ yakit: yakit(OP1, { 'Tutar (₩)': 4700, 'Ekstre tutarı (₩)': 4700 }) });
  assert.equal(r.durum, 'CONFLICT');
  assert.equal((await gunluk.al(`garaj|${OP1}`)).yakit['Tutar (₩)'], 4500);
});

test('K11 · Gerçek ikinci alışveriş: aynı içerik, yeni OP-002 → 2,2,2', async () => {
  const o = ortam(), A = islem(o, ulasim(o.sunucu));
  await A.baslat({ yakit: yakit() });
  assert.equal((await A.baslat({ yakit: yakit(OP2) })).durum, 'COMPLETED');
  assert.deepEqual(toplam(o), [2, 2, 2]);
});

test('K12 · Geçersiz miktar (−1 litre) → 0,0,0 FAILED_VALIDATION; istemcide ağa çıkmaz, sunucu da reddeder', async () => {
  const o = ortam(), g = ulasim(o.sunucu);
  const r = await islem(o, g).baslat({ yakit: yakit(OP1, { Litre: -1 }) });
  assert.equal(r.durum, 'FAILED_VALIDATION'); assert.deepEqual(gdb(o), [0, 0, 0]); assert.equal(g.sayac, 0);
  const d = await o.sunucu.isle({ sozlesme: 1, istekNo: 'dogrudan', islem: 'ekle', tablo: 'car', sayfa: 'Yakıt', kayitlar: [yakit(OP1, { Litre: -1 })] });
  assert.equal(d.kod, 'DOGRULAMA_HATASI'); assert.equal(o.car.cagri.ekle, 0);
});

test('K13 · Yakıt yazımı başarısız → 0,0,0 REQUIRES_ACTION; gider denenmez', async () => {
  const o = ortam(); o.car.hataEkle('ekle', 'kesin');
  const r = await islem(o, ulasim(o.sunucu)).baslat({ yakit: yakit() });
  assert.equal(r.durum, 'REQUIRES_ACTION'); assert.deepEqual(gdb(o), [0, 0, 0]); assert.equal(o.fin.cagri.ekle, 0);
});

test('K14 · Belirsiz gider sonucu: 1,0,0 REQUIRES_ACTION; körlemesine yeniden gönderim yok, doğrulamayla tek gider', async () => {
  const o = ortam(), gunluk = Y.bellekGunlugu(), g = ulasim(o.sunucu, [undefined, 'gecikme']), A = islem(o, g, { gunluk });
  const r = await A.baslat({ yakit: yakit() });
  assert.equal(r.durum, 'REQUIRES_ACTION'); assert.deepEqual(gdb(o), [1, 0, 0]);
  const sayac = g.sayac;
  assert.equal((await A.surdur())[0].durum, 'REQUIRES_ACTION');             // doğrulamasız sürdürme gönderim yapmaz
  assert.equal(g.sayac, sayac);
  assert.equal((await A.surdur({ dogrula: true }))[0].durum, 'COMPLETED');  // açık doğrulama: sunucu kimlikle denetler
  assert.equal((await g.gecikenler[0]()).sonuc.durum, 'zaten-var');         // geciken istek mükerrer üretmez
  assert.deepEqual(gdb(o), [1, 1, 1]); assert.equal(o.fin.cagri.ekle, 1);
});

test('K15 · Uygulama kapanıp açıldıktan sonra tamamlanmış işlem yeniden işlenir → 1,1,1', async () => {
  const o = ortam();
  await islem(o, ulasim(o.sunucu)).baslat({ yakit: yakit() });
  const yeniOturum = islem(o, ulasim(o.sunucu), { gunluk: Y.bellekGunlugu() });
  assert.equal((await yeniOturum.baslat({ yakit: yakit() })).durum, 'COMPLETED');
  assert.deepEqual(gdb(o), [1, 1, 1]); assert.deepEqual([o.car.cagri.ekle, o.fin.cagri.ekle], [1, 1]);
});

test('K16 · Yeni requestId, aynı operationId → 1,1,1 (sunucu istekNo değil kimlik üzerinden denetler)', async () => {
  const o = ortam(); await islem(o, ulasim(o.sunucu)).baslat({ yakit: yakit() });
  const gider = GD.giderOlustur({ ...yakit(), 'Bağlantı': GD.giderKimligi(OP1) }, HB);
  for (const istekNo of ['istek-farkli-1', 'istek-farkli-2']) {
    const y = await o.sunucu.isle({ sozlesme: 1, istekNo, islem: 'ekle', tablo: 'fin', sayfa: 'Harcamalar', kayitlar: [gider] });
    assert.equal(y.ok, true); assert.equal(y.istekNo, istekNo);
  }
  assert.deepEqual(gdb(o), [1, 1, 1]); assert.equal(o.fin.cagri.ekle, 1);
});

test('K17 · Deneme sınırı aşılır: 1,0,0 REQUIRES_ACTION; yakıt korunur, sınırdan sonra gönderim yok', async () => {
  const o = ortam(), gunluk = Y.bellekGunlugu(), g = ulasim(o.sunucu, [undefined, 'once', undefined, 'once', undefined, 'once']);
  const A = GD.yakitIslemi({ istemci: M.istemci({ gonder: g, bekle: async () => {}, deneme: 1, gunluk }), oku: o.oku, gunluk, sinir: 3 });
  assert.equal((await A.baslat({ yakit: yakit() })).durum, 'REQUIRES_ACTION');
  for (let i = 0; i < 2; i++) assert.equal((await A.surdur({ dogrula: true }))[0].durum, 'REQUIRES_ACTION');
  assert.equal((await gunluk.al(`garaj|${OP1}`)).deneme, 3);
  const sayac = g.sayac;
  assert.equal((await A.surdur({ dogrula: true }))[0].durum, 'REQUIRES_ACTION');
  assert.equal(g.sayac, sayac);                                              // sınırdan sonra gönderim yok
  assert.deepEqual(gdb(o), [1, 0, 0]); assert.equal(o.car.kayitlar('Yakıt')[0].Kimlik, OP1);
});

test('K18 · Çevrimdışı kuyruk: aynı işlem iki kez kuyruğa eklenir, bağlantı gelince bir kez gönderilir → 1,1,1 COMPLETED', async () => {
  const o = ortam(), gunluk = Y.bellekGunlugu(), A = islem(o, ulasim(o.sunucu, ['ulasmadi', 'ulasmadi']), { gunluk });
  for (let i = 0; i < 2; i++) assert.equal((await A.baslat({ yakit: yakit() })).durum, 'PENDING');
  assert.equal((await gunluk.liste()).filter(x => x.tur === 'garaj').length, 1);
  assert.equal((await gunluk.liste()).filter(x => x.tur === 'merkezi').length, 1);
  const [r] = await A.surdur();
  assert.equal(r.durum, 'COMPLETED'); assert.deepEqual(gdb(o), [1, 1, 1]);
  assert.deepEqual(await gunluk.liste(), []);
});

test('K03/K04 · Günlüksüz yeni cihaz: Bağlantı işaretli ama gideri olmayan yakıt tablodan bulunur ve tamamlanır; gider istenmeyen yakıt sayılmaz', async () => {
  const o = ortam();
  await islem(o, ulasim(o.sunucu, [undefined, 'ulasmadi'])).baslat({ yakit: yakit() });
  await islem(o, ulasim(o.sunucu)).baslat({ yakit: yakit(OP2), giderIste: false });
  const yeni = islem(o, ulasim(o.sunucu), { gunluk: Y.bellekGunlugu() });
  assert.deepEqual(await yeni.tablodanKurtar(), [OP1]);
  assert.equal((await yeni.surdur())[0].durum, 'COMPLETED');
  assert.deepEqual(gdb(o), [1, 1, 1]); assert.deepEqual(gdb(o, OP2), [1, 0, 0]);
  assert.equal((await yeni.durumOku(OP2)).durum, 'EXPENSE_PENDING');        // işlem gunlüğü olmadan varsayılan istendi=true
  assert.ok(!o.car.kayitlar('Yakıt')[1]['Bağlantı']);                      // ama tabloda gider istenmediği görülür
});

// ---------------------------------------------------------------- X19 · Sıralama, satır ekleme/silme ve bağlantı bütünlüğü
test('X19 · Kimlikli: iki tablo sıralanır, satır eklenir ve silinir; doğru yakıt ve doğru gider silinir, başka finans kaydı değişmez', async () => {
  const o = ortam(), A = islem(o, ulasim(o.sunucu));
  await A.baslat({ yakit: yakit() }); await A.baslat({ yakit: yakit(OP2, { 'Tutar (₩)': 5200, 'Ekstre tutarı (₩)': 5200 }) });
  const baska = { Kimlik: 'HR-baska001-0000000009', Tarih: GUN, 'Açıklama / işyeri': 'Market', Kategori: 'Market', 'Kart / hesap': 'Örnek kart', 'Tutar (kart para birimi)': 4500, Sürüm: 1 };
  o.fin.s.get('Harcamalar').push(HB.map(b => baska[b]));
  o.car.sirala('Yakıt', 'Tutar (₩)'); o.fin.sirala('Harcamalar', 'Kategori', false);
  o.fin.satirEkle('Harcamalar', 1, []); o.car.satirEkle('Yakıt', 1, ['', 'not satırı']);
  o.car.satirSil('Yakıt', 1);
  const korunan = JSON.stringify(o.fin.kayitlar('Harcamalar').filter(x => x.Kimlik !== GD.giderKimligi(OP1)));
  const yakitlar = o.car.kayitlar('Yakıt'), harcamalar = o.fin.kayitlar('Harcamalar');
  globalThis.TAMGA.ERG_MERKEZI_YAZICI = true;
  try { await GD.yeniSil(M.istemci({ gonder: ulasim(o.sunucu), bekle: async () => {} }), { yakit: yakitlar.find(x => x.Kimlik === OP1), harcamalar }); }
  finally { delete globalThis.TAMGA.ERG_MERKEZI_YAZICI; }
  assert.equal(o.car.kayitlar('Yakıt').find(x => x.Kimlik === OP1).Durum, 'Silindi');
  assert.equal(o.fin.kayitlar('Harcamalar').find(x => x.Kimlik === GD.giderKimligi(OP1)).Durum, 'Silindi');
  assert.notEqual(o.car.kayitlar('Yakıt').find(x => x.Kimlik === OP2).Durum, 'Silindi');
  assert.equal(JSON.stringify(o.fin.kayitlar('Harcamalar').filter(x => x.Kimlik !== GD.giderKimligi(OP1))), korunan);
});

test('X19 · Kimlikli belirsiz eşleşme: aynı yakıta iki gider bağlıysa silme durur, sıfır yazım', async () => {
  const o = ortam(); await islem(o, ulasim(o.sunucu)).baslat({ yakit: yakit() });
  const kopya = { ...o.fin.kayitlar('Harcamalar')[0], Kimlik: 'HR-kopya001-0000000001' };
  o.fin.s.get('Harcamalar').push(HB.map(b => kopya[b]));
  globalThis.TAMGA.ERG_MERKEZI_YAZICI = true;
  try { await assert.rejects(GD.yeniSil(M.istemci({ gonder: ulasim(o.sunucu), bekle: async () => {} }), { yakit: o.car.kayitlar('Yakıt')[0], harcamalar: o.fin.kayitlar('Harcamalar') }), e => e.kod === 'BAGLANTI_COKLU'); }
  finally { delete globalThis.TAMGA.ERG_MERKEZI_YAZICI; }
  assert.equal(o.car.cagri.guncelle + o.fin.cagri.guncelle, 0);
});

test('X19 · Yeni yol kapalı: merkezi yazıcı açılmadan GARAJ yeni yazım yolu çalışmaz', async () => {
  assert.equal(GD.yeniYolEtkin(), false);
  assert.throws(() => GD.yeniYakitIslemi({}), e => e.kod === 'YENI_YOL_KAPALI');
  await assert.rejects(GD.yeniSil({}, { yakit: {}, harcamalar: [] }), e => e.kod === 'YENI_YOL_KAPALI');
});

// Eski (kimliksiz) yol: kisisel.js fuelHarcama → giderEsle; not satır numarası tek başına bağlantı değildir.
const araclar = { kartAnahtar: k => String(k || '').toLowerCase().replace(/\s+/g, ''), gunOf: o => o.Tarih, tutarOf: o => Number(o['Tutar (kart para birimi)']) };
const eskiGider = (satir, tutar, not, ek = {}) => ({ _row: satir, Tarih: GUN, Kategori: 'Yakıt', 'Kart / hesap': 'Örnek kart', 'Tutar (kart para birimi)': tutar, Not: not, ...ek });
const eskiYakit = (satir, ekstre) => ({ satir, gun: GUN, kart: 'Örnek kart', ekstre });

test('X19 · Eski yol: sıralama sonrası eski not yok sayılır, gider tarih/kart/tutarla doğru yakıta gider; diğer yakıtlar bilinmiyorsa durur', () => {
  // A (50.000) 2. satırdaydı, B (30.000) 3. satırdaydı; sıralama sonrası A 3., B 2. satırda. Notlar eski satırları gösteriyor.
  const giderler = [eskiGider(7, 50000, 'GARAJ yakıt #2'), eskiGider(8, 30000, 'GARAJ yakıt #3')];
  const A = GD.giderEsle({ yakit: eskiYakit(3, 50000), harcamalar: giderler, ...araclar, digerYakitlar: [{ satir: 2, gun: GUN, kart: 'Örnek kart', ekstre: 30000 }] });
  const B = GD.giderEsle({ yakit: eskiYakit(2, 30000), harcamalar: giderler, ...araclar, digerYakitlar: [{ satir: 3, gun: GUN, kart: 'Örnek kart', ekstre: 50000 }] });
  assert.deepEqual([A.durum, A.kayit._row, B.durum, B.kayit._row], ['tam', 7, 'tam', 8]);    // eski kod notla A için 8'i (B'nin gideri) silerdi
  const bilinmiyor = GD.giderEsle({ yakit: eskiYakit(3, 50000), harcamalar: giderler, ...araclar });
  assert.equal(bilinmiyor.durum, 'belirsiz');
  for (const p of [GD.silmePlani(bilinmiyor), GD.duzenlemePlani(bilinmiyor, true)]) assert.equal(p.dur, true);
  assert.equal(GD.duzenlemePlani(bilinmiyor, false).dur, undefined);         // gider güncellenmeyecekse yalnız yakıt düzenlenir
  // Not başka satırdaki ve gidere birebir uyan yakıtı gösteriyorsa engeldir: iki aynı yakıt → durur.
  const ikiz = GD.giderEsle({ yakit: eskiYakit(3, 50000), harcamalar: [eskiGider(7, 50000, 'GARAJ yakıt #2')], ...araclar, digerYakitlar: [{ satir: 2, gun: GUN, kart: 'Örnek kart', ekstre: 50000 }] });
  assert.equal(ikiz.durum, 'yok'); assert.equal(GD.silmePlani(ikiz).gider, null);
});

test('X19 · Eski yol: tek ve birebir eşleşme silinir; aynı gün/kart/tutarda iki aday çoklu; hiç iz yoksa yalnız yakıt', () => {
  const tek = GD.giderEsle({ yakit: eskiYakit(2, 50000), harcamalar: [eskiGider(7, 50000, 'GARAJ yakıt #2'), eskiGider(8, 30000, '')], ...araclar });
  assert.equal(tek.durum, 'tam'); assert.deepEqual(GD.silmePlani(tek), { yakit: true, gider: 7 });
  const coklu = GD.giderEsle({ yakit: eskiYakit(2, 50000), harcamalar: [eskiGider(7, 50000, ''), eskiGider(9, 50000, '')], ...araclar });
  assert.equal(coklu.durum, 'coklu'); assert.equal(GD.silmePlani(coklu).dur, true);
  const yok = GD.giderEsle({ yakit: eskiYakit(2, 50000), harcamalar: [eskiGider(7, 50000, '', { Tarih: GUN - 10 })], ...araclar });
  assert.equal(yok.durum, 'yok'); assert.deepEqual(GD.silmePlani(yok).gider, null);
  const silinmis = GD.giderEsle({ yakit: eskiYakit(2, 50000), harcamalar: [eskiGider(7, 50000, '', { Durum: 'Silindi' })], ...araclar });
  assert.equal(silinmis.durum, 'yok');
});

test('X19 · Eski yol: yazımdan önce yeniden okunan satır değişmişse yazım yapılmaz (satirUyar)', () => {
  const beklenen = eskiGider(7, 50000, 'GARAJ yakıt #2');
  const alanlar = ['Tarih', 'Kategori', 'Kart / hesap', 'Tutar (kart para birimi)'];
  assert.equal(GD.satirUyar({ ...beklenen, 'Tutar (kart para birimi)': '50000' }, beklenen, alanlar), true);
  assert.equal(GD.satirUyar({ ...beklenen, 'Tutar (kart para birimi)': 30000 }, beklenen, alanlar), false);
  assert.equal(GD.satirUyar({ ...beklenen, Kategori: 'Market' }, beklenen, alanlar), false);
});

test('X19 · kisisel.js eski yol: not tek başına bağlantı olarak kullanılmaz, silme ve düzenleme kararı giderEsle planından gelir', async () => {
  const kod = (await import('node:fs')).readFileSync(new URL('../docs/kisisel.js', import.meta.url), 'utf8');
  const fh = kod.slice(kod.indexOf('async function fuelHarcama'), kod.indexOf('function cexpForm'));
  assert.doesNotMatch(fh, /fuelExpenseRef\(o\)\s*===\s*String\(x\._row\)/);
  assert.match(fh, /garajDefterdar/);
  const sil = kod.slice(kod.indexOf("a === 'fuel-sil'"), kod.indexOf("a === 'form-cexp'"));
  assert.match(sil, /silmePlani\(esle\)/); assert.match(sil, /satirHalaAyni\(IDS\.car/); assert.match(sil, /if \(plan\.dur\) throw/);
  const duz = kod.slice(kod.indexOf('async function saveFuel'), kod.indexOf('async function saveOdo'));
  assert.ok(duz.indexOf('duzenlemePlani') < duz.indexOf("await write(IDS.car, cellsFor('Yakıt'"), 'Karar yakıt yazımından önce');
});

// ---------------------------------------------------------------- T10 sentetik · formül aktarımı ve doğrulama
const HF = { '₩ karşılığı': '=R[0]C[-6]*1', 'Ay': '=MONTH(R[0]C[-8])', 'Yıl': '=YEAR(R[0]C[-9])', 'Kontrol': '=IF(R[0]C[-7]>0;1;0)' };
const YF = { 'Litre fiyatı': '=R[0]C[-8]/R[0]C[-9]', 'Ay': '=MONTH(R[0]C[-14])', 'Yıl': '=YEAR(R[0]C[-15])', 'Tutar kontrol': '=R[0]C[-11]-R[0]C[-10]' };
function formulOrtam(n = { h: 1500, y: 600 }) {
  const car = new SahteSheets().sayfa('Yakıt', [...YB, ...Object.keys(YF)], Array.from({ length: n.y }, (_, i) => [GUN - i, 'CAR-DEMO', 'İst', 40, 4500, 'Örnek kart', 4500, 0, '', `YK-eski${String(i).padStart(4, '0')}-0000000001`, '', 1]));
  const fin = new SahteSheets().sayfa('Harcamalar', [...HB, ...Object.keys(HF)], Array.from({ length: n.h }, (_, i) => [GUN - i, 'Market', 'Market', 'Örnek kart', 1000 + i, 'KRW', 'Elle', '', '', `HR-eski${String(i).padStart(4, '0')}-0000000001`, '', 1]));
  car.satirFormulu('Yakıt', 'Litre fiyatı', YF['Litre fiyatı'], o => o['Tutar (₩)'] / o.Litre).satirFormulu('Yakıt', 'Ay', YF.Ay, () => 12).satirFormulu('Yakıt', 'Yıl', YF['Yıl'], () => 2026).satirFormulu('Yakıt', 'Tutar kontrol', YF['Tutar kontrol'], o => o['Tutar (₩)'] - o['Ekstre tutarı (₩)']);
  fin.satirFormulu('Harcamalar', '₩ karşılığı', HF['₩ karşılığı'], o => o['Tutar (kart para birimi)']).satirFormulu('Harcamalar', 'Ay', HF.Ay, () => 12).satirFormulu('Harcamalar', 'Yıl', HF['Yıl'], () => 2026).satirFormulu('Harcamalar', 'Kontrol', HF.Kontrol, o => (o['Tutar (kart para birimi)'] > 0 ? 1 : 0));
  return { car, fin };
}

test('T10 · append formül taşımaz: formül sütunu tanımsızsa yeni satır formülsüz kalır (canlı kopya bulgusu)', async () => {
  const { car, fin } = formulOrtam({ h: 3, y: 3 });
  const sunucu = S.sentetikSunucu({ apiler: { car, fin }, dogrula: GD.istekDogrula });
  await GD.yakitIslemi({ istemci: M.istemci({ gonder: g => sunucu.isle(g), bekle: async () => {} }), oku: async () => ({ yakitlar: car.kayitlar('Yakıt'), harcamalar: fin.kayitlar('Harcamalar') }) }).baslat({ yakit: yakit() });
  const d = await fin.formulDurumu('Harcamalar', [5], Object.keys(HF));
  assert.ok(d.every(h => h.r1c1 === '' && h.kaynakR1c1 !== ''));
});

test('T10 · Açık formül aktarımı: Harcamalar 1502., Yakıt 602. satıra; 8/8 formül doğru uyarlanır ve hesaplanır', async () => {
  const { car, fin } = formulOrtam();
  const sunucu = S.sentetikSunucu({ apiler: { car, fin }, dogrula: GD.istekDogrula, formuller: { car: { 'Yakıt': Object.keys(YF) }, fin: { 'Harcamalar': Object.keys(HF) } } });
  const r = await GD.yakitIslemi({ istemci: M.istemci({ gonder: g => sunucu.isle(g), bekle: async () => {} }), oku: async () => ({ yakitlar: car.kayitlar('Yakıt'), harcamalar: fin.kayitlar('Harcamalar') }) }).baslat({ yakit: yakit() });
  assert.equal(r.durum, 'COMPLETED');
  assert.equal(car.s.get('Yakıt')[601][YB.indexOf('Kimlik')], OP1);         // 602. satır
  assert.equal(fin.s.get('Harcamalar')[1501][HB.indexOf('Kimlik')], GD.giderKimligi(OP1)); // 1502. satır
  const d = [...await car.formulDurumu('Yakıt', [602], Object.keys(YF)), ...await fin.formulDurumu('Harcamalar', [1502], Object.keys(HF))];
  assert.equal(d.length, 8);
  assert.equal(d.filter(h => h.r1c1 && h.r1c1 === h.kaynakR1c1 && !String(h.deger).startsWith('#')).length, 8);
  assert.deepEqual(d.map(h => h.deger), [112.5, 12, 2026, 0, 4500, 12, 2026, 1]);
});

test('T10 · Formül doğrulanamazsa FORMUL_BEKLIYOR: kayıt bir kez yazılır, sıradaki yürütme formülü tamamlar', async () => {
  const { car, fin } = formulOrtam({ h: 5, y: 5 });
  const sunucu = S.sentetikSunucu({ apiler: { car, fin }, formuller: { fin: { 'Harcamalar': Object.keys(HF) } } });
  const A = M.istemci({ gonder: g => sunucu.isle(g), bekle: async () => {}, deneme: 1 });
  const gider = { ...GD.giderOlustur({ ...yakit(), 'Bağlantı': GD.giderKimligi(OP1) }, HB) };
  fin.formulBozuk = true;
  await assert.rejects(A.ekle('fin', 'Harcamalar', gider), e => e.kod === 'FORMUL_BEKLIYOR' && e.hatalar.every(h => h.neden === 'formül uyarlanmadı'));
  assert.equal(fin.cagri.ekle, 1);
  fin.formulBozuk = false;
  const satir = fin.s.get('Harcamalar').findIndex(r => r[HB.indexOf('Kimlik')] === gider.Kimlik) + 1;
  HB.length; for (const c of Object.keys(HF)) fin.s.get('Harcamalar')[satir - 1][[...HB, ...Object.keys(HF)].indexOf(c)] = undefined; // bozuk formüller temizlendi
  await M.istemci({ gonder: g => sunucu.isle(g), bekle: async () => {} }).durum();   // sıradaki yürütme
  const d = await fin.formulDurumu('Harcamalar', [satir], Object.keys(HF));
  assert.ok(d.every(h => h.r1c1 === h.kaynakR1c1), JSON.stringify(d));
  assert.equal((await A.bekleyenleriGonder()).gonderildi, 1);
  assert.equal(fin.cagri.ekle, 1);
});

test('T10 · Kaynak formül yoksa (ilk satır) aktarım doğrulanamaz: FORMUL_BEKLIYOR, neden açık', async () => {
  const car = new SahteSheets().sayfa('Yakıt', YB), fin = new SahteSheets().sayfa('Harcamalar', [...HB, '₩ karşılığı']);
  const sunucu = S.sentetikSunucu({ apiler: { car, fin }, formuller: { fin: { 'Harcamalar': ['₩ karşılığı'] } } });
  const gider = GD.giderOlustur({ ...yakit(), 'Bağlantı': GD.giderKimligi(OP1) }, HB);
  const y = await sunucu.isle({ sozlesme: 1, istekNo: 'x', islem: 'ekle', tablo: 'fin', sayfa: 'Harcamalar', kayitlar: [gider] });
  assert.equal(y.kod, 'FORMUL_BEKLIYOR'); assert.equal(y.ek.hatalar[0].neden, 'kaynak formül yok');
});

// ---------------------------------------------------------------- Eski kayıtların göçü
const gocAraclari = { kartAnahtar: araclar.kartAnahtar, gunOf: o => o.Tarih, tutarOf: o => Number(o['Tutar (kart para birimi)']), ekstreOf: o => Number(o['Ekstre tutarı (₩)']) };
function eskiTablolar() {
  const YE = ['Tarih', 'İstasyon', 'Litre', 'Tutar (₩)', 'Kart', 'Ekstre tutarı (₩)'];
  const HE = ['Tarih', 'Açıklama / işyeri', 'Kategori', 'Kart / hesap', 'Tutar (kart para birimi)', 'Not'];
  const car = new SahteSheets().sayfa('Yakıt', YE, [
    [GUN, 'A', 40, 50000, 'Örnek kart', 50000],       // 2: gideri var, birebir
    [GUN, 'B', 30, 30000, 'Örnek kart', 30000],       // 3: gideri var, birebir
    [GUN - 3, 'C', 20, 20000, 'Örnek kart', 20000],   // 4: gider istenmemiş
    [GUN - 5, 'D', 20, 25000, 'Örnek kart', 25000],   // 5: notlu ama tutar tutmuyor → incele
  ]);
  const fin = new SahteSheets().sayfa('Harcamalar', HE, [
    [GUN, 'A', 'Yakıt', 'Örnek kart', 50000, 'GARAJ yakıt #3'],   // not yanlış satırı gösteriyor (sıralama sonrası)
    [GUN, 'B', 'Yakıt', 'Örnek kart', 30000, 'GARAJ yakıt #2'],
    [GUN, 'Market', 'Market', 'Örnek kart', 50000, ''],
    [GUN - 5, 'D', 'Yakıt', 'Örnek kart', 26000, 'GARAJ yakıt #5'],
  ]);
  return { car, fin, YE, HE };
}
const tabloOku = (t, sayfa) => ({ basliklar: t.s.get(sayfa)[0].slice(), satirlar: t.kayitlar(sayfa).map((o, i) => ({ ...o, _satir: i + 2 })) });
let sira = 0;
const sabitKimlik = onek => `${onek}-goc${String(++sira).padStart(5, '0')}-0000000001`;

test('Göç · Kuru çalıştırma: sütunlar sona, kimlik her dolu satıra, bağlantı yalnız birebir eşleşmede; belirsiz incelemeye', () => {
  const { car, fin } = eskiTablolar();
  const plan = gocPlani({ yakit: tabloOku(car, 'Yakıt'), harcamalar: tabloOku(fin, 'Harcamalar'), ...gocAraclari, kimlikUret: sabitKimlik });
  assert.deepEqual(plan.sutunlar, { 'Yakıt': ['Durum', 'Kimlik', 'Bağlantı', 'Sürüm'], 'Harcamalar': ['Durum', 'Kimlik', 'Bağlantı', 'Sürüm'] });
  assert.equal(plan.kimlik.length, 8);
  assert.deepEqual(plan.baglanti.map(b => [b.yakit.satir, b.gider.satir]), [[2, 2], [3, 3]]);   // notlar değil tarih/kart/tutar
  assert.deepEqual(plan.incele.map(x => [x.tur, x.satir]), [['belirsiz', 5]]);
  assert.equal(car.cagri.guncelle + fin.cagri.guncelle, 0);                  // kuru çalıştırma yazmaz
});

test('Göç · Uygulama ve doğrulama: kimlik ve bağlantılar yazılır, ikinci plan boş; sonra kimlikle silme sıralamadan etkilenmez', async () => {
  const { car, fin } = eskiTablolar();
  const plan = gocPlani({ yakit: tabloOku(car, 'Yakıt'), harcamalar: tabloOku(fin, 'Harcamalar'), ...gocAraclari, kimlikUret: sabitKimlik });
  const rapor = await gocUygula({ apiler: { 'Yakıt': car, 'Harcamalar': fin }, plan });
  assert.deepEqual([rapor.sutun, rapor.kimlik, rapor.baglanti, rapor.atlanan.length], [8, 8, 2, 0]);
  const ikinci = gocPlani({ yakit: tabloOku(car, 'Yakıt'), harcamalar: tabloOku(fin, 'Harcamalar'), ...gocAraclari, kimlikUret: sabitKimlik });
  assert.deepEqual([ikinci.kimlik.length, ikinci.baglanti.length, ikinci.ozet.sutun], [0, 0, 0]);
  const [yA] = car.kayitlar('Yakıt'), gA = fin.kayitlar('Harcamalar')[0];
  assert.deepEqual([gA['Bağlantı'], yA['Bağlantı'], yA['Sürüm']], [yA.Kimlik, gA.Kimlik, 1]);
  assert.ok(!car.kayitlar('Yakıt')[2]['Bağlantı']);                         // gider istenmemiş yakıt işaretsiz
  assert.ok(!fin.kayitlar('Harcamalar')[3]['Bağlantı']);                    // belirsiz eşleşme bağlanmadı
  car.sirala('Yakıt', 'İstasyon', false); fin.sirala('Harcamalar', 'Açıklama / işyeri', false);
  const e = GD.giderEsle({ yakit: { satir: 99, gun: GUN, kart: 'Örnek kart', ekstre: 50000, kimlik: yA.Kimlik }, harcamalar: fin.kayitlar('Harcamalar'), basliklar: fin.s.get('Harcamalar')[0], ...araclar });
  assert.equal(e.durum, 'tam'); assert.equal(e.kayit.Kimlik, gA.Kimlik);
});

test('Göç · Plan ile uygulama arasında satır değişirse o satır atlanır; iki yakıtın aynı gideri incelemeye düşer', async () => {
  const { car, fin } = eskiTablolar();
  const plan = gocPlani({ yakit: tabloOku(car, 'Yakıt'), harcamalar: tabloOku(fin, 'Harcamalar'), ...gocAraclari, kimlikUret: sabitKimlik });
  fin.s.get('Harcamalar')[1][4] = 50001;                                     // A'nın gideri planlamadan sonra elle değişti
  const rapor = await gocUygula({ apiler: { 'Yakıt': car, 'Harcamalar': fin }, plan });
  assert.ok(rapor.atlanan.some(a => a.neden === 'Satır plandan sonra değişti'));
  assert.ok(!fin.kayitlar('Harcamalar')[0].Kimlik);
  assert.ok(!fin.kayitlar('Harcamalar')[0]['Bağlantı']);
  const { car: c2, fin: f2 } = eskiTablolar();
  c2.s.get('Yakıt')[2] = c2.s.get('Yakıt')[1].slice();                       // iki yakıt aynı gün/kart/tutar → aynı gidere iki aday
  const p2 = gocPlani({ yakit: tabloOku(c2, 'Yakıt'), harcamalar: tabloOku(f2, 'Harcamalar'), ...gocAraclari, kimlikUret: sabitKimlik });
  assert.ok(p2.incele.some(x => x.tur === 'cift-sahip' || x.tur === 'coklu'), JSON.stringify(p2.incele));
  assert.ok(!p2.baglanti.some(b => b.gider.satir === 2));
});
