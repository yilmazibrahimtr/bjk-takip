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
  constructor() { this.s = new Map(); this.f = new Map(); this.plan = []; this.cagri = { oku: 0, ekle: 0, guncelle: 0 }; this.okumaSonrasi = null; }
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

test('T5 · Sunucu yazmadı, yanıt kayboldu: aynı kimlikle yeniden gönderilir, tek satır', async () => {
  const t = harcamaTablosu(50), y = katman(t), A = k();
  t.hataEkle('ekle', 'yazilmadi');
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
  const t = harcamaTablosu(30), gunluk = Y.bellekGunlugu();
  const y = katman(t, { gunluk, deneme: 2 }), A = k(), B = k();
  t.hataEkle('ekle', 'yanit-kaybi'); t.hataEkle('oku', 'yazilmadi');     // A yazıldı ama uzlaştırma okuması da düştü
  await assert.rejects(y.ekle('Harcamalar', harcama(A, 1)), e => e.kod === 'BELIRSIZ' || e.belirsiz);
  t.plan.length = 0;
  t.hataEkle('ekle', 'yazilmadi'); t.hataEkle('ekle', 'yazilmadi');     // B hiç yazılmadı
  await assert.rejects(y.ekle('Harcamalar', harcama(B, 2)), e => e.kod === 'BELIRSIZ');
  const rapor = await katman(t, { gunluk }).bekleyenleriUzlastir();
  assert.equal(say(t, 'Harcamalar', o => o.Kimlik === A), 1);
  assert.equal(say(t, 'Harcamalar', o => o.Kimlik === B), 1);
  assert.ok(rapor.tamam + rapor.gonderildi >= 2, JSON.stringify(rapor));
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
