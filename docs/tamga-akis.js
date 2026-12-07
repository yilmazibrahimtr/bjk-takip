(function (root) {
  'use strict';

  const archiveSources = {
    'ajanda/kronoloji': 'Kişisel', 'ocak/anilar': 'Aile', 'ocak/tarihler': 'Aile',
    'kunye/ogrenim': 'Kariyer', 'kunye/rutbe': 'Kariyer', 'kunye/meslek': 'Kariyer',
    'kunye/yerler': 'Kariyer', 'kunye/gorevler': 'Kariyer', 'kunye/egitimler': 'Kariyer',
    'bilge/kariyer': 'Kariyer', 'arac/bakim': 'Garaj',
  };
  const modes = [['yaklasan', 'Yaklaşanlar'], ['yasam', 'Yaşam Akışı'], ['ozet', 'Yıl özeti']];
  const active = new WeakMap();
  const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
  const validDate = /^\d{4}(?:-(?:0[1-9]|1[0-2])(?:-(?:0[1-9]|[12]\d|3[01]))?)?$/;
  const dateFormat = {
    7: new Intl.DateTimeFormat('tr-TR', { month: 'long', year: 'numeric', timeZone: 'UTC' }),
    10: new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }),
  };
  const shortDay = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'short', weekday: 'short', timeZone: 'UTC' });

  function formatDate(value) {
    if (!validDate.test(value ?? '')) return '';
    if (value.length === 4) return value;
    const instant = new Date((value.length === 7 ? value + '-01' : value) + 'T12:00:00Z');
    return Number.isFinite(+instant) ? dateFormat[value.length].format(instant) : '';
  }

  function timelineRows(entries, visits, vehicles = []) {
    const local = entries.flatMap(({ id, scope, values }) => {
      if (!Object.hasOwn(archiveSources, scope) || !values?.title || !validDate.test(values.date ?? '')) return [];
      const route = scope === 'ajanda/kronoloji' ? scope + '?duzenle=1' : scope;
      return [{ key: 'arsiv:' + id, recordId: id, title: values.title, date: values.date, route,
        kind: archiveSources[scope], subtitle: values.place || values.kind || '' }];
    });
    const trips = visits.flatMap(trip => {
      if (!trip.id || !validDate.test(trip.start ?? '')) return [];
      const title = [trip.city, trip.country].filter(Boolean).join(', ');
      return title ? [{ key: 'seyir:' + trip.id, title, date: trip.start,
        route: 'seyahat/ziyaretler?ziyaret=' + encodeURIComponent(trip.id), kind: 'Seyahat', subtitle: trip.event || trip.purpose || '' }] : [];
    });
    const cars = vehicles.flatMap(row => row.title && validDate.test(row.date ?? '') ? [{ ...row, key: 'arac:' + row.key, kind: 'Garaj' }] : []);
    return [...local, ...trips, ...cars].sort((a, b) => b.date.localeCompare(a.date) || a.title.localeCompare(b.title, 'tr'));
  }

  async function archives() {
    const archive = root.TAMGA.localArchive;
    const unlocked = archive?.unlocked();
    const [records, trips, vehicles] = await Promise.allSettled([
      archive?.list(Boolean(unlocked)), root.TAMGA.seyirStore?.listTrips(), root.BJKP?.timelineMilestones?.(),
    ]);
    const data = result => result.status === 'fulfilled' && Array.isArray(result.value) ? result.value : [];
    return timelineRows(unlocked && !archive.unlocked() ? [] : data(records), data(trips), data(vehicles));
  }

  const actionButton = (route, text, classes = 'btn ghost') => `<button type="button" class="${classes}" data-go="${esc(route)}">${esc(text)}</button>`;
  function view(fallback) {
    const mode = new URLSearchParams(root.location.hash.split('?')[1]).get('gorunum') || fallback;
    const selected = modes.some(([id]) => id === mode) ? mode : 'yaklasan';
    return `<section class="akis20" data-akis="${selected}" aria-labelledby="akis20-baslik">
      <header class="akis20-ust"><h1 id="akis20-baslik">DİVAN<small>Akış ve yaşam arşivi</small></h1>
        <div class="akis20-sekmeler" role="group" aria-label="Akış görünümü">${modes.map(([id, label]) =>
          `<button type="button" data-go="akis?gorunum=${id}" aria-pressed="${id === selected}">${esc(label)}</button>`).join('')}</div>
      </header><div data-akis-icerik aria-busy="true"><p class="merkez-bos">Kayıtlar hazırlanıyor…</p></div></section>`;
  }

  function item(row) {
    return `<button type="button" class="merkez-satir" data-go="${esc(row.route)}"><span><strong>${esc(row.title)}</strong>
      <small>${esc([row.time, row.label].filter(Boolean).join(' · '))}</small></span><span class="merkez-ok" aria-hidden="true">›</span></button>`;
  }

  async function upcomingView() {
    const agenda = root.TAMGA.otagAgenda;
    const [data, extra] = await Promise.all([agenda.load(), root.BJKP?.feed?.(45, true).catch(() => [])]);
    const today = agenda.today();
    const privatePreview = root.TAMGA.hub.preferences().privatePreview;
    const groups = new Map();
    for (const row of agenda.rows([...data.items, ...(extra || [])], data.matches, privatePreview)) {
      if (row.due < today && !row.attention) continue;
      const group = row.due < today ? 'Gecikenler' : row.due === today ? 'Bugün' : row.due;
      if (!groups.has(group)) groups.set(group, []);
      groups.get(group).push(row);
    }
    const open = (root.BJKP?.lifeTasks?.() || []).slice(0, 8);
    return `<div class="akis20-akis">
      <div class="akis20-sekmeler">${actionButton('ajanda/takvim', 'Takvimi aç')}${actionButton('ajanda/uyarilar?duzenle=1', 'Hatırlatmaları düzenle')}${actionButton('ajanda/bugun?duzenle=1', 'Günlük hatırlatmalar')}</div>
      ${data.pending > 0 ? `<section class="merkez-panel"><h2>Onay kuyruğu</h2>${item({ title: `${data.pending} kayıt onay bekliyor`, label: 'DEFTERDAR · İncele', route: 'finans/onay' })}</section>` : ''}
      ${[...groups].map(([key, rows]) => `<section class="merkez-panel"><h2>${esc(validDate.test(key) ? shortDay.format(new Date(key + 'T12:00:00Z')) : key)}</h2>${rows.map(item).join('')}</section>`).join('')}
      ${open.length ? `<section class="merkez-panel"><h2>Açık görevler</h2>${open.map(task => item({ title: privatePreview ? 'Takvim görevi' : task.title, route: 'ajanda/gorevler' })).join('')}</section>` : ''}
      ${!groups.size && !open.length && !(data.pending > 0) ? '<p class="merkez-bos">Gösterilecek yaklaşan kayıt yok.</p>' : ''}</div>`;
  }

  function filters(state) {
    const options = values => values.map(value => `<option>${esc(value)}</option>`).join('');
    return `<div class="akis20-ust-nav akis20-filtreler"><label>Yıl <select data-akis-yil>${options(state.years)}</select></label>
      ${state.mode === 'yasam' ? `<label>Alan <select data-akis-alan><option>Tümü</option>${options([...new Set(state.rows.map(row => row.kind))])}</select></label>` : ''}
      ${actionButton('ajanda/kronoloji?duzenle=1', 'Olay ekle veya düzenle')}</div>`;
  }

  function listView(state) {
    return `<div class="merkez-panel">${filters(state)}<div class="akis20-icerik">
      <div class="akis20-aralik" data-akis-liste></div><aside class="merkez-panel akis20-detay" data-akis-detay tabindex="-1" hidden></aside></div></div>`;
  }

  function details(state, row, focus) {
    const panel = state.content.querySelector('[data-akis-detay]');
    for (const item of state.content.querySelectorAll('[data-akis-record]')) {
      item.setAttribute('aria-pressed', String(row?.key === item.dataset.akisRecord));
    }
    panel.hidden = !row;
    panel.toggleAttribute('data-active', Boolean(row));
    panel.innerHTML = row ? `<button type="button" class="btn ghost akis20-geri" data-akis-geri>‹ Listeye dön</button><h2>${esc(row.title)}</h2><p class="merkez-bos">${esc([formatDate(row.date), row.kind, row.subtitle].filter(Boolean).join(' · '))}</p>
      ${row.recordId ? `<button type="button" class="btn ghost" data-akis-open="${esc(row.key)}">Kaydı aç</button>` : actionButton(row.route, 'Kaydı aç')}` : '';
    if (row && focus && !root.matchMedia?.('(min-width: 740px)').matches) panel.focus();
  }

  function rowsFor(state) {
    const year = state.content.querySelector('[data-akis-yil]').value;
    const kind = state.content.querySelector('[data-akis-alan]')?.value || 'Tümü';
    return state.rows.filter(row => row.date.startsWith(year) && (kind === 'Tümü' || kind === row.kind));
  }

  function renderList(state) {
    const rows = rowsFor(state);
    const months = new Map();
    for (const row of rows) {
      const period = row.date.slice(0, 7);
      if (!months.has(period)) months.set(period, []);
      months.get(period).push(row);
    }
    state.content.querySelector('[data-akis-liste]').innerHTML = months.size ? [...months].map(([key, events]) => `
      <section><h2>${key.length === 4 ? `${esc(key)} · Ay belirtilmemiş` : esc(formatDate(key))}</h2><div class="akis20-kayitlar">${events.map(row =>
        `<button type="button" class="akis20-satir" data-akis-record="${esc(row.key)}" aria-pressed="false"><small>${row.date.length === 10 ? esc(row.date.slice(-2)) : '—'}</small><b>${esc(row.title)}</b><small>${esc(row.kind)}</small></button>`).join('')}</div></section>`).join('') : '<p class="merkez-bos">Bu seçim için kayıt yok.</p>';
    details(state, root.matchMedia?.('(min-width: 740px)').matches ? rows[0] : null, false);
  }

  function summaryHTML(year, events, preview = false) {
    const level = preview ? 'h3' : 'h1';
    return `<${level}>${esc(year)} · TAMGA Yıl Özeti</${level}><p>${events.length} seçili kayıt</p><ol>${events.map(row =>
      `<li><strong>${esc(row.title)}</strong><span>${esc([formatDate(row.date), row.kind].filter(Boolean).join(' · '))}</span></li>`).join('')}</ol>`;
  }

  function renderPreview(state) {
    const year = state.content.querySelector('[data-akis-yil]').value;
    const checked = new Set([...state.content.querySelectorAll('[data-akis-sec]:checked')].map(node => node.value));
    state.report = { year, events: rowsFor(state).filter(row => checked.has(row.key)) };
    state.content.querySelector('[data-akis-preview]').innerHTML = checked.size ? summaryHTML(year, state.report.events, true) : '<p class="merkez-bos">Önizlemek için kayıtları seç.</p>';
    state.content.querySelector('[data-akis-indir]').disabled = !state.report.events.length;
  }

  function renderChoices(state) {
    state.content.querySelector('[data-akis-secimler]').innerHTML = rowsFor(state).map(row => `<li><label>
      <input type="checkbox" value="${esc(row.key)}" data-akis-sec><span>${esc(row.title)}<small>${esc(formatDate(row.date))} · ${esc(row.kind)}</small></span></label></li>`).join('');
    renderPreview(state);
  }

  async function download(state, button) {
    const { year, events } = state.report;
    if (!events.length || button.disabled) return;
    button.disabled = true;
    const status = state.content.querySelector('[data-akis-durum]');
    status.textContent = '';
    const body = summaryHTML(year, events);
    const filename = `TAMGA-Yil-Ozeti-${year}.html`;
    const blob = new Blob([`<!doctype html><html lang="tr"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(year)} · TAMGA</title>
      <style>body{max-width:42rem;padding:1.5rem;margin:auto;font:16px/1.5 system-ui,sans-serif;color:#202621;background:#fffdf6}h1{margin-bottom:.25rem}ol{padding-left:1.25rem}li{padding:.45rem 0;border-bottom:1px solid #d5cbbc;break-inside:avoid}span{display:block;font-size:.88em} @media print{body{background:white;color:black}}</style><main>${body}</main></html>`], { type: 'text/html;charset=utf-8' });
    try {
      if (root.Android && root.TAMGA.localDownloads) await root.TAMGA.localDownloads(blob, filename);
      else {
        const url = URL.createObjectURL(blob);
        const link = root.document.createElement('a');
        link.href = url; link.download = filename; link.click();
        root.setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
      status.textContent = 'Yıl özeti hazırlandı.';
    } catch {
      status.textContent = 'Dosya kaydedilemedi.';
    } finally { button.disabled = false; }
  }

  async function after() {
    const wrapper = root.document.querySelector('[data-akis]');
    if (!wrapper) return;
    const content = wrapper.querySelector('[data-akis-icerik]');
    const mode = wrapper.dataset.akis;
    try {
      if (mode === 'yaklasan') {
        const html = await upcomingView();
        if (content.isConnected) content.innerHTML = html;
        return;
      }
      const rows = await archives();
      if (!content.isConnected) return;
      const yearNow = root.TAMGA.otagAgenda.today().slice(0, 4);
      const years = [...new Set(rows.map(row => row.date.slice(0, 4)))].sort((a, b) => b.localeCompare(a));
      const state = { content, mode, rows, years: years.length ? years : [yearNow] };
      active.set(wrapper, state);
      const unlockLink = root.TAMGA.localArchive?.unlocked() ? '' : `<p class="merkez-bos">${actionButton('kasa/belgeler', 'Şifreli arşivi aç')}</p>`;
      if (mode === 'yasam') {
        content.innerHTML = listView(state) + unlockLink;
        renderList(state);
      } else {
        content.innerHTML = `<div class="merkez-panel akis20-ozet">${filters(state)}<div class="akis20-icerik"><section><h2>Yıl özetine eklenecekler</h2>
          <ul class="akis20-liste" data-akis-secimler></ul>${!rows.length ? '<p class="merkez-bos">Henüz özetlenecek kayıt yok.</p>' : ''}</section>
          <section><h2>Önizleme</h2><div data-akis-preview></div><button type="button" class="akis-ozet-indir" data-akis-indir disabled>HTML indir</button><span data-akis-durum role="status"></span></section></div></div>${unlockLink}`;
        renderChoices(state);
      }
    } catch {
      if (content.isConnected) content.textContent = 'Akış kayıtları açılamadı.';
    } finally { content.removeAttribute('aria-busy'); }
  }

  root.document?.addEventListener('change', event => {
    const node = event.target;
    const state = active.get(node.closest('[data-akis]'));
    if (!state) return;
    if (node.matches('[data-akis-sec]')) renderPreview(state);
    if (node.matches('[data-akis-yil],[data-akis-alan]')) {
      if (state.mode === 'yasam') renderList(state);
      else renderChoices(state);
    }
  });
  root.document?.addEventListener('click', event => {
    const button = event.target.closest('[data-akis-record],[data-akis-open],[data-akis-indir],[data-akis-geri]');
    const state = button && active.get(button.closest('[data-akis]'));
    if (!state) return;
    if (button.hasAttribute('data-akis-indir')) return download(state, button);
    if (button.hasAttribute('data-akis-geri')) {
      const selected = state.content.querySelector('[data-akis-record][aria-pressed="true"]');
      details(state, null, false);
      selected?.focus();
      return;
    }
    const row = state.rows.find(value => value.key === (button.dataset.akisRecord || button.dataset.akisOpen));
    if (!row) return;
    if (button.dataset.akisOpen) {
      const destination = row.route + (row.route.includes('?') ? '&' : '?') + 'kayit=' + encodeURIComponent(row.recordId);
      return root.bjkNavigate(destination);
    }
    details(state, row, true);
  });

  root.TAMGA ||= {};
  root.TAMGA.akis = { view, after, timelineRows, summaryHTML };
})(globalThis);
