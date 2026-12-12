(function (root) {
  'use strict';

  const archiveSources = {
    'ajanda/kronoloji': 'Kişisel', 'ocak/anilar': 'Aile', 'ocak/tarihler': 'Aile',
    'kunye/ogrenim': 'Öğrenim', 'kunye/rutbe': 'Rütbe', 'kunye/meslek': 'Görev ve atama',
    'kunye/yerler': 'Görev ve atama', 'kunye/gorevler': 'Yurt dışı görev', 'kunye/egitimler': 'Aldığı eğitim',
    'kunye/verdigim': 'Verdiği eğitim', 'kunye/koordinator': 'Koordinatörlük', 'kunye/toplantilar': 'Toplantı',
    'bilge/kariyer': 'Görev ve atama', 'arac/bakim': 'Garaj',
  };
  const TUM = 'Tüm yıllar';
  // Program satırı eski "görevler" sekmesinde kaldıysa rolüne göre ayrıştır
  const programKind = values => { const t = [values.kind, values.note].filter(Boolean).join(' ');
    return /eğitmen|eğitim verdim/i.test(t) ? 'Verdiği eğitim' : /koordinat/i.test(t) ? 'Koordinatörlük' : ''; };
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
    // KÜNYE tekrarları tek kayıt; aynı tarih ve yerdeki SEYİR ziyareti görev satırıyla tek parça
    const birlesik = root.TAMGA?.kunyeBirlesik;
    if (birlesik) entries = birlesik.tekillestir(entries).kayitlar;
    const esle = birlesik ? birlesik.seyirEsle(entries, visits) : { kayitTrip: new Map(), tripKayit: new Map() };
    const kg = root.TAMGA?.kunyeGorunum, rutbeler = entries.filter(r => r.scope === 'kunye/rutbe').map(r => r.values || {});
    const local = entries.flatMap(({ id, scope, values }) => {
      if (!Object.hasOwn(archiveSources, scope) || !values?.title || !validDate.test(values.date ?? '')) return [];
      const route = scope === 'ajanda/kronoloji' ? scope + '?duzenle=1' : scope;
      const kind = (scope === 'kunye/gorevler' && programKind(values)) || archiveSources[scope];
      const donem = validDate.test(values.end ?? '') && values.end ? `${formatDate(values.date)} – ${formatDate(values.end)}` : '';
      // Kariyer kayıtlarında rütbe · görev yeri, kimden / kime · nerede · kapsam (kunye-gorunum.js)
      const detail = (kg && scope.startsWith('kunye/') && kg.akisAyrinti(scope, values, { rutbe: rutbeler }))
        || [values.institution, values.unit, values.org, values.place, values.level, values.dept].filter(Boolean).join(' · ');
      const ziyaret = esle.kayitTrip.get(id);
      return [{ key: 'arsiv:' + id, recordId: id, title: values.title, date: values.date,
        route: ziyaret ? 'seyahat/ziyaretler?ziyaret=' + encodeURIComponent(ziyaret[0].id) : route, seyir: ziyaret ? birlesik.seyirEtiketi(ziyaret) : '',
        kind, subtitle: [donem, detail || values.kind || '', ziyaret ? 'SEYİR: ' + birlesik.seyirEtiketi(ziyaret) : ''].filter(Boolean).join(' · ') }];
    });
    const trips = visits.flatMap(trip => {
      if (!trip.id || !validDate.test(trip.start ?? '') || esle.tripKayit.has(trip.id)) return [];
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

  const actionButton = (route, text, classes = 'akis30-button') => `<button type="button" class="${classes}" data-go="${esc(route)}">${esc(text)}</button>`;
  function view(fallback) {
    const mode = new URLSearchParams(root.location.hash.split('?')[1]).get('gorunum') || fallback;
    const selected = modes.some(([id]) => id === mode) ? mode : 'yaklasan';
    return `<section class="akis30" data-akis="${selected}" aria-labelledby="akis30-baslik">
      <header class="akis30-baslik"><h1 id="akis30-baslik">Akış</h1>
        <nav class="akis30-sekmeler" aria-label="Akış görünümü">${modes.map(([id, label]) =>
          `<button type="button" data-go="akis?gorunum=${id}" aria-pressed="${id === selected}">${esc(label)}</button>`).join('')}</nav>
      </header><div data-akis-icerik aria-busy="true"><p class="akis30-bos">Kayıtlar hazırlanıyor…</p></div></section>`;
  }

  function item(row) {
    return `<button type="button" class="akis30-satir" data-go="${esc(row.route)}">
      <span class="akis30-zaman">${esc(row.time || '—')}</span><span class="akis30-satir-yazi"><strong>${esc(row.title)}</strong>
      ${row.label ? `<small>${esc(row.label)}</small>` : ''}</span><span class="akis30-ok" aria-hidden="true">↗</span></button>`;
  }

  async function upcomingView() {
    const agenda = root.TAMGA.otagAgenda;
    const [data, extra, subscriptions] = await Promise.all([
      agenda.load(), root.BJKP?.feed?.(45, true).catch(() => []), root.TAMGA.bankStatement?.agendaPanel(),
    ]);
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
    return `<div class="akis30-gorunum">
      <aside class="akis30-kisayollar" aria-label="Takvim ve hatırlatmalar">
        ${actionButton('ajanda/takvim', 'Takvimi aç', 'akis30-button akis30-primary')}${actionButton('ajanda/uyarilar', 'Hatırlatmaları aç')}
      </aside>
      <div class="akis30-donemler">
        ${subscriptions ? `<section class="akis30-donem fin-abonelik-agenda" data-subscription-agenda>${subscriptions}</section>` : ''}
        ${data.pending > 0 ? `<section class="akis30-donem akis30-bekleyen"><h2>Onay kuyruğu</h2><div>${item({ title: `${data.pending} kayıt onay bekliyor`, label: 'DEFTERDAR · İncele', route: 'finans/onay' })}</div></section>` : ''}
        ${[...groups].map(([key, rows]) => `<section class="akis30-donem"><h2>${esc(validDate.test(key) ? shortDay.format(new Date(key + 'T12:00:00Z')) : key)}</h2><div>${rows.map(item).join('')}</div></section>`).join('')}
        ${open.length ? `<section class="akis30-donem"><h2>Açık görevler</h2><div>${open.map(task => item({ title: privatePreview ? 'Takvim görevi' : task.title, route: 'ajanda/gorevler' })).join('')}</div></section>` : ''}
        ${!groups.size && !open.length && !(data.pending > 0) ? '<p class="akis30-bos">Gösterilecek yaklaşan kayıt yok.</p>' : ''}
      </div></div>`;
  }

  function filters(state) {
    const options = values => values.map(value => `<option>${esc(value)}</option>`).join('');
    return `<div class="akis30-filtreler"><div><label>Yıl <select data-akis-yil>${options(state.mode === 'yasam' ? [TUM, ...state.years] : state.years)}</select></label>
      ${state.mode === 'yasam' ? `<label>Alan <select data-akis-alan><option>Tümü</option>${options([...new Set(state.rows.map(row => row.kind))])}</select></label>` : ''}
      </div>${actionButton('ajanda/kronoloji?duzenle=1', 'Olay ekle veya düzenle')}</div>`;
  }

  function listView(state) {
    return `${filters(state)}<div class="akis30-karsilikli">
      <div class="akis30-donemler" data-akis-liste></div><aside class="akis30-detay" data-akis-detay tabindex="-1" hidden></aside></div>`;
  }

  function details(state, row, focus) {
    const panel = state.content.querySelector('[data-akis-detay]');
    for (const item of state.content.querySelectorAll('[data-akis-record]')) {
      item.setAttribute('aria-pressed', String(row?.key === item.dataset.akisRecord));
    }
    panel.hidden = !row;
    panel.toggleAttribute('data-active', Boolean(row));
    panel.innerHTML = row ? `<button type="button" class="akis30-button akis30-geri" data-akis-geri>‹ Listeye dön</button>
      <div class="akis30-detay-baslik"><p>${esc(row.kind)} · ${esc(formatDate(row.date))}</p><h2>${esc(row.title)}</h2></div>
      <div class="akis30-detay-govde">${row.subtitle ? `<p>${esc(row.subtitle)}</p>` : ''}
      ${row.recordId ? `<button type="button" class="akis30-button akis30-primary" data-akis-open="${esc(row.key)}">Kaydı aç</button>` : actionButton(row.route, 'Kaydı aç', 'akis30-button akis30-primary')}</div>` : '';
    if (row && focus && !root.matchMedia?.('(min-width: 740px)').matches) panel.focus();
  }

  function rowsFor(state) {
    const year = state.content.querySelector('[data-akis-yil]').value;
    const kind = state.content.querySelector('[data-akis-alan]')?.value || 'Tümü';
    return state.rows.filter(row => (year === TUM || row.date.startsWith(year)) && (kind === 'Tümü' || kind === row.kind));
  }

  function renderList(state) {
    const rows = rowsFor(state);
    const all = state.content.querySelector('[data-akis-yil]').value === TUM;
    const months = new Map();
    for (const row of rows) {
      const period = all ? row.date.slice(0, 4) : row.date.slice(0, 7);
      if (!months.has(period)) months.set(period, []);
      months.get(period).push(row);
    }
    state.content.querySelector('[data-akis-liste]').innerHTML = months.size ? [...months].map(([key, events]) => `
      <section class="akis30-donem"><h2>${all ? `${esc(key)} <small>${events.length} olay</small>` : key.length === 4 ? `${esc(key)} · Ay belirtilmemiş` : esc(formatDate(key))}</h2><div>${events.map(row =>
        `<button type="button" class="akis30-satir" data-akis-record="${esc(row.key)}" data-alan="${esc(row.kind)}" aria-pressed="false"><span class="akis30-zaman">${all ? esc(row.date.length >= 7 ? new Intl.DateTimeFormat('tr-TR', { month: 'short', timeZone: 'UTC' }).format(new Date(row.date.slice(0, 7) + '-01T12:00:00Z')) : '—') : row.date.length === 10 ? esc(row.date.slice(-2)) : '—'}</span>
          <span class="akis30-satir-yazi"><strong>${esc(row.title)}</strong><small>${esc(row.kind)}${row.subtitle ? ' · ' + esc(row.subtitle) : ''}</small></span><span class="akis30-ok" aria-hidden="true">→</span></button>`).join('')}</div></section>`).join('') : '<p class="akis30-bos">Bu seçim için kayıt yok.</p>';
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
    state.content.querySelector('[data-akis-preview]').innerHTML = checked.size ? summaryHTML(year, state.report.events, true) : '<p class="akis30-bos">Önizlemek için kayıtları seç.</p>';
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
      <style>body{max-width:42rem;padding:1.5rem;margin:auto;font:16px/1.5 system-ui,sans-serif;color:#151c32;background:#f4f6fb}main{border-top:5px solid #234dd9;padding-top:1rem}h1{margin-bottom:.25rem;line-height:1.1;letter-spacing:-.045em}ol{padding-left:1.25rem}li{padding:.45rem 0;border-bottom:1px solid #c8d0e4;break-inside:avoid}span{display:block;font-size:.88em} @media print{body{background:white;color:black}}</style><main>${body}</main></html>`], { type: 'text/html;charset=utf-8' });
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
      const unlockLink = root.TAMGA.localArchive?.unlocked() ? '' : `<p class="akis30-bos">${actionButton('kasa/belgeler', 'Şifreli arşivi aç')}</p>`;
      if (mode === 'yasam') {
        content.innerHTML = listView(state) + unlockLink;
        renderList(state);
      } else {
        content.innerHTML = `${filters(state)}<div class="akis30-karsilikli akis30-ozet">
          <section class="akis30-secimler"><h2>Yıl özetine eklenecekler</h2><ul data-akis-secimler></ul>${!rows.length ? '<p class="akis30-bos">Henüz özetlenecek kayıt yok.</p>' : ''}</section>
          <section class="akis30-onizleme"><header><h2>Önizleme</h2><button type="button" class="akis30-button akis30-primary" data-akis-indir disabled>HTML indir</button></header>
            <div data-akis-preview></div><p data-akis-durum role="status"></p></section></div>${unlockLink}`;
        renderChoices(state);
      }
    } catch {
      if (content.isConnected) content.textContent = 'Divan kayıtları açılamadı.';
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
