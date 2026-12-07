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
  const ymd = new Intl.DateTimeFormat('sv-SE', { dateStyle: 'short' });
  const date = new Intl.DateTimeFormat('tr-TR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Seoul' });
  const day = new Intl.DateTimeFormat('tr-TR', { weekday: 'short', day: 'numeric', month: 'short' });
  const clock = zone => new Intl.DateTimeFormat('tr-TR', { timeZone: zone, hour: '2-digit', minute: '2-digit' }).format();
  const safeRoute = value => typeof value === 'string' && /^[a-z][a-z0-9/-]*$/.test(value) ? value : 'ajanda/bugun';
  let tick;

  function dueLabel(due, time, now) {
    const d = new Date(due + 'T12:00:00');
    if (!Number.isFinite(+d)) return '';
    const tomorrow = new Date(now);
    tomorrow.setDate(tomorrow.getDate() + 1);
    const label = due < ymd.format(now) ? 'Gecikti' : due === ymd.format(now) ? 'Bugün' : due === ymd.format(tomorrow) ? 'Yarın' : day.format(d);
    return [label, time && String(time).slice(0, 5)].filter(Boolean).join(' · ');
  }

  function privateTitle(route) {
    if (route.startsWith('finans')) return 'Finans hatırlatması';
    if (route.startsWith('saglik')) return 'Sağlık hatırlatması';
    if (route.startsWith('ajanda')) return 'Takvim hatırlatması';
    return 'Kişisel hatırlatma';
  }

  function summary(items, pending, matches, privatePreview, now = new Date()) {
    const start = new Date(now), end = new Date(now);
    start.setDate(start.getDate() - 7); end.setDate(end.getDate() + 7);
    const low = ymd.format(start), high = ymd.format(end);
    const sorted = items.filter(x => x.title && /^\d{4}-\d{2}-\d{2}$/.test(x.due) && x.due >= low && x.due <= high)
      .sort((a, b) => (a.due + (a.time || '')).localeCompare(b.due + (b.time || '')));
    const seen = new Set();
    const rows = [];
    if (Number.isInteger(pending) && pending > 0) rows.push({
      route: 'finans/onay', title: `${pending} kayıt onay bekliyor`, label: 'DEFTERDAR', detail: 'Onay kuyruğu', mark: '₩', attention: true,
    });
    for (const entry of sorted) {
      const route = safeRoute(entry.route);
      const key = [entry.due, entry.time || '', entry.title, route].join('|');
      if (seen.has(key)) continue;
      seen.add(key);
      const hidden = privatePreview && entry.kind !== 'tatil';
      rows.push({
        route, title: hidden ? privateTitle(route) : entry.title,
        label: hidden ? '' : String(entry.source || '').split(' · ')[0],
        detail: dueLabel(entry.due, entry.time, now), mark: '◷', attention: entry.due < ymd.format(now),
      });
      if (rows.length === 3) break;
    }
    for (const match of matches) {
      if (rows.length >= 3) break;
      const when = new Date(match.date);
      if (!Number.isFinite(+when) || +when < +now - 2 * 3600000) continue;
      const time = match.timed ? new Intl.DateTimeFormat('tr-TR', { hour: '2-digit', minute: '2-digit' }).format(when) : '';
      rows.push({ route: match.sport === 'b' ? 'b-fikstur' : 'f-fikstur', title: match.opp, label: match.sport === 'b' ? 'BASKETBOL' : 'FUTBOL',
        detail: dueLabel(ymd.format(when), time, now), mark: '◇' });
    }
    return rows;
  }

  function renderSummary(rows) {
    if (!rows.length) return '<p class="merkez-bos">Özette gösterilecek kayıt yok.</p>';
    return rows.map(row => `<button type="button" class="merkez-satir merkez-gun-satir" data-go="${row.route}">
      <span class="merkez-gun-isaret${row.attention ? ' dikkat' : ''}" aria-hidden="true">${row.mark}</span>
      <span><strong>${esc(row.title)}</strong><small>${esc([row.label, row.detail].filter(Boolean).join(' · '))}</small></span>
      <span class="merkez-ok" aria-hidden="true">›</span></button>`).join('');
  }

  async function limited(task, fallback) {
    let timeout;
    try { return await Promise.race([task, new Promise(resolve => { timeout = setTimeout(() => resolve(fallback), 4000); })]); }
    catch { return fallback; }
    finally { clearTimeout(timeout); }
  }

  async function paint(node, refresh = false) {
    const box = node.closest('.merkez-gun');
    const refreshButton = box.querySelector('[data-otag-refresh]');
    const message = box.querySelector('[data-otag-status]');
    if (refreshButton) refreshButton.disabled = true;
    message.textContent = refresh ? 'Google kayıtları güncelleniyor…' : '';
    const matches = limited(root.TAMGA.nextMatches?.(), []);
    const local = limited(root.TAMGA.content?.homeReminders(), []);
    const fallback = { items: [], pending: null };
    let remote = fallback, failed = false;
    try {
      const request = root.BJKP?.otagOzet(refresh);
      remote = (refresh ? await request : await limited(request, fallback)) || fallback;
    } catch {
      failed = true;
      remote = await limited(root.BJKP?.otagOzet(false), fallback) || fallback;
    }
    const rows = summary([...(await local || []), ...remote.items], remote.pending, await matches || [], root.TAMGA.hub.preferences().privatePreview);
    if (!node.isConnected) return;
    node.innerHTML = renderSummary(rows);
    node.removeAttribute('aria-busy');
    if (refreshButton) refreshButton.disabled = false;
    if (failed) message.textContent = 'Google kayıtları yenilenemedi. Son açılan kayıtlar gösteriliyor.';
    else if (remote.updated) message.textContent = 'Son Google güncellemesi · ' + new Intl.DateTimeFormat('tr-TR', { timeStyle: 'short' }).format(remote.updated);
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
    const modules = hub.modules.map(mod => `<button type="button" class="merkez-karo" data-go="${mod[1]}">
      ${hub.icon(mod)}<span><strong>${mod[0]}</strong><small>${mod[4]}</small></span></button>`).join('');
    return `<section class="merkez-otag" aria-labelledby="otag-baslik">
      <header class="merkez-kapak">
        <div class="merkez-kapak-baslik"><p class="merkez-tarih">${date.format()}</p><h1 id="otag-baslik">OTAĞ</h1></div>
        <span class="merkez-kapak-art">${hub.art('otag', 'eager')}</span>
        <div class="merkez-saatler" role="group" aria-label="Yerel saatler"><span><small>Seul</small><b data-clk="Asia/Seoul">${clock('Asia/Seoul')}</b></span>
        <span><small>İstanbul</small><b data-clk="Europe/Istanbul">${clock('Europe/Istanbul')}</b></span></div>
      </header>
      <div class="merkez-otag-grid">
        <section class="merkez-panel merkez-gun" aria-labelledby="otag-bugun">
          <div class="merkez-panel-ust"><h2 id="otag-bugun">Bugün</h2><div class="merkez-ust-eylemler">
            ${root.Android?.requestToken ? '<button type="button" data-otag-refresh>Güncelle</button>' : ''}
            <button type="button" data-go="ajanda/bugun">Takvimi aç <span aria-hidden="true">›</span></button></div></div>
          <div data-otag-today aria-busy="true"><p class="merkez-bos">Özet hazırlanıyor…</p></div>
          <p class="merkez-status" data-otag-status role="status"></p>
        </section>
        <section class="merkez-panel merkez-hizli" aria-labelledby="otag-hizli"><div class="merkez-panel-ust"><h2 id="otag-hizli">Hızlı işlemler</h2></div>
          <div class="merkez-eylem-grid">${hub.actionButtons()}</div>
        </section>
        <section class="merkez-panel merkez-favori" aria-labelledby="otag-favori"><div class="merkez-panel-ust"><h2 id="otag-favori">Favoriler</h2>
          <button type="button" data-go="moduller">Düzenle <span aria-hidden="true">›</span></button></div>${hub.favoriteRows(4)}
        </section>
        <aside class="merkez-panel merkez-dis-kisa" aria-labelledby="otag-baglantilar"><div class="merkez-panel-ust"><h2 id="otag-baglantilar">Bağlantılar</h2>
          <button type="button" data-go="baglantilar">Tümünü aç <span aria-hidden="true">›</span></button></div>
          <button type="button" class="merkez-satir" data-go="arac/yol"><span><strong>Kayıtlı adresler</strong><small>Naver Map, Kakao Map ve Google Haritalar</small></span><span class="merkez-ok" aria-hidden="true">›</span></button></aside>
      </div>
      <section class="merkez-otag-moduller" aria-labelledby="otag-moduller">
        <div class="merkez-panel-ust"><h2 id="otag-moduller">Modüller</h2><button type="button" data-go="moduller">Bölüm ara <span aria-hidden="true">›</span></button></div>
        <div class="merkez-karo-grid">${modules}</div>
      </section>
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
  root.TAMGA.spor = () => `<h1>SPOR</h1><div class="bjk-bant"><img src="img/0d7efc1766c9d8-96.png" alt="Beşiktaş JK arması" decoding="async"><div><b>BEŞİKTAŞ</b><small>Jimnastik Kulübü</small></div><span aria-hidden="true">1903’ten beri</span></div>
    <div class="merkez-karo-grid" aria-label="Spor dalları">${sports.map(mod => `<button type="button" class="merkez-karo" data-go="${mod[1]}">
      ${root.TAMGA.hub.icon(mod)}<span><strong>${mod[0]}</strong><small>${mod[4]}</small></span></button>`).join('')}</div>`;
  root.document?.addEventListener('click', event => {
    const button = event.target.closest('[data-otag-refresh]');
    if (button) paint(button.closest('.merkez-gun').querySelector('[data-otag-today]'), true);
  });
})(typeof window !== 'undefined' ? window : globalThis);
