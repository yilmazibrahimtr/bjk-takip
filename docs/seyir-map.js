(function (root) {
  'use strict';

  const tr = root.TAMGA.seyirMaps.tr;
  const world = root.TAMGA.seyirMaps.world;
  if (!Array.isArray(tr) || !Array.isArray(world)) return;
  const collator = new Intl.Collator('tr', { sensitivity: 'base' });
  const purposes = [
    ['gorev', 'Mesleki görev', '#79baff'], ['turistik', 'Turistik', '#69d6aa'],
    ['festival', 'Halk oyunları / festival', '#dea3ef'], ['diger', 'Diğer', '#ffc77d'],
    ['belirsiz', 'Amaç belirtilmedi', '#afbdcd']
  ];
  const colors = new Map(purposes.map(([key, , color]) => [key, color]));
  const esc = text => String(text).replace(/[&<>"']/g, char =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);

  function normalize(value) {
    return String(value).trim().toLocaleLowerCase('tr-TR').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i');
  }

  function layer(scope) {
    const abroad = scope === 'yurtdisi';
    return {
      title: abroad ? 'Dünya haritası' : 'Türkiye iller haritası',
      item: abroad ? 'Ülke veya bölge' : 'İl',
      width: 1000,
      height: abroad ? 492 : 449,
      regions: abroad ? world : tr
    };
  }

  const names = {
    yurtici: new Map(tr.map(([id, name]) => [normalize(name), id])),
    yurtdisi: new Map(world.map(([id, name]) => [normalize(name), id]))
  };
  for (const [name, id] of [['ABD', 'USA'], ['United States', 'USA'], ['Birleşik Devletler', 'USA'],
    ['İngiltere', 'GBR'], ['United Kingdom', 'GBR'], ['South Korea', 'KOR'], ['Kore Cumhuriyeti', 'KOR']]) {
    names.yurtdisi.set(normalize(name), id);
  }

  function find(scope, name) {
    const index = names[scope];
    if (!index) return '';
    const exact = index.get(normalize(name));
    if (exact || scope === 'yurtdisi') return exact || '';
    const matches = new Set(String(name).split(/[/,()]/).map(part => index.get(normalize(part))).filter(Boolean));
    return matches.size === 1 ? [...matches][0] : '';
  }

  function tripRegions(scope, trips, available) {
    const groups = new Map();
    for (const trip of trips) {
      if (trip.scope !== scope) continue;
      const id = available.has(trip.mapRegion) ? trip.mapRegion : find(scope, scope === 'yurtdisi' ? trip.country : trip.city);
      if (!id) continue;
      if (!groups.has(id)) groups.set(id, []);
      groups.get(id).push(trip);
    }
    return groups;
  }

  let mapSequence = 0;

  function draw(container, scope, { current = '', region = '', trips = [], apply, inspect, inspectCountry, change } = {}) {
    const modal = !container;
    const instance = ++mapSequence;
    const { title, item, width, height, regions } = layer(scope);
    const byId = new Map(regions.map(row => [row[0], row]));
    const sorted = regions.slice().sort((a, b) => collator.compare(a[1], b[1]));
    const initial = region || find(scope, current);
    const groups = tripRegions(scope, trips, byId);
    const fills = new Map();
    const patterns = new Map();
    for (const [id, visits] of groups) {
      const keys = new Set(visits.flatMap(trip => trip.purposes?.length ? trip.purposes : ['belirsiz']));
      const bands = purposes.filter(([key]) => keys.has(key)).map(([key]) => key);
      if (bands.length <= 1) fills.set(id, colors.get(bands[0]) || colors.get('belirsiz'));
      else {
        const pattern = 'seyir-fill-' + instance + '-' + bands.join('-');
        patterns.set(pattern, bands);
        fills.set(id, 'url(#' + pattern + ')');
      }
    }
    const legend = purposes.map(([key, label]) => `<span><i data-purpose="${key}"></i>${label}</span>`).join('');
    const dialog = container || document.createElement('dialog');
    dialog.classList.add(modal ? 'seyir-map' : 'seyir-map-embedded');
    dialog.setAttribute('aria-labelledby', 'seyir-map-title-' + instance);
    dialog.innerHTML = `
      <header class="seyir-map-top">
        <h2 id="seyir-map-title-${instance}">${title}</h2>
        ${modal ? '<button type="button" data-map="close" aria-label="Haritayı kapat" autofocus>×</button>' : ''}
      </header>
      <div class="seyir-map-controls">
        <label>${item} <select data-map="list">
          <option value="">${item} seç</option>
          ${sorted.map(([id, name]) => `<option value="${esc(id)}">${esc(name)}</option>`).join('')}
        </select></label>
        <div class="seyir-map-zoom" role="group" aria-label="Harita yakınlaştırma">
          <button type="button" data-map="out" aria-label="Uzaklaştır">−</button>
          <button type="button" data-map="in" aria-label="Yakınlaştır">+</button>
          <button type="button" data-map="reset" aria-label="Haritayı başlangıç görünümüne getir">Sığdır</button>
        </div>
      </div>
      <svg class="seyir-map-svg" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${width} ${height}"
        role="img" aria-label="${title}. Klavyeyle seçim için listedeki adları kullanabilirsin.">
        <defs>${[...patterns].map(([id, bands]) => `<pattern id="${id}" patternUnits="userSpaceOnUse"
          width="12" height="${bands.length * 5}" patternTransform="rotate(45)">${bands.map((key, index) =>
            `<rect x="0" y="${index * 5}" width="12" height="5" fill="${colors.get(key)}"/>`).join('')}</pattern>`).join('')}</defs>
        <g fill-rule="evenodd">${regions.map(([id, name, path]) => path ?
          `<path data-region="${esc(id)}" d="${path}" fill="${fills.get(id) || '#496274'}"><title>${esc(name)}</title></path>` : '').join('')}</g>
        <g>${regions.map(([id, name, , point]) => point ?
          `<circle data-region="${esc(id)}" cx="${point[0]}" cy="${point[1]}" r="3" fill="${fills.get(id) || '#b7cddd'}"><title>${esc(name)}</title></circle>` : '').join('')}</g>
      </svg>
      ${groups.size ? `<div class="seyir-map-legend" aria-label="Seyahat amacı renkleri">${legend}</div>` : ''}
      ${inspect ? '<div class="seyir-map-visits" data-map-visits aria-live="polite"></div>' : ''}
      <footer class="seyir-map-footer">
        <p class="seyir-map-credit">${scope === 'yurtdisi' ? 'Harita verisi Natural Earth' :
          'Harita verisi © OpenStreetMap katkıcıları · ODbL 1.0'}</p>
        ${apply ? '<button type="button" class="seyir-map-apply" data-map="apply" disabled>Seçimi kullan</button>' : ''}
      </footer>`;

    const select = dialog.querySelector('[data-map="list"]');
    const accept = dialog.querySelector('[data-map="apply"]');
    const plus = dialog.querySelector('[data-map="in"]');
    const minus = dialog.querySelector('[data-map="out"]');
    const svg = dialog.querySelector('svg');
    const dots = svg.querySelectorAll('circle');
    const targets = [...svg.querySelectorAll('[data-region]')];
    const visitsPanel = dialog.querySelector('[data-map-visits]');
    let active = '';
    let box = { x: 0, y: 0, zoom: 1 };
    let drag = null;
    let panned = false;
    let running = 0;

    function selectRegion(id, notify = true) {
      active = byId.has(id) ? id : '';
      select.value = active;
      if (accept) accept.disabled = !active;
      for (const target of targets) target.classList.toggle('chosen', target.dataset.region === active);
      if (visitsPanel) {
        const visits = groups.get(active) || [];
        visitsPanel.innerHTML = active ? `<b>${esc(byId.get(active)[1])}</b>
          ${visits.length ? `<span> · ${visits.length} ziyaret</span><ul>
          ${inspectCountry ? '<li><button type="button" data-map="country">Buradaki ziyaretleri aç</button></li>' : ''}
          ${visits.map(trip => `<li><button type="button" data-map="visit" data-trip="${esc(trip.id)}">
            ${esc(trip.city)} · ${esc(root.TAMGA.seyirDates.format(trip.start || trip.end))}</button></li>`).join('')}</ul>` :
            '<p>Bu yerde kayıtlı seyahat yok.</p>'}` : '<p>Seyahatlerini görmek için haritadan bir yer seç.</p>';
      }
      if (!modal && (active || notify)) focusRegion(active, notify);
      if (notify && change) change(active, byId.get(active)?.[1] || '');
    }

    function renderBox(x, y, zoom) {
      const w = width / zoom;
      const h = height / zoom;
      box = { x: Math.max(0, Math.min(width - w, x)), y: Math.max(0, Math.min(height - h, y)), zoom };
      svg.setAttribute('viewBox', `${box.x} ${box.y} ${w} ${h}`);
      svg.classList.toggle('can-pan', zoom > 1);
      for (const dot of dots) dot.setAttribute('r', String(3 / Math.sqrt(zoom)));
      plus.disabled = zoom >= 12;
      minus.disabled = zoom <= 1;
    }

    function scale(factor) {
      root.cancelAnimationFrame(running);
      const next = Math.max(1, Math.min(12, box.zoom * factor));
      const shift = (1 / box.zoom - 1 / next) / 2;
      renderBox(box.x + width * shift, box.y + height * shift, next);
    }

    function focusRegion(id, animate) {
      root.cancelAnimationFrame(running);
      const shape = targets.find(target => target.dataset.region === id);
      const bounds = shape?.getBBox();
      const zoom = bounds ? Math.max(1, Math.min(10, width / Math.max(bounds.width, 15) / 1.9,
        height / Math.max(bounds.height, 15) / 1.9)) : 1;
      const x = bounds ? Math.max(0, Math.min(width - width / zoom, bounds.x + bounds.width / 2 - width / zoom / 2)) : 0;
      const y = bounds ? Math.max(0, Math.min(height - height / zoom, bounds.y + bounds.height / 2 - height / zoom / 2)) : 0;
      if (!animate || root.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
        renderBox(x, y, zoom);
        return;
      }
      const start = root.performance.now();
      const origin = box;
      const frame = now => {
        if (!svg.isConnected) return;
        const elapsed = Math.min(1, (now - start) / 250);
        const t = 1 - (1 - elapsed) ** 3;
        renderBox(origin.x + (x - origin.x) * t, origin.y + (y - origin.y) * t, origin.zoom + (zoom - origin.zoom) * t);
        if (elapsed < 1) running = root.requestAnimationFrame(frame);
      };
      running = root.requestAnimationFrame(frame);
    }

    select.addEventListener('change', () => selectRegion(select.value));
    dialog.onclick = event => {
      const button = event.target.closest('[data-map]');
      if (!button) return;
      switch (button.dataset.map) {
        case 'close': dialog.close(); break;
        case 'in': scale(1.7); break;
        case 'out': scale(1 / 1.7); break;
        case 'reset':
          root.cancelAnimationFrame(running);
          renderBox(0, 0, 1);
          break;
        case 'apply':
          if (!active) return;
          dialog.close();
          apply(active, byId.get(active)[1]);
          break;
        case 'visit':
          dialog.close();
          inspect(button.dataset.trip);
          break;
        case 'country':
          dialog.close();
          inspectCountry(active);
          break;
      }
    };
    svg.addEventListener('click', event => {
      if (panned) return;
      const region = event.target.closest('[data-region]');
      if (region) selectRegion(region.dataset.region);
    });
    svg.addEventListener('pointerdown', event => {
      if (!event.isPrimary || event.button !== 0) return;
      root.cancelAnimationFrame(running);
      panned = false;
      if (box.zoom <= 1) return;
      const rect = svg.getBoundingClientRect();
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY, box, factor: width / (box.zoom * rect.width) };
    });
    svg.addEventListener('pointermove', event => {
      if (!drag || event.pointerId !== drag.id) return;
      const dx = event.clientX - drag.x;
      const dy = event.clientY - drag.y;
      if (!panned && Math.hypot(dx, dy) < 5) return;
      if (!panned) {
        panned = true;
        svg.setPointerCapture(drag.id);
        svg.classList.add('panning');
      }
      renderBox(drag.box.x - dx * drag.factor, drag.box.y - dy * drag.factor, drag.box.zoom);
    });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture', 'pointerleave']) {
      svg.addEventListener(type, event => {
        if (drag?.id !== event.pointerId || (type === 'pointerleave' && panned)) return;
        drag = null;
        svg.classList.remove('panning');
      });
    }

    renderBox(0, 0, 1);
    if (modal) {
      dialog.addEventListener('close', () => dialog.remove(), { once: true });
      document.body.append(dialog);
      dialog.showModal();
    }
    selectRegion(initial, false);
    return { selectRegion };
  }

  const open = (scope, options) => draw(null, scope, options);
  const embed = (container, scope, options) => draw(container, scope, options);
  root.TAMGA.seyirMap = { open, embed, layer, find, tripRegions };
})(globalThis);
