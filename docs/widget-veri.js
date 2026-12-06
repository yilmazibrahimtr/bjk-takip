/* Ana ekran widget'larına veri: uygulama açıkken telefondaki widget'lara küçük bir özet gönderir (yalnızca cihazda kalır). */
(function (root) {
  'use strict';
  const A = () => root.Android && root.Android.setWidgetData ? root.Android : null;
  const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const SAAT = { 'Her sabah': '08:00', 'Her öğlen': '12:30', 'Her akşam': '20:00' };
  function ne(item) {
    const d = new Date(item.due + 'T00:00:00'), t = new Date(); t.setHours(0, 0, 0, 0);
    const fark = Math.round((d - t) / 864e5), saat = item.time ? ' ' + String(item.time).slice(0, 5) : '';
    return (fark === 0 ? 'Bugün' : fark === 1 ? 'Yarın' : d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', weekday: 'short' })) + saat;
  }
  async function ajanda() {
    const B = root.BJKP; if (!B || !B.feed) return null;
    const bugun = ymd(new Date()), simdi = new Date().toTimeString().slice(0, 5);
    const L = (await B.feed(14)).filter(x => x.due && (x.due > bugun || (x.due === bugun && (!x.time || String(x.time).slice(0, 5) >= simdi))))
      .sort((a, b) => (a.due + (a.time || '')).localeCompare(b.due + (b.time || '')));
    const x = L[0]; return x ? { baslik: x.title, ne: ne(x), rota: x.route || 'ajanda' } : null;
  }
  async function ilac() {
    const L = root.TAMGA && root.TAMGA.localArchive; if (!L) return {};
    if (!L.unlocked || !L.unlocked()) return { ilacKilitli: !!(L.hasProfile && await L.hasProfile()) };
    const bugun = ymd(new Date());
    const R = (await L.list(true)).filter(r => r.scope === 'saglik/ilaclar').map(r => r.values)
      .filter(v => (v.repeat && !/tek sefer/i.test(v.repeat)) || v.due === bugun)
      .map(v => ({ saat: v.time || SAAT[v.repeat] || '—', ad: (v.kisi && v.kisi !== 'Ben' ? v.kisi + ': ' : '') + v.title }))
      .sort((a, b) => a.saat.localeCompare(b.saat));
    return { ilac: R, ilacKilitli: false };
  }
  function saglik() {
    let d = null; try { d = JSON.parse(localStorage.getItem('tamga:hc:son') || 'null'); } catch (e) { }
    if (!d) return null;
    const bugun = ymd(new Date()), g = (d.gun || []).find(x => x.tarih === bugun);
    const u = (d.uyku || []).slice().sort((a, b) => b.bit - a.bit)[0];
    let uyku = '', uykuNot = 'son uyku';
    if (u) { const dk = Math.round((u.bit - u.bas) / 6e4) - ((u.evre && u.evre.uyanik) || 0); uyku = Math.floor(dk / 60) + ' sa ' + String(dk % 60).padStart(2, '0'); uykuNot = new Date(u.bit).toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' }) + ' sabahı'; }
    return { adim: g && g.adim != null ? g.adim : undefined, uyku, uykuNot };
  }
  let son = 0, calisiyor = false;
  async function gonder(zorla) {
    const an = A(); if (!an || calisiyor || (!zorla && Date.now() - son < 5 * 60e3)) return;
    calisiyor = true;
    try {
      const out = {};
      const [a, i, ar] = await Promise.all([ajanda().catch(() => null), ilac().catch(() => ({})), root.BJKP && root.BJKP.widgetArac ? root.BJKP.widgetArac().catch(() => null) : null]);
      out.ajanda = a; Object.assign(out, i); if (ar) out.arac = ar;
      const s = saglik(); if (s) out.saglik = s;
      an.setWidgetData(JSON.stringify(out)); son = Date.now();
    } catch (e) { } finally { calisiyor = false; }
  }
  root.bjkEylem = e => { if (root.BJKP && root.BJKP.eylem) root.BJKP.eylem(e); };
  root.TAMGA = root.TAMGA || {}; root.TAMGA.widget = { gonder };
  setTimeout(() => gonder(true), 6000);
  root.addEventListener('hashchange', () => setTimeout(() => gonder(false), 3000));
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') gonder(true); });
})(typeof window !== 'undefined' ? window : globalThis);
