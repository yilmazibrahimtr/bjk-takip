/* OTAĞ günlük özeti ve Spor menüsü. */
(function (root) {
  'use strict';

  const sports = [
    ['FUTBOL', 'f-maclar', 'futbol', '#5b8def', 'Maçlar, puan, kadro'],
    ['BASKETBOL', 'b-maclar', 'basket', '#e08a3c', 'BSL ve EuroLeague'],
    ['HABERLER', 'sporhaber', 'sporhaber', '#b9c0c8', 'Beşiktaş gündemi'],
    ['X TAKİBİ', 'sporxtakibi', 'x', '#c9d2dc', 'Hesap akışları'],
  ];
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const ymd = new Intl.DateTimeFormat('sv-SE', { dateStyle: 'short', timeZone: 'Asia/Seoul' });
  const date = new Intl.DateTimeFormat('tr-TR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Seoul' });
  const day = new Intl.DateTimeFormat('tr-TR', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
  const weekday = new Intl.DateTimeFormat('tr-TR', { weekday: 'short', timeZone: 'UTC' });
  const clock = zone => new Intl.DateTimeFormat('tr-TR', { timeZone: zone, hour: '2-digit', minute: '2-digit' }).format();
  const safeRoute = value => typeof value === 'string' && /^[a-z][a-z0-9/-]*$/.test(value) ? value : 'ajanda/takvim';
  const fullDate = /^\d{4}-\d{2}-\d{2}$/;
  const utcNoon = key => new Date(key + 'T12:00:00Z');
  function offsetDay(key, offset) {
    const value = utcNoon(key);
    value.setUTCDate(value.getUTCDate() + offset);
    return value.toISOString().slice(0, 10);
  }
  let tick;

  function dueLabel(due, time, now) {
    const d = utcNoon(due);
    if (!Number.isFinite(+d)) return '';
    const today = ymd.format(now);
    const label = due < today ? 'Gecikti' : due === today ? 'Bugün' : due === offsetDay(today, 1) ? 'Yarın' : day.format(d);
    return [label, time && String(time).slice(0, 5)].filter(Boolean).join(' · ');
  }

  function privateTitle(route) {
    if (route.startsWith('finans')) return 'Finans hatırlatması';
    if (route.startsWith('saglik')) return 'Sağlık hatırlatması';
    if (route.startsWith('ajanda')) return 'Takvim hatırlatması';
    return 'Kişisel hatırlatma';
  }

  function isHealthItem(item, route) {
    if (/^saglik(?:\/|$)/.test(route) || route === 'ocak/kontroller') return true;
    if (item.kind !== 'randevu') return false;
    const category = String(item.category ?? '').toLocaleLowerCase('tr-TR')
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i');
    return /\b(?:saglik|hastane|doktor|klinik|disci)\b/.test(category);
  }

  function calendarRows(items, matches, privatePreview, now = new Date()) {
    const today = ymd.format(now);
    const games = matches.flatMap(match => {
      const when = new Date(match.date);
      if (!Number.isFinite(+when) || +when < +now - 2 * 3600000) return [];
      return [{ title: match.opp, due: fullDate.test(match.date) ? match.date : ymd.format(when),
        time: match.timed ? new Intl.DateTimeFormat('tr-TR', { timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit' }).format(when) : '',
        route: match.sport === 'b' ? 'b-fikstur' : 'f-fikstur', source: match.sport === 'b' ? 'BASKETBOL' : 'FUTBOL', kind: 'mac', match }];
    });
    const seen = new Set();
    return [...items, ...games].filter(item => item.title && fullDate.test(item.due))
      .sort((a, b) => (a.due + (a.time || '')).localeCompare(b.due + (b.time || ''))).flatMap(item => {
        const base = item.kind === 'tatil' ? 'ajanda/takvim' : safeRoute(item.route);
        const route = item.id ? `${base}?kayit=${encodeURIComponent(item.id)}` : base;
        const key = JSON.stringify([item.due, item.time || '', item.title, route]);
        if (seen.has(key)) return [];
        seen.add(key);
        const hidden = privatePreview && !['tatil', 'mac'].includes(item.kind);
        return [{ route, due: item.due, time: item.time || '', kind: item.kind, match: item.match, title: hidden ? privateTitle(base) : item.title,
          label: hidden ? '' : String(item.source || '').split(' · ')[0],
          detail: dueLabel(item.due, item.time, now), mark: item.kind === 'mac' ? '◇' : '◷',
          health: isHealthItem(item, base),
          attention: item.due < today && !['tatil', 'randevu', 'mac'].includes(item.kind),
          action: base.startsWith('kasa') ? 'Belgeyi aç' : item.kind === 'randevu' ? 'Hazırlığı aç' : item.kind === 'tatil' ? 'Takvime bak' : 'Kaydı aç' }];
      });
  }

  function summary(items, pending, matches, privatePreview, now = new Date()) {
    const today = ymd.format(now);
    const low = offsetDay(today, -7), high = offsetDay(today, 7);
    const rows = calendarRows(items, matches, privatePreview, now)
      .filter(row => row.due >= low && row.due <= high && (row.due >= today || row.attention));
    const visible = rows.filter(row => !['mac', 'tatil'].includes(row.kind))
      .sort((a, b) => Number(b.health) - Number(a.health)).slice(0, 3);
    if (Number.isInteger(pending) && pending > 0) visible.push({
      kind: 'onay', route: 'finans/onay', title: `${pending} kayıt onay bekliyor`, label: 'DEFTERDAR',
      detail: 'Onay kuyruğu', mark: '₩', attention: true, action: 'İncele',
    });
    if (visible.length < 3) visible.push(...rows.filter(row => row.kind === 'tatil').slice(0, 3 - visible.length));
    const match = rows.find(row => row.kind === 'mac');
    if (match) visible.push(match);
    return visible;
  }

  function matchRow(row) {
    const fixture = row.match || { opp: row.title, sport: row.route[0] };
    const sides = fixture.teams?.length === 2 ? fixture.teams
      : (fixture.home === false ? [fixture.opp, 'Beşiktaş'] : ['Beşiktaş', fixture.opp]).map(name => ({ name }));
    const logos = sides.map(team => root.TAMGA.teamLogo?.(team, 'otag30-match-logo', fixture.sport) ||
      `<span class="otag30-match-logo ini">${esc(team.name.trim()[0]?.toLocaleUpperCase('tr-TR') || '?')}</span>`);
    return `<li class="otag30-match"><button type="button" data-go="${row.route}" aria-label="${esc([...sides.map(team => root.TAMGA.sports?.clubDisplayName(team.name) || team.name), row.label, row.detail].join(' · '))}">
      <span class="otag30-match-sides" aria-hidden="true">${logos.join('<span>–</span>')}</span>
      <strong>${esc(row.title)}</strong><small>${esc(row.detail)}</small></button></li>`;
  }

  function renderSummary(rows, approvalUnknown) {
    if (!rows.length) return `<div class="otag30-clear"><strong>Planın açık.</strong><p>${approvalUnknown ? 'Yaklaşan hatırlatma yok.' : 'Yaklaşan veya bekleyen işlem yok.'}</p>
      <button type="button" data-go="ekle">Yeni kayıt <span aria-hidden="true">↗</span></button></div>`;
    const [primary, ...other] = rows.filter(row => row.kind !== 'mac');
    const match = rows.find(row => row.kind === 'mac');
    const meta = row => esc([row.label, row.detail].filter(Boolean).join(' · '));
    const lead = primary ? `<article class="otag30-lead${primary.attention ? ' otag30-urgent' : ''}">
        <p><span aria-hidden="true"></span>${meta(primary)}</p><h3>${esc(primary.title)}</h3>
        <button type="button" data-go="${primary.route}">${esc(primary.action)} <span aria-hidden="true">↗</span></button>
      </article>` : '';
    const list = other.map(row => `<li><button type="button" data-go="${row.route}">
        <span><small>${meta(row)}</small><strong>${esc(row.title)}</strong></span>
        <span class="otag30-work-cta">${esc(row.action)} <span aria-hidden="true">↗</span></span></button></li>`);
    if (match) list.push(matchRow(match));
    return lead + (list.length ? `<ul class="otag30-work-list">${list.join('')}</ul>` : '');
  }

  async function limited(task, fallback) {
    let timeout;
    try { return await Promise.race([task, new Promise(resolve => { timeout = setTimeout(() => resolve(fallback), 4000); })]); }
    catch { return fallback; }
    finally { clearTimeout(timeout); }
  }

  async function loadAgenda(refresh = false, onDeferred = null) {
    const matches = limited(root.TAMGA.nextMatches?.(), []);
    const local = limited(root.TAMGA.content?.homeReminders(), []);
    const fallback = { items: [], pending: null };
    const readRemote = async () => {
      try { return (await root.BJKP?.otagOzet(refresh)) || fallback; }
      catch {
        const cached = refresh ? await limited(root.BJKP?.otagOzet(false), fallback) : fallback;
        return { ...(cached || fallback), failed: true };
      }
    };
    const remote = readRemote();
    const [first, reminders, games] = await Promise.all([refresh ? remote : limited(remote, null), local, matches]);
    const assemble = result => ({
      ...result, items: [...(reminders || []), ...(result.items || [])], matches: games || [],
    });
    if (!first) onDeferred?.(remote.then(assemble));
    return assemble(first || fallback);
  }

  const weeks = new WeakMap();
  const paints = new WeakMap();
  function renderWeek(week, selected = week.days[0]) {
    week.selected = selected;
    const panel = week.node;
    panel.querySelector('[data-otag-week-days]').innerHTML = week.days.map(key => `<button type="button" data-week-day="${key}" aria-label="${day.format(utcNoon(key))}, ${week.rows.filter(row => row.due === key).length} kayıt" aria-pressed="${selected === key}">
        <small>${weekday.format(utcNoon(key))}</small><b>${Number(key.slice(-2))}</b><span class="otag30-day-dot${week.rows.some(row => row.due === key) ? ' otag30-day-has' : ''}" aria-hidden="true"></span></button>`).join('');
    const rows = week.rows.filter(row => row.due === selected);
    panel.querySelector('[data-otag-week-list]').innerHTML = rows.length ? rows.slice(0, 4).map(row => `
      <button type="button" class="otag30-appointment" data-go="${row.route}"><span class="otag30-appointment-time">${esc(row.time || '—')}</span><span><strong>${esc(row.title)}</strong><small>${esc(row.label)}</small></span><span aria-hidden="true">↗</span></button>`).join('') +
      (rows.length > 4 ? '<button type="button" class="btn ghost" data-go="akis">Tümünü gör</button>' : '') : '<p class="otag30-week-empty">Bugün için kayıt yok.</p>';
  }

  async function paint(node, refresh = false) {
    const box = node.closest('.otag30-today');
    const refreshButton = box.querySelector('[data-otag-refresh]');
    const message = box.querySelector('[data-otag-status]');
    const paintId = {};
    paints.set(node, paintId);
    delete node.dataset.otagAwaitingGoogle;
    if (refreshButton) refreshButton.disabled = true;
    message.textContent = refresh ? 'Google kayıtları güncelleniyor…' : '';
    const draw = (data, checking = false) => {
      if (!node.isConnected || paints.get(node) !== paintId) return;
      const privatePreview = root.TAMGA.hub.preferences().privatePreview;
      const now = new Date();
      node.innerHTML = renderSummary(summary(data.items, data.pending, data.matches, privatePreview, now), data.pending == null && Boolean(refreshButton));
      node.removeAttribute('aria-busy');
      const week = node.closest('.otag30').querySelector('[data-otag-week]');
      const days = Array.from({ length: 7 }, (_, offset) => offsetDay(ymd.format(now), offset));
      const state = { node: week, days, rows: calendarRows(data.items, data.matches, privatePreview, now) };
      const selected = weeks.get(week)?.selected;
      weeks.set(week, state);
      renderWeek(state, days.includes(selected) ? selected : days[0]);
      if (refreshButton) refreshButton.disabled = false;
      if (data.approvalAwaitingSignIn) node.dataset.otagAwaitingGoogle = '';
      if (checking && refreshButton) message.textContent = 'Onay kuyruğu kontrol ediliyor…';
      else if (data.approvalAwaitingSignIn) message.textContent = '';
      else if (data.approvalUnavailable) message.textContent = 'Onay kuyruğu okunamadı. Güncelle ile yeniden dene.';
      else if (data.failed) message.textContent = 'Google kayıtları yenilenemedi. Son açılan kayıtlar gösteriliyor.';
      else if (data.updated) message.textContent = 'Son Google güncellemesi · ' + new Intl.DateTimeFormat('tr-TR', { timeStyle: 'short' }).format(data.updated);
      else message.textContent = '';
    };
    let deferred;
    const data = await loadAgenda(refresh, task => { deferred = task; });
    draw(data, Boolean(deferred));
    if (deferred) draw(await deferred);
  }

  function startClocks() {
    clearInterval(tick);
    tick = setInterval(() => {
      const nodes = root.document.querySelectorAll('[data-clk]');
      if (!nodes.length) { clearInterval(tick); return; }
      for (const node of nodes) node.textContent = clock(node.dataset.clk);
    }, 20000);
  }

  function home() {
    const hub = root.TAMGA.hub;
    return `<section class="otag30" aria-labelledby="otag-baslik">
      <header class="otag30-cover">
        <div class="otag30-cover-text"><time datetime="${ymd.format()}">${date.format()}</time><h1 id="otag-baslik">OTAĞ<span aria-hidden="true">.</span></h1></div>
        <img class="otag30-cover-mark" src="icon-192.png?v=2" alt="" width="192" height="192" decoding="async">
        <img class="otag30-art" src="img/otag-v30/otag-diorama.webp" alt="" width="1152" height="768" decoding="async" fetchpriority="high">
        <div class="otag30-time" role="group" aria-label="Yerel saatler">
          <span><small>Seul</small><b data-clk="Asia/Seoul">${clock('Asia/Seoul')}</b></span>
          <span><small>İstanbul</small><b data-clk="Europe/Istanbul">${clock('Europe/Istanbul')}</b></span>
        </div>
      </header>
      ${root.TAMGA.ulak?.shortcut() || ''}
      <div class="otag30-workspace">
        <section class="otag30-today" aria-labelledby="otag-bugun">
          <div class="otag30-section-top"><h2 id="otag-bugun">Bugünün işleri</h2><div class="otag30-section-actions">
            ${root.Android?.requestToken ? '<button type="button" data-otag-refresh>Güncelle</button>' : ''}
            <button type="button" data-go="akis">Divan <span aria-hidden="true">↗</span></button></div></div>
          <div data-otag-today aria-busy="true"><p class="otag30-week-empty">Özet hazırlanıyor…</p></div>
          <p class="otag30-sync" data-otag-status role="status"></p>
        </section>
        <div class="otag30-workspace-side">
          <section class="otag30-week" aria-labelledby="otag-hafta" data-otag-week>
            <div class="otag30-section-top"><h2 id="otag-hafta">Yedi gün</h2><button type="button" data-go="ajanda/takvim">Takvim <span aria-hidden="true">↗</span></button></div>
            <div class="otag30-week-ruler" role="group" aria-label="Haftanın günleri" data-otag-week-days></div><div data-otag-week-list></div>
          </section>
          <section class="otag30-pins" aria-labelledby="otag-favori"><div class="otag30-section-top"><h2 id="otag-favori">Favoriler</h2>
            <button type="button" data-go="moduller">Düzenle <span aria-hidden="true">↗</span></button></div><div class="otag30-pin-list">${hub.favoriteRows(4)}</div>
          </section>
        </div>
      </div>
    </section>`;
  }

  function after() {
    const node = root.document.querySelector('[data-otag-today]');
    if (!node) return;
    paint(node);
    startClocks();
  }

  root.TAMGA = root.TAMGA || {};
  root.TAMGA.otag = home;
  root.TAMGA.otagAfter = after;
  root.TAMGA.otagSummary = summary;
  root.TAMGA.otagAgenda = { load: loadAgenda, rows: calendarRows, today: () => ymd.format() };
  root.TAMGA.spor = async () => `<h1>SPOR</h1>${await root.TAMGA.sports.matchDay?.() || ''}
    <div class="merkez-karo-grid" aria-label="Spor dalları">${sports.map(mod => `<button type="button" class="merkez-karo" data-go="${mod[1]}">
      ${root.TAMGA.hub.icon(mod)}<span><strong>${mod[0]}</strong><small>${mod[4]}</small></span></button>`).join('')}</div>`;
  root.addEventListener?.('tamga:google-ready', () => {
    const pending = root.document?.querySelector('[data-otag-awaiting-google]');
    if (pending) paint(pending);
  });
  root.document?.addEventListener('click', event => {
    const button = event.target.closest('[data-otag-refresh]');
    if (button) paint(button.closest('.otag30-today').querySelector('[data-otag-today]'), true);
    const dayButton = event.target.closest('[data-week-day]');
    const week = dayButton && weeks.get(dayButton.closest('[data-otag-week]'));
    if (week) {
      const key = dayButton.dataset.weekDay;
      renderWeek(week, key);
      week.node.querySelector(`[data-week-day="${key}"]`)?.focus({ preventScroll: true });
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);
