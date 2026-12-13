// VAKANÜVİS › Seul Radarı: Seul ve çevresindeki (Gyeonggi / Incheon) fuar, maç ve etkinlikler.
// Veri herkese açık data/seul-etkinlikleri.json; Google girişi ve arşiv kilidi gerekmez.
(function (root) {
  'use strict';
  const KATEGORI = [
    ['tumu', 'Tümü', null],
    ['baby', 'Bebek & Fuar', ['baby']],
    ['sports', 'Spor', ['sports']],
    ['tech', 'Teknoloji', ['tech']],
    ['moda', 'Moda & Festival', ['fashion', 'festival']],
  ];
  const SPOR = { volleyball: 'Voleybol', football: 'Futbol', basketball: 'Basketbol' };
  const AYLAR = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
  const GUNLER = ['Paz', 'Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt'];
  const ANAHTAR = 'tamga:radar:kategori';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const gunNo = s => Math.round(Date.UTC(+s.slice(0, 4), +s.slice(5, 7) - 1, +s.slice(8, 10)) / 864e5);
  const seulBugun = () => new Date(Date.now() + 9 * 36e5).toISOString().slice(0, 10);
  const tarihOk = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
  const gunYaz = s => { const d = new Date(s + 'T00:00:00Z'); return `${d.getUTCDate()} ${AYLAR[d.getUTCMonth()]} ${GUNLER[d.getUTCDay()]}`; };

  /** Kategoriye göre süz, bitenleri at, başlangıca göre sırala; her etkinliğe durum rozeti ekle. */
  function hazirla(events, bugun = seulBugun(), kategori = 'tumu') {
    const kapsam = (KATEGORI.find(k => k[0] === kategori) || KATEGORI[0])[2];
    const b = gunNo(bugun);
    return (Array.isArray(events) ? events : [])
      .filter(e => e && tarihOk(e.startDate) && (!kapsam || kapsam.includes(e.category)))
      .map(e => {
        const bas = gunNo(e.startDate), bit = gunNo(tarihOk(e.endDate) ? e.endDate : e.startDate);
        const kalan = bas - b;
        const durum = bit < b ? 'bitti' : bas <= b ? 'suruyor' : kalan <= 4 ? 'yakin' : 'ileride';
        const rozet = durum === 'suruyor' ? (bit === b ? 'Son gün' : 'Sürüyor') : durum === 'yakin' ? (kalan === 0 ? 'Bugün' : kalan === 1 ? 'Yarın' : 'D-' + kalan) : '';
        return { ...e, kalan, durum, rozet, buHafta: durum === 'suruyor' || durum === 'yakin' };
      })
      .filter(e => e.durum !== 'bitti')
      .sort((x, y) => x.startDate.localeCompare(y.startDate) || (x.priority || 9) - (y.priority || 9));
  }

  let veri = null;
  async function yukle(taze = false) {
    if (veri && !taze) return veri;
    const r = await fetch('data/seul-etkinlikleri.json?t=' + Date.now(), { cache: 'no-store' });
    if (!r.ok) throw Error('Etkinlik listesi alınamadı (' + r.status + ')');
    return (veri = await r.json());
  }
  function secili() { try { return root.localStorage.getItem(ANAHTAR) || 'baby'; } catch (e) { return 'baby'; } }

  function kart(e) {
    const tarih = e.endDate && e.endDate !== e.startDate ? `${gunYaz(e.startDate)} – ${gunYaz(e.endDate)}` : gunYaz(e.startDate);
    const ucret = [e.fee, e.notes].filter(Boolean).join(' · ');
    return `<article class="radar-kart${e.priority === 1 ? ' oncelik' : ''}${e.buHafta ? ' yakin' : ''}" data-kat="${esc(e.category)}">
      <div class="radar-tarih"><b>${esc(String(+e.startDate.slice(8, 10)))}</b><span>${esc(AYLAR[+e.startDate.slice(5, 7) - 1])}</span></div>
      <div class="radar-govde">
        <div class="radar-rozetler">${e.rozet ? `<span class="radar-rozet sicak">${esc(e.rozet)}</span>` : ''}${e.priority === 1 ? '<span class="radar-rozet altin">Öncelikli</span>' : ''}${e.sport && SPOR[e.sport] ? `<span class="radar-rozet">${SPOR[e.sport]}</span>` : ''}</div>
        <h3>${esc(e.titleTr || e.title)}</h3>
        ${e.titleTr && e.title ? `<p class="radar-ko" lang="ko">${esc(e.title)}</p>` : ''}
        <p class="radar-satir">${esc(tarih)}${e.hours && e.hours !== '-' ? ' · ' + esc(e.hours) : ''}</p>
        <p class="radar-satir">${esc([e.venue, e.city].filter(Boolean).join(' · '))}</p>
        ${ucret ? `<p class="radar-ucret">${esc(ucret)}</p>` : ''}
        <div class="inline">${/^https:\/\//.test(e.url || '') ? `<a class="btn ghost" href="${esc(e.url)}" target="_blank" rel="noopener noreferrer">Siteyi aç</a>` : ''}<button type="button" class="btn ghost" data-radar-takvim="${esc(e.id)}">Takvime ekle</button></div>
      </div></article>`;
  }

  async function gorunum() {
    let d;
    try { d = await yukle(); } catch (e) { return `<div class="card"><p>Seul Radarı yüklenemedi: ${esc(e.message)}</p></div>`; }
    const kat = secili(), liste = hazirla(d.events, seulBugun(), kat);
    const sayi = k => hazirla(d.events, seulBugun(), k).length;
    const hafta = liste.filter(e => e.buHafta).length;
    return `<div class="radar">
      <div class="radar-cipler" role="tablist">${KATEGORI.map(([k, ad]) => `<button type="button" role="tab" aria-selected="${k === kat}" data-radar-kat="${k}">${ad}<small>${sayi(k)}</small></button>`).join('')}</div>
      <p class="small mute radar-ozet">${esc(d.region || 'Seul')} · ${liste.length} etkinlik${hafta ? ` · ${hafta} tanesi bu hafta` : ''}${d.updatedAt ? ` · liste ${esc(gunYaz(String(d.updatedAt).slice(0, 10)))} tarihli` : ''}</p>
      ${liste.length ? liste.map(kart).join('') : '<div class="empty">Bu kategoride yaklaşan etkinlik yok.</div>'}
      <p class="small mute">Tarih, saat ve ücretleri gitmeden önce etkinliğin kendi sitesinden doğrulayın.</p></div>`;
  }

  if (root.document) {
    root.document.addEventListener('click', e => {
      const k = e.target.closest?.('[data-radar-kat]');
      if (k) { try { root.localStorage.setItem(ANAHTAR, k.dataset.radarKat); } catch (err) { /* yok */ } root.bjkRender?.(); return; }
      const t = e.target.closest?.('[data-radar-takvim]');
      if (!t || !veri) return;
      const ev = veri.events.find(x => x.id === t.dataset.radarTakvim); if (!ev) return;
      const saat = /^\d{1,2}:\d{2}/.exec(ev.hours || '')?.[0] || '';
      root.TAMGA?.boruMotor?.ac?.('randevu', { baslik: (ev.titleTr || ev.title).slice(0, 100), tarih: ev.startDate, baslangic: saat.padStart(5, '0'), bitis: '', yer: [ev.venue, ev.city].filter(Boolean).join(', '), kategori: 'Şahsi plan' });
    });
  }
  const api = { hazirla, gorunum, yukle, KATEGORI };
  root.TAMGA = root.TAMGA || {};
  root.TAMGA.seulRadar = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window === 'undefined' ? globalThis : window);
