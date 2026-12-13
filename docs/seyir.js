(function () {
  'use strict';

  const store = window.TAMGA.seyirStore;
  const archive = window.TAMGA.seyirArchive;
  const dates = window.TAMGA.seyirDates;
  const visits = window.TAMGA.seyirVisits;
  const dossier = window.TAMGA.seyir20;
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
  let coverObserver = null, coverRender = 0, archiveQuery = '';
  let atlasScope = 'yurtdisi', atlasArea = '', atlasName = '', lastHash = null;
  const coverSources = new Map();

  function chips(trip) {
    if (!trip.purposes?.length) return '';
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
      ${active.mode === 'open' && active.id === trip.id ? 'aria-current="true"' : ''}
      ${group ? '' : `data-seyir-match="${esc(search)}" ${matches(search, archiveQuery) ? '' : 'hidden'}`}>
      <span class="seyir-card-cover" data-seyir-cover="${esc(trip.id)}"
        data-seyir-city="${esc(window.TAMGA.seyirCityCovers?.find(trip))}" aria-hidden="true"></span>
      <span class="seyir-card-content">
        <span class="seyir-card-place">${esc(group ? tripDate(trip) : trip.country)}</span>
        <span class="seyir-card-top"><b>${esc(trip.city)}</b><span class="seyir-card-chevron" aria-hidden="true">›</span></span>
        ${group ? (trip.event ? `<span class="seyir-muted">${esc(trip.event)}</span>` : '') :
          `<span class="seyir-muted">${tripDate(trip)}</span>`}
        ${dossier.isPlan(trip) ? '<span class="seyir-trip-plan">Hazırlık</span>' : chips(trip)}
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

  function atlasVisits() {
    if (!atlasArea || !window.TAMGA.seyirMap) return trips;
    const regionIds = new Set(window.TAMGA.seyirMap.layer(atlasScope).regions.map(([id]) => id));
    return window.TAMGA.seyirMap.tripRegions(atlasScope, trips, regionIds).get(atlasArea) || [];
  }

  function atlasList() {
    const records = atlasVisits();
    return `<div class="seyir-atlas-list-top">
      <h2 class="seyir-heading">${atlasName ? esc(atlasName) : 'Bütün seyahatler'}</h2>
      ${atlasArea ? `<button class="seyir-atlas-button" data-seyir="atlas-clear">Tüm yerleri göster</button>` : ''}
      ${records.length ? `<label class="seyir-search"><span>Arşivde ara</span>
        <input type="search" id="seyir-search" value="${esc(archiveQuery)}" placeholder="Şehir, ülke veya yıl" autocomplete="off"></label>` : ''}
    </div>
    ${records.length ? `<div id="seyir-archive-cards" class="seyir-visit-years">${visits.byYear(records).map(([year, rows]) =>
      `<section class="seyir-atlas-year"><h3>${year || 'Yıl belirtilmedi'}</h3>
        <div class="seyir-cards">${rows.map(trip => tripCard(trip)).join('')}</div></section>`).join('')}</div>
      <p id="seyir-no-results" class="seyir-empty" hidden>Aramana uygun seyahat bulunamadı.</p>` :
      `<p class="seyir-empty">${atlasArea ? 'Bu yerde henüz seyahat kaydı yok.' : 'İlk seyahatini ekle veya bir SEYİR yedeği içe aktar.'}</p>`}
    ${atlasArea ? '<button class="seyir-atlas-button" data-seyir="new">Bu yere seyahat ekle</button>' : ''}`;
  }

  function home(selected, group, related) {
    const heading = selected ? 'h2' : 'h1';
    const visitCount = trips.filter(trip => !dossier.isPlan(trip)).length;
    const placeCount = new Set(trips.filter(trip => !dossier.isPlan(trip)).map(trip => trip.country).filter(Boolean)).size;
    return `
      <div class="seyir-atlas-shell${selected ? ' is-dossier' : ''}">
        <div class="seyir-atlas-main">
          <header class="seyir-atlas-head">
            <div><${heading}>Seyahat atlası</${heading}>
              ${visitCount ? `<p class="seyir30-totals"><b>${visitCount}</b> ziyaret <span aria-hidden="true">/</span> <b>${placeCount}</b> ülke</p>` : ''}</div>
            <div class="seyir-atlas-head-actions">
              <button class="seyir-primary" data-seyir="new">Ziyaret ekle</button>
              <button class="seyir-atlas-button" data-seyir="new" data-phase="plan">Seyahat planla</button>
            </div>
          </header>
          <section class="seyir-atlas-map-frame" aria-label="Seyahat haritası">
            <div class="seyir-atlas-tabs" role="group" aria-label="Harita kapsamı">
              ${[['yurtdisi', 'Dünya'], ['yurtici', 'Türkiye']].map(([scope, label]) =>
                `<button type="button" data-seyir="atlas-scope" data-scope="${scope}" aria-pressed="${scope === atlasScope}">${label}</button>`).join('')}
            </div>
            <div id="seyir-atlas-map"></div>
          </section>
          <section id="seyir-atlas-list">${atlasList()}</section>
          <div class="seyir-actions seyir30-atlas-footer">
            ${trips.some(trip => trip.scope === 'yurtdisi') ? '<button data-seyir="countries">Ülkelere göre</button>' : ''}
            ${desktop ? `<details class="seyir-transfer"><summary>Yedekleme ve aktarım</summary>${transferPanel()}</details>` :
              '<button data-go="seyahat/yedek">Yedek ve aktarım</button>'}
          </div>
        </div>
        ${selected ? `<div class="seyir-atlas-record">${detail(selected, group, related)}</div>` : ''}
      </div>`;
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
    const area = !edit && !group && atlasArea;
    const country = trip?.country || group?.country || (area && atlasScope === 'yurtdisi' ? atlasName : 'Türkiye');
    const scope = trip?.scope || (group ? 'yurtdisi' : area && atlasScope === 'yurtdisi' ? 'yurtdisi' : 'yurtici');
    const phase = trip?.dossier?.phase || active.phase || 'visit';
    return `
      <button class="seyir-back" data-seyir="${edit ? 'open' : group ? 'country' : 'home'}" data-id="${esc(trip?.id)}"
        data-country="${esc(group?.key)}">‹ Geri</button>
      <div class="seyir-hero"><h1>${edit ? 'Seyahati düzenle' : phase === 'plan' ? 'Seyahat planla' : 'Ziyaret ekle'}</h1></div>
      <form id="seyir-form" data-id="${esc(trip?.id)}" data-country="${esc(group?.key)}"
        data-region="${esc(trip ? trip.mapRegion : group?.region || (area ? atlasArea : ''))}" data-region-label="${esc(country)}">
        <section class="seyir-form-section" aria-labelledby="seyir-location-title">
        <h2 id="seyir-location-title">Konum</h2>
        <label>Dosya durumu<select name="phase"><option value="visit">Ziyaret</option>
          <option value="plan" ${phase === 'plan' ? 'selected' : ''}>Hazırlık</option></select></label>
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
          <label>Şehir / bölge<input name="city" maxlength="110" required value="${esc(trip?.city || (area && atlasScope === 'yurtici' ? atlasName : ''))}" placeholder="Örn. İstanbul"></label>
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
            <input type="checkbox" name="purpose" value="${key}" ${trip?.purposes?.includes(key) ? 'checked' : ''}>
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
      <button class="seyir-back" data-seyir="atlas-back">‹ Seyahat atlası</button>
      <header class="seyir30-dosya-kapak"><div class="seyir-hero seyir-trip-hero"><span class="seyir-trip-scope">${scopeLabel(trip)} · ${dossier.phaseLabel(trip)}</span><h1>${esc(trip.city)}</h1>
        <p>${esc(trip.country)} · ${tripDate(trip)}</p>
        ${chips(trip)}
      </div>
      <div class="seyir-card-cover seyir-dossier-hero-photo" data-seyir-cover="${id}"
        data-seyir-city="${esc(window.TAMGA.seyirCityCovers?.find(trip))}" aria-hidden="true"></div></header>
      <div class="seyir-actions seyir30-dosya-nav">
        <button data-seyir="edit" data-id="${id}" data-country="${esc(group?.key)}">Düzenle</button>
        ${!group && related ? `<button data-seyir="country" data-country="${esc(related.key)}">Bu ülkenin ziyaretleri</button>` : ''}
        <details class="seyir-transfer"><summary>Dosya işlemleri</summary><div class="seyir-panel seyir-transfer-panel">
          <div class="seyir-actions"><button data-seyir="backup" data-id="${id}">Dışa aktar</button>
            <button class="seyir-danger" data-seyir="delete" data-id="${id}">Seyahati sil</button></div></div></details>
      </div>
      ${dossier.isPlan(trip) ? dossier.renderPanel(trip) : ''}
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
      ${!dossier.isPlan(trip) ? dossier.renderPanel(trip) : ''}`;
  }

  function clearCovers() {
    coverObserver?.disconnect();
    coverObserver = null;
    coverSources.forEach((url, frame) => {
      URL.revokeObjectURL(url);
      frame.replaceChildren();
    });
    coverSources.clear();
    coverRender++;
  }

  function clearAlbum() {
    urls.forEach(url => URL.revokeObjectURL(url));
    urls = [];
    albumRender++;
  }

  function clearUrls() { clearCovers(); clearAlbum(); }

  function filterArchive() {
    const cards = document.getElementById('seyir-archive-cards');
    if (!cards) return;
    let count = 0;
    for (const card of cards.querySelectorAll('[data-seyir-match]')) {
      const match = matches(card.dataset.seyirMatch, archiveQuery);
      card.hidden = !match;
      if (match) count++;
    }
    for (const year of cards.querySelectorAll('.seyir-atlas-year')) {
      year.hidden = !year.querySelector('[data-seyir-match]:not([hidden])');
    }
    document.getElementById('seyir-no-results').hidden = count > 0;
  }

  function renderCovers() {
    const frames = document.querySelectorAll('[data-seyir-cover]');
    if (!frames.length) return;
    const version = coverRender;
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
      const current = () => visible.has(frame) && frame.isConnected && version === coverRender;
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
      frames.forEach(frame => {
        if (frame.classList.contains('seyir-dossier-hero-photo')) { visible.add(frame); load(frame); }
        else coverObserver.observe(frame);
      });
    } else {
      Array.from(frames).slice(0, 12).forEach(frame => { visible.add(frame); load(frame); });
    }
  }

  async function renderAlbum(id) {
    const target = document.getElementById('seyir-album');
    if (!target) return;
    clearAlbum();
    const version = albumRender;
    try {
      const photos = await store.listPhotos(id);
      if (!target.isConnected || version !== albumRender) return;
      target.innerHTML = photos.length ? photos.map(photo => {
        const url = URL.createObjectURL(photo.blob);
        urls.push(url);
        return `<div class="seyir-photo"><button class="seyir-photo-open" type="button" data-seyir="photo"
          data-id="${esc(id)}" data-photo="${esc(photo.id)}"><img src="${esc(url)}" alt="${esc(photo.name)}" loading="lazy"></button>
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
      const result = visits.summary(trips.filter(trip => !dossier.isPlan(trip)));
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

  function syncRoute() {
    if (desktop) return;
    const hash = window.location.hash;
    if (hash === lastHash) return;
    lastHash = hash;
    const parameters = new URLSearchParams(hash.split('?')[1]);
    const id = parameters.get('ziyaret');
    if (section === 'ziyaretler' && id) active = { mode: 'open', id };
    else if (section === 'ziyaretler' && parameters.get('yeni') === '1') active = { mode: 'new' };
    else active = { mode: 'home' };
  }

  function showTrip(id, country, replace = false) {
    active = { mode: 'open', id, country };
    if (desktop) { refresh(); return; }
    const route = dossier.exactTrip(id);
    if (replace && window.location.hash.includes('yeni=1')) {
      window.history.replaceState(null, '', '#' + route);
      lastHash = window.location.hash;
    }
    window.bjkNavigate?.(route);
  }

  function backToAtlas() {
    active = { mode: 'home' };
    if (desktop) refresh();
    else window.bjkNavigate?.('seyahat/ziyaretler');
  }

  function refreshAtlasList() {
    const list = document.getElementById('seyir-atlas-list');
    if (!list) return;
    clearCovers();
    list.innerHTML = atlasList();
    filterArchive();
    renderCovers();
  }

  function attachAtlas() {
    const host = document.getElementById('seyir-atlas-map');
    if (!host || !window.TAMGA.seyirMap) return;
    window.TAMGA.seyirMap.embed(host, atlasScope, {
      region: atlasArea,
      trips: trips.filter(trip => !dossier.isPlan(trip)),
      change(region, name) {
        atlasArea = region;
        atlasName = name;
        refreshAtlasList();
      },
    });
  }

  function view(tab = 'ziyaretler') {
    if (tab !== section) {
      leave();
      section = tab;
      active = { mode: 'home' };
      albumError = false;
      archiveQuery = '';
    }
    syncRoute();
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
      else if (trip && active.mode === 'open') content = home(trip, group, countryOf(groups, trip));
      else if (active.mode === 'country' && group) content = countryDetail(group);
      else if (active.mode === 'countries' || active.mode === 'country') content = countryList(groups);
      else content = tabHome();
    }
    return `<section class="seyir seyir30"><p id="seyir-status" class="seyir-status" role="status">${esc(message)}</p>${content}</section>`;
  }

  async function reload() { trips = await store.listTrips(); albumIds = null; }
  function after() {
    attachAtlas();
    filterArchive();
    renderCovers();
    if (active.mode === 'open') {
      const trip = trips?.find(row => row.id === active.id);
      if (!trip) return;
      renderAlbum(trip.id);
      dossier.bindPanel(trip, (updated, phaseChanged) => {
        const index = trips.findIndex(row => row.id === updated.id);
        if (index >= 0) trips[index] = updated;
        if (phaseChanged) refresh();
        else refreshAtlasList();
      });
    }
  }

  function refresh() {
    if (desktop) {
      desktop.innerHTML = view();
      window.scrollTo?.(0, 0);
      after();
    } else if (window.location.hash.startsWith('#seyahat') && !/^#seyahat\/plan(?:lar)?(?:\?|$)/.test(window.location.hash)) {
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

  async function slideshow(id, first = '') {
    const photos = await store.listPhotos(id);
    if (!photos.length) {
      status('Slayt gösterisi için önce bir fotoğraf ekle.');
      return;
    }
    const dialog = document.createElement('dialog');
    dialog.className = 'seyir-show';
    dialog.innerHTML = `<button class="seyir-close" data-slide="close" aria-label="Fotoğrafı kapat">×</button>
      <figure><img alt=""><figcaption></figcaption></figure>
      <div class="seyir-slide-controls">
        <button type="button" data-slide="prev" aria-label="Önceki fotoğraf">‹</button>
        <button type="button" data-slide="play" aria-pressed="false">Oynat</button>
        <button type="button" data-slide="next" aria-label="Sonraki fotoğraf">›</button>
      </div>`;
    document.body.appendChild(dialog);
    const sources = photos.map(photo => URL.createObjectURL(photo.blob));
    let index = Math.max(0, photos.findIndex(photo => photo.id === first));
    let timer;
    const figure = dialog.querySelector('figure');
    const image = figure.querySelector('img');
    const play = dialog.querySelector('[data-slide="play"]');
    const draw = () => {
      image.src = sources[index];
      image.alt = photos[index].name;
      figure.querySelector('figcaption').textContent = `${photos[index].name} · ${index + 1} / ${sources.length}`;
      figure.classList.remove('seyir-slide-enter');
      void figure.offsetWidth;
      figure.classList.add('seyir-slide-enter');
    };
    const step = direction => { index = (index + direction + sources.length) % sources.length; draw(); };
    function togglePlay() {
      if (timer) { clearInterval(timer); timer = null; }
      else timer = setInterval(() => step(1), 3500);
      play.setAttribute('aria-pressed', String(Boolean(timer)));
      play.textContent = timer ? 'Duraklat' : 'Oynat';
    }
    dialog.addEventListener('click', event => {
      const action = event.target.closest('[data-slide]')?.dataset.slide;
      if (action === 'close') dialog.close();
      else if (action === 'prev') step(-1);
      else if (action === 'next') step(1);
      else if (action === 'play') togglePlay();
    });
    dialog.addEventListener('keydown', event => {
      if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
      event.preventDefault();
      step(event.key === 'ArrowLeft' ? -1 : 1);
    });
    for (const button of dialog.querySelectorAll('.seyir-slide-controls button')) button.disabled = photos.length < 2;
    if (!first && photos.length > 1 && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) togglePlay();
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
      await store.saveTrip(trip, Boolean(form.dataset.id), text('phase'));
      await reload();
      const group = form.dataset.country && countryOf(countries(), trip);
      status('Seyahat kaydedildi. Fotoğraf albümüne şimdi ekleme yapabilirsin.');
      showTrip(id, group?.key, true);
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
        status('Seyahat silindi.');
        backToAtlas();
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
    } else if (action === 'slideshow' || action === 'photo') {
      run('Albüm açılıyor…', () => slideshow(id, button.dataset.photo));
    } else if (action === 'atlas-scope' || action === 'atlas-clear') {
      if (action === 'atlas-scope') atlasScope = button.dataset.scope;
      atlasArea = '';
      atlasName = '';
      refresh();
    } else if (action === 'atlas-back') {
      backToAtlas();
    } else if (action === 'open') {
      status('');
      showTrip(id, country);
    } else if (action === 'map-home') {
      const scope = button.dataset.scope;
      const inspect = tripId => {
        status('');
        showTrip(tripId);
      };
      const inspectCountry = region => {
        const place = window.TAMGA.seyirMap.layer(scope).regions.find(([id]) => id === region);
        if (!place) return;
        atlasScope = scope;
        [atlasArea, atlasName] = place;
        backToAtlas();
      };
      window.TAMGA.seyirMap.open(scope, { trips: trips.filter(item => !dossier.isPlan(item)), inspect, inspectCountry });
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
      active = { mode: action, id, country, phase: button.dataset.phase };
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
        const data = window.TAMGA.yedekSifre ? await window.TAMGA.yedekSifre.seyirAc(files[0]) : await archive.unpack(files[0]);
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
      const { added, skipped } = await dossier.addPhotos(tripId, files);
      albumIds = null;
      status(`${added} fotoğraf eklendi.${skipped ? ` ${skipped} dosya atlandı. Fotoğraflar geçerli bir görsel dosyası ve en çok 15 MB olmalı.` : ''}`);
      clearCovers();
      renderCovers();
      await renderAlbum(tripId);
    });
  });

  function leave() {
    clearUrls();
    lastHash = null;
    document.querySelectorAll('.seyir-map[open], .seyir-show[open]').forEach(dialog => dialog.close());
  }

  window.TAMGA.seyir = { view, after, leave };
  if (desktop) refresh();
})();
