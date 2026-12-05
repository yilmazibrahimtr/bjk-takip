/* OTAĞ ana ekranı ve SPOR girişi: selamlama, iki saat, BİLGE sorusu, günün özeti ve üç boyutlu modül karoları. */
(function () {
  'use strict';
  const IKON = name => `img/ikon/${name}.png`;
  // [ad, rota, ikon, renk, kısa açıklama]
  const GROUPS = [
    ['Her gün', 'uc', [
      ['VAKANÜVİS', 'ajanda', 'ajanda', '#5b8def', 'Takvim ve görevler'],
      ['AHVAL', 'gundem', 'gundem', '#7fa6e0', 'Haber ve kurlar'],
      ['SPOR', 'spor', 'spor', '#e0b24a', 'Futbol ve basketbol'],
    ]],
    ['Hayat', 'iki', [
      ['OCAK', 'ocak', 'ocak', '#e0866a', 'Ev, gebelik, bebek'],
      ['SAĞLIK', 'saglik', 'saglik', '#9a7ae0', 'Randevu ve kayıtlar'],
      ['SEYİR', 'seyahat', 'seyahat', '#4fa8e0', 'Seyahat arşivi'],
      ['GARAJ', 'arac', 'arac', '#4f7fe0', 'Torres ve giderler'],
    ]],
    ['Kayıtlar', 'uc', [
      ['DEFTERDAR', 'finans', 'finans', '#e0a83c', 'Bütçe ve harcama'],
      ['KASA', 'kasa', 'kasa', '#e0b84a', 'Belge ve şifre'],
      ['NOTLAR', 'notlar', 'notlar', '#c9c3b8', 'Not ve rehber'],
    ]],
  ];
  const SPORTS = [
    ['FUTBOL', 'f-maclar', 'futbol', '#5b8def', 'Maçlar, puan, kadro'],
    ['BASKETBOL', 'b-maclar', 'basket', '#e08a3c', 'BSL ve EuroLeague'],
    ['HABERLER', 'sporhaber', 'sporhaber', '#b9c0c8', 'Beşiktaş gündemi'],
    ['X TAKİBİ', 'sporxtakibi', 'x', '#c9d2dc', 'Hesap akışları'],
  ];
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const img = (name, size) => `<img src="${IKON(name)}" alt="" width="${size}" height="${size}" decoding="async" draggable="false">`;

  function tile([label, route, icon, color, sub], i) {
    return `<button type="button" class="o-tile" data-go="${route}" style="--mod:${color};--i:${i}">
      <span class="o-ico" aria-hidden="true">${img(icon, 128)}</span>
      <span class="o-txt"><b>${label}</b><small>${esc(sub)}</small></span>
    </button>`;
  }
  function grid(items, kind, offset, label) {
    return `<nav class="o-grid o-${kind}" aria-label="${esc(label)}">${items.map((x, i) => tile(x, offset + i)).join('')}</nav>`;
  }

  function greeting(h) { return h < 5 ? 'İyi geceler' : h < 11 ? 'Günaydın' : h < 17 ? 'İyi günler' : h < 22 ? 'İyi akşamlar' : 'İyi geceler'; }
  const clock = tz => new Intl.DateTimeFormat('tr-TR', { timeZone: tz, hour: '2-digit', minute: '2-digit' }).format(new Date());
  const seoulHour = () => +new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Seoul', hour: '2-digit', hour12: false }).format(new Date()) % 24;

  // ---------- günün özeti ----------
  const DAY = new Intl.DateTimeFormat('tr-TR', { timeZone: 'Asia/Seoul', weekday: 'short', day: 'numeric', month: 'short' });
  const TIME = new Intl.DateTimeFormat('tr-TR', { timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit' });
  const ymdSeoul = d => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(d);
  function whenLabel(iso, timed) {
    const d = new Date(iso.length === 10 ? iso + 'T12:00:00+09:00' : iso);
    const today = ymdSeoul(new Date()), tomorrow = ymdSeoul(new Date(Date.now() + 864e5)), day = ymdSeoul(d);
    const head = day === today ? 'Bugün' : day === tomorrow ? 'Yarın' : DAY.format(d);
    return timed && iso.length > 10 ? `${head}, ${TIME.format(d)}` : head;
  }
  function card(go, icon, title, body, foot) {
    return `<button type="button" class="o-card" data-go="${go}"><span class="o-card-ico" aria-hidden="true">${img(icon, 64)}</span>
      <span class="o-card-t">${esc(title)}</span><span class="o-card-b">${body}</span><span class="o-card-f">${foot}</span></button>`;
  }
  async function matchCards() {
    const list = await (window.TAMGA.nextMatches ? window.TAMGA.nextMatches() : []);
    return list.map(m => card(m.sport + '-fikstur', m.sport === 'f' ? 'futbol' : 'basket', m.sport === 'f' ? 'Sıradaki maç' : 'Sıradaki basketbol',
      esc(m.opp) + `<small>${m.home ? 'İç saha' : 'Deplasman'}${m.org ? ', ' + esc(m.org) : ''}</small>`, esc(whenLabel(m.date, m.timed))));
  }
  async function kurCard() {
    const P = window.BJKP && window.BJKP.piyData ? await window.BJKP.piyData() : null;
    const v = k => P && P.by && P.by[k] && P.by[k].v;
    const usdKrw = v('USD/KRW'), usdTry = v('USD/TRY');
    if (!usdKrw && !usdTry) return [];
    const f = (n, d) => n == null ? '–' : new Intl.NumberFormat('tr-TR', { minimumFractionDigits: d, maximumFractionDigits: d }).format(n);
    return [card('gundem/piyasa', 'kur', 'Kurlar', `<span class="o-kur"><i>$</i>₩${f(usdKrw, 0)}</span><span class="o-kur"><i>$</i>₺${f(usdTry, 2)}</span>`, P.cached ? 'Son kayıt' : 'Güncel')];
  }
  async function agendaCards() {
    if (!window.BJKP || !window.BJKP.feed) return [];
    const items = (await window.BJKP.feed(14)).filter(x => x.due).sort((a, b) => (a.due + (a.time || '')).localeCompare(b.due + (b.time || '')));
    const next = items.find(x => x.due >= ymdSeoul(new Date()));
    if (!next) return [];
    const more = items.length > 1 ? `${items.length - 1} kayıt daha` : 'Yaklaşan';
    return [card(next.route || 'ajanda', 'ajanda', 'Yaklaşan', esc(next.title) + `<small>${esc(String(next.source || '').split(' · ')[0])}</small>`, esc(whenLabel(next.due, false) + (next.time ? ', ' + next.time : '')) + ` <em>${esc(more)}</em>`)];
  }
  const withTimeout = (p, ms) => Promise.race([p, new Promise(r => setTimeout(() => r([]), ms))]).catch(() => []);
  async function fillGlance(node) {
    const [a, m, k] = await Promise.all([withTimeout(agendaCards(), 8000), withTimeout(matchCards(), 8000), withTimeout(kurCard(), 8000)]);
    if (!node.isConnected) return;
    const cards = [...a, ...m, ...k];
    if (!cards.length) { node.closest('.o-glance-wrap').remove(); return; }
    node.innerHTML = cards.join('');
    node.classList.add('dolu');
  }

  let tick;
  function startClocks() {
    clearInterval(tick);
    tick = setInterval(() => {
      const nodes = document.querySelectorAll('[data-clk]');
      if (!nodes.length) { clearInterval(tick); return; }
      nodes.forEach(n => { n.textContent = clock(n.dataset.clk); });
    }, 20000);
  }

  window.TAMGA = window.TAMGA || {};
  window.TAMGA.otag = function () {
    const date = new Intl.DateTimeFormat('tr-TR', { timeZone: 'Asia/Seoul', weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());
    let n = 0;
    const groups = GROUPS.map(([title, kind, items]) => { const html = `<section class="o-group"><div class="o-h">${title}</div>${grid(items, kind, n, title)}</section>`; n += items.length; return html; }).join('');
    setTimeout(() => { const g = document.querySelector('[data-glance]'); if (g) fillGlance(g); startClocks(); }, 0);
    return `<section class="otag2" aria-label="OTAĞ ana ekranı">
      <header class="o-hero">
        <div class="o-hello"><span>${greeting(seoulHour())},</span><b>İbrahim</b><small>${esc(date)}</small></div>
        <div class="o-clocks" aria-label="Saatler">
          <div><small>Seul</small><b data-clk="Asia/Seoul">${clock('Asia/Seoul')}</b></div>
          <div><small>İstanbul</small><b data-clk="Europe/Istanbul">${clock('Europe/Istanbul')}</b></div>
        </div>
      </header>
      <button type="button" class="o-ask" data-go="bilge/arama"><span class="o-ask-ico" aria-hidden="true">${img('bilge', 96)}</span>
        <span class="o-ask-t"><b>BİLGE’ye sor</b><small>Takvim, harcama, belge ya da not</small></span><span class="o-ask-go" aria-hidden="true"></span></button>
      <div class="o-glance-wrap"><div class="o-h">Bugün ve yakında</div><div class="o-glance" data-glance>
        <span class="o-card iskelet"></span><span class="o-card iskelet"></span><span class="o-card iskelet"></span></div></div>
      ${groups}
      <p class="o-foot">Simgeler: Microsoft Fluent Emoji, MIT lisansı.</p>
    </section>`;
  };
  window.TAMGA.spor = () => `<h1>SPOR</h1><div class="otag2 o-spor">${grid(SPORTS, 'iki', 0, 'Spor dalları')}</div>`;
})();
