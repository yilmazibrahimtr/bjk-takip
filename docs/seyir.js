(function () {
  'use strict';

  const store = window.TAMGA.seyirStore;
  const archive = window.TAMGA.seyirArchive;
  const dates = window.TAMGA.seyirDates;
  const visits = window.TAMGA.seyirVisits;
  const desktop = document.getElementById('seyir-desktop');
  const CATS = [
    ['gorev', 'Mesleki görev'], ['turistik', 'Turistik'],
    ['festival', 'Halk oyunları / festival'], ['diger', 'Diğer']
  ];
  const PEOPLE = [
    ['companions', 'Birlikte gittiğim kişiler'], ['visitedPeople', 'Ziyaret ettiğim kişiler']
  ];
  const esc = value => String(value ?? '').replace(/[&<>"']/g, char =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
  const formatDate = dates.format;
  const scopeLabel = trip => trip.scope === 'yurtdisi' ? 'Yurt dışı' : 'Yurt içi';
  const mapLabel = scope => scope === 'yurtdisi' ? 'Dünya haritasından seç' : 'Türkiye iller haritasından seç';
  const newId = prefix => `${prefix}-${Array.from(crypto.getRandomValues(new Uint8Array(16)), byte =>
    byte.toString(16).padStart(2, '0')).join('')}`;
  let trips, loading, loadError, busy = false;
  let section = 'ziyaretler', albumIds = null, albumLoading = null, albumError = false;
  let active = { mode: 'home' }, urls = [], albumRender = 0, message = '';
  let coverObserver = null, archiveQuery = '';
  const coverSources = new Map();

  function chips(trip) {
    if (!trip.purposes.length) return '';
    return `<span class="seyir-chips">${trip.purposes.map(key =>
      `<span class="seyir-chip" data-purpose="${esc(key)}">${esc(CATS.find(([value]) => value === key)?.[1] || key)}</span>`).join('')}</span>`;
  }

  const countries = () => visits.groupCountries(trips);
  const countryOf = (groups, trip) => groups.find(group => group.trips.some(row => row.id === trip.id));
  const tripDate = trip => trip.start ? `${formatDate(trip.start)}${trip.end ? ` – ${formatDate(trip.end)}` : ''}` :
    trip.end ? `Bitiş ${formatDate(trip.end)}` : formatDate('');
  const searchable = value => String(value).toLocaleLowerCase('tr-TR').normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i');
  const matches = (value, query) => searchable(query).trim().split(/\s+/).every(word => value.includes(word));

  function tripCard(trip, group) {
    const search = searchable([trip.city, trip.country, trip.event, trip.start, trip.end, tripDate(trip)].join(' '));
    return `<button class="seyir-card seyir-trip-card" data-seyir="open" data-id="${esc(trip.id)}" data-country="${esc(group?.key)}"
      ${group ? '' : `data-seyir-match="${esc(search)}" ${matches(search, archiveQuery) ? '' : 'hidden'}`}>
      <span class="seyir-card-cover" data-seyir-cover="${esc(trip.id)}"
        data-seyir-city="${esc(window.TAMGA.seyirCityCovers?.find(trip))}" aria-hidden="true"></span>
      <span class="seyir-card-content">
        <span class="seyir-card-place">${esc(group ? tripDate(trip) : trip.country)}</span>
        <span class="seyir-card-top"><b>${esc(trip.city)}</b><span class="seyir-card-chevron" aria-hidden="true">›</span></span>
        ${group ? (trip.event ? `<span class="seyir-muted">${esc(trip.event)}</span>` : '') :
          `<span class="seyir-muted">${tripDate(trip)}</span>`}
        ${chips(trip)}
      </span>
    </button>`;
  }

  function mapActions() {
    return window.TAMGA.seyirMap ? `<button data-seyir="map-home" data-scope="yurtici" aria-haspopup="dialog">Türkiye seyahatlerim</button>
      <button data-seyir="map-home" data-scope="yurtdisi" aria-haspopup="dialog">Dünya seyahatlerim</button>` : '';
  }

  function transferPanel() {
    return `<div class="seyir-panel seyir-transfer-panel">
      <div class="seyir-actions">
        <button data-seyir="backup" ${trips.length ? '' : 'disabled'}>Arşivi dışa aktar</button>
        <label class="seyir-upload">Yedek içe aktar<input id="seyir-import" type="file" accept=".tamgaseyir,.json,application/octet-stream,application/json"></label>
      </div>
      <p class="seyir-foot">Yedeğini Google Drive üzerinden diğer cihazına aktarabilirsin.</p>
    </div>`;
  }

  function home() {
    const sorted = trips.slice().sort((a, b) => dates.sortKey(b.start) - dates.sortKey(a.start));
    return `
      <div class="seyir-hero seyir-archive-hero">
        <div class="seyir-hero-heading">
          <h1>Seyahat arşivim</h1>
          <button class="seyir-primary" data-seyir="new">+ Geçmiş seyahat ekle</button>
        </div>
        <div class="seyir-stats">
          <div><b>${sorted.length}</b><span>Kayıtlı seyahat</span></div>
          <div><b>${sorted.filter(x => x.scope === 'yurtdisi').length}</b><span>Yurt dışı</span></div>
          <div><b>${sorted.filter(x => x.scope === 'yurtici').length}</b><span>Yurt içi</span></div>
        </div>
      </div>
      <div class="seyir-archive-controls">
        <div class="seyir-actions seyir-view-actions" role="group" aria-label="Seyahat görünümleri">
          ${sorted.some(trip => trip.scope === 'yurtdisi') ? '<button data-seyir="countries">Ülkelere göre</button>' : ''}
          ${mapActions()}
        </div>
        <details class="seyir-transfer"><summary>Yedekleme ve aktarım</summary>${transferPanel()}</details>
      </div>
      <div class="seyir-section-bar">
        <h2 class="seyir-heading">Seyahatler</h2>
        ${sorted.length ? `<label class="seyir-search"><span>Arşivde ara</span>
          <input type="search" id="seyir-search" value="${esc(archiveQuery)}" placeholder="Şehir, ülke veya yıl" autocomplete="off"></label>` : ''}
      </div>
      ${sorted.length ? `<div id="seyir-archive-cards" class="seyir-cards">${sorted.map(trip => tripCard(trip)).join('')}</div>
        <p id="seyir-no-results" class="seyir-empty" hidden>Aramana uygun seyahat bulunamadı.</p>` :
        '<p class="seyir-empty">İlk seyahatini ekle veya bir SEYİR yedeği içe aktar.</p>'}`;
  }

  function countryList(groups) {
    return `<button class="seyir-back" data-seyir="home">‹ Tüm seyahatler</button>
      <div class="seyir-hero"><h1>Ülkelere göre</h1></div>
      ${groups.length ? `<div class="seyir-cards seyir-country-cards">${groups.map(group => {
        const years = visits.byYear(group.trips).map(([year]) => year || 'Yılı belirtilmemiş');
        return `<button class="seyir-card" data-seyir="country" data-country="${esc(group.key)}">
          <div class="seyir-card-top"><b>${esc(group.country)}</b><span>${group.trips.length} ziyaret</span></div>
          <div class="seyir-muted">${years.join(' · ')}</div>
        </button>`;
      }).join('')}</div>` : '<p class="seyir-empty">Henüz yurt dışı seyahati eklemedin.</p>'}`;
  }

  function countryDetail(group) {
    return `<button class="seyir-back" data-seyir="countries">‹ Ülkelere göre</button>
      <div class="seyir-hero"><div class="seyir-hero-heading">
        <div><h1>${esc(group.country)}</h1><p>${group.trips.length} ziyaret</p></div>
        <button class="seyir-primary" data-seyir="new" data-country="${esc(group.key)}">+ Bu ülkeye ziyaret ekle</button>
      </div></div>
      <div class="seyir-visit-years">${visits.byYear(group.trips).map(([year, records]) => `<section class="seyir-year">
        <h2 class="seyir-heading">${year || 'Yılı belirtilmemiş'}</h2>
        <div class="seyir-cards">${records.map(trip => tripCard(trip, group)).join('')}</div></section>`).join('')}</div>`;
  }

  function dateFields(prefix, label, value) {
    const { year = '', month = '', day = '' } = dates.parse(value) || {};
    const options = (items, selected) => items.map(([key, text]) =>
      `<option value="${key}" ${key === selected ? 'selected' : ''}>${text}</option>`).join('');
    const monthOptions = dates.MONTHS.map((name, index) => [dates.pad(index + 1), name]);
    const dayOptions = Array.from({ length: 31 }, (_, index) => [dates.pad(index + 1), String(index + 1)]);
    return `<fieldset class="seyir-date-parts"><legend>${label}</legend>
      <label>Yıl<input name="${prefix}Year" inputmode="numeric" maxlength="10" value="${esc(year)}" placeholder="2024"></label>
      <label>Ay<select name="${prefix}Month" data-date-month="${prefix}"><option value="">—</option>
        ${options(monthOptions, month)}</select></label>
      <label>Gün<select name="${prefix}Day" ${month ? '' : 'disabled'}><option value="">—</option>
        ${options(dayOptions, day)}</select></label>
    </fieldset>`;
  }

  function form(trip, group) {
    const edit = Boolean(trip);
    const country = trip?.country || group?.country;
    const scope = trip?.scope || (group ? 'yurtdisi' : 'yurtici');
    return `
      <button class="seyir-back" data-seyir="${edit ? 'open' : group ? 'country' : 'home'}" data-id="${esc(trip?.id)}"
        data-country="${esc(group?.key)}">‹ Geri</button>
      <div class="seyir-hero"><h1>${edit ? 'Seyahati düzenle' : 'Geçmiş seyahat ekle'}</h1></div>
      <form id="seyir-form" data-id="${esc(trip?.id)}" data-country="${esc(group?.key)}"
        data-region="${esc(trip ? trip.mapRegion : group?.region)}" data-region-label="${esc(country)}">
        <section class="seyir-form-section" aria-labelledby="seyir-location-title">
        <h2 id="seyir-location-title">Konum</h2>
        <div class="seyir-place-picker">
          <label>Seyahat kapsamı<select name="scope">
            <option value="yurtici">Yurt içi</option>
            <option value="yurtdisi" ${scope === 'yurtdisi' ? 'selected' : ''}>Yurt dışı</option>
          </select></label>
          ${window.TAMGA.seyirMap ? `<button class="seyir-map-trigger" type="button" data-seyir="map"
            aria-haspopup="dialog">${mapLabel(scope)}</button>` : ''}
        </div>
        <div class="seyir-dates">
          <label>Ülke<input name="country" maxlength="90" required value="${esc(country)}" placeholder="Örn. Türkiye"></label>
          <label>Şehir / bölge<input name="city" maxlength="110" required value="${esc(trip?.city)}" placeholder="Örn. İstanbul"></label>
        </div>
        </section>
        <section class="seyir-form-section" aria-labelledby="seyir-dates-title">
          <h2 id="seyir-dates-title">Tarihler</h2>
          <div class="seyir-dates seyir-date-range">
            ${dateFields('start', 'Başlangıç', trip?.start)}
            ${dateFields('end', 'Bitiş', trip?.end)}
          </div>
          <p class="seyir-foot">Yalnızca yılı girebilir, istersen ay ve gün de ekleyebilirsin.</p>
        </section>
        <fieldset class="seyir-form-section seyir-purpose-fields"><legend>Seyahat amacı</legend>
          ${CATS.map(([key, label]) => `<label class="seyir-option">
            <input type="checkbox" name="purpose" value="${key}" ${trip?.purposes.includes(key) ? 'checked' : ''}>
            <span>${label}</span></label>`).join('')}
        </fieldset>
        <section class="seyir-form-section seyir-form-extras" aria-labelledby="seyir-extras-title">
        <h2 id="seyir-extras-title">Seyahat ayrıntıları</h2>
        <label>Etkinlik / görev / festival adı<input name="event" maxlength="180" value="${esc(trip?.event)}"></label>
        <fieldset class="seyir-people-fields"><legend>Kişiler</legend>
          <p id="seyir-people-help" class="seyir-foot">Her satıra bir kişi yaz. Bu alanlar isteğe bağlıdır.</p>
          ${PEOPLE.map(([key, label]) => `<label>${label}<textarea name="${key}" rows="2"
            aria-describedby="seyir-people-help">${esc(trip?.[key]?.join('\n'))}</textarea></label>`).join('')}
        </fieldset>
        <label>Notlar<textarea name="notes" maxlength="5000" rows="5">${esc(trip?.notes)}</textarea></label>
        </section>
        <div class="seyir-form-actions"><button type="submit" class="seyir-primary">Seyahati kaydet</button></div>
      </form>`;
  }

  function detail(trip, group, related) {
    const id = esc(trip.id);
    const people = PEOPLE.filter(([key]) => trip[key]?.length);
    const hasDetails = trip.event || trip.notes || people.length;
    return `
      ${group ? `<button class="seyir-back" data-seyir="country" data-country="${esc(group.key)}">‹ ${esc(group.country)} ziyaretleri</button>` :
        '<button class="seyir-back" data-seyir="home">‹ Tüm seyahatler</button>'}
      <div class="seyir-hero seyir-trip-hero"><span class="seyir-trip-scope">${scopeLabel(trip)}</span><h1>${esc(trip.city)}</h1>
        <p>${esc(trip.country)} · ${tripDate(trip)}</p>
        ${chips(trip)}
      </div>
      <div class="seyir-actions">
        <button data-seyir="edit" data-id="${id}" data-country="${esc(group?.key)}">Düzenle</button>
        ${!group && related ? `<button data-seyir="country" data-country="${esc(related.key)}">Bu ülkenin ziyaretleri</button>` : ''}
        <button data-seyir="backup" data-id="${id}">Seyahati dışa aktar</button>
      </div>
      <div class="seyir-detail-grid${hasDetails ? ' has-details' : ''}">
        <section aria-labelledby="seyir-album-title">
          <h2 id="seyir-album-title" class="seyir-heading">Fotoğraf albümü</h2>
          <div class="seyir-actions">
            <label class="seyir-upload seyir-primary">+ Fotoğraf ekle<input id="seyir-photo-input" data-id="${id}" type="file" accept="image/*" multiple></label>
            <button data-seyir="slideshow" data-id="${id}">Slayt gösterisi</button>
          </div>
          <div id="seyir-album" class="seyir-album"><div class="seyir-empty">Fotoğraflar yükleniyor…</div></div>
        </section>
        ${hasDetails ? `<aside class="seyir-detail-meta" aria-label="Seyahat ayrıntıları">
          ${trip.event ? `<div class="seyir-panel"><b>Etkinlik / görev</b><p>${esc(trip.event)}</p></div>` : ''}
          ${people.map(([key, label]) => `<div class="seyir-panel"><b>${label}</b>
            <ul class="seyir-people-list">${trip[key].map(person => `<li>${esc(person)}</li>`).join('')}</ul></div>`).join('')}
          ${trip.notes ? `<div class="seyir-panel"><b>Seyahat notları</b><p class="seyir-pre">${esc(trip.notes)}</p></div>` : ''}
        </aside>` : ''}
      </div>
      <div class="seyir-actions seyir-detail-footer"><button class="seyir-danger" data-seyir="delete" data-id="${id}">Seyahati sil</button></div>`;
  }

  function clearUrls() {
    coverObserver?.disconnect();
    coverObserver = null;
    coverSources.forEach(url => URL.revokeObjectURL(url));
    coverSources.clear();
    urls.forEach(url => URL.revokeObjectURL(url));
    urls = [];
    albumRender++;
  }

  function filterArchive() {
    const cards = document.getElementById('seyir-archive-cards');
    if (!cards) return;
    let count = 0;
    for (const card of cards.querySelectorAll('[data-seyir-match]')) {
      const match = matches(card.dataset.seyirMatch, archiveQuery);
      card.hidden = !match;
      if (match) count++;
    }
    document.getElementById('seyir-no-results').hidden = count > 0;
  }

  function renderCovers() {
    const frames = document.querySelectorAll('[data-seyir-cover]');
    if (!frames.length) return;
    const version = albumRender;
    const visible = new Set();
    const pending = new Set();

    function unload(frame) {
      const source = coverSources.get(frame);
      if (!source) return;
      URL.revokeObjectURL(source);
      coverSources.delete(frame);
      frame.replaceChildren();
    }

    async function load(frame) {
      if (pending.has(frame) || coverSources.has(frame)) return;
      pending.add(frame);
      const current = () => visible.has(frame) && frame.isConnected && version === albumRender;
      const cityCover = () => window.TAMGA.seyirCityCovers?.blob(frame.dataset.seyirCity);

      function show(blob, sample) {
        const source = URL.createObjectURL(blob);
        coverSources.set(frame, source);
        const image = document.createElement('img');
        image.alt = '';
        if (sample) image.className = 'seyir-card-city-photo';
        image.decoding = 'async';
        image.addEventListener('error', () => {
          if (coverSources.get(frame) !== source) return;
          unload(frame);
          const fallback = !sample && current() && cityCover();
          if (fallback) show(fallback, true);
        }, { once: true });
        image.src = source;
        frame.append(image);
        if (sample) {
          const label = document.createElement('span');
          label.className = 'seyir-card-city-label';
          label.textContent = 'Temsili görsel';
          frame.append(label);
        }
      }

      try {
        const photo = await store.coverPhoto(frame.dataset.seyirCover).catch(() => null);
        if (!current()) return;
        const personal = photo?.blob;
        const blob = personal || cityCover();
        if (blob) show(blob, !personal);
      } catch { /* The card still shows its destination and date. */ }
      finally { pending.delete(frame); }
    }

    if ('IntersectionObserver' in window) {
      coverObserver = new IntersectionObserver(entries => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            visible.add(entry.target);
            load(entry.target);
          } else {
            visible.delete(entry.target);
            unload(entry.target);
          }
        }
      }, { rootMargin: '120px' });
      frames.forEach(frame => coverObserver.observe(frame));
    } else {
      Array.from(frames).slice(0, 12).forEach(frame => { visible.add(frame); load(frame); });
    }
  }

  async function renderAlbum(id) {
    const target = document.getElementById('seyir-album');
    if (!target) return;
    clearUrls();
    const version = albumRender;
    try {
      const photos = await store.listPhotos(id);
      if (!target.isConnected || version !== albumRender) return;
      target.innerHTML = photos.length ? photos.map(photo => {
        const url = URL.createObjectURL(photo.blob);
        urls.push(url);
        return `<div class="seyir-photo"><img src="${esc(url)}" alt="${esc(photo.name)}" loading="lazy">
          <button data-seyir="remove-photo" data-id="${esc(photo.id)}" data-trip="${esc(id)}"
            aria-label="${esc(photo.name)} fotoğrafını sil">×</button></div>`;
      }).join('') : '<div class="seyir-empty">Bu seyahate henüz fotoğraf eklenmedi.</div>';
    } catch {
      target.textContent = 'Fotoğraflar açılamadı.';
    }
  }

  function tabHome() {
    if (section === 'haritalar') return `<div class="seyir-hero"><h1>Haritalar</h1><div class="seyir-actions">${mapActions()}</div></div>`;
    if (section === 'yedek') return `<div class="seyir-hero"><h1>Yedek ve aktarım</h1></div>${transferPanel()}`;
    if (section === 'istatistik') {
      const result = visits.summary(trips);
      return `<div class="seyir-hero"><h1>Seyahat istatistikleri</h1><div class="seyir-stats">
        <div><b>${result.visits}</b><span>Ziyaret</span></div><div><b>${result.countries}</b><span>Yurt dışı ülke</span></div><div><b>${result.cities}</b><span>Şehir</span></div></div></div>
        <div class="card"><b>${result.days} gün</b><p class="small mute">Başlangıç ve bitiş günü belli ${result.dated} seyahatin toplamı. Aynı gün başlayan ve biten seyahat bir gün sayılır.</p></div>
        <h2>Yıllara göre ziyaretler</h2><div class="list">${result.years.map(([year, count]) => `<div class="card">${esc(year || 'Yılı belirtilmedi')} · <b>${count} ziyaret</b></div>`).join('')}</div>`;
    }
    if (section === 'fotograflar') {
      if (!albumIds && !albumLoading && !albumError) {
        albumLoading = store.photoTripIds().then(ids => { albumIds = new Set(ids); }).catch(() => { albumError = true; }).finally(() => { albumLoading = null; refresh(); });
      }
      const list = albumIds ? trips.filter(trip => albumIds.has(trip.id)).sort((a, b) => dates.sortKey(b.start) - dates.sortKey(a.start)) : [];
      return `<div class="seyir-hero"><h1>Fotoğraflar ve anılar</h1></div>${list.length ? `<div class="seyir-cards">${list.map(trip => tripCard(trip)).join('')}</div>` :
        `<div class="seyir-empty">${albumError ? 'Albümler okunamadı.' : albumIds ? 'Fotoğrafı olan seyahat yok.' : 'Albümler yükleniyor…'}</div>`}`;
    }
    return home();
  }

  function view(tab = 'ziyaretler') {
    if (tab !== section) {
      leave();
      section = tab;
      active = { mode: 'home' };
      albumError = false;
      archiveQuery = '';
    }
    clearUrls();
    if (!trips && !loading && !loadError) {
      loading = reload().catch(error => { loadError = error; }).finally(() => {
        loading = null;
        refresh();
      });
    }
    let content;
    if (loadError) {
      content = `<div class="seyir-empty">Arşiv açılamadı. ${esc(loadError.message)}
        <div class="seyir-actions"><button data-seyir="retry">Yeniden dene</button></div></div>`;
    } else if (!trips) {
      content = '<div class="seyir-empty">Arşiv yükleniyor…</div>';
    } else {
      const trip = trips.find(row => row.id === active.id);
      const needsCountries = active.country || active.mode === 'countries' || active.mode === 'country' ||
        (active.mode === 'open' && trip?.scope === 'yurtdisi');
      const groups = needsCountries ? countries() : [];
      const group = groups.find(item => item.key === active.country);
      if (active.mode === 'new') content = form(null, group);
      else if (trip && active.mode === 'edit') content = form(trip, group);
      else if (trip && active.mode === 'open') content = detail(trip, group, countryOf(groups, trip));
      else if (active.mode === 'country' && group) content = countryDetail(group);
      else if (active.mode === 'countries' || active.mode === 'country') content = countryList(groups);
      else content = tabHome();
    }
    return `<section class="seyir"><p id="seyir-status" class="seyir-status" role="status">${esc(message)}</p>${content}</section>`;
  }

  async function reload() { trips = await store.listTrips(); albumIds = null; }
  function after() {
    if (active.mode === 'open') renderAlbum(active.id);
    else {
      if (active.mode === 'home') filterArchive();
      renderCovers();
    }
  }

  function refresh() {
    if (desktop) {
      desktop.innerHTML = view();
      window.scrollTo?.(0, 0);
      after();
    } else if (!window.location || (window.location.hash.startsWith('#seyahat') && window.location.hash !== '#seyahat/plan')) {
      window.bjkRender?.();
    }
  }

  document.addEventListener('input', event => {
    if (event.target.id !== 'seyir-search') return;
    archiveQuery = event.target.value;
    filterArchive();
  });

  function status(text) {
    message = text;
    const target = document.getElementById('seyir-status');
    if (target) target.textContent = message;
  }

  async function run(progress, operation) {
    if (busy) return;
    busy = true;
    status(progress);
    try {
      await operation();
    } catch (error) {
      status(`İşlem tamamlanamadı. ${error.message}`);
    } finally {
      busy = false;
    }
  }

  const partAsData = blob => new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(',')[1]);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

  async function saveAndroid(blob, name) {
    const channel = window.TamgaSeyirFiles;
    if (!channel) throw Error('Dosya kaydetmek için Android System WebView’u güncelleyin.');
    const send = (value, timeout = 30000) => new Promise((resolve, reject) => {
      const timer = timeout && setTimeout(() => {
        channel.onmessage = null;
        reject(Error('Android dosya işlemi zaman aşımına uğradı.'));
      }, timeout);
      channel.onmessage = ({ data }) => {
        clearTimeout(timer);
        channel.onmessage = null;
        if (data.startsWith('error:')) reject(Error(data.slice(6)));
        else resolve(data);
      };
      channel.postMessage(value);
    });
    await send(`begin:${blob.size}`);
    try {
      const chunk = 256 * 1024;
      for (let offset = 0; offset < blob.size; offset += chunk) {
        await send(`part:${await partAsData(blob.slice(offset, offset + chunk))}`);
      }
      return await send(`save:${name}`, 0);
    } catch (error) {
      channel.postMessage('reset');
      throw error;
    }
  }

  async function backup(id) {
    const snapshot = await store.snapshot(id);
    const blob = archive.pack(snapshot);
    const stamp = new Date().toISOString().replace(/[:.]/g, '-');
    const name = `TAMGA-SEYIR-${stamp}.tamgaseyir`;
    if (window.Android?.isApp?.()) {
      const result = await saveAndroid(blob, name);
      status(result === 'cancel' ? 'Dışa aktarma iptal edildi.' : 'SEYİR yedeği seçtiğin konuma kaydedildi.');
      return;
    }
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60000);
    status('Yedek indirmeye gönderildi. Dosyayı tarayıcının İndirilenler bölümünden açabilirsin.');
  }

  async function slideshow(id) {
    const photos = await store.listPhotos(id);
    if (!photos.length) {
      status('Slayt gösterisi için önce bir fotoğraf ekle.');
      return;
    }
    const dialog = document.createElement('dialog');
    dialog.className = 'seyir-show';
    dialog.innerHTML = '<button class="seyir-close" aria-label="Slaytı kapat">×</button><img alt="Anı slaytı"><span class="seyir-counter"></span>';
    document.body.appendChild(dialog);
    const sources = photos.map(photo => URL.createObjectURL(photo.blob));
    let index = 0;
    const draw = () => {
      dialog.querySelector('img').src = sources[index];
      dialog.querySelector('.seyir-counter').textContent = `${index + 1} / ${sources.length}`;
    };
    dialog.querySelector('button').onclick = () => dialog.close();
    const timer = setInterval(() => { index = (index + 1) % sources.length; draw(); }, 3000);
    dialog.addEventListener('close', () => {
      clearInterval(timer);
      sources.forEach(url => URL.revokeObjectURL(url));
      dialog.remove();
    }, { once: true });
    draw();
    dialog.showModal();
    status('');
  }

  document.addEventListener('submit', event => {
    const form = event.target.closest('#seyir-form');
    if (!form) return;
    event.preventDefault();
    const data = new FormData(form);
    const text = key => String(data.get(key) || '').trim();
    const id = form.dataset.id || newId('trip');
    let start, end;
    try {
      start = dates.fromFields(text('startYear'), text('startMonth'), text('startDay'));
      end = dates.fromFields(text('endYear'), text('endMonth'), text('endDay'));
    } catch (error) {
      status(error.message);
      return;
    }
    const trip = {
      id, country: text('country'), city: text('city'), scope: text('scope'), start, end,
      purposes: data.getAll('purpose'), event: text('event'), notes: text('notes')
    };
    for (const [key] of PEOPLE) {
      const people = archive.parsePeople(text(key));
      if (people.length) trip[key] = people;
    }
    if (!trip.country || !trip.city) { status('Ülke ve şehir zorunlu.'); return; }
    if (dates.isBefore(end, start)) {
      status('Bitiş tarihi başlangıçtan önce olamaz.');
      return;
    }
    const abroad = trip.scope === 'yurtdisi';
    const inferred = window.TAMGA.seyirMap?.find(trip.scope, abroad ? trip.country : trip.city);
    const explicit = form.dataset.region;
    const region = abroad ? (trip.country === form.dataset.regionLabel && explicit) || inferred : inferred || explicit;
    if (region) trip.mapRegion = region;
    run('Seyahat kaydediliyor…', async () => {
      await store.saveTrip(trip, Boolean(form.dataset.id));
      await reload();
      const group = form.dataset.country && countryOf(countries(), trip);
      active = { mode: 'open', id, country: group?.key };
      status('Seyahat kaydedildi. Fotoğraf albümüne şimdi ekleme yapabilirsin.');
      refresh();
    });
  });

  document.addEventListener('click', event => {
    const button = event.target.closest('[data-seyir]');
    if (!button || busy) return;
    const { seyir: action, id, trip, country } = button.dataset;
    if (action === 'delete') {
      if (!confirm('Bu seyahat ve fotoğrafları cihazdan kalıcı olarak silinsin mi?')) return;
      run('Seyahat siliniyor…', async () => {
        await store.removeTrip(id);
        await reload();
        active = active.country ? { mode: 'country', country: active.country } : { mode: 'home' };
        status('Seyahat silindi.');
        refresh();
      });
    } else if (action === 'remove-photo') {
      if (!confirm('Bu fotoğraf cihazdan silinsin mi?')) return;
      run('Fotoğraf siliniyor…', async () => {
        await store.removePhoto(id);
        albumIds = null;
        await renderAlbum(trip);
        status('Fotoğraf silindi.');
      });
    } else if (action === 'backup') {
      run('SEYİR yedeği hazırlanıyor…', () => backup(id));
    } else if (action === 'slideshow') {
      run('Albüm açılıyor…', () => slideshow(id));
    } else if (action === 'map-home') {
      const scope = button.dataset.scope;
      const inspect = tripId => {
        active = { mode: 'open', id: tripId };
        status('');
        refresh();
      };
      const inspectCountry = scope === 'yurtdisi' ? region => {
        const group = countries().find(item => item.region === region);
        if (group) {
          active = { mode: 'country', country: group.key };
          status('');
          refresh();
        }
      } : undefined;
      window.TAMGA.seyirMap.open(scope, { trips, inspect, inspectCountry });
    } else if (action === 'map') {
      const form = button.closest('form');
      const { scope, country, city } = form.elements;
      const abroad = scope.value === 'yurtdisi';
      const current = abroad ? country.value : city.value;
      const inferred = window.TAMGA.seyirMap.find(scope.value, current);
      const region = abroad && country.value !== form.dataset.regionLabel ? inferred : inferred || form.dataset.region;
      window.TAMGA.seyirMap.open(scope.value, { trips, current, region, apply: (placeId, name) => {
        if (form.isConnected) {
          form.dataset.region = placeId;
          form.dataset.regionLabel = name;
          if (abroad) {
            country.value = name;
            city.focus();
          } else {
            country.value = 'Türkiye';
            city.value = name;
          }
        }
      } });
    } else {
      if (action === 'retry') loadError = null;
      active = { mode: action, id, country };
      status('');
      refresh();
    }
  });

  document.addEventListener('change', event => {
    const input = event.target;
    if (input.name === 'scope' && input.form?.id === 'seyir-form') {
      input.form.dataset.region = '';
      const mapButton = input.form.querySelector('[data-seyir="map"]');
      if (mapButton) mapButton.textContent = mapLabel(input.value);
      return;
    }
    if (input.dataset?.dateMonth && input.form?.id === 'seyir-form') {
      const day = input.form.elements[`${input.dataset.dateMonth}Day`];
      day.disabled = !input.value;
      if (!input.value) day.value = '';
      return;
    }
    if (!['seyir-import', 'seyir-photo-input'].includes(input.id)) return;
    const files = Array.from(input.files || []);
    input.value = '';
    if (!files.length) return;
    if (busy) { status('Önce açık işlemin tamamlanmasını bekleyin.'); return; }
    if (input.id === 'seyir-import') {
      run('Yedek doğrulanıyor…', async () => {
        const data = await archive.unpack(files[0]);
        if (!confirm(`${data.trips.length} seyahat ve ${data.photos.length} fotoğraf içeren SEYİR yedeği içe aktarılsın mı?`)) {
          status('İçe aktarma iptal edildi.');
          return;
        }
        status('Yedek içe aktarılıyor…');
        const result = await store.merge(data);
        await reload();
        const people = result.peopleAdded ? ` Mevcut seyahatlerin kişi listelerine ${result.peopleAdded} ad eklendi.` : '';
        status(`${result.trips} seyahat, ${result.photos} fotoğraf eklendi. ${result.kept} mevcut seyahat ve ${result.skippedPhotos} mevcut fotoğraf korundu.${people}`);
        refresh();
      });
      return;
    }
    const tripId = input.dataset.id;
    run('Fotoğraflar kaydediliyor…', async () => {
      const rows = [];
      for (const file of files) {
        const type = archive.photoType(file.type, file.name);
        if (type && file.size && file.size <= archive.MAX_PHOTO) {
          rows.push({ id: newId('photo'), tripId, name: file.name, blob: file.slice(0, file.size, type), added: Date.now() });
        }
      }
      if (rows.length) await store.addPhotos(tripId, rows);
      albumIds = null;
      const skipped = files.length - rows.length;
      status(`${rows.length} fotoğraf eklendi.${skipped ? ` ${skipped} dosya atlandı. Fotoğraflar geçerli bir görsel dosyası ve en çok 15 MB olmalı.` : ''}`);
      await renderAlbum(tripId);
    });
  });

  function leave() {
    clearUrls();
    document.querySelector('.seyir-map[open]')?.close();
  }

  window.TAMGA.seyir = { view, after, leave };
  if (desktop) refresh();
})();
