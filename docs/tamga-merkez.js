(function (root) {
  'use strict';

  const VERSION = 'TAMGA update by CODEX v1.2';
  const KEY = 'tamga:merkez:v1';
  const DEFAULT_PINS = ['finans/onay', 'arac/giderler', 'f-transfer', 'seyahat/ziyaretler'];
  const modules = [
    ['VAKANÜVİS', 'ajanda', 'ajanda', '#9db8ff', 'Takvim ve görevler'],
    ['DEFTERDAR', 'finans', 'finans', '#e3bc78', 'Bütçe ve harcamalar'],
    ['GARAJ', 'arac', 'arac', '#e1a587', 'Araç, yakıt ve sürüş'],
    ['SAĞLIK', 'saglik', 'saglik', '#eda1a7', 'İlaç, aktivite ve tahlil'],
    ['SEYİR', 'seyahat', 'seyahat', '#8ac7e8', 'Seyahat arşivi'],
    ['AHVAL', 'gundem', 'gundem', '#dfaf83', 'Gündem, kur ve kaynaklar'],
    ['SPOR', 'spor', 'spor', '#afc3e6', 'Futbol ve basketbol'],
    ['OCAK', 'ocak', 'ocak', '#dcb3d7', 'Aile ve yaşam'],
    ['KASA', 'kasa', 'kasa', '#83c7b5', 'Belgeler ve süreler'],
    ['NOTLAR', 'notlar', 'notlar', '#dcc58c', 'Notlar ve rehber'],
    ['KÜNYE', 'kunye', 'kunye', '#9fb4dd', 'Kariyer ve zaman çizelgesi'],
    ['BÖRÜ AI', 'bilge', 'bilge', '#c8b1eb', 'Asistan ve mesleki araçlar'],
  ];
  const artSheets = {
    'gunluk': ['ajanda', 'finans', 'arac', 'saglik', 'seyahat', 'gundem'],
    'bolumler': ['spor', 'ocak', 'kasa', 'notlar', 'kunye', 'bilge'],
    'spor-otag': [null, 'futbol', 'basket', 'sporhaber', 'x', 'fis'],
  };
  const illustrations = new Map(Object.entries(artSheets).flatMap(([sheet, keys]) =>
    keys.flatMap((key, cell) => key ? [[key, { sheet, column: cell % 3, row: Math.floor(cell / 3) }]] : [])));
  const sports = [
    ['f-maclar', 'Futbol'], ['b-maclar', 'Basketbol'], ['f-transfer', 'Futbol transfer radarı'],
    ['b-transfer', 'Basketbol transfer radarı'], ['sporhaber', 'Haberler'], ['sporxtakibi', 'X Takibi'],
  ];
  const directLinks = [
    ['Google Takvim', 'Takvim', 'https://calendar.google.com/calendar/'],
    ['Google Drive', 'Dosyalar', 'https://drive.google.com/drive/my-drive'],
    ['Naver Map', 'Harita', 'https://map.naver.com/'],
    ['Kakao Map', 'Harita', 'https://map.kakao.com/'],
    ['Google Haritalar', 'Harita', 'https://www.google.com/maps/'],
    ['X', 'Sosyal medya', 'https://x.com/'],
  ];
  const actions = [
    ['kamera', 'fis', 'Fiş çek', 'DEFTERDAR'],
    ['harcama', 'finans', 'Harcama ekle', 'DEFTERDAR'],
    ['yol', 'seyahat', 'Yol tarifi', 'GARAJ'],
  ];
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const normalize = value => String(value ?? '').toLocaleLowerCase('tr').normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/ı/g, 'i');
  const nav = target => root.bjkNavigate?.(target);
  let sharedText = '';
  let focusNews = false;

  function safeUrl(value) {
    if (typeof value !== 'string' || value.length > 2048) return '';
    try {
      const url = new URL(value);
      return url.protocol === 'https:' && url.hostname && !url.username && !url.password ? url.href : '';
    } catch { return ''; }
  }

  function preferences() {
    let saved;
    try { saved = JSON.parse(root.localStorage.getItem(KEY)); } catch { }
    return {
      pins: Array.isArray(saved?.pins) ? [...new Set(saved.pins.filter(pin => typeof pin === 'string'))] : DEFAULT_PINS.slice(),
      privatePreview: saved?.privatePreview === true,
    };
  }

  function store(prefs) {
    try { root.localStorage.setItem(KEY, JSON.stringify(prefs)); return true; } catch { return false; }
  }

  function sections(route) {
    if (route === 'spor') return sports;
    const found = root.TAMGA.content?.sectionLinks(route) || [];
    if (route === 'finans') return [['finans/onay', 'Onay kuyruğu'], ...found];
    return found;
  }

  function destinations() {
    const result = new Map();
    for (const mod of modules) {
      const [title, id] = mod;
      result.set(id, { route: id, title, mod });
      for (const [route, label] of sections(id)) result.set(route, { route, title: label, mod });
    }
    return result;
  }

  function filtered(query) {
    const terms = normalize(query).trim().split(/\s+/).filter(Boolean);
    return [...destinations().values()].filter(({ route, title, mod }) => {
      const words = normalize(`${title} ${mod[0]} ${route === mod[1] ? mod[4] : ''}`);
      return terms.every(term => words.includes(term));
    });
  }

  function togglePin(route) {
    if (!destinations().has(route)) return false;
    const prefs = preferences();
    prefs.pins = prefs.pins.includes(route) ? prefs.pins.filter(pin => pin !== route) : [route, ...prefs.pins];
    return store(prefs);
  }

  function art(key, loading = 'lazy') {
    if (key === 'otag') return `<span class="merkez-art merkez-art--tek" aria-hidden="true" data-art="otag">
      <img src="img/otag-v12/otag-yurt.webp" alt="" width="448" height="392" loading="${loading}" decoding="async" draggable="false"></span>`;
    const item = illustrations.get(key);
    if (!item) return '';
    return `<span class="merkez-art" aria-hidden="true" data-art="${key}" style="--art-x:${-100 * item.column}%;--art-y:${-100 * item.row}%">
      <img src="img/otag-v11/${item.sheet}.webp" alt="" width="1152" height="768" loading="${loading}" decoding="async" draggable="false"></span>`;
  }

  function icon(mod) {
    return `<span class="merkez-ico" style="--yer-renk:${mod[3]}">${art(mod[2])}</span>`;
  }

  function pinButton(route, title, pinned) {
    return `<button type="button" class="merkez-yildiz" data-merkez-pin="${route}" aria-label="${esc(title)} favorisi" aria-pressed="${pinned}">${pinned ? '★' : '☆'}</button>`;
  }

  function favoriteRows(limit = Infinity) {
    const known = destinations();
    const pins = preferences().pins.map(id => known.get(id)).filter(Boolean);
    if (!pins.length) return '<p class="merkez-bos">Modüller listesindeki yıldızla bir ekranı buraya ekle.</p>';
    return pins.slice(0, limit).map(({ route, title, mod }) => `<button type="button" class="merkez-satir" data-go="${route}">
      ${icon(mod)}<span><strong>${esc(title)}</strong>${route === mod[1] ? '' : `<small>${mod[0]}</small>`}</span><span class="merkez-ok" aria-hidden="true">›</span>
    </button>`).join('');
  }

  function actionButtons() {
    return actions.map(([id, image, label, group]) => `<button type="button" class="merkez-eylem" data-merkez-action="${id}">
      ${art(image)}<strong>${label}</strong><small>${group}</small></button>`).join('');
  }

  function directoryRows(query = '') {
    const rows = filtered(query);
    const pins = preferences().pins;
    return modules.map(mod => {
      const [title, id, , , description] = mod;
      const matches = rows.filter(row => row.mod === mod);
      if (!matches.length) return '';
      const list = matches.filter(row => row.route !== id);
      return `<section class="merkez-modul">
        <div class="merkez-modul-ust"><button type="button" class="merkez-satir" data-go="${id}">${icon(mod)}<span><strong>${title}</strong><small>${description}</small></span></button>
        ${pinButton(id, title, pins.includes(id))}</div>
        ${list.length ? `<details ${query ? 'open' : ''}><summary>Alt bölümler</summary><div>${list.map(item => `<div class="merkez-alt">
          <button type="button" data-go="${item.route}">${esc(item.title)}</button>${pinButton(item.route, item.title, pins.includes(item.route))}</div>`).join('')}</div></details>` : ''}
      </section>`;
    }).join('') || '<p class="merkez-bos">Bu aramayla eşleşen bölüm yok.</p>';
  }

  function directory() {
    return `<h1>Modüller</h1><div class="merkez-dizin-giris"><div class="field"><label for="merkez-ara">Modül veya alt bölüm ara</label>
      <input id="merkez-ara" type="search" placeholder="Harcama, ilaç, seyahat…" autocomplete="off"></div>
      <details class="merkez-sakli"><summary>Sabitlenen ekranlar</summary><div data-merkez-sabit>${favoriteRows()}</div></details></div>
      <p class="merkez-dizin-notu">OTAĞ’a eklemek için ekranın yanındaki yıldızı seç.</p><p data-merkez-status class="merkez-status" role="status"></p>
      <div class="merkez-dizin" data-merkez-list>${directoryRows()}</div>`;
  }

  function links() {
    return `<h1>Bağlantılar</h1><div class="merkez-dis-grid">
      ${directLinks.map(([title, group, href]) => `<a class="merkez-satir merkez-dis" href="${href}" target="_blank" rel="noopener noreferrer">
        <span><strong>${title}</strong><small>${group} · ${new URL(href).hostname.replace(/^www\./, '')}</small></span><span class="merkez-ok" aria-hidden="true">↗</span></a>`).join('')}
      </div><section class="merkez-panel merkez-uygulama"><h2>TAMGA’dan aç</h2>
      <button type="button" class="merkez-satir" data-go="arac/yol"><span><strong>Kayıtlı adresler</strong><small>GARAJ · Naver, Kakao veya Google ile aç</small></span><span class="merkez-ok" aria-hidden="true">›</span></button>
      <button type="button" class="merkez-satir" data-go="saglik/aktivite"><span><strong>Health Connect</strong><small>SAĞLIK · Bağlantı ve izinler</small></span><span class="merkez-ok" aria-hidden="true">›</span></button></section>`;
  }

  function settings() {
    const appearance = root.TAMGA.theme.get();
    return `<section class="card merkez-ayar"><h2>Görünüm ve gizlilik</h2>
      <fieldset class="merkez-tema"><legend>Tema</legend><div class="merkez-tema-secimler">
        ${[['light', 'Açık'], ['dark', 'Koyu']].map(([value, label]) => `<label>
          <input type="radio" name="tamga-tema" value="${value}" data-merkez-theme ${appearance === value ? 'checked' : ''}>
          <span class="merkez-tema-ornek" data-ornek="${value}" aria-hidden="true"></span><strong>${label}</strong>
        </label>`).join('')}
      </div></fieldset>
      <label class="merkez-secim"><input type="checkbox" id="merkez-ozel" ${preferences().privatePreview ? 'checked' : ''}>
      <span><strong>Kişisel ayrıntıları gizle</strong><small>OTAĞ ve telefon widget’larında sağlık, finans ve takvim ayrıntıları yerine kısa özet gösterir.</small></span></label>
      <p data-merkez-status class="merkez-status" role="status"></p><p class="merkez-surum">${VERSION}</p></section>`;
  }

  function findSharedUrl(text) {
    const urls = String(text).match(/https:\/\/[^\s<>"']+/gi) || [];
    for (const url of urls) {
      const safe = safeUrl(url.replace(/[.,!?;\])}]+$/, ''));
      if (safe) return safe;
    }
    return '';
  }

  function shareView() {
    if (!sharedText) return '<h1>TAMGA’ya ekle</h1><p class="merkez-bos">Android paylaşım menüsünden bir bağlantı veya adres seç.</p>';
    return `<h1>TAMGA’ya ekle</h1><form class="merkez-panel merkez-paylas" data-merkez-shared>
      <div class="field"><label for="merkez-paylas">Gönderilen metin</label><textarea id="merkez-paylas" name="text" maxlength="2048" rows="5" required>${esc(sharedText)}</textarea></div>
      <div class="inline"><button type="submit" class="btn" value="haber">AHVAL’de haber olarak hazırla</button>
      <button type="submit" class="btn ghost" value="adres">GARAJ’da adres olarak aç</button>
      <button type="button" class="btn ghost" data-merkez-share-cancel>Vazgeç</button></div><p class="merkez-status" role="status"></p></form>`;
  }

  function takeShare() {
    const content = root.Android?.takeSharedText?.();
    if (!content) return;
    sharedText = String(content).slice(0, 2048);
    nav('paylasim');
  }

  function connection() {
    const indicator = root.document.getElementById('merkez-cevrimdisi');
    if (indicator) indicator.hidden = root.navigator.onLine !== false;
  }

  function selectNavigation(view) {
    for (const button of root.document.querySelectorAll('#merkez-nav [data-go]')) {
      if (button.dataset.go === view) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    }
    connection();
  }

  function viewArt(view) {
    const aliases = { gorevler: 'ajanda', belgeler: 'kasa', kore: 'notlar', sporxtakibi: 'x' };
    return aliases[view] || (root.document.body.dataset.sport === 'b' ? 'basket'
      : root.document.body.dataset.sport === 'f' ? 'futbol' : view);
  }

  function afterRoute(view, section) {
    const key = viewArt(view);
    if (view !== 'otag' && illustrations.has(key)) {
      const heading = root.document.querySelector('#main > h1, #main .seyir-hero h1');
      if (heading) {
        heading.classList.add('merkez-resimli-baslik');
        heading.insertAdjacentHTML('afterbegin', art(key, 'eager'));
      }
      const glyph = root.document.querySelector('#main .life-glyph');
      if (glyph) {
        glyph.classList.add('merkez-resimli-glyph');
        glyph.innerHTML = art(key, 'eager');
      }
    }
    if (!focusNews || view !== 'gundem' || section !== 'arsiv') return;
    focusNews = false;
    root.document.querySelector('form[data-key="gundem/arsiv"]')?.focus();
  }

  function quick(action) {
    if (action === 'yol') return nav('arac/yol');
    if (action === 'kamera') return root.BJKP?.eylem('fis-camera');
    if (action === 'harcama') return root.BJKP?.eylem('form-exp');
  }

  function openDialog(dialog, trigger, fallback) {
    if (typeof dialog.showModal !== 'function') return nav(fallback);
    if (dialog.open) return;
    dialog.showModal();
    if (trigger.hasAttribute('aria-expanded')) trigger.setAttribute('aria-expanded', 'true');
    dialog.addEventListener('close', () => {
      if (trigger.hasAttribute('aria-expanded')) trigger.setAttribute('aria-expanded', 'false');
      trigger.focus({ preventScroll: true });
    }, { once: true });
  }

  function showActions(trigger) {
    const dialog = root.document.getElementById('merkez-ekle');
    dialog.querySelector('[data-merkez-dialog-actions]').innerHTML = actionButtons();
    openDialog(dialog, trigger, 'otag');
  }

  function menuRows(view, sport) {
    const aliases = { gorevler: 'ajanda', belgeler: 'kasa', kore: 'notlar', sporhaber: 'spor', sporxtakibi: 'spor' };
    const active = sport ? 'spor' : aliases[view] || view;
    const entries = [['OTAĞ', 'otag', 'otag', '#e3bc78', 'Ana ekran'], ...modules];
    return entries.map(mod => `<li><button type="button" class="merkez-menu-satir" data-go="${mod[1]}" ${active === mod[1] ? 'aria-current="page"' : ''}>
      ${icon(mod)}<span><strong>${mod[0]}</strong><small>${mod[4]}</small></span><span class="merkez-ok" aria-hidden="true">›</span>
    </button></li>`).join('');
  }

  function showMenu(trigger) {
    const dialog = root.document.getElementById('merkez-menu');
    const { view, sport } = root.document.body.dataset;
    dialog.querySelector('[data-merkez-menu-list]').innerHTML = menuRows(view, sport);
    openDialog(dialog, trigger, 'moduller');
  }

  function closeActions() {
    const dialog = root.document.querySelector('#merkez-menu[open], #merkez-ekle[open]');
    if (!dialog) return false;
    dialog.close();
    return true;
  }

  function click(event) {
    const panel = event.target;
    if (panel.id === 'merkez-menu') {
      const bounds = panel.getBoundingClientRect();
      if (event.clientX >= bounds.right || event.clientX < bounds.left) panel.close();
    }
    const button = event.target.closest('button');
    if (!button) return;
    if (button.hasAttribute('data-merkez-open')) return showActions(button);
    if (button.hasAttribute('data-merkez-menu')) return showMenu(button);
    if (button.hasAttribute('data-merkez-close')) return button.closest('dialog')?.close();
    if (button.dataset.go && button.closest('#merkez-menu')) return closeActions();
    if (button.dataset.merkezAction) {
      button.closest('dialog')?.close();
      return quick(button.dataset.merkezAction);
    }
    if (button.hasAttribute('data-merkez-share-cancel')) { sharedText = ''; return nav('otag'); }
    if (!button.dataset.merkezPin) return;
    const route = button.dataset.merkezPin;
    const status = root.document.querySelector('[data-merkez-status]');
    if (!togglePin(route)) { status.textContent = 'Favori kaydedilemedi.'; return; }
    const pinned = preferences().pins.includes(route);
    button.textContent = pinned ? '★' : '☆';
    button.setAttribute('aria-pressed', String(pinned));
    status.textContent = pinned ? 'OTAĞ’a eklendi.' : 'OTAĞ’dan kaldırıldı.';
    root.document.querySelector('[data-merkez-sabit]').innerHTML = favoriteRows();
  }

  root.TAMGA = root.TAMGA || {};
  root.TAMGA.hub = { actionButtons, afterRoute, art, closeActions, directory, favoriteRows, filtered, findSharedUrl, icon, links, menuRows, modules, preferences, safeUrl, selectNavigation, settings, shareView, togglePin };
  root.bjkSharedTextReady = takeShare;
  root.document?.addEventListener('click', click);
  root.document?.addEventListener('input', event => {
    if (event.target.id !== 'merkez-ara') return;
    root.document.querySelector('[data-merkez-list]').innerHTML = directoryRows(event.target.value.trim());
  });
  root.document?.addEventListener('change', event => {
    if (event.target.hasAttribute('data-merkez-theme')) {
      const saved = root.TAMGA.theme.set(event.target.value);
      root.document.querySelector('[data-merkez-status]').textContent = saved
        ? 'Tema kaydedildi.' : 'Tema bu oturum için değiştirildi.';
      return;
    }
    if (event.target.id !== 'merkez-ozel') return;
    const prefs = { ...preferences(), privatePreview: event.target.checked };
    const status = root.document.querySelector('[data-merkez-status]');
    if (!store(prefs)) { event.target.checked = !prefs.privatePreview; status.textContent = 'Tercih kaydedilemedi.'; return; }
    root.Android?.setWidgetPrivacy?.(prefs.privatePreview);
    status.textContent = 'Tercih kaydedildi.';
  });
  root.document?.addEventListener('submit', event => {
    const form = event.target.closest('[data-merkez-shared]');
    if (!form) return;
    event.preventDefault();
    const value = form.elements.text.value.trim();
    if (!value) return;
    if (event.submitter?.value === 'adres') {
      root.TAMGA.yol.prepare(value);
      sharedText = '';
      return nav('arac/yol');
    }
    const url = findSharedUrl(value);
    if (!url) { form.querySelector('[role=status]').textContent = 'Haber için geçerli bir HTTPS bağlantısı gir.'; return; }
    root.TAMGA.content.prefillNews(url);
    focusNews = true;
    sharedText = '';
    nav('gundem/arsiv');
  });
  root.document?.addEventListener('DOMContentLoaded', () => {
    root.Android?.setWidgetPrivacy?.(preferences().privatePreview);
    takeShare();
  });
  root.addEventListener?.('online', connection);
  root.addEventListener?.('offline', connection);
})(typeof window !== 'undefined' ? window : globalThis);
