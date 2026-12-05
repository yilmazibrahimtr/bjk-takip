/* OTAĞ ana ekranı ve SPOR girişi: BÖRÜ AI bandı, selamlama ve saatler, görselli modül karoları, günün özeti. */
(function () {
  'use strict';
  const IKON = name => `img/ikon/${name}.png`;
  // [ad, rota, ikon, renk, kısa açıklama]
  // [ad, rota, görsel, kısa açıklama] — görseller img/otag (kullanıcının tasarımından)
  const ROWS = [
    ['uc', [
      ['VAKANÜVİS', 'ajanda', 'ajanda', 'Takvim, görev ve kronoloji'],
      ['AHVAL', 'gundem', 'gundem', 'Gündem, haber ve analiz'],
      ['SPOR', 'spor', 'spor', 'Futbol, basketbol ve istatistik'],
    ]],
    ['uc', [
      ['OCAK', 'ocak', 'ocak', 'Aile, ev ve yaşam'],
      ['SAĞLIK', 'saglik', 'saglik', 'Sağlık takibi ve iyi yaşam'],
      ['SEYİR', 'seyahat', 'seyahat', 'Seyahat, görev ve keşif'],
    ]],
    ['dort', [
      ['GARAJ', 'arac', 'arac', 'Araçlarım ve sürüş verileri'],
      ['DEFTERDAR', 'finans', 'finans', 'Bütçe, harcama ve finans'],
      ['KASA', 'kasa', 'kasa', 'Belge, şifre ve yedek'],
      ['NOTLAR', 'notlar', 'notlar', 'Not, fikir ve rehber'],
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
  function karo([label, route, pic, sub], i) {
    const bjk = route === 'spor';
    return `<button type="button" class="k-tile${bjk ? ' k-bjk' : ''}" data-go="${route}" style="--i:${i}">
      <span class="k-pic" aria-hidden="true"><img src="img/otag/${pic}.webp" alt="" decoding="async" draggable="false"></span>
      ${bjk ? '<span class="k-arma" aria-hidden="true"><img src="img/0d7efc1766c9d8-96.png" alt="" decoding="async"></span>' : ''}
      <b>${label}</b><small>${esc(sub)}</small></button>`;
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
    let n = 0;
    const rows = ROWS.map(([kind, items]) => { const html = `<nav class="k-grid k-${kind}" aria-label="TAMGA bölümleri">${items.map((x, i) => karo(x, n + i)).join('')}</nav>`; n += items.length; return html; }).join('');
    setTimeout(() => { const g = document.querySelector('[data-glance]'); if (g) fillGlance(g); startClocks(); }, 0);
    return `<section class="otag3" aria-label="OTAĞ ana ekranı">
      <div class="k-otag"><img src="img/otag/otag.webp" alt="" aria-hidden="true" decoding="async" draggable="false">
        <div class="k-otag-t"><b>OTAĞ</b><span>${greeting(seoulHour())}, İbrahim</span></div>
        <div class="k-saat"><span><small>Seul</small><b data-clk="Asia/Seoul">${clock('Asia/Seoul')}</b></span><span><small>İstanbul</small><b data-clk="Europe/Istanbul">${clock('Europe/Istanbul')}</b></span></div></div>
      <button type="button" class="k-boru3" data-go="bilge/arama" aria-label="BÖRÜ AI’ye sor">
        <img src="img/otag/boru-genis.webp" alt="" decoding="async" draggable="false">
        <span class="k-boru-t"><b>BÖRÜ <em>AI</em></b><small>Dijital dünyanda yol göstericin.</small></span><span class="k-boru-sor">Bir şey sor</span></button>
      ${rows}
      <button type="button" class="k-kunye" data-go="kunye"><span class="k-kunye-pic" aria-hidden="true"><img src="img/otag/kunye.webp" alt="" decoding="async" draggable="false"></span>
        <span class="k-kunye-t"><b>KÜNYE</b><small>Öğrenim, meslek, görevler, eğitimler, CV ve hayat çizelgesi</small></span><span class="k-kunye-ok" aria-hidden="true">›</span></button>
      <div class="o-glance-wrap"><div class="o-h">Bugün ve yakında</div><div class="o-glance" data-glance>
        <span class="o-card iskelet"></span><span class="o-card iskelet"></span><span class="o-card iskelet"></span></div></div>
    </section>`;
  };
  window.TAMGA.spor = () => `<h1>SPOR</h1><div class="bjk-bant"><img src="img/0d7efc1766c9d8-96.png" alt="Beşiktaş JK arması" decoding="async"><div><b>BEŞİKTAŞ</b><small>Jimnastik Kulübü</small></div><span aria-hidden="true">1903’ten beri</span></div><div class="otag2 o-spor">${grid(SPORTS, 'iki', 0, 'Spor dalları')}</div>`;
})();
