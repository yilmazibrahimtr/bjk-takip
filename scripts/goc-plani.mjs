// ERGENEKON İP-2b · Eski kayıtların kimlikli yapıya güvenli göçü (planlayıcı ve uygulayıcı).
// Gerçek tabloya bağlanmaz; Apps Script sürümü merkezi yazıcıyla birlikte ChatGPT sorumluluğundadır.
// İlkeler:
// - Sütunlar yalnız sona eklenir (Durum, Kimlik, Bağlantı, Sürüm); araya sütun girmez, formül başvuruları kaymaz.
// - Kimlik yalnız boş hücreye yazılır. Her satırın parmak izi planda saklanır; uygulamada satır değişmişse atlanır.
// - Eski "GARAJ yakıt #N" notu bağlantı sayılmaz. Bağlantı yalnız giderEsle 'tam' ve bire bir (bir gider tek yakıta) olduğunda kurulur.
//   Belirsiz, çoklu ve iki yakıtın aynı gideri gösterdiği durumlar elle inceleme listesine düşer; otomatik bağlanmaz.
// - Önce kuru çalıştırma (plan), ürün sahibi onayı, tablo kopyasında prova, sonra kilit altında uygulama ve doğrulama.
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const Y = require('../docs/sheets-yazim.js');
const GD = require('../docs/garaj-defterdar.js');

export const GEREKLI = ['Durum', 'Kimlik', 'Bağlantı', 'Sürüm'];
const META = new Set(['Kimlik', 'Bağlantı', 'Sürüm']);
const metin = v => (v === undefined || v === null ? '' : String(v).trim());
const dolu = o => Object.entries(o).some(([k, v]) => k !== '_satir' && !META.has(k) && metin(v) !== '');

/** Satırın kimlik dışı içeriğinin özeti; plan ile uygulama arasında satırın değişmediğini kanıtlar. */
export function parmakIzi(o, basliklar) {
  return Y.ozetMetin(JSON.stringify(basliklar.filter(b => b && !META.has(b)).map(b => [b, metin(o[b])])));
}

/**
 * yakit / harcamalar: { basliklar, satirlar: [{ _satir, ...alanlar }] }
 * araclar: { kartAnahtar, gunOf(o), tutarOf(gider), ekstreOf(yakit) }; kimlikUret(onek) test için sabitlenebilir.
 */
export function gocPlani({ yakit, harcamalar, kartAnahtar, gunOf, tutarOf, ekstreOf, kimlikUret = onek => Y.yeniKimlik(onek) }) {
  const sutunlar = {
    'Yakıt': GEREKLI.filter(s => !yakit.basliklar.includes(s)),
    'Harcamalar': GEREKLI.filter(s => !harcamalar.basliklar.includes(s)),
  };
  const kimlik = [], baglanti = [], incele = [];
  const kimligi = new Map();                                    // satır nesnesi → (mevcut ya da planlanan) kimlik
  for (const [sayfa, T, onek] of [['Yakıt', yakit, 'YK'], ['Harcamalar', harcamalar, 'HR']]) {
    const say = new Map();
    for (const o of T.satirlar) if (metin(o.Kimlik)) say.set(metin(o.Kimlik), (say.get(metin(o.Kimlik)) || 0) + 1);
    for (const o of T.satirlar) {
      if (!dolu(o)) continue;
      const k = metin(o.Kimlik);
      if (k && say.get(k) > 1) { incele.push({ tur: 'kimlik-tekrar', sayfa, satir: o._satir, kimlik: k }); continue; }
      if (k) { kimligi.set(o, k); continue; }
      const yeni = kimlikUret(onek);
      kimligi.set(o, yeni);
      kimlik.push({ sayfa, satir: o._satir, kimlik: yeni, surum: metin(o['Sürüm']) ? null : 1, parmakIzi: parmakIzi(o, T.basliklar) });
    }
  }
  const tekrarli = new Set(incele.map(x => `${x.sayfa}|${x.satir}`));
  const yakitlar = yakit.satirlar.filter(o => dolu(o) && metin(o.Durum) !== 'Silindi' && !tekrarli.has(`Yakıt|${o._satir}`));
  const giderler = harcamalar.satirlar.filter(o => dolu(o) && !tekrarli.has(`Harcamalar|${o._satir}`));
  const sahip = new Map();                                      // gider → [yakıt]
  for (const y of yakitlar) {
    const yk = kimligi.get(y);
    const e = GD.giderEsle({
      yakit: { satir: y._satir, gun: gunOf(y), kart: y['Kart'], ekstre: ekstreOf(y), kimlik: yk },
      harcamalar: giderler, basliklar: harcamalar.basliklar, kartAnahtar, gunOf, tutarOf,
      digerYakitlar: yakitlar.filter(z => z !== y).map(z => ({ satir: z._satir, gun: gunOf(z), kart: z['Kart'], ekstre: ekstreOf(z) })),
    });
    if (e.durum === 'tam') { if (!sahip.has(e.kayit)) sahip.set(e.kayit, []); sahip.get(e.kayit).push(y); }
    else if (e.durum === 'coklu' || e.durum === 'belirsiz') incele.push({ tur: e.durum, sayfa: 'Yakıt', satir: y._satir, kimlik: yk, adaylar: (e.adaylar || []).map(a => a._satir), neden: e.neden });
  }
  for (const [g, ys] of sahip) {
    if (ys.length > 1) { incele.push({ tur: 'cift-sahip', sayfa: 'Harcamalar', satir: g._satir, yakitSatirlari: ys.map(y => y._satir) }); continue; }
    const y = ys[0], yk = kimligi.get(y), gk = kimligi.get(g);
    const giderBagli = metin(g['Bağlantı']) === yk, isaretli = metin(y['Bağlantı']) === gk;
    if (giderBagli && isaretli) continue;                        // zaten tamam
    baglanti.push({
      yakit: { satir: y._satir, kimlik: yk, parmakIzi: parmakIzi(y, yakit.basliklar), yaz: !isaretli },
      gider: { satir: g._satir, kimlik: gk, parmakIzi: parmakIzi(g, harcamalar.basliklar), yaz: !giderBagli },
    });
  }
  return {
    sutunlar, kimlik, baglanti, incele,
    ozet: { sutun: sutunlar['Yakıt'].length + sutunlar['Harcamalar'].length, kimlik: kimlik.length, baglanti: baglanti.length, incele: incele.length },
    basliklar: { 'Yakıt': yakit.basliklar.slice(), 'Harcamalar': harcamalar.basliklar.slice() },
  };
}

/**
 * Planı uygular. apiler: { 'Yakıt': api(IDS.car), 'Harcamalar': api(IDS.fin) } (oku, guncelle). Çağıran tek yazıcı kilidini tutar.
 * Satır parmak izi tutmazsa ya da hedef hücre artık boş değilse o satır atlanır ve raporlanır; hiçbir hücre üzerine yazılmaz.
 */
export async function gocUygula({ apiler, plan }) {
  const rapor = { sutun: 0, kimlik: 0, baglanti: 0, atlanan: [] };
  const harf = i => Y.sutunHarf(i), ad = s => `'${s.replace(/'/g, "''")}'`;
  const basliklar = {};
  for (const sayfa of ['Yakıt', 'Harcamalar']) {
    const [ilk = []] = await apiler[sayfa].oku(`${ad(sayfa)}!1:1`);
    const h = ilk.map(metin);
    const eksik = (plan.sutunlar[sayfa] || []).filter(s => !h.includes(s));
    if (eksik.length) {
      await apiler[sayfa].guncelle(eksik.map((s, i) => ({ range: `${ad(sayfa)}!${harf(h.length + i)}1`, values: [[s]] })));
      h.push(...eksik); rapor.sutun += eksik.length;
    }
    basliklar[sayfa] = h;
  }
  const satirOku = async (sayfa, satir) => {
    const h = basliklar[sayfa];
    const [r = []] = await apiler[sayfa].oku(`${ad(sayfa)}!A${satir}:${harf(h.length - 1)}${satir}`);
    const o = {}; h.forEach((b, i) => { o[b] = r[i] ?? ''; }); return o;
  };
  const hucre = (sayfa, satir, sutun, deger) => ({ range: `${ad(sayfa)}!${harf(basliklar[sayfa].indexOf(sutun))}${satir}`, values: [[deger]] });
  for (const k of plan.kimlik) {
    const o = await satirOku(k.sayfa, k.satir);
    if (metin(o.Kimlik)) { if (metin(o.Kimlik) !== k.kimlik) rapor.atlanan.push({ ...k, neden: 'Kimlik hücresi dolu' }); continue; }
    if (parmakIzi(o, plan.basliklar[k.sayfa]) !== k.parmakIzi) { rapor.atlanan.push({ ...k, neden: 'Satır plandan sonra değişti' }); continue; }
    const veri = [hucre(k.sayfa, k.satir, 'Kimlik', k.kimlik)];
    if (k.surum && !metin(o['Sürüm'])) veri.push(hucre(k.sayfa, k.satir, 'Sürüm', k.surum));
    await apiler[k.sayfa].guncelle(veri); rapor.kimlik++;
  }
  for (const b of plan.baglanti) {
    const y = await satirOku('Yakıt', b.yakit.satir), g = await satirOku('Harcamalar', b.gider.satir);
    const uygun = metin(y.Kimlik) === b.yakit.kimlik && metin(g.Kimlik) === b.gider.kimlik
      && parmakIzi(y, plan.basliklar['Yakıt']) === b.yakit.parmakIzi && parmakIzi(g, plan.basliklar['Harcamalar']) === b.gider.parmakIzi
      && (!b.gider.yaz || !metin(g['Bağlantı'])) && (!b.yakit.yaz || !metin(y['Bağlantı']));
    if (!uygun) { rapor.atlanan.push({ ...b, neden: 'Satır, kimlik ya da bağlantı plandan sonra değişti' }); continue; }
    if (b.gider.yaz) await apiler['Harcamalar'].guncelle([hucre('Harcamalar', b.gider.satir, 'Bağlantı', b.yakit.kimlik)]);
    if (b.yakit.yaz) await apiler['Yakıt'].guncelle([hucre('Yakıt', b.yakit.satir, 'Bağlantı', b.gider.kimlik)]);
    rapor.baglanti++;
  }
  return rapor;
}
