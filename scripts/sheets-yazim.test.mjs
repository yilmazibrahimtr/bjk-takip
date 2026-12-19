// ERGENEKON İP-2a · Kimlikli yazım katmanı testleri (ERG-20, 61, 62, 74).
// Gerçek tablo kullanılmaz: Sheets davranışını taklit eden bellek içi bir sahte tablo, yapay kayıtlar.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import test from 'node:test';

const require = createRequire(import.meta.url);
const Y = require('../docs/sheets-yazim.js');

// ---------------------------------------------------------------- Sahte Sheets
const harfIdx = h => [...h].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
function aralikCoz(a) {
  const m = /^'((?:[^']|'')+)'!(.+)$/.exec(a); if (!m) throw Error('aralık: ' + a);
  const r = /^([A-Z]+)?(\d+)?(?::([A-Z]+)?(\d+)?)?$/.exec(m[2]); if (!r) throw Error('aralık: ' + a);
  const tek = !m[2].includes(':');
  return {
    ad: m[1].replace(/''/g, "'"),
    c1: r[1] ? harfIdx(r[1]) : 0, r1: r[2] ? +r[2] : 1,
    c2: tek ? (r[1] ? harfIdx(r[1]) : Infinity) : (r[3] ? harfIdx(r[3]) : Infinity),
    r2: tek ? (r[2] ? +r[2] : Infinity) : (r[4] ? +r[4] : Infinity),
  };
}
const agHatasi = () => Object.assign(Error('ağ bağlantısı koptu'), { belirsiz: true });
const httpHatasi = d => Object.assign(Error('HTTP ' + d), { durum: d });

class SahteSheets {
  constructor() { this.s = new Map(); this.f = new Map(); this.plan = []; this.cagri = { oku: 0, ekle: 0, guncelle: 0, islem: 0 }; this.okumaSonrasi = null; this.yazimOncesi = null; this.defter = []; }
  // "_TAMGA İşlem" defteri: eklemeler sunucuda sıraya girer (Sheets append davranışı).
  async islemOku() { await null; if (this.#plan('islemOku') === 'yazilmadi') throw agHatasi(); return this.defter.map(r => r.slice()); }
  async islemEkle(values) {
    this.cagri.islem++; await null;
    const p = this.#plan('islem');
    if (p === 'yazilmadi') throw agHatasi();
    if (p === 'kesin') throw httpHatasi(400);
    this.defter.push(...values.map(r => r.slice()));
    if (p === 'yanit-kaybi') throw agHatasi();
    return {};
  }
  sayfa(ad, basliklar, satirlar = []) { this.s.set(ad, [basliklar.slice(), ...satirlar.map(r => r.slice())]); return this; }
  /** ARRAYFORMULA benzeri hesaplanan sütun: hücre hiç yazılmadıysa hesaplanır; '' yazıldıysa taşma bozulur. */
  formul(ad, sutun, fn) { this.f.set(ad, { sutun, fn }); return this; }
  hataEkle(islem, tur) { this.plan.push({ islem, tur }); }
  #plan(islem) { const p = this.plan[0]; if (p && p.islem === islem) { this.plan.shift(); return p.tur; } return null; }
  #hucre(ad, r, c) {
    const t = this.s.get(ad), satir = t[r - 1] || [], v = satir[c];
    const f = this.f.get(ad);
    if (f && r > 1 && t[0][c] === f.sutun) {
      const dolu = satir.some((x, j) => j !== c && x !== undefined && x !== null && x !== '');
      if (!dolu) return v ?? '';
      if (v === '') return 'ENGELLENDI';
      if (v === undefined || v === null) { const o = {}; t[0].forEach((h, j) => { o[h] = satir[j]; }); return f.fn(o); }
    }
    return v ?? '';
  }
  async oku(aralik) {
    this.cagri.oku++; await null;
    if (this.#plan('oku') === 'yazilmadi') throw agHatasi();
    const a = aralikCoz(aralik), t = this.s.get(a.ad); if (!t) throw httpHatasi(400);
    const genis = Math.max(...t.map(r => r.length), 0);
    const out = [];
    for (let r = a.r1; r <= Math.min(a.r2, t.length); r++) {
      const satir = []; for (let c = a.c1; c <= Math.min(a.c2, genis - 1); c++) satir.push(this.#hucre(a.ad, r, c));
      while (satir.length && satir[satir.length - 1] === '') satir.pop();
      out.push(satir);
    }
    while (out.length && !out[out.length - 1].length) out.pop();
    if (this.okumaSonrasi && a.r2 === Infinity && a.r1 === 1 && a.c2 > 0) { const h = this.okumaSonrasi; this.okumaSonrasi = null; h(this); }
    return out;
  }
  #sonDolu(t) { let n = t.length; while (n > 1 && !(t[n - 1] || []).some(x => x !== undefined && x !== null && x !== '')) n--; return n; }
  async ekle(aralik, values) {
    this.cagri.ekle++; await null;
    const p = this.#plan('ekle');
    if (p === 'yazilmadi') throw agHatasi();
    if (p === 'kesin') throw httpHatasi(400);
    const a = aralikCoz(aralik), t = this.s.get(a.ad), son = this.#sonDolu(t);
    const yeni = values.map(r => r.map(v => (v === null ? undefined : v)));
    t.splice(son, 0, ...yeni);                                  // INSERT_ROWS: hiçbir satırın üzerine yazılmaz
    const sonuc = { updatedRange: `'${a.ad}'!A${son + 1}:${son + values.length}` };
    if (p === 'yanit-kaybi') throw agHatasi();                  // sunucu yazdı, yanıt kayboldu
    return sonuc;
  }
  async guncelle(data) {
    this.cagri.guncelle++; await null;
    const p = this.#plan('guncelle');
    if (p === 'yazilmadi') throw agHatasi();
    if (p === 'kesin') throw httpHatasi(400);
    if (this.yazimOncesi) { const h = this.yazimOncesi; this.yazimOncesi = null; h(this); } // istek yoldayken tablo değişti
    for (const { range, values } of data) {
      const a = aralikCoz(range), t = this.s.get(a.ad);
      while (t.length < a.r1) t.push([]);
      if (values[0][0] !== null) t[a.r1 - 1][a.c1] = values[0][0];
    }
    if (p === 'yanit-kaybi') throw agHatasi();
    return {};
  }
  sirala(ad, sutun, azalan = true) {
    const t = this.s.get(ad), i = t[0].indexOf(sutun), govde = t.slice(1);
    govde.sort((x, y) => (azalan ? -1 : 1) * (String(x[i] ?? '').localeCompare(String(y[i] ?? ''), 'tr', { numeric: true })));
    t.splice(1, govde.length, ...govde);
  }
  kayitlar(ad) { const t = this.s.get(ad); return t.slice(1).map(r => Object.fromEntries(t[0].map((h, j) => [h, r[j]]))); }
  hucreler(ad) { const t = this.s.get(ad); return t.slice(1).map((r, i) => Object.fromEntries(t[0].map((h, j) => [h, this.#hucre(ad, i + 2, j)]))); }
}

// Belirsiz eklemeden sonra bekleme süresini sınamak için elle ilerletilen saat (karar B: kurulum güncellemesi).
const saatKur = () => { const c = { t: 1.8e12 }; c.saat = () => c.t; c.ilerle = (ms = Y.BEKLEME + 1) => { c.t += ms; }; return c; };
const H_BASLIK = ['Tarih', 'Açıklama / işyeri', 'Kategori', 'Kart / hesap', 'Tutar (kart para birimi)', 'Not', '₩ karşılığı', 'Durum', 'Kimlik', 'Bağlantı'];
const katman = (tablo, ek = {}) => Y.olustur({ api: tablo, bekle: async () => {}, ...ek });
const harcama = (kimlik, tutar, ek = {}) => ({ Kimlik: kimlik, Tarih: Y.tarihSeri('2026-12-19'), 'Açıklama / işyeri': 'Örnek market', Kategori: 'Market', 'Kart / hesap': 'Örnek kart', 'Tutar (kart para birimi)': tutar, ...ek });
let sayac = 0;
const k = (o = 'HR') => `${o}-${(1700000000000 + ++sayac).toString(36)}-${String(sayac).padStart(10, '0')}`;
function harcamaTablosu(n, ek = {}) {
  const satirlar = Array.from({ length: n }, (_, i) => [46000 + (i % 30), 'Kayıt ' + (i + 1), 'Market', 'Örnek kart', 1000 + i, '', undefined, '', `HR-eski-${String(i + 1).padStart(6, '0')}`, '']);
  const t = new SahteSheets().sayfa('Harcamalar', H_BASLIK, satirlar).formul('Harcamalar', '₩ karşılığı', o => (+o['Tutar (kart para birimi)'] || 0) * 1);
  if (ek.formulSon) for (let i = satirlar.length; i < ek.formulSon; i++) t.s.get('Harcamalar').push([]);
  return t;
}
const say = (t, ad, kosul) => t.kayitlar(ad).filter(kosul).length;
const eskiSayisi = t => say(t, 'Harcamalar', o => String(o['Açıklama / işyeri'] || '').startsWith('Kayıt '));

// ---------------------------------------------------------------- T1–T9
test('T1 · 2.000 kayıt + iki ekleme + bir tekrar = 2.002; kayıp ve mükerrer yok', async () => {
  const t = harcamaTablosu(2000), y = katman(t);
  const A = k(), B = k();
  assert.equal((await y.ekle('Harcamalar', harcama(A, 111))).durum, 'eklendi');
  t.hataEkle('ekle', 'yanit-kaybi');                                   // B yazıldı ama yanıt kayboldu
  assert.equal((await y.ekle('Harcamalar', harcama(B, 222))).durum, 'uzlasildi');
  assert.equal((await y.ekle('Harcamalar', harcama(B, 222))).durum, 'zaten-var'); // kullanıcı tekrar gönderdi
  assert.equal(t.kayitlar('Harcamalar').length, 2002);
  assert.equal(eskiSayisi(t), 2000);
  assert.equal(say(t, 'Harcamalar', o => o.Kimlik === A), 1);
  assert.equal(say(t, 'Harcamalar', o => o.Kimlik === B), 1);
  assert.equal(t.cagri.ekle, 2);
});

test('T1b · Günlük kaybolsa da (yeni oturum) tekrar, ön denetimle mükerrer üretmez', async () => {
  const t = harcamaTablosu(2000), B = k();
  t.hataEkle('ekle', 'yanit-kaybi');
  await katman(t, { deneme: 1 }).ekle('Harcamalar', harcama(B, 222)).catch(e => assert.equal(e.kod, 'BELIRSIZ'));
  const yeniOturum = katman(t, { onKontrol: true });                    // günlük boş, ön denetim açık
  assert.equal((await yeniOturum.ekle('Harcamalar', harcama(B, 222))).durum, 'uzlasildi');
  assert.equal(say(t, 'Harcamalar', o => o.Kimlik === B), 1);
});

test('T2 · Çift dokunuş: aynı kimlikle eşzamanlı iki gönderim tek satır ve tek çağrı', async () => {
  const t = harcamaTablosu(10), y = katman(t), A = k();
  const [r1, r2] = await Promise.all([y.ekle('Harcamalar', harcama(A, 5)), y.ekle('Harcamalar', harcama(A, 5))]);
  assert.deepEqual([r1.durum, r2.durum], ['eklendi', 'eklendi']);
  assert.equal(say(t, 'Harcamalar', o => o.Kimlik === A), 1);
  assert.equal(t.cagri.ekle, 1);
  assert.equal((await y.ekle('Harcamalar', harcama(A, 5))).durum, 'zaten-var');
});

test('T3 · İki cihaz aynı anda farklı kayıt ekler; ikisi de korunur', async () => {
  const t = harcamaTablosu(1200), telefon = katman(t), ikinci = katman(t);
  const A = k(), B = k();
  await Promise.all([telefon.ekle('Harcamalar', harcama(A, 1)), ikinci.ekle('Harcamalar', harcama(B, 2))]);
  assert.equal(t.kayitlar('Harcamalar').length, 1202);
  assert.equal(say(t, 'Harcamalar', o => o.Kimlik === A || o.Kimlik === B), 2);
  assert.equal(eskiSayisi(t), 1200);
});

test('T4 · Sunucu yazdı, yanıt kayboldu: uzlaştırma yeniden göndermez', async () => {
  const t = harcamaTablosu(50), y = katman(t), A = k();
  t.hataEkle('ekle', 'yanit-kaybi');
  assert.equal((await y.ekle('Harcamalar', harcama(A, 9))).durum, 'uzlasildi');
  assert.equal(t.cagri.ekle, 1);
  assert.equal(say(t, 'Harcamalar', o => o.Kimlik === A), 1);
});

test('T5 · Sunucu yazmadı, yanıt kayboldu: bekleme süresinden sonra aynı kimlikle yeniden gönderilir, tek satır', async () => {
  const t = harcamaTablosu(50), c = saatKur(), y = katman(t, { saat: c.saat }), A = k();
  t.hataEkle('ekle', 'yazilmadi');
  await assert.rejects(y.ekle('Harcamalar', harcama(A, 9)), e => e.kod === 'BELIRSIZ');  // boş okuma tek başına izin vermez (D2)
  assert.equal(t.cagri.ekle, 1);
  await assert.rejects(y.ekle('Harcamalar', harcama(A, 9)), e => e.kod === 'BELIRSIZ');  // süre dolmadan tekrar da gönderilmez
  c.ilerle();
  assert.equal((await y.ekle('Harcamalar', harcama(A, 9))).durum, 'eklendi');
  assert.equal(t.cagri.ekle, 2);
  assert.equal(say(t, 'Harcamalar', o => o.Kimlik === A), 1);
});

test('T6 · İçeride kısmen dolu satır ve 3 parçalı kayıt: eski satırlara dokunulmaz (ERG-61)', async () => {
  const t = harcamaTablosu(500), tb = t.s.get('Harcamalar');
  tb[301][0] = ''; tb[301][5] = 'elle bırakılmış not';                 // satır 302: Tarih silinmiş, Not kalmış
  const once = JSON.stringify(t.kayitlar('Harcamalar'));
  const kok = k(), parcalar = [1, 2, 3].map(n => harcama(Y.parcaKimligi(kok, n), n * 10, { Bağlantı: 'Q-ornek01-0000000001' }));
  await katman(t).ekle('Harcamalar', parcalar);
  const sonra = t.kayitlar('Harcamalar');
  assert.equal(JSON.stringify(sonra.slice(0, 500)), once);              // ilk 500 satır bayt bayt aynı
  assert.equal(sonra[300].Not, 'elle bırakılmış not');
  assert.deepEqual(sonra.slice(500).map(o => o.Kimlik), [1, 2, 3].map(n => `${kok}#${n}`));
});

test('T7 · Yarım onay: kuyruk güncellemesi düştü, yeniden onay harcamayı ikinci kez yazmaz', async () => {
  const Q = 'Q-ornek01-0000000002';
  const t = harcamaTablosu(20).sayfa('Onay kuyruğu', ['Kimlik', 'Tarih', 'Tutar', 'Durum'], [[Q, 46010, 30, 'Onay bekliyor']]);
  const onayla = async y => {
    await y.ekle('Harcamalar', [harcama(Y.parcaKimligi(Q, 1), 10, { Bağlantı: Q }), harcama(Y.parcaKimligi(Q, 2), 20, { Bağlantı: Q })]);
    await y.guncelle('Onay kuyruğu', Q, { Durum: 'Onaylandı' }, { beklenen: { Durum: 'Onay bekliyor' } });
  };
  const y = katman(t);
  t.plan.push({ islem: 'guncelle', tur: 'kesin' });
  await assert.rejects(onayla(y), e => e.kod === 'KESIN_HATA');
  assert.equal(say(t, 'Harcamalar', o => o.Bağlantı === Q), 2);
  assert.equal(t.kayitlar('Onay kuyruğu')[0].Durum, 'Onay bekliyor');
  await onayla(y);                                                       // aynı oturumda yeniden onay
  await onayla(katman(t, { onKontrol: true }));                          // başka oturumda bir kez daha
  assert.equal(say(t, 'Harcamalar', o => o.Bağlantı === Q), 2);
  assert.equal(t.kayitlar('Onay kuyruğu')[0].Durum, 'Onaylandı');
});

test('T8 · Okumadan sonra tablo sıralandı: güncelleme kimlikle doğru kayda gider; değişmişse çakışma', async () => {
  const t = harcamaTablosu(300), y = katman(t), A = k(), B = k();
  await y.ekle('Harcamalar', [harcama(A, 100), harcama(B, 200)]);
  t.sirala('Harcamalar', 'Tutar (kart para birimi)');
  await y.guncelle('Harcamalar', A, { Kategori: 'Ev' }, { beklenen: { 'Tutar (kart para birimi)': 100 } });
  const kay = t.kayitlar('Harcamalar');
  assert.equal(kay.find(o => o.Kimlik === A).Kategori, 'Ev');
  assert.equal(kay.find(o => o.Kimlik === B).Kategori, 'Market');
  assert.equal(kay.filter(o => o.Kategori === 'Ev').length, 1);
  const diger = katman(t);
  await diger.guncelle('Harcamalar', B, { 'Tutar (kart para birimi)': 250 });   // başka cihaz tutarı değiştirdi
  const once = JSON.stringify(t.kayitlar('Harcamalar'));
  await assert.rejects(y.guncelle('Harcamalar', B, { Kategori: 'Ev' }, { beklenen: { 'Tutar (kart para birimi)': 200 } }), e => e.kod === 'CAKISMA');
  assert.equal(JSON.stringify(t.kayitlar('Harcamalar')), once);
});

test('T9 · Silme durum işaretidir: formül, satır sayısı ve diğer hücreler korunur (ERG-62)', async () => {
  const t = harcamaTablosu(40), y = katman(t), A = k();
  await y.ekle('Harcamalar', harcama(A, 700));
  const once = t.hucreler('Harcamalar');
  await y.sil('Harcamalar', A, { beklenen: { 'Tutar (kart para birimi)': 700 } });
  const sonra = t.hucreler('Harcamalar');
  assert.equal(sonra.length, once.length);
  const s = sonra.find(o => o.Kimlik === A), o = once.find(x => x.Kimlik === A);
  assert.equal(s.Durum, 'Silindi');
  assert.equal(s['₩ karşılığı'], 700);
  for (const h of H_BASLIK.filter(h => h !== 'Durum')) assert.deepEqual(s[h], o[h], h);
  assert.equal(sonra.filter(x => Object.values(x).every(v => v === '')).length, 0);
  assert.equal((await y.sil('Harcamalar', A)).durum, 'degismedi');       // tekrar silme zararsız
});

// ---------------------------------------------------------------- T11–T12 · Yakıt ve gideri (ERG-74, X19)
const Y_BASLIK = ['Tarih', 'İstasyon', 'Litre', 'Tutar', 'Kart', 'Durum', 'Kimlik'];
function yakitTablosu() {
  const t = new SahteSheets().sayfa('Yakıt', Y_BASLIK).sayfa('Harcamalar', H_BASLIK).formul('Harcamalar', '₩ karşılığı', o => +o['Tutar (kart para birimi)'] || 0);
  return t;
}
async function yakitEkle(y, tarih, tutar, ek = {}) {
  const yk = k('YK'), hr = k('HR');
  await y.ekle('Yakıt', { Kimlik: yk, Tarih: Y.tarihSeri(tarih), İstasyon: 'Örnek istasyon', Litre: 40, Tutar: tutar, Kart: 'Örnek kart' });
  if (ek.gider !== false) await y.ekle('Harcamalar', harcama(hr, tutar, { Tarih: Y.tarihSeri(tarih), Kategori: 'Yakıt', Bağlantı: yk }));
  return { yk, hr };
}

test('T11 · Yakıt sayfası sıralandıktan sonra silme doğru yakıtı ve doğru gideri işaretler (X19)', async () => {
  const t = yakitTablosu(), y = katman(t);
  const a = await yakitEkle(y, '2026-12-10', 82000), b = await yakitEkle(y, '2026-12-10', 82000); // aynı gün, aynı tutar
  const c = await yakitEkle(y, '2026-12-01', 60000);
  t.sirala('Yakıt', 'Tarih'); t.sirala('Harcamalar', 'Tarih', false);
  await y.bagliSil({ sayfa: 'Yakıt', kimlik: b.yk }, 'Harcamalar', { kaynakBeklenen: { Tutar: 82000 }, hedefBeklenen: { 'Tutar (kart para birimi)': 82000 } });
  const yk = t.kayitlar('Yakıt'), hr = t.kayitlar('Harcamalar');
  assert.equal(yk.find(o => o.Kimlik === b.yk).Durum, 'Silindi');
  assert.equal(hr.find(o => o.Kimlik === b.hr).Durum, 'Silindi');
  for (const x of [a, c]) {
    assert.notEqual(yk.find(o => o.Kimlik === x.yk).Durum, 'Silindi');
    assert.notEqual(hr.find(o => o.Kimlik === x.hr).Durum, 'Silindi');
  }
  assert.equal(yk.length, 3); assert.equal(hr.length, 3);
  assert.equal(t.cagri.guncelle, 1);                                     // iki kayıt tek istekte
});

test('T12 · Bağlantı yok, birden fazla bağlantı ya da yinelenen kimlik: yakıt ve gider İKİSİ DE korunur', async () => {
  const t = yakitTablosu(), y = katman(t);
  const yalniz = await yakitEkle(y, '2026-12-05', 50000, { gider: false });
  const cift = await yakitEkle(y, '2026-12-06', 70000);
  await y.ekle('Harcamalar', harcama(k(), 70000, { Kategori: 'Yakıt', Bağlantı: cift.yk })); // ikinci bağlı gider
  const tekrar = await yakitEkle(y, '2026-12-07', 30000);
  t.s.get('Yakıt').push([46000, 'kopya', 40, 30000, 'Örnek kart', '', tekrar.yk]);             // aynı kimlik iki satırda
  const once = JSON.stringify([t.kayitlar('Yakıt'), t.kayitlar('Harcamalar')]);
  const g0 = t.cagri.guncelle;
  await assert.rejects(y.bagliSil({ sayfa: 'Yakıt', kimlik: yalniz.yk }, 'Harcamalar'), e => e.kod === 'BAGLANTI_YOK');
  await assert.rejects(y.bagliSil({ sayfa: 'Yakıt', kimlik: cift.yk }, 'Harcamalar'), e => e.kod === 'BAGLANTI_COKLU');
  await assert.rejects(y.bagliSil({ sayfa: 'Yakıt', kimlik: tekrar.yk }, 'Harcamalar'), e => e.kod === 'COKLU_ESLESME');
  await assert.rejects(y.bagliSil({ sayfa: 'Yakıt', kimlik: k('YK') }, 'Harcamalar'), e => e.kod === 'BULUNAMADI');
  await assert.rejects(y.bagliIslem({ kaynak: { sayfa: 'Yakıt', kimlik: cift.yk, degisenler: { Tutar: 1 } }, hedef: { sayfa: 'Harcamalar', degisenler: { 'Tutar (kart para birimi)': 1 } } }), e => e.kod === 'BAGLANTI_COKLU');
  await assert.rejects(y.bagliSil({ sayfa: 'Yakıt', kimlik: 7 }, 'Harcamalar'), e => e.kod === 'KIMLIK_GECERSIZ'); // satır numarası kimlik değildir
  assert.equal(t.cagri.guncelle, g0);                                    // hiçbir yazım isteği gitmedi
  assert.equal(JSON.stringify([t.kayitlar('Yakıt'), t.kayitlar('Harcamalar')]), once);
});

test('T12b · Bağlı düzenlemede beklenen değer uymuyorsa iki kayıt da değişmez', async () => {
  const t = yakitTablosu(), y = katman(t), a = await yakitEkle(y, '2026-12-08', 40000);
  await assert.rejects(y.bagliIslem({ kaynak: { sayfa: 'Yakıt', kimlik: a.yk, degisenler: { Tutar: 41000 }, beklenen: { Tutar: 39000 } },
    hedef: { sayfa: 'Harcamalar', degisenler: { 'Tutar (kart para birimi)': 41000 } } }), e => e.kod === 'CAKISMA');
  assert.equal(t.kayitlar('Yakıt')[0].Tutar, 40000);
  assert.equal(t.kayitlar('Harcamalar')[0]['Tutar (kart para birimi)'], 40000);
  await y.bagliIslem({ kaynak: { sayfa: 'Yakıt', kimlik: a.yk, degisenler: { Tutar: 41000 }, beklenen: { Tutar: 40000 } },
    hedef: { sayfa: 'Harcamalar', degisenler: { 'Tutar (kart para birimi)': 41000 } } });
  assert.equal(t.kayitlar('Yakıt')[0].Tutar, 41000);
  assert.equal(t.kayitlar('Harcamalar')[0]['Tutar (kart para birimi)'], 41000);
});

// ---------------------------------------------------------------- Eşzamanlılık ve kayıp yanıt
test('Bağlı silmenin yanıtı kayboldu: yeniden deneme uzlaşır, ikinci yazım yapmaz', async () => {
  const t = yakitTablosu(), y = katman(t), a = await yakitEkle(y, '2026-12-09', 55000);
  t.hataEkle('guncelle', 'yanit-kaybi');
  assert.equal((await y.bagliSil({ sayfa: 'Yakıt', kimlik: a.yk }, 'Harcamalar')).durum, 'degismedi');
  assert.equal(t.cagri.guncelle, 1);
  assert.equal(t.kayitlar('Yakıt')[0].Durum, 'Silindi');
  assert.equal(t.kayitlar('Harcamalar')[0].Durum, 'Silindi');
});

test('İki cihaz aynı kaydı aynı anda güncellerse ikincisi çakışma alır', async () => {
  const t = harcamaTablosu(5), A = k(); await katman(t).ekle('Harcamalar', harcama(A, 10));
  const r = await Promise.allSettled([
    katman(t).guncelle('Harcamalar', A, { 'Tutar (kart para birimi)': 11 }, { beklenen: { 'Tutar (kart para birimi)': 10 } }),
    katman(t).guncelle('Harcamalar', A, { 'Tutar (kart para birimi)': 12 }, { beklenen: { 'Tutar (kart para birimi)': 10 } }),
  ]);
  // Sheets koşullu yazım sunmaz: aynı anda okuyan iki cihazın ikisi de geçebilir; ardışık olan ikincisi çakışma alır.
  const sirali = katman(t);
  await assert.rejects(sirali.guncelle('Harcamalar', A, { Kategori: 'Ev' }, { beklenen: { 'Tutar (kart para birimi)': 10 } }), e => e.kod === 'CAKISMA');
  assert.ok(r.every(x => x.status === 'fulfilled' || x.reason.kod === 'CAKISMA'));
});

test('Okuma ile yazma arasında satır kayarsa yazım sonrası denetim KAYMA bildirir', async () => {
  const t = harcamaTablosu(20), y = katman(t), A = k();
  await y.ekle('Harcamalar', harcama(A, 33));
  t.okumaSonrasi = tb => tb.sirala('Harcamalar', 'Tutar (kart para birimi)', false); // A en üste kayar
  await assert.rejects(y.guncelle('Harcamalar', A, { Kategori: 'Ev' }), e => e.kod === 'KAYMA');
});

test('Denemeler tükenince BELIRSIZ; günlük sonra uzlaştırır ya da gönderir', async () => {
  const t = harcamaTablosu(30), gunluk = Y.bellekGunlugu(), c = saatKur();
  const y = katman(t, { gunluk, deneme: 2, saat: c.saat }), A = k(), B = k();
  t.hataEkle('ekle', 'yanit-kaybi'); t.hataEkle('oku', 'yazilmadi');     // A yazıldı ama uzlaştırma okuması da düştü
  await assert.rejects(y.ekle('Harcamalar', harcama(A, 1)), e => e.kod === 'BELIRSIZ' || e.belirsiz);
  t.plan.length = 0;
  t.hataEkle('ekle', 'yazilmadi');                                         // B hiç yazılmadı
  await assert.rejects(y.ekle('Harcamalar', harcama(B, 2)), e => e.kod === 'BELIRSIZ');
  const erken = await katman(t, { gunluk, saat: c.saat }).bekleyenleriUzlastir();
  assert.equal(say(t, 'Harcamalar', o => o.Kimlik === B), 0);             // süre dolmadan B gönderilmez
  assert.ok(erken.bekliyor >= 1, JSON.stringify(erken));
  c.ilerle();
  const rapor = await katman(t, { gunluk, saat: c.saat }).bekleyenleriUzlastir();
  assert.equal(say(t, 'Harcamalar', o => o.Kimlik === A), 1);
  assert.equal(say(t, 'Harcamalar', o => o.Kimlik === B), 1);
  assert.ok(erken.tamam + rapor.tamam + rapor.gonderildi >= 2, JSON.stringify([erken, rapor]));
  for (const g of await gunluk.liste()) { assert.equal(g.durum, 'tamam'); assert.equal(g.values, undefined); }
});

test('Kesin hata yeniden denenmez; günlükte hata olarak kalır', async () => {
  const t = harcamaTablosu(3), gunluk = Y.bellekGunlugu(), A = k();
  t.hataEkle('ekle', 'kesin');
  await assert.rejects(katman(t, { gunluk }).ekle('Harcamalar', harcama(A, 1)), e => e.kod === 'KESIN_HATA');
  assert.equal(t.cagri.ekle, 1);
  assert.equal((await gunluk.liste())[0].durum, 'hata');
});

// ---------------------------------------------------------------- Formül, şema, kimlik
test('Formül sütunu: verilmeyen hücreler null gider, yeni satırlarda hesaplama bozulmaz (ERG-62)', async () => {
  const t = harcamaTablosu(10), y = katman(t), ids = [k(), k(), k()];
  await y.ekle('Harcamalar', ids.map((id, i) => harcama(id, (i + 1) * 100)));
  const yeni = t.hucreler('Harcamalar').filter(o => ids.includes(o.Kimlik));
  assert.deepEqual(yeni.map(o => o['₩ karşılığı']), [100, 200, 300]);
  assert.equal(t.hucreler('Harcamalar').filter(o => o['₩ karşılığı'] === 'ENGELLENDI').length, 0);
});

test('Önceden aşağı kopyalanmış boş formül alanı: INSERT_ROWS boşluk bırakmaz, eski satırlar korunur', async () => {
  const t = harcamaTablosu(100, { formulSon: 150 }), A = k();
  await katman(t).ekle('Harcamalar', harcama(A, 5));
  const kay = t.kayitlar('Harcamalar');
  assert.equal(kay[100].Kimlik, A);
  assert.equal(eskiSayisi(t), 100);
});

test('Kimlik sütunu yoksa yazım yapılmaz ve eski firstEmpty yoluna dönülmez (R2)', async () => {
  const t = new SahteSheets().sayfa('Eski', ['Tarih', 'Tutar']);
  await assert.rejects(katman(t).ekle('Eski', { Kimlik: k(), Tarih: 1, Tutar: 2 }), e => e.kod === 'KIMLIK_SUTUNU_YOK');
  assert.equal(t.cagri.ekle, 0);
  assert.equal(typeof Y.firstEmpty, 'undefined');
});

test('Bilinmeyen sütun, geçersiz değer, kimlik değişikliği ve Durum sütunsuz silme reddedilir', async () => {
  const t = harcamaTablosu(2).sayfa('Durumsuz', ['Kimlik', 'Ad']), y = katman(t), A = k();
  await assert.rejects(y.ekle('Harcamalar', { Kimlik: A, Olmayan: 1 }), e => e.kod === 'BILINMEYEN_SUTUN');
  await assert.rejects(y.ekle('Harcamalar', { Kimlik: A, Tarih: new Date() }), e => e.kod === 'DEGER_GECERSIZ');
  await y.ekle('Harcamalar', harcama(A, 1));
  await assert.rejects(y.guncelle('Harcamalar', A, { Kimlik: k() }), e => e.kod === 'KIMLIK_DEGISMEZ');
  const D = k(); await y.ekle('Durumsuz', { Kimlik: D, Ad: 'x' });
  await assert.rejects(y.sil('Durumsuz', D), e => e.kod === 'DURUM_SUTUNU_YOK');
  await assert.rejects(y.ekle('Harcamalar', [harcama(A, 1), harcama(A, 2)]), e => e.kod === 'KIMLIK_TEKRAR');
});

test('Kimlik biçimi ve 10.000 üretimde benzersizlik; seri tarih ve saat', () => {
  const s = new Set(); for (let i = 0; i < 10000; i++) { const id = Y.yeniKimlik('HR'); assert.ok(Y.kimlikGecerli(id), id); s.add(id); }
  assert.equal(s.size, 10000);
  assert.ok(Y.kimlikGecerli(Y.parcaKimligi(Y.yeniKimlik('Q'), 3)));
  for (const kotu of [7, '7', 'HR-', 'hr-abcdef-abcdefghij', 'HR-abcdef-abc', null]) assert.equal(Y.kimlikGecerli(kotu), false);
  assert.equal(Y.tarihSeri('2026-12-19'), 46375);
  assert.equal(Y.tarihSeri('1899-12-31'), 1);
  assert.equal(Y.saatSeri('12:00'), 0.5);
  assert.throws(() => Y.tarihSeri('19.12.2026'), e => e.kod === 'TARIH_GECERSIZ');
});

test('REST bağdaştırıcısı: RAW, INSERT_ROWS ve null hücreler korunur', async () => {
  const istekler = [];
  const api = Y.sheetsApi({ spreadsheetId: 'ornek-tablo', istek: async (url, opt) => { istekler.push({ url, opt }); return { values: [['Kimlik']], updates: { updatedRange: "'S'!A2:B2" } }; } });
  await api.oku("'Harcamalar'!1:1");
  await api.ekle("'Harcamalar'!A1:J", [[1, null, 'x']]);
  await api.guncelle([{ range: "'Harcamalar'!H5", values: [['Silindi']] }]);
  assert.match(istekler[0].url, /valueRenderOption=UNFORMATTED_VALUE&dateTimeRenderOption=SERIAL_NUMBER/);
  assert.match(istekler[1].url, /:append\?valueInputOption=RAW&insertDataOption=INSERT_ROWS/);
  assert.deepEqual(JSON.parse(istekler[1].opt.body).values, [[1, null, 'x']]);
  assert.equal(JSON.parse(istekler[2].opt.body).valueInputOption, 'RAW');
  assert.equal(Y.belirsizMi({ durum: 503 }), true); assert.equal(Y.belirsizMi({ durum: 429 }), true);
  assert.equal(Y.belirsizMi({ durum: 400 }), false); assert.equal(Y.belirsizMi(new Error('ağ')), true);
});

for (const onKontrol of [false,true]) test('R1 · İki ayrı istemci aynı kimliği tek kez kaydeder, ön kontrol '+onKontrol,async()=>{
  const t=harcamaTablosu(0), a=katman(t,{onKontrol}), b=katman(t,{onKontrol}), id=k();
  await Promise.allSettled([a.ekle('Harcamalar',harcama(id,100)),b.ekle('Harcamalar',harcama(id,100))]);
  assert.equal(say(t,'Harcamalar',o=>o.Kimlik===id),1);
});
test('R2 · Aynı kimliğe farklı tutar açıkça reddedilir',async()=>{
  const t=harcamaTablosu(0), y=katman(t), id=k();
  await y.ekle('Harcamalar',harcama(id,100));
  await assert.rejects(y.ekle('Harcamalar',harcama(id,200)));
  assert.equal(t.cagri.ekle,1);
});
test('R3 · Başka yakıtta aynı gider kimliği varsa iki satır da korunur',async()=>{
  const t=yakitTablosu(), y=katman(t);
  const a=await yakitEkle(y,'2026-12-01',100);
  await yakitEkle(y,'2026-12-02',200);
  t.s.get('Harcamalar')[2][H_BASLIK.indexOf('Kimlik')]=a.hr;
  await Promise.allSettled([y.bagliSil({sayfa:'Yakıt',kimlik:a.yk},'Harcamalar')]);
  assert.equal(t.cagri.guncelle,0);
});
test('R4 · Satır kaydığında başka kaydın kategorisi korunur',async()=>{
  const t=harcamaTablosu(20), y=katman(t), id=k();
  await y.ekle('Harcamalar',harcama(id,33));
  t.okumaSonrasi=tb=>tb.sirala('Harcamalar','Tutar (kart para birimi)',false);
  await assert.rejects(y.guncelle('Harcamalar',id,{Kategori:'Ev'}),e=>e.kod==='KAYMA');
  assert.equal(say(t,'Harcamalar',o=>o.Kimlik!==id && o.Kategori==='Ev'),0);
});

// ---------------------------------------------------------------- Revizyon · R1–R4 ek sınamalar (Claude)
test('R1b · Üç istemci aynı kimliği aynı anda gönderir: tek satır, yazmayanlar uzlaşır ya da bekler', async () => {
  const t = harcamaTablosu(5), id = k();
  const r = await Promise.allSettled([1, 2, 3].map(() => katman(t).ekle('Harcamalar', harcama(id, 70))));
  assert.equal(say(t, 'Harcamalar', o => o.Kimlik === id), 1);
  assert.equal(t.cagri.ekle, 1);
  assert.ok(r.every(x => x.status === 'fulfilled' ? ['eklendi', 'uzlasildi'].includes(x.value.durum) : x.reason.kod === 'BEKLEMEDE'));
});

test('R1c · Defter yazımının yanıtı kayboldu: sahiplik bir kez sayılır, veri bir kez yazılır', async () => {
  const t = harcamaTablosu(5), id = k();
  t.hataEkle('islem', 'yanit-kaybi');
  assert.equal((await katman(t).ekle('Harcamalar', harcama(id, 1))).durum, 'eklendi');
  assert.equal(t.defter.filter(r => r[0] === id).length, 1);
  assert.equal(say(t, 'Harcamalar', o => o.Kimlik === id), 1);
});

test('R1e · İşlem defteri yoksa ekleme yapılmaz', async () => {
  const t = harcamaTablosu(3);
  const api = { oku: a => t.oku(a), ekle: (a, v) => t.ekle(a, v), guncelle: d => t.guncelle(d) };
  await assert.rejects(Y.olustur({ api, bekle: async () => {} }).ekle('Harcamalar', harcama(k(), 1)), e => e.kod === 'ISLEM_DEFTERI_YOK');
  assert.equal(t.cagri.ekle, 0);
});

test('R2b · Aynı kimlik, aynı içerik başka oturumdan: yeniden yazılmaz; farklı içerik başka oturumdan: reddedilir', async () => {
  const t = harcamaTablosu(3), id = k();
  await katman(t).ekle('Harcamalar', harcama(id, 100));
  assert.equal((await katman(t).ekle('Harcamalar', harcama(id, 100))).durum, 'uzlasildi');
  await assert.rejects(katman(t).ekle('Harcamalar', harcama(id, 100, { Kategori: 'Ev' })), e => e.kod === 'KIMLIK_ICERIK_FARKLI');
  assert.equal(t.cagri.ekle, 1);
  assert.equal(t.kayitlar('Harcamalar').find(o => o.Kimlik === id).Kategori, 'Market');
});

test('R3b · Bağlı kaydın kimliği boşsa iki kayıt da korunur', async () => {
  const t = yakitTablosu(), y = katman(t), a = await yakitEkle(y, '2026-12-03', 300);
  t.s.get('Harcamalar')[1][H_BASLIK.indexOf('Kimlik')] = '';
  const once = JSON.stringify([t.kayitlar('Yakıt'), t.kayitlar('Harcamalar')]);
  await assert.rejects(y.bagliSil({ sayfa: 'Yakıt', kimlik: a.yk }, 'Harcamalar'), e => e.kod === 'HEDEF_KIMLIK_YOK');
  assert.equal(t.cagri.guncelle, 0);
  assert.equal(JSON.stringify([t.kayitlar('Yakıt'), t.kayitlar('Harcamalar')]), once);
});

test('R4b · Kayma istek yoldayken olursa otomatik geri alma yapılmaz; olası etkilenen kayıt raporlanır', async () => {
  const t = harcamaTablosu(20), y = katman(t), id = k();
  await y.ekle('Harcamalar', harcama(id, 33));
  t.yazimOncesi = tb => tb.sirala('Harcamalar', 'Tutar (kart para birimi)', false); // ön denetimden sonra, yazım anında
  const e = await y.guncelle('Harcamalar', id, { Kategori: 'Ev' }).then(() => null, x => x);
  assert.equal(e && e.kod, 'KAYMA');
  assert.equal(e.asama, 'yazim-sonrasi');
  assert.equal(e.hedefYazildi, false);
  assert.equal(t.cagri.guncelle, 1);                                         // telafi yazımı yok (D1)
  const yanlis = t.kayitlar('Harcamalar').filter(o => o.Kategori === 'Ev');
  assert.equal(yanlis.length, 1);
  assert.deepEqual(e.etkilenen.map(x => [x.kimlik, x.onceki.Kategori]), [[yanlis[0].Kimlik, 'Market']]);
  await y.guncelle('Harcamalar', id, { Kategori: 'Ev' });                   // kendi kaydımız yeniden denemede doğru yere gider
  assert.equal(t.kayitlar('Harcamalar').find(o => o.Kimlik === id).Kategori, 'Ev');
});

test('R4c · Yazımdan sonra kayma: doğru yazım hata sayılmaz, kimse geri alınmaz', async () => {
  const t = harcamaTablosu(10), y = katman(t), id = k();
  await y.ekle('Harcamalar', harcama(id, 5));
  const asil = t.guncelle.bind(t);
  t.guncelle = async d => { const r = await asil(d); t.sirala('Harcamalar', 'Tutar (kart para birimi)', false); return r; };
  assert.equal((await y.guncelle('Harcamalar', id, { Kategori: 'Ev' })).durum, 'guncellendi');
  assert.equal(say(t, 'Harcamalar', o => o.Kategori === 'Ev'), 1);
  assert.equal(t.kayitlar('Harcamalar').find(o => o.Kategori === 'Ev').Kimlik, id);
});

test('Bilinen sınır M1 · İki cihaz aynı kaydı aynı anda farklı değerle günceller', { todo: 'Doğrudan yolun sınırı: Sheets koşullu yazım sunmuyor. Merkezi yazıcıda çözüldü (Merkezi · M1 testi)' }, async () => {
  const t = harcamaTablosu(3), id = k(); await katman(t).ekle('Harcamalar', harcama(id, 10));
  const r = await Promise.allSettled([11, 12].map(v => katman(t).guncelle('Harcamalar', id, { 'Tutar (kart para birimi)': v }, { beklenen: { 'Tutar (kart para birimi)': 10 } })));
  assert.equal(r.filter(x => x.status === 'fulfilled').length, 1);
});

// ---------------------------------------------------------------- R5 · İki ayrı tablo (IDS.car ve IDS.fin), bağımsız bağdaştırıcılar
function ikiTablo() {
  const car = new SahteSheets().sayfa('Yakıt', Y_BASLIK);
  const fin = new SahteSheets().sayfa('Harcamalar', H_BASLIK).formul('Harcamalar', '₩ karşılığı', o => +o['Tutar (kart para birimi)'] || 0);
  return { car, fin };
}
function cihaz({ car, fin }, ek = {}) {
  const gunluk = ek.gunluk || Y.bellekGunlugu();
  return { gunluk, car: katman(car, { ad: 'car', gunluk, ...ek }), fin: katman(fin, { ad: 'fin', gunluk, ...ek }) };
}
const yakitKaydi = (tutar, ek = {}) => ({ Kimlik: ek.yk || k('YK'), Tarih: Y.tarihSeri('2026-12-15'), İstasyon: 'Örnek istasyon', Litre: 35, Tutar: tutar, Kart: 'Örnek kart' });
const giderKaydi = (tutar, ek = {}) => harcama(ek.hr || k('HR'), tutar, { Tarih: Y.tarihSeri('2026-12-15'), Kategori: 'Yakıt' });
const bagliEkle = (d, yk, hr) => d.car.bagliEkle({ kaynak: { sayfa: 'Yakıt', kayit: yk }, hedef: { katman: d.fin, sayfa: 'Harcamalar', kayit: hr } });
const uzlastir = d => d.car.bekleyenleriUzlastir({ katmanlar: { fin: d.fin } });

test('R5a · Yakıt başarılı, gider kesin hata: yakıt korunur, işlem yarım kalır, uzlaştırma gideri bir kez ekler', async () => {
  const T = ikiTablo(), d = cihaz(T), yk = yakitKaydi(80000), hr = giderKaydi(80000);
  T.fin.hataEkle('ekle', 'kesin');
  const e = await bagliEkle(d, yk, hr).then(() => null, x => x);
  assert.equal(e && e.kod, 'YARIM'); assert.equal(e.neden.kod, 'KESIN_HATA'); assert.equal(e.tamamlanan, 1);
  assert.equal(T.car.kayitlar('Yakıt').length, 1); assert.equal(T.fin.kayitlar('Harcamalar').length, 0);
  await uzlastir(d);
  const g = T.fin.kayitlar('Harcamalar');
  assert.equal(g.length, 1); assert.equal(g[0].Bağlantı, yk.Kimlik); assert.equal(T.car.kayitlar('Yakıt').length, 1);
  assert.ok((await d.gunluk.liste()).every(x => x.durum === 'tamam' || x.durum === 'hata'));
});

test('R5b · Gider yazıldı, yanıt kayboldu: uzlaşılır, gider tek', async () => {
  const T = ikiTablo(), d = cihaz(T), yk = yakitKaydi(50000), hr = giderKaydi(50000);
  T.fin.hataEkle('ekle', 'yanit-kaybi');
  assert.equal((await bagliEkle(d, yk, hr)).durum, 'eklendi');
  assert.equal(T.fin.cagri.ekle, 1);
  assert.equal(T.fin.kayitlar('Harcamalar').filter(o => o.Bağlantı === yk.Kimlik).length, 1);
});

test('R5c · İkinci yazımdan önce uygulama kapandı: yeniden başlatınca günlükten tamamlanır', async () => {
  const T = ikiTablo(), gunluk = Y.bellekGunlugu(), c = saatKur(), d1 = cihaz(T, { gunluk, deneme: 1, saat: c.saat });
  const yk = yakitKaydi(60000), hr = giderKaydi(60000);
  T.fin.hataEkle('ekle', 'yazilmadi');
  await assert.rejects(bagliEkle(d1, yk, hr), e => e.kod === 'YARIM' && e.neden.kod === 'BELIRSIZ');
  assert.equal(T.fin.kayitlar('Harcamalar').length, 0);
  c.ilerle();                                                               // uygulama kapalıyken bekleme süresi geçti
  const d2 = cihaz(T, { gunluk, saat: c.saat });                            // yeni süreç: bellek boş, günlük kalıcı
  assert.notEqual(d2.car.istemci, d1.car.istemci);
  const rapor = await uzlastir(d2);
  assert.ok(rapor.tamam >= 1, JSON.stringify(rapor));
  assert.equal(T.car.kayitlar('Yakıt').length, 1);
  assert.equal(T.fin.kayitlar('Harcamalar').filter(o => o.Bağlantı === yk.Kimlik).length, 1);
  assert.ok((await gunluk.liste()).every(x => x.durum === 'tamam'));
});

test('R5d · İlk yazım da belirsizken kapandı: yeniden başlatınca iki kayıt da birer kez yazılır', async () => {
  const T = ikiTablo(), gunluk = Y.bellekGunlugu(), d1 = cihaz(T, { gunluk, deneme: 1 });
  const yk = yakitKaydi(40000), hr = giderKaydi(40000);
  T.car.hataEkle('ekle', 'yanit-kaybi'); T.car.hataEkle('oku', 'yazilmadi');  // yakıt yazıldı, uzlaştırma okuması da düştü, süreç kapandı
  await assert.rejects(bagliEkle(d1, yk, hr), e => e.kod === 'YARIM');
  assert.equal(T.fin.kayitlar('Harcamalar').length, 0);
  await uzlastir(cihaz(T, { gunluk }));
  assert.equal(T.car.cagri.ekle, 1);                                         // yakıt yeniden gönderilmedi
  assert.equal(T.car.kayitlar('Yakıt').filter(o => o.Kimlik === yk.Kimlik).length, 1);
  assert.equal(T.fin.kayitlar('Harcamalar').filter(o => o.Bağlantı === yk.Kimlik).length, 1);
});

test('R5e · Aynı bağlı işlem iki cihazdan gelir: bir yakıt, bir gider', async () => {
  const T = ikiTablo(), A = cihaz(T), B = cihaz(T), yk = yakitKaydi(70000), hr = giderKaydi(70000);
  const r = await Promise.allSettled([bagliEkle(A, yk, hr), bagliEkle(B, yk, hr)]);
  for (const x of r) if (x.status === 'rejected') assert.ok(x.reason.kod === 'YARIM' && x.reason.neden.kod === 'BEKLEMEDE', x.reason.kod);
  await uzlastir(A); await uzlastir(B);
  assert.equal(T.car.kayitlar('Yakıt').filter(o => o.Kimlik === yk.Kimlik).length, 1);
  assert.equal(T.fin.kayitlar('Harcamalar').filter(o => o.Kimlik === hr.Kimlik).length, 1);
  assert.equal(T.car.cagri.ekle, 1); assert.equal(T.fin.cagri.ekle, 1);
});

test('R5f · Bağlantısı doğrulanamayan kayıt: iki tabloda da sıfır yazım', async () => {
  const T = ikiTablo(), d = cihaz(T);
  const yalniz = yakitKaydi(10000); await d.car.ekle('Yakıt', yalniz);
  const yk = yakitKaydi(20000), hr = giderKaydi(20000); await bagliEkle(d, yk, hr);
  const kopya = giderKaydi(1, { hr: hr.Kimlik }); kopya.Bağlantı = 'YK-baska00-0000000000';
  T.fin.s.get('Harcamalar').push(T.fin.s.get('Harcamalar')[0].map(b => kopya[b]));  // aynı gider kimliği başka satırda
  const once = JSON.stringify([T.car.kayitlar('Yakıt'), T.fin.kayitlar('Harcamalar')]);
  await assert.rejects(d.car.bagliSil({ sayfa: 'Yakıt', kimlik: yalniz.Kimlik }, 'Harcamalar', { hedefKatman: d.fin }), e => e.kod === 'BAGLANTI_YOK');
  await assert.rejects(d.car.bagliSil({ sayfa: 'Yakıt', kimlik: yk.Kimlik }, 'Harcamalar', { hedefKatman: d.fin }), e => e.kod === 'HEDEF_KIMLIK_COKLU');
  assert.equal(T.car.cagri.guncelle + T.fin.cagri.guncelle, 0);
  assert.equal(JSON.stringify([T.car.kayitlar('Yakıt'), T.fin.kayitlar('Harcamalar')]), once);
  assert.equal((await d.gunluk.liste()).filter(x => x.tur === 'bagli').length, 0);   // yarım işlem bırakılmadı
});

test('R5g · Bağlı silmede gider adımı düştü: yakıt silindi işaretli, gider yarımda bekler, uzlaştırma tamamlar', async () => {
  const T = ikiTablo(), d = cihaz(T), yk = yakitKaydi(30000), hr = giderKaydi(30000);
  await bagliEkle(d, yk, hr);
  T.fin.hataEkle('guncelle', 'kesin');
  await assert.rejects(d.car.bagliSil({ sayfa: 'Yakıt', kimlik: yk.Kimlik }, 'Harcamalar', { hedefKatman: d.fin }), e => e.kod === 'YARIM' && e.tamamlanan === 1);
  assert.equal(T.car.kayitlar('Yakıt')[0].Durum, 'Silindi');
  assert.notEqual(T.fin.kayitlar('Harcamalar')[0].Durum, 'Silindi');
  await uzlastir(d);
  assert.equal(T.fin.kayitlar('Harcamalar')[0].Durum, 'Silindi');
  assert.equal(T.fin.kayitlar('Harcamalar').length, 1);                     // satır silinmedi
});

test('R5h · Yarımdaki gider başka yakıta bağlanmışsa sürdürme durur, gider değişmez', async () => {
  const T = ikiTablo(), d = cihaz(T), yk = yakitKaydi(25000), hr = giderKaydi(25000);
  await bagliEkle(d, yk, hr);
  T.fin.hataEkle('guncelle', 'kesin');
  await assert.rejects(d.car.bagliSil({ sayfa: 'Yakıt', kimlik: yk.Kimlik }, 'Harcamalar', { hedefKatman: d.fin }), e => e.kod === 'YARIM');
  T.fin.s.get('Harcamalar')[1][H_BASLIK.indexOf('Bağlantı')] = 'YK-baska00-0000000001';
  const rapor = await uzlastir(d);
  assert.equal(rapor.elle, 1);
  assert.notEqual(T.fin.kayitlar('Harcamalar')[0].Durum, 'Silindi');
});

test('D1 · Telafi bağımsız kullanıcının aynı değerli düzenlemesini korur',async()=>{
  const t=harcamaTablosu(20), y=katman(t), id=k();
  await y.ekle('Harcamalar',harcama(id,33));
  const diger=t.kayitlar('Harcamalar')[3].Kimlik;
  t.yazimOncesi=tb=>{
    tb.sirala('Harcamalar','Tutar (kart para birimi)',false);
    const row=tb.s.get('Harcamalar').find(r=>r[H_BASLIK.indexOf('Kimlik')]===diger);
    row[H_BASLIK.indexOf('Kategori')]='Ev';
  };
  await y.guncelle('Harcamalar',id,{Kategori:'Ev'}).catch(()=>{});
  assert.equal(t.kayitlar('Harcamalar').find(o=>o.Kimlik===diger).Kategori,'Ev');
});
test('D2 · İlk istek zaman aşımından ve boş okumadan sonra tamamlanır',async()=>{
  const t=harcamaTablosu(0), id=k(), ekle=t.ekle.bind(t);
  let geciken;
  t.ekle=async(...args)=>{
    if(!geciken){geciken=()=>ekle(...args); throw agHatasi();}
    return ekle(...args);
  };
  await katman(t).ekle('Harcamalar',harcama(id,100)).catch(()=>{});
  await geciken();
  assert.equal(say(t,'Harcamalar',o=>o.Kimlik===id),1);
});
test('D3 · Yeni cihazda günlüksüz yarım işlem tamamlanır veya incelemeye çıkar',async()=>{
  const T=ikiTablo(), d=cihaz(T);
  T.fin.hataEkle('ekle','kesin');
  await assert.rejects(bagliEkle(d,yakitKaydi(80000),giderKaydi(80000)),e=>e.kod==='YARIM');
  assert.equal(T.car.kayitlar('Yakıt').length,1);
  const r=await uzlastir(cihaz(T));
  assert.ok(r.elle || r.bekliyor || T.fin.kayitlar('Harcamalar').length===1,JSON.stringify(r));
});

// ---------------------------------------------------------------- Madde 3 · Gider istenmeyen yakıt eksik işlem sayılmaz
test('Madde 3 · Gider istenmeden eklenen yakıt yeni cihazda eksik işlem sayılmaz; gideri düşen bağlı yakıt sayılır', async () => {
  const T = ikiTablo(), d = cihaz(T);
  await d.car.ekle('Yakıt', yakitKaydi(15000));                              // yalnız yakıt, gider istenmedi
  const temiz = await uzlastir(cihaz(T));
  assert.deepEqual([temiz.elle, temiz.bekliyor, temiz.eksik.length], [0, 0, 0]);
  T.fin.hataEkle('ekle', 'kesin');
  const hr = giderKaydi(16000);
  await assert.rejects(bagliEkle(d, yakitKaydi(16000), hr), e => e.kod === 'YARIM');
  const r = await uzlastir(cihaz(T));                                       // günlüğü olmayan yeni cihaz
  assert.deepEqual(r.eksik.map(x => [x.ad, x.sayfa, x.kimlik]), [['fin', 'Harcamalar', hr.Kimlik]]);
  assert.equal(T.fin.cagri.guncelle + T.car.cagri.guncelle, 0);             // tespit yalnız rapor; yazım yok
});

test('Sürüm (doğrudan yol): her yazımda bir artar, eski sürümle düzenleme CAKISMA, aynı değer yeniden yazılmaz', async () => {
  const t = new SahteSheets().sayfa('Harcamalar', [...H_BASLIK, 'Sürüm']), y = katman(t), id = k();
  await y.ekle('Harcamalar', harcama(id, 10));
  assert.equal(t.kayitlar('Harcamalar')[0].Sürüm, 1);
  assert.equal((await y.guncelle('Harcamalar', id, { Kategori: 'Ev' }, { surum: 1 })).surum, 2);
  await assert.rejects(y.guncelle('Harcamalar', id, { Kategori: 'Okul' }, { surum: 1 }), e => e.kod === 'CAKISMA');
  assert.equal((await y.guncelle('Harcamalar', id, { Kategori: 'Ev' }, { surum: 1 })).durum, 'degismedi');
  await assert.rejects(y.guncelle('Harcamalar', id, { Sürüm: 9 }), e => e.kod === 'SURUM_DEGISMEZ');
  assert.equal(t.kayitlar('Harcamalar')[0].Sürüm, 2);
});

// ---------------------------------------------------------------- Merkezi yazıcı (karar A2) · istemci + sentetik sunucu
const S = await import('./merkezi-yazici-sunucu.mjs');
const M = require('../docs/merkezi-yazici.js');
const SURUMLU = [...H_BASLIK, 'Sürüm'];
function merkez() {
  const car = new SahteSheets().sayfa('Yakıt', [...Y_BASLIK, 'Sürüm']);
  const fin = new SahteSheets().sayfa('Harcamalar', SURUMLU).formul('Harcamalar', '₩ karşılığı', o => +o['Tutar (kart para birimi)'] || 0);
  return { car, fin, sunucu: S.sentetikSunucu({ apiler: { car, fin } }) };
}
/** Ulaşım: plan sırasıyla 'once' (sunucuya ulaşmadı), 'sonra' (işlendi, yanıt kayboldu), 'gecikme' (yolda kaldı, sonra işlenir). */
function ulasim(sunucu, plan = []) {
  const p = [...plan], gecikenler = [];
  const gonder = async govde => {
    const adim = p.shift();
    if (adim === 'once') throw agHatasi();
    if (adim === 'gecikme') { const calistir = () => sunucu.isle(govde); calistir.govde = govde; gecikenler.push(calistir); throw agHatasi(); }
    const kes = gonder.kesinti; gonder.kesinti = null;
    let y;
    try { y = await sunucu.isle(govde, { kesinti: kes }); } catch (e) { if (e instanceof S.Kesinti) throw agHatasi(); throw e; }
    if (adim === 'sonra') throw agHatasi();
    return y;
  };
  gonder.gecikenler = gecikenler;
  return gonder;
}
const istemci = (gonder, ek = {}) => M.istemci({ gonder, bekle: async () => {}, ...ek });
const mYakit = (tutar, ek) => yakitKaydi(tutar, ek);
const mGider = (tutar, ek) => giderKaydi(tutar, ek);
const bagliMerkez = (c, yk, hr) => c.bagliEkle({ kaynak: { tablo: 'car', sayfa: 'Yakıt', kayit: yk }, hedef: { tablo: 'fin', sayfa: 'Harcamalar', kayit: hr } });

test('Merkezi · Pilot senaryosu: yürütme yakıttan sonra kesilir, sıradaki yürütme gideri tamamlar, tekrar mükerrer üretmez', async () => {
  const { car, fin, sunucu } = merkez();
  const gA = ulasim(sunucu), A = istemci(gA, { deneme: 1 }), B = istemci(ulasim(sunucu));
  const yk = mYakit(82000), hr = mGider(82000);
  gA.kesinti = { ad: 'fin', islem: 'ekle', zaman: 'once' };                  // gider yazılmadan yürütme sonlandı
  const [ra, rb] = await Promise.allSettled([bagliMerkez(A, yk, hr), B.ekle('fin', 'Harcamalar', mGider(5000))]);
  assert.equal(ra.reason && ra.reason.kod, 'BELIRSIZ');                      // A yanıt alamadı; istek giden kutusunda
  assert.equal(rb.status, 'fulfilled');
  assert.equal(fin.kayitlar('Harcamalar').filter(o => o.Kimlik === hr.Kimlik).length, 1); // B'nin yürütmesi eksik gideri tamamladı
  assert.equal((await A.bekleyenleriGonder()).gonderildi, 1);                // üçüncü yürütme: tekrar
  assert.equal(car.kayitlar('Yakıt').filter(o => o.Kimlik === yk.Kimlik).length, 1);
  assert.equal(fin.kayitlar('Harcamalar').filter(o => o.Kimlik === hr.Kimlik).length, 1);
  assert.equal(fin.kayitlar('Harcamalar').find(o => o.Kimlik === hr.Kimlik).Bağlantı, yk.Kimlik);
  assert.equal(car.cagri.ekle, 1);
  assert.deepEqual((await A.yedekVerisi()).istekler, []);
});

test('Merkezi · Gider yazıldıktan sonra yürütme kesildi: sonraki yürütme uzlaşır, yeniden yazmaz', async () => {
  const { fin, sunucu } = merkez(), g = ulasim(sunucu), A = istemci(g);
  const yk = mYakit(30000), hr = mGider(30000);
  g.kesinti = { ad: 'fin', islem: 'ekle', zaman: 'sonra' };
  assert.equal((await bagliMerkez(A, yk, hr)).durum, 'eklendi');             // istemci aynı istekNo ile yeniden gönderdi
  assert.equal(fin.cagri.ekle, 1);
  assert.equal(fin.kayitlar('Harcamalar').filter(o => o.Kimlik === hr.Kimlik).length, 1);
});

test('Merkezi · D2: ilk istek yolda kaldı, yeniden gönderim yazdı, geciken istek sonra geldi: tek satır', async () => {
  const { fin, sunucu } = merkez(), g = ulasim(sunucu, ['gecikme']), A = istemci(g), id = k();
  assert.equal((await A.ekle('fin', 'Harcamalar', harcama(id, 100))).durum, 'eklendi');
  const gec = await g.gecikenler[0]();
  assert.equal(gec.ok, true); assert.equal(gec.sonuc.durum, 'zaten-var');
  assert.equal(say(fin, 'Harcamalar', o => o.Kimlik === id), 1);
});

test('Merkezi · D2b: sunucu günlüğü kaybolsa da geciken istek kilit altındaki kimlik denetiminden geçemez', async () => {
  const car = new SahteSheets().sayfa('Yakıt', [...Y_BASLIK, 'Sürüm']);
  const fin = new SahteSheets().sayfa('Harcamalar', SURUMLU);
  const s1 = S.sentetikSunucu({ apiler: { car, fin } }), g = ulasim(s1, ['gecikme']), id = k();
  await istemci(g).ekle('fin', 'Harcamalar', harcama(id, 100));
  const s2 = S.sentetikSunucu({ apiler: { car, fin } });                     // aynı tablolar, boş sunucu günlüğü
  const gec = await s2.isle(g.gecikenler[0].govde);                           // geciken ilk istek şimdi ulaşıyor
  assert.equal(gec.sonuc.durum, 'uzlasildi');
  assert.equal(say(fin, 'Harcamalar', o => o.Kimlik === id), 1);
});

test('Merkezi · D3: istemci günlüğü kayboldu; yarım işlem sunucu günlüğünden bir sonraki yürütmede tamamlanır', async () => {
  const { car, fin, sunucu } = merkez(), g = ulasim(sunucu), yk = mYakit(80000), hr = mGider(80000);
  g.kesinti = { ad: 'fin', islem: 'ekle', zaman: 'once' };
  await assert.rejects(bagliMerkez(istemci(g, { deneme: 1 }), yk, hr), e => e.kod === 'BELIRSIZ');
  assert.equal(fin.kayitlar('Harcamalar').length, 0);
  const yeniCihaz = istemci(ulasim(sunucu));                                 // eski giden kutusu yok
  assert.equal((await yeniCihaz.durum()).durum, 'hazir');                    // herhangi bir yürütme yarım işlemi tamamlar
  assert.equal(car.kayitlar('Yakıt').length, 1);
  assert.equal(fin.kayitlar('Harcamalar').filter(o => o.Bağlantı === yk.Kimlik).length, 1);
});

test('Merkezi · M1: aynı eski sürümle iki eşzamanlı düzenlemeden biri yazılır, diğeri CAKISMA', async () => {
  const { fin, sunucu } = merkez(), A = istemci(ulasim(sunucu)), B = istemci(ulasim(sunucu)), id = k();
  await A.ekle('fin', 'Harcamalar', harcama(id, 10));
  const r = await Promise.allSettled([
    A.guncelle('fin', 'Harcamalar', id, { 'Tutar (kart para birimi)': 11 }, { surum: 1 }),
    B.guncelle('fin', 'Harcamalar', id, { 'Tutar (kart para birimi)': 12 }, { surum: 1 }),
  ]);
  assert.deepEqual(r.map(x => x.status === 'fulfilled' ? x.value.surum : x.reason.kod).sort(), [2, 'CAKISMA'].sort());
  const kayit = fin.kayitlar('Harcamalar')[0];
  assert.equal(kayit.Sürüm, 2);
  assert.ok([11, 12].includes(kayit['Tutar (kart para birimi)']));
  assert.equal((await B.bekleyenleriGonder()).reddedildi, 1);                // reddedilen düzenleme kullanıcıya gösterilmek üzere kalır
});

test('Merkezi · Aynı kimliğe farklı içerik reddedilir ve yeniden gönderilmez', async () => {
  const { fin, sunucu } = merkez(), g = ulasim(sunucu), A = istemci(g), id = k();
  await A.ekle('fin', 'Harcamalar', harcama(id, 100));
  await assert.rejects(istemci(ulasim(sunucu)).ekle('fin', 'Harcamalar', harcama(id, 200)), e => e.kod === 'KIMLIK_ICERIK_FARKLI');
  assert.equal(fin.cagri.ekle, 1);
  assert.equal(fin.kayitlar('Harcamalar')[0]['Tutar (kart para birimi)'], 100);
});

test('Merkezi · Kilit alınamazsa MESGUL; hiçbir şey yazılmaz, istemci sonra yeniden gönderir', async () => {
  const car = new SahteSheets().sayfa('Yakıt', Y_BASLIK), fin = new SahteSheets().sayfa('Harcamalar', SURUMLU);
  const asil = S.mutex(); let red = 1;
  const sunucu = S.sentetikSunucu({ apiler: { car, fin }, kilit: { al: () => (red-- > 0 ? Promise.reject(new Error('zaman aşımı')) : asil.al()) } });
  const A = istemci(ulasim(sunucu), { deneme: 1 }), id = k();
  await assert.rejects(A.ekle('fin', 'Harcamalar', harcama(id, 1)), e => e.kod === 'MESGUL');
  assert.equal(fin.cagri.ekle, 0);
  assert.equal((await A.bekleyenleriGonder()).gonderildi, 1);
  assert.equal(say(fin, 'Harcamalar', o => o.Kimlik === id), 1);
});

test('Merkezi · Karar C: giden kutusu şifreli yedeğe girer, yeni cihazda geri yüklenip bir kez uygulanır', async () => {
  const { fin, sunucu } = merkez(), id = k();
  const A = istemci(ulasim(sunucu, ['sonra', 'once', 'once']));            // ilk deneme işlendi ama yanıt kayboldu
  await assert.rejects(A.ekle('fin', 'Harcamalar', harcama(id, 7)), e => e.kod === 'BELIRSIZ');
  const yedek = JSON.parse(JSON.stringify(await A.yedekVerisi()));
  assert.equal(yedek.istekler.length, 1);
  const B = istemci(ulasim(sunucu));
  assert.equal(await B.yedektenYukle(yedek), 1);
  assert.equal(await B.yedektenYukle(yedek), 0);                              // ikinci yükleme ezmez
  assert.equal((await B.bekleyenleriGonder()).gonderildi, 1);
  assert.equal((await A.bekleyenleriGonder()).gonderildi, 1);                 // eski cihaz da gönderirse yine tek satır
  assert.equal(say(fin, 'Harcamalar', o => o.Kimlik === id), 1);
  await assert.rejects(B.yedektenYukle({ tur: 'baska' }), e => e.kod === 'YEDEK_GECERSIZ');
});

test('Merkezi · Bağlı silme iki tabloda (iki geçerli sürümle): sürümler artar, bağlantı doğrulanamazsa iki tarafta da yazım yok', async () => {
  const { car, fin, sunucu } = merkez(), A = istemci(ulasim(sunucu));
  const yk = mYakit(20000), hr = mGider(20000);
  await bagliMerkez(A, yk, hr);
  const yalniz = mYakit(9000); await A.ekle('car', 'Yakıt', yalniz);
  await assert.rejects(A.bagliSil({ kaynak: { tablo: 'car', sayfa: 'Yakıt', kimlik: yalniz.Kimlik, surum: 1 }, hedef: { tablo: 'fin', sayfa: 'Harcamalar', surum: 1 } }), e => e.kod === 'BAGLANTI_YOK');
  assert.equal(car.cagri.guncelle + fin.cagri.guncelle, 0);
  await A.bagliSil({ kaynak: { tablo: 'car', sayfa: 'Yakıt', kimlik: yk.Kimlik, surum: 1 }, hedef: { tablo: 'fin', sayfa: 'Harcamalar', kimlik: hr.Kimlik, surum: 1 } });
  assert.notEqual(car.kayitlar('Yakıt').find(o => o.Kimlik === yalniz.Kimlik).Durum, 'Silindi');  // yalnız doğru kayıt silindi
  const y1 = car.kayitlar('Yakıt').find(o => o.Kimlik === yk.Kimlik), g1 = fin.kayitlar('Harcamalar').find(o => o.Kimlik === hr.Kimlik);
  assert.deepEqual([y1.Durum, y1.Sürüm, g1.Durum, g1.Sürüm], ['Silindi', 2, 'Silindi', 2]);
});

test('Merkezi · Gider istenmeyen yakıt sunucu kurtarmasında gidere dönüşmez', async () => {
  const { fin, sunucu } = merkez(), A = istemci(ulasim(sunucu));
  await A.ekle('car', 'Yakıt', mYakit(12000));
  await A.durum(); await A.durum();
  assert.equal(fin.kayitlar('Harcamalar').length, 0);
});

test('Merkezi · Sözleşme: istek doğrulaması, bilinmeyen tablo, sürüm uyumsuzluğu ve iki ayrı spreadsheetId', async () => {
  const { sunucu } = merkez();
  assert.equal((await sunucu.isle({ sozlesme: 99, islem: 'durum', istekNo: 'a' })).kod, 'SOZLESME_UYUMSUZ');
  assert.equal((await sunucu.isle({ sozlesme: 1, islem: 'ekle', istekNo: 'a', tablo: 'fin', sayfa: 'Harcamalar' })).kod, 'ISTEK_GECERSIZ');
  assert.equal((await sunucu.isle({ sozlesme: 1, islem: 'ekle', istekNo: 'a', tablo: 'ev', sayfa: 'X', kayitlar: [{}] })).kod, 'TABLO_BILINMIYOR');
  await assert.rejects(istemci(async g => ({ sozlesme: 2, istekNo: g.istekNo, ok: true })).durum(), e => e.kod === 'SOZLESME_UYUMSUZ');
  await assert.rejects(istemci(async () => ({})).ekle('fin', 'Harcamalar', []), e => e.kod === 'ISTEK_GECERSIZ');
  const urller = [];
  const istek = async url => { urller.push(url); return { values: [] }; };
  await Y.sheetsApi({ spreadsheetId: 'arac-ornek', istek }).oku("'Yakıt'!1:1");
  await Y.sheetsApi({ spreadsheetId: 'fin-ornek', istek }).islemOku();
  assert.match(urller[0], /spreadsheets\/arac-ornek\/values/);
  assert.match(urller[1], /spreadsheets\/fin-ornek\/values\/'_TAMGA/);
});

test('E1 · Aynı istemcide farklı tutar taşıyan eşzamanlı ekleme reddedilir',async()=>{
 const {sunucu}=merkez(), A=istemci(ulasim(sunucu)),id=k();
 const first=A.ekle('fin','Harcamalar',harcama(id,100)),second=A.ekle('fin','Harcamalar',harcama(id,200));
 await Promise.all([first,assert.rejects(second,e=>e.kod==='KIMLIK_ICERIK_FARKLI')]);
});
test('E2 · Çevrimdışı bekleyen ilk tutar korunur',async()=>{
 const {sunucu}=merkez(),A=istemci(ulasim(sunucu,Array(6).fill('once'))),id=k();
 for (const v of [100,200]) await A.ekle('fin','Harcamalar',harcama(id,v)).catch(()=>{});
 const q=(await A.yedekVerisi()).istekler;
 assert.equal(q[0].govde.kayitlar[0]['Tutar (kart para birimi)'],100);
});
test('E3 · Sürümsüz çağrı yeni düzenlemeyi ezemez',async()=>{
 const {fin,sunucu}=merkez(),A=istemci(ulasim(sunucu)),id=k();
 await A.ekle('fin','Harcamalar',harcama(id,100));
 await A.guncelle('fin','Harcamalar',id,{Kategori:'Ev'},{surum:1});
 await A.guncelle('fin','Harcamalar',id,{Kategori:'Eski'}).catch(()=>{});
 assert.equal(fin.kayitlar('Harcamalar')[0].Kategori,'Ev');
});
test('E4 · Gider sürümü eskimişse bağlı silme iki kaydı da korur',async()=>{
 const {car,fin,sunucu}=merkez(),A=istemci(ulasim(sunucu)),yk=mYakit(20000),hr=mGider(20000);
 await bagliMerkez(A,yk,hr);
 await A.guncelle('fin','Harcamalar',hr.Kimlik,{Kategori:'Ev'},{surum:1});
 await A.bagliSil({kaynak:{tablo:'car',sayfa:'Yakıt',kimlik:yk.Kimlik,surum:1},hedef:{tablo:'fin',sayfa:'Harcamalar',surum:1}}).catch(()=>{});
 assert.deepEqual([car.kayitlar('Yakıt')[0].Durum,fin.kayitlar('Harcamalar')[0].Durum].map(x=>x==='Silindi'),[false,false]);
});

// ---------------------------------------------------------------- Üçüncü revizyon · E1–E4 ek sınamalar (Claude)
test('E1b · Aynı içerikli eşzamanlı tekrar aynı işleme bağlanır; anahtar sırası farkı içerik farkı sayılmaz', async () => {
  const { fin, sunucu } = merkez(), A = istemci(ulasim(sunucu)), id = k();
  const kayit = harcama(id, 100), ters = Object.fromEntries(Object.entries(kayit).reverse());
  const [r1, r2] = await Promise.all([A.ekle('fin', 'Harcamalar', kayit), A.ekle('fin', 'Harcamalar', ters)]);
  assert.equal(r1.durum, 'eklendi'); assert.deepEqual(r2, r1);
  assert.equal(fin.cagri.ekle, 1);
  assert.equal(M.kararli({ b: 1, a: [2, { d: 3, c: 4 }] }), M.kararli({ a: [2, { c: 4, d: 3 }], b: 1 }));
});

test('E1c · Bağlı eklemede aynı kimlikler farklı içerikle yoldayken reddedilir, aynı içerik tek işlem olur', async () => {
  const { car, fin, sunucu } = merkez(), A = istemci(ulasim(sunucu)), yk = mYakit(50000), hr = mGider(50000);
  const p1 = bagliMerkez(A, yk, hr);
  const [, farkli, ayni] = await Promise.allSettled([p1, bagliMerkez(A, yk, { ...hr, 'Tutar (kart para birimi)': 1 }), bagliMerkez(A, { ...yk }, { ...hr })]);
  assert.equal(farkli.reason.kod, 'KIMLIK_ICERIK_FARKLI');
  assert.equal(ayni.status, 'fulfilled');
  assert.deepEqual([car.cagri.ekle, fin.cagri.ekle], [1, 1]);
  assert.equal(fin.kayitlar('Harcamalar')[0]['Tutar (kart para birimi)'], 50000);
});

test('E2b · Çevrimdışında aynı içerikli tekrar reddedilmez, giden kutusunda tek istek kalır; bağlantı dönünce ilk tutar yazılır', async () => {
  const { fin, sunucu } = merkez(), id = k();
  const A = istemci(ulasim(sunucu, Array(9).fill('once')));
  for (const v of [100, 100]) await assert.rejects(A.ekle('fin', 'Harcamalar', harcama(id, v)), e => e.kod === 'BELIRSIZ');
  await assert.rejects(A.ekle('fin', 'Harcamalar', harcama(id, 200)), e => e.kod === 'KIMLIK_ICERIK_FARKLI');
  assert.equal((await A.yedekVerisi()).istekler.length, 1);
  const B = istemci(ulasim(sunucu));
  await B.yedektenYukle(await A.yedekVerisi());
  await B.bekleyenleriGonder();
  assert.equal(fin.kayitlar('Harcamalar')[0]['Tutar (kart para birimi)'], 100);
});

test('E3b · Sürümsüz güncelleme ve silme istemcide ağa çıkmadan, sunucuda doğrudan gelen istekte reddedilir', async () => {
  const { fin, sunucu } = merkez(); let cagri = 0;
  const A = istemci(async g => { cagri++; return sunucu.isle(g); }), id = k();
  await A.ekle('fin', 'Harcamalar', harcama(id, 100)); cagri = 0;
  await assert.rejects(A.guncelle('fin', 'Harcamalar', id, { Kategori: 'Eski' }), e => e.kod === 'ISTEK_GECERSIZ');
  await assert.rejects(A.sil('fin', 'Harcamalar', id), e => e.kod === 'ISTEK_GECERSIZ');
  await assert.rejects(A.guncelle('fin', 'Harcamalar', id, { Kategori: 'Eski' }, { surum: 0 }), e => e.kod === 'ISTEK_GECERSIZ');
  assert.equal(cagri, 0);
  for (const g of [
    { sozlesme: 1, istekNo: 'x', islem: 'guncelle', tablo: 'fin', sayfa: 'Harcamalar', kimlik: id, degisenler: { Kategori: 'Eski' } },
    { sozlesme: 1, istekNo: 'y', islem: 'sil', tablo: 'fin', sayfa: 'Harcamalar', kimlik: id, surum: '1' },
    { sozlesme: 1, istekNo: 'z', islem: 'bagliSil', kaynak: { tablo: 'car', sayfa: 'Yakıt', kimlik: id }, hedef: { tablo: 'fin', sayfa: 'Harcamalar' } },
  ]) assert.equal((await sunucu.isle(g)).kod, 'ISTEK_GECERSIZ');
  assert.equal(fin.cagri.guncelle, 0);
  assert.equal((await A.sil('fin', 'Harcamalar', id, { surum: 1 })).surum, 2);    // geçerli sürümle başarılı silme korunur
  assert.equal(fin.kayitlar('Harcamalar')[0].Durum, 'Silindi');
});

test('E4b · Bağlı silme: kaynak ya da gider sürümü eskiyse veya gider beklenen kayıt değilse iki tabloda da sıfır yazım', async () => {
  const { car, fin, sunucu } = merkez(), A = istemci(ulasim(sunucu));
  const yk = mYakit(20000), hr = mGider(20000), baska = mGider(1);
  await bagliMerkez(A, yk, hr);
  await A.guncelle('car', 'Yakıt', yk.Kimlik, { İstasyon: 'Yeni istasyon' }, { surum: 1 });   // yakıt sürümü 2 oldu
  const sil = (ks, hs, hk) => A.bagliSil({ kaynak: { tablo: 'car', sayfa: 'Yakıt', kimlik: yk.Kimlik, surum: ks }, hedef: { tablo: 'fin', sayfa: 'Harcamalar', kimlik: hk, surum: hs } });
  const g0 = car.cagri.guncelle + fin.cagri.guncelle;
  await assert.rejects(sil(1, 1, hr.Kimlik), e => e.kod === 'CAKISMA');       // kaynak eski
  await A.guncelle('fin', 'Harcamalar', hr.Kimlik, { Kategori: 'Ev' }, { surum: 1 });
  await assert.rejects(sil(2, 1, hr.Kimlik), e => e.kod === 'CAKISMA');       // gider eski
  await assert.rejects(sil(2, 2, baska.Kimlik), e => e.kod === 'BAGLANTI_UYUSMAZ');
  assert.equal(car.cagri.guncelle + fin.cagri.guncelle, g0 + 1);               // yalnız aradaki gider düzenlemesi
  assert.deepEqual([car.kayitlar('Yakıt')[0].Durum, fin.kayitlar('Harcamalar')[0].Durum].map(x => x === 'Silindi'), [false, false]);
  await sil(2, 2, hr.Kimlik);
  assert.deepEqual([car.kayitlar('Yakıt')[0].Sürüm, fin.kayitlar('Harcamalar')[0].Sürüm], [3, 3]);
});

test('E4c · Yarım bağlı silme: yakıt işaretlendikten sonra yürütme kesildi; sıradaki yürütme gideri sürümle tamamlar', async () => {
  const { car, fin, sunucu } = merkez(), g = ulasim(sunucu), A = istemci(g, { deneme: 1 }), yk = mYakit(33000), hr = mGider(33000);
  await bagliMerkez(A, yk, hr);
  g.kesinti = { ad: 'fin', islem: 'guncelle', zaman: 'once' };
  const istek = { kaynak: { tablo: 'car', sayfa: 'Yakıt', kimlik: yk.Kimlik, surum: 1 }, hedef: { tablo: 'fin', sayfa: 'Harcamalar', kimlik: hr.Kimlik, surum: 1 } };
  await assert.rejects(A.bagliSil(istek), e => e.kod === 'BELIRSIZ');
  assert.equal(car.kayitlar('Yakıt')[0].Durum, 'Silindi');
  assert.notEqual(fin.kayitlar('Harcamalar')[0].Durum, 'Silindi');
  assert.equal((await istemci(ulasim(sunucu)).durum()).durum, 'hazir');      // herhangi bir yürütme
  assert.equal(fin.kayitlar('Harcamalar')[0].Durum, 'Silindi');
  assert.equal((await A.bekleyenleriGonder()).gonderildi, 1);                 // istemcinin tekrarı ikinci yazım üretmez
  assert.deepEqual([car.kayitlar('Yakıt')[0].Sürüm, fin.kayitlar('Harcamalar')[0].Sürüm], [2, 2]);
  assert.equal(car.cagri.guncelle + fin.cagri.guncelle, 2);
});

test('E4d · Yarım silmede gider arada değiştiyse sunucu tamamlamaz; gider korunur', async () => {
  const { car, fin, sunucu } = merkez(), g = ulasim(sunucu), A = istemci(g, { deneme: 1 }), yk = mYakit(34000), hr = mGider(34000);
  await bagliMerkez(A, yk, hr);
  g.kesinti = { ad: 'fin', islem: 'guncelle', zaman: 'once' };
  await assert.rejects(A.bagliSil({ kaynak: { tablo: 'car', sayfa: 'Yakıt', kimlik: yk.Kimlik, surum: 1 }, hedef: { tablo: 'fin', sayfa: 'Harcamalar', kimlik: hr.Kimlik, surum: 1 } }), e => e.kod === 'BELIRSIZ');
  const satir = fin.s.get('Harcamalar')[1]; satir[SURUMLU.indexOf('Kategori')] = 'Elle'; satir[SURUMLU.indexOf('Sürüm')] = 2;  // arayüzden düzenleme
  await istemci(ulasim(sunucu)).durum();
  assert.notEqual(fin.kayitlar('Harcamalar')[0].Durum, 'Silindi');
  assert.equal(fin.kayitlar('Harcamalar')[0].Kategori, 'Elle');
  assert.equal(car.kayitlar('Yakıt')[0].Durum, 'Silindi');                    // tamamlanan adım korunur, durum incelemeye kalır
});

test('Yedek denetimi · Desteklenmeyen sürüm, gövdeyle uyuşmayan anahtar ve geçersiz istek hiçbir şey yazmadan reddedilir', async () => {
  const { sunucu } = merkez(), id = k();
  const A = istemci(ulasim(sunucu, Array(3).fill('once')));
  await assert.rejects(A.ekle('fin', 'Harcamalar', harcama(id, 5)), e => e.kod === 'BELIRSIZ');
  const yedek = JSON.parse(JSON.stringify(await A.yedekVerisi()));
  const B = istemci(ulasim(sunucu));
  const bos = async () => (await B.yedekVerisi()).istekler.length;
  await assert.rejects(B.yedektenYukle({ ...yedek, surum: 2 }), e => e.kod === 'YEDEK_GECERSIZ');
  const anahtarBozuk = JSON.parse(JSON.stringify(yedek)); anahtarBozuk.istekler[0].anahtar = 'ekle|fin|Harcamalar|HR-baska';
  await assert.rejects(B.yedektenYukle(anahtarBozuk), e => e.kod === 'YEDEK_GECERSIZ');
  const govdeBozuk = JSON.parse(JSON.stringify(yedek)); govdeBozuk.istekler[0].govde.kayitlar[0].Kimlik = k();
  await assert.rejects(B.yedektenYukle(govdeBozuk), e => e.kod === 'YEDEK_GECERSIZ');
  const karisik = JSON.parse(JSON.stringify(yedek)); karisik.istekler.push({ tur: 'merkezi', anahtar: 'x', govde: { sozlesme: 1, islem: 'sil' } });
  await assert.rejects(B.yedektenYukle(karisik), e => e.kod === 'YEDEK_GECERSIZ');
  assert.equal(await bos(), 0);                                               // hiçbiri yazılmadı
  assert.equal(await B.yedektenYukle(yedek), 1);
});

for (const yerel of [true, false]) test('F1 · Yedek çakışması, ilk yazımdan önce durur · ' + (yerel ? 'yerel kutu' : 'tek yedek'), async () => {
  const { sunucu } = merkez(), id = k();
  const kutu = () => istemci(ulasim(sunucu, ['once', 'once']), { deneme: 1 });
  const A = kutu(), B = kutu(), C = yerel ? A : kutu();
  for (const [c, kimlik, tutar] of [[A, id, 100], [B, k(), 300], [B, id, 200]]) {
    await assert.rejects(c.ekle('fin', 'Harcamalar', harcama(kimlik, tutar)));
  }
  const a = await A.yedekVerisi(), b = await B.yedekVerisi();
  assert.equal(b.istekler.length, 2);
  const once = structuredClone(await C.yedekVerisi());
  if (!yerel) b.istekler.push(...a.istekler);
  await assert.rejects(C.yedektenYukle(b), e => e.kod === 'KIMLIK_ICERIK_FARKLI');
  assert.deepEqual(await C.yedekVerisi(), once);
});
