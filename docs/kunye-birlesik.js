/* KÜNYE birleştirme katmanı.
   1) Aynı rütbe, görev ya da eğitimin farklı yerlerde veya ufak yazım farklarıyla tekrar eden kayıtlarını tek kayıtta toplar.
   2) Yurt dışı görev ve eğitimleri aynı tarihli, aynı yerdeki SEYİR ziyaretleriyle eşleştirir; akışta tek parça görünürler.
   Saf işlevlerdir; arşivi değiştirmez. Arşivde kalıcı birleştirme yalnız kullanıcı onaylayınca yapılır. */
(function (root) {
  'use strict';

  const KISALT = [
    [/\byrd\b\.?/g, ' yardimcisi '], [/\bkom\b\.?/g, ' komiser '], [/\bem\b\.?/g, ' emniyet '], [/\bmd\b\.?/g, ' mudur '],
    [/\bbas\s+komiser/g, ' baskomiser '], [/\bsb\b\.?/g, ' sube '],
  ];
  function norm(value) {
    let s = String(value ?? '').toLocaleLowerCase('tr').normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/ı/g, 'i')
      .replace(/[^\p{L}\p{N}]+/gu, ' ');
    for (const [re, to] of KISALT) s = s.replace(re, to);
    return s.replace(/\s+/g, ' ').trim();
  }
  const sikis = value => norm(value).replace(/ /g, '');
  // "Komiser rütbesine terfi" → "komiser"
  const rutbeAnahtar = title => sikis(norm(title).replace(/\b(rutbe\w*|terfi\w*|etti|edildi|oldu|olarak|atandi|atama)\b/g, ' '));
  const RUTBE = /(polis memuru|komiser|amir|mudur|emniyet)/;

  function tarih(value) {
    const m = /^(\d{4})(?:-(\d{2})(?:-(\d{2}))?)?/.exec(String(value ?? ''));
    return m ? { y: m[1], m: m[2] || '', d: m[3] || '', p: m[3] ? 3 : m[2] ? 2 : 1 } : null;
  }
  // Aynı yıl; ay ve gün ya aynı ya da birinde eksik
  const uyumlu = (a, b) => !!a && !!b && a.y === b.y && (!a.m || !b.m || a.m === b.m) && (!a.d || !b.d || a.d === b.d);

  function aile(r) {
    const v = r.values || {}, s = r.scope;
    if (s === 'kunye/rutbe') return 'rutbe';
    if (s === 'kunye/meslek' && /terfi/i.test(v.kind || '')) return 'rutbe';
    if (s === 'bilge/kariyer') return RUTBE.test(norm(v.title)) && !/egitim|kurs|seminer/i.test(norm(v.title)) && /terfi|rutbe/.test(norm([v.title, v.kind, v.note].join(' '))) ? 'rutbe' : v.kind === 'Görev' ? 'gorev' : 'egitimler';
    if (s === 'kunye/meslek' || s === 'kunye/yerler') return 'gorev';
    if (/^kunye\//.test(s)) return s.slice(6);
    return '';
  }
  const ONCELIK = { 'kunye/rutbe': 0, 'kunye/meslek': 1, 'kunye/gorevler': 1, 'kunye/egitimler': 1, 'kunye/verdigim': 1, 'kunye/koordinator': 1, 'kunye/ogrenim': 1, 'kunye/yerler': 2, 'bilge/kariyer': 3 };
  const dolu = v => Object.values(v || {}).filter(x => x !== '' && x != null).length;

  function tekillestir(records) {
    const gruplar = new Map(), digerleri = [];
    for (const r of records || []) {
      const a = r?.values?.title ? aile(r) : '';
      if (!a) { digerleri.push(r); continue; }
      const anahtar = a + '|' + (a === 'rutbe' ? rutbeAnahtar(r.values.title) : sikis(r.values.title));
      (gruplar.get(anahtar) || gruplar.set(anahtar, []).get(anahtar)).push(r);
    }
    const kayitlar = [...digerleri], tekrarlar = [];
    for (const [anahtar, liste] of gruplar) {
      const rutbe = anahtar.startsWith('rutbe|');
      const kumeler = [];
      for (const r of liste) {
        const t = tarih(r.values.date);
        const kume = kumeler.find(k => k.some(x => {
          const u = tarih(x.values.date);
          return rutbe ? (!t || !u || t.y === u.y) : (!t && !u) || uyumlu(t, u);
        }));
        kume ? kume.push(r) : kumeler.push([r]);
      }
      for (const kume of kumeler) {
        if (kume.length === 1) { kayitlar.push(kume[0]); continue; }
        const sirali = kume.slice().sort((a, b) => (ONCELIK[a.scope] ?? 9) - (ONCELIK[b.scope] ?? 9)
          || Number(Boolean(b.attachment)) - Number(Boolean(a.attachment)) || (tarih(b.values.date)?.p || 0) - (tarih(a.values.date)?.p || 0) || dolu(b.values) - dolu(a.values) || (b.updated || 0) - (a.updated || 0));
        const tut = sirali[0], sil = sirali.slice(1);
        const birlesik = { ...tut.values };
        for (const r of sil) for (const [k, v] of Object.entries(r.values || {})) if ((birlesik[k] === '' || birlesik[k] == null) && v !== '' && v != null) birlesik[k] = v;
        // Kısaltmasız, en açık başlık kalsın (Kom. Yrd. → Komiser Yardımcısı); terfi cümlesi rütbe adının yerine geçmesin
        const adaylar = kume.filter(r => !rutbe || r.scope !== 'kunye/meslek').map(r => String(r.values.title).trim());
        birlesik.title = adaylar.sort((a, b) => (b.match(/\./g) ? 0 : 1) - (a.match(/\./g) ? 0 : 1) || b.length - a.length)[0] || birlesik.title;
        // _esler kayda yazılmasın diye sayılamaz (non-enumerable) tutulur
        kayitlar.push(Object.defineProperty({ ...tut, values: birlesik }, '_esler', { value: sil.map(r => r.id) }));
        tekrarlar.push({ tut, sil, birlesik });
      }
    }
    return { kayitlar, tekrarlar };
  }

  // ---------- SEYİR eşleştirmesi ----------
  const YURT_DISI = /yurt\s*disi|gorevlendirme|buyukelci|irtibat|konsolos|misyon/;
  const GOREV_KAPSAM = new Set(['kunye/gorevler', 'kunye/verdigim', 'kunye/koordinator', 'kunye/egitimler', 'kunye/toplantilar']);
  const sonGun = (y, m) => new Date(Date.UTC(+y, +m, 0)).getUTCDate();
  function aralik(values) {
    const a = tarih(values.date);
    if (!a || a.p < 2) return null; // yalnız yıl yazılmış kayıtlar eşleştirme için fazla belirsiz
    const bas = `${a.y}-${a.m}-${a.d || '01'}`;
    const b = tarih(values.end) || a;
    const son = b.p === 1 ? `${b.y}-12-31` : `${b.y}-${b.m || '12'}-${b.d || String(sonGun(b.y, b.m || 12)).padStart(2, '0')}`;
    return son >= bas ? { bas, son, p: a.p } : null;
  }
  function seyirEsle(records, trips) {
    const kayitTrip = new Map(), tripKayit = new Map();
    const adaylar = (records || []).filter(r => r?.values?.title && (GOREV_KAPSAM.has(r.scope) || r.scope === 'bilge/kariyer'
      || ((r.scope === 'kunye/meslek' || r.scope === 'kunye/yerler') && YURT_DISI.test(norm([r.values.kind, r.values.institution, r.values.unit, r.values.title].join(' '))))))
      .map(r => ({ r, a: aralik(r.values), yer: norm([r.values.place, r.values.title, r.values.org, r.values.institution, r.values.unit].join(' ')) }))
      .filter(x => x.a)
      .sort((x, y) => y.a.p - x.a.p);
    // SEYİR'den mesleki olarak işaretlenen kayıtlar doğrudan bağlıdır
    for (const r of records || []) {
      const t = r?.values?.seyirId && (trips || []).find(x => x?.id === r.values.seyirId);
      if (t) { tripKayit.set(t.id, r.id); (kayitTrip.get(r.id) || kayitTrip.set(r.id, []).get(r.id)).push(t); }
    }
    for (const trip of trips || []) {
      if (!trip?.id || !trip.start || tripKayit.has(trip.id)) continue;
      const tb = String(trip.start).slice(0, 10), ts = String(trip.end || trip.start).slice(0, 10);
      const sehir = norm(trip.city), ulke = norm(trip.country);
      const uygun = adaylar.filter(({ r, a, yer }) => {
        if (a.son < tb || a.bas > ts) return false;
        const yerTutar = (sehir && yer.includes(sehir)) || (ulke && yer.includes(ulke));
        if (yerTutar) return true;
        return trip.scope !== 'yurtici' && !r.values.place && a.p === 3; // günü belli, yeri yazılmamış görev
      });
      if (!uygun.length) continue;
      const { r } = uygun[0];
      tripKayit.set(trip.id, r.id);
      (kayitTrip.get(r.id) || kayitTrip.set(r.id, []).get(r.id)).push(trip);
    }
    return { kayitTrip, tripKayit };
  }
  const seyirEtiketi = trips => trips.map(t => [t.city, t.country].filter(Boolean).join(', ')).filter(Boolean).join(' · ');

  const api = { norm, rutbeAnahtar, tekillestir, seyirEsle, seyirEtiketi };
  root.TAMGA = root.TAMGA || {};
  root.TAMGA.kunyeBirlesik = api;
  if (typeof module === 'object') module.exports = api;
})(typeof window === 'undefined' ? globalThis : window);
