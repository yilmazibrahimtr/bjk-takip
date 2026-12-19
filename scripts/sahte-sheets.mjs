// ERGENEKON · Sheets davranışını taklit eden bellek içi sahte tablo (testler için; gerçek tabloya bağlanmaz).
// scripts/sheets-yazim.test.mjs içinden olduğu gibi taşındı (İP-2b); İP-2b'de formül hücresi, satır ekleme ve satır silme eklendi.
export const harfIdx = h => [...h].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;
export function aralikCoz(a) {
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
export const agHatasi = () => Object.assign(Error('ağ bağlantısı koptu'), { belirsiz: true });
export const httpHatasi = d => Object.assign(Error('HTTP ' + d), { durum: d });

export class SahteSheets {
  constructor() { this.s = new Map(); this.f = new Map(); this.plan = []; this.cagri = { oku: 0, ekle: 0, guncelle: 0, islem: 0 }; this.okumaSonrasi = null; this.yazimOncesi = null; this.defter = []; this.r1c1 = new Map(); this.formulBozuk = false; }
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
    if (typeof v === 'string' && v.startsWith('=')) {                 // satır formülü (R1C1); değer satırın ham hücrelerinden hesaplanır
      const fn = this.r1c1.get(v); const o = {}; t[0].forEach((h, j) => { o[h] = satir[j]; });
      return fn ? fn(o) : '#REF!';
    }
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
  // ---- İP-2b · Formül ve satır işlemleri
  /** Sütundaki bütün dolu veri satırlarına R1C1 formülü koyar; fn(satırNesnesi) değeri hesaplar. */
  satirFormulu(ad, sutun, r1c1, fn) {
    this.r1c1.set(r1c1, fn);
    const t = this.s.get(ad), c = t[0].indexOf(sutun);
    for (let r = 1; r < t.length; r++) if ((t[r] || []).some((x, j) => j !== c && x !== undefined && x !== null && x !== '')) t[r][c] = r1c1;
    return this;
  }
  #formulKaynak(t, c, satir, haric) {
    for (let r = satir - 1; r >= 2; r--) { if (haric.has(r)) continue; const v = (t[r - 1] || [])[c]; if (typeof v === 'string' && v.startsWith('=')) return v; }
    return '';
  }
  /** Apps Script getFormulaR1C1 karşılığı: hücre formülü, en yakın üst kaynak satırın formülü ve değer. */
  async formulDurumu(ad, satirlar, sutunlar) {
    await null; const t = this.s.get(ad), haric = new Set(satirlar), out = [];
    for (const satir of satirlar) for (const sutun of sutunlar) {
      const c = t[0].indexOf(sutun), v = (t[satir - 1] || [])[c];
      out.push({ satir, sutun, r1c1: typeof v === 'string' && v.startsWith('=') ? v : '', kaynakR1c1: this.#formulKaynak(t, c, satir, haric), deger: this.#hucre(ad, satir, c) });
    }
    return out;
  }
  /** Apps Script copyTo(PASTE_FORMULA) karşılığı: en yakın üst kaynak satırın formülünü kopyalar (R1C1 aynen uyarlanır). */
  async formulAktar(ad, satirlar, sutunlar) {
    this.cagri.formul = (this.cagri.formul || 0) + 1; await null;
    const t = this.s.get(ad), haric = new Set(satirlar);
    for (const satir of satirlar) for (const sutun of sutunlar) {
      const c = t[0].indexOf(sutun), k = this.#formulKaynak(t, c, satir, haric);
      if (k) t[satir - 1][c] = this.formulBozuk ? k.replace('R[0]', 'R[-1]') : k;
    }
  }
  /** Arayüzden satır ekleme: index (1 tabanlı veri satırı) önüne boş ya da verilen satır girer, alttakiler kayar. */
  satirEkle(ad, index, satir = []) { this.s.get(ad).splice(index, 0, satir.slice()); }
  /** Arayüzden satır silme (fiziksel), alttakiler yukarı kayar. */
  satirSil(ad, index) { this.s.get(ad).splice(index, 1); }

}
