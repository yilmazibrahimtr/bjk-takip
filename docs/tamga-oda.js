(function (root) {
  'use strict';

  const layouts = {
    ajanda: 'planning', finans: 'ledger', arac: 'feature', saglik: 'ledger', seyahat: 'planning',
    gundem: 'feature', spor: 'feature', ocak: 'collection', kasa: 'ledger', notlar: 'collection', ulak: 'collection',
    kunye: 'collection', bilge: 'studio',
  };
  const aliases = { gorevler: 'ajanda', belgeler: 'kasa', kore: 'notlar', sporhaber: 'spor', sporxtakibi: 'spor' };
  const showcases = {
    arac: '.car3d.photo',
    gundem: '.hero.news',
    spor: '.mod20-match, .sport-next, .radar-lookup',
  };
  const sectionSources = ['content-tools', 'seg', 'nav', 'sport-tools'];
  const navButtons = 'button[data-go], button[data-tab], button[data-sport]';
  const plain = value => String(value ?? '').trim().replace(/\s+/g, ' ');
  const equivalent = (first, second) => first.toLocaleLowerCase('tr') === second.toLocaleLowerCase('tr');

  const sectionArt = {
    spor: 'simge/ajanda.webp', f: 'takvim/futbol.png', b: 'takvim/basketbol.png',
    sporhaber: 'simge/sporhaber.webp', sporxtakibi: 'simge/x.webp',
    maclar: 'simge/spor.webp', puan: 'harcama/sport.webp', fikstur: 'simge/ajanda.webp',
    kadro: 'simge/kunye.webp', karsilastir: 'odeme/kart.webp',
    transfer: 'yurt/yerler.webp', performans: 'harcama/tech.webp',
    akis: 'yurt/akis.webp',
    'ajanda/takvim': 'simge/ajanda.webp', 'ajanda/gorevler': 'yurt/atama.webp', 'ajanda/uyarilar': 'takvim/sahsi.png',
    'finans/odemeler': 'simge/finans.webp', 'finans/harcamalar': 'harcama/market.webp', 'finans/duzenli': 'odeme/abonelik.webp',
    'finans/hesaplar': 'odeme/kart.webp', 'finans/iade': 'simge/kasa.webp', 'finans/fisler': 'simge/fis.webp', 'finans/vergi': 'simge/finans.webp',
    'arac/guncel': 'simge/arac.webp', 'arac/giderler': 'harcama/car.webp', 'arac/bakim': 'odeme/sigorta.webp',
    'arac/gecmis': 'yurt/akis.webp', 'arac/surusler': 'harcama/transport.webp', 'arac/yol': 'yurt/yerler.webp',
    'saglik/program': 'takvim/doktor.png', 'saglik/ilaclar': 'harcama/health.webp', 'saglik/tahliller': 'simge/saglik.webp',
    'saglik/randevular': 'takvim/doktor.png', 'ocak/tarihler': 'simge/ajanda.webp', 'ocak/kontroller': 'takvim/gebelik.png',
    'ocak/hazirlik': 'simge/ocak.webp', 'ocak/resmi': 'yurt/devlet.webp', 'ocak/anilar': 'simge/notlar.webp',
    'seyahat/ziyaretler': 'simge/seyahat.webp', 'seyahat/haritalar': 'yurt/yerler.webp', 'seyahat/planlar': 'simge/ajanda.webp',
    'seyahat/fotograflar': 'simge/notlar.webp', 'seyahat/plan': 'yurt/atama.webp',
    'gundem/bulten': 'simge/sporhaber.webp', 'gundem/piyasa': 'simge/finans.webp', 'gundem/arsiv': 'simge/gundem.webp',
    'gundem/tarih': 'yurt/akis.webp', 'kasa/belgeler': 'yurt/devlet.webp', 'kasa/sifreler': 'simge/kasa.webp',
    'notlar/notlarim': 'simge/notlar.webp', 'notlar/kutuphane': 'yurt/ogrenim.webp', 'notlar/kore': 'yurt/yerler.webp',
    'bilge/arama': 'simge/bilge.webp', 'bilge/dokumantasyon': 'simge/notlar.webp',
    'ulak/gelen': 'simge/ulak.webp', 'ulak/aramalar': 'harcama/tech.webp', 'ulak/ayarlar': 'yurt/koordinator.webp',
  };

  function sectionIcon(route) {
    const path = Object.hasOwn(sectionArt, route) && sectionArt[route];
    if (path) return '<img class="oda30-tab-art" src="img/' + path + '" alt="" width="26" height="26" decoding="async">';
    return route.startsWith('kunye/') ? root.TAMGA.bolum?.simgeHtml(route) || '' : '';
  }

  function create(doc, tag, name) {
    const el = doc.createElement(tag);
    if (name) el.className = name;
    return el;
  }

  function toolbar(doc) {
    const rail = create(doc, 'nav', 'oda30-rail');
    rail.setAttribute('aria-label', 'Bu bölümde');
    for (const id of sectionSources) {
      const source = doc.getElementById(id);
      if (!source || source.hidden || source.closest('[hidden]') || source.closest('nav.nav')?.style.display === 'none') continue;
      const buttons = [...source.querySelectorAll(navButtons)];
      if (!buttons.length) continue;
      const row = create(doc, 'div', 'oda30-nav-row');
      row.append(...buttons.map(button => {
        const clone = button.cloneNode(true);
        clone.className = 'oda30-tab';
        return clone;
      }));
      rail.append(row);
    }
    rail.dataset.rail = String(rail.childElementCount);
    return rail;
  }

  function alignActive(rail) {
    for (const row of rail.children) {
      const current = row.querySelector('[aria-current="page"], [aria-pressed="true"]');
      if (!current || row.scrollWidth <= row.clientWidth) continue;
      row.scrollLeft += current.getBoundingClientRect().left - row.getBoundingClientRect().left - (row.clientWidth - current.offsetWidth) / 2;
    }
  }

  function createHeader(doc, module, layout, section, sourceTitle, previousHeading, trail, rail) {
    const masthead = create(doc, 'header', 'oda30-masthead');
    masthead.dataset.composition = layout;
    const copy = create(doc, 'div', 'oda30-head-copy');
    const title = create(doc, 'h1', 'oda30-title');
    title.textContent = module[0];
    title.id = 'oda30-title';
    const displayed = [module[0], ...[...rail.querySelectorAll('.oda30-tab')].map(tab => plain(tab.textContent))];
    const sub = [sourceTitle, section].find(value => value && !displayed.some(label => equivalent(value, label)));
    if (trail && trail.matches('.back')) copy.append(trail);
    copy.append(title);
    if (sub) {
      const subtitle = create(doc, 'p', 'oda30-subtitle');
      subtitle.textContent = sub;
      copy.append(subtitle);
    }
    masthead.append(copy);

    const art = create(doc, 'div', 'oda30-emblem');
    art.setAttribute('aria-hidden', 'true');
    const original = previousHeading?.querySelector('.merkez-art');
    const hub = root.TAMGA.hub;
    if (original) art.append(original);
    else art.innerHTML = hub.art(module[2], 'eager');
    if (art.childElementCount) masthead.append(art);
    return masthead;
  }

  function buildChapters(doc, children, primary) {
    let chapter = create(doc, 'section', 'oda30-chapter');
    for (const node of children) {
      if (node.nodeType === 3 && !plain(node.textContent)) continue;
      if (node.nodeType === 1 && node.matches('h2, h3') && chapter.childNodes.length) {
        primary.append(chapter);
        chapter = create(doc, 'section', 'oda30-chapter');
      }
      chapter.append(node);
    }
    if (chapter.childNodes.length) primary.append(chapter);
  }

  let stickyListeners;

  function compactNavigation(doc, bar, marker, rail) {
    const appHeader = doc.querySelector('.kabuk-ust');
    stickyListeners?.abort();
    stickyListeners = new AbortController();
    const { signal } = stickyListeners;
    const refresh = () => {
      if (!bar.isConnected) return;
      const top = appHeader?.getBoundingClientRect().height || 0;
      bar.style.setProperty('--oda-top', top + 'px');
      const compact = marker.getBoundingClientRect().bottom <= top;
      if (compact !== bar.classList.contains('oda30-compact')) {
        bar.classList.toggle('oda30-compact', compact);
        if (compact) {
          const active = rail.querySelector('[aria-current="page"], [aria-pressed="true"]');
          if (active) rail.scrollLeft += active.getBoundingClientRect().left - rail.getBoundingClientRect().left;
        } else alignActive(rail);
      }
    };
    root.addEventListener('scroll', refresh, { passive: true, signal });
    root.addEventListener('resize', refresh, { passive: true, signal });
    refresh();
  }

  function after(view, section) {
    const doc = root.document;
    if (!doc) return;
    const moduleKey = aliases[view] || (doc.body.dataset.sport ? 'spor' : view);
    const layout = layouts[moduleKey];
    const main = doc.getElementById('main');
    doc.body.classList.remove('oda30-active');
    if (!main || !layout || (moduleKey === 'seyahat' && !['plan', 'planlar'].includes(section))) {
      stickyListeners?.abort();
      return;
    }
    if (main.querySelector(':scope > .oda30')) { doc.body.classList.add('oda30-active'); return; }
    const module = root.TAMGA.hub.modules.find(item => item[1] === moduleKey);
    if (!module || !main.childElementCount) return;

    const reading = create(doc, 'article', 'oda30');
    reading.dataset.module = moduleKey;
    reading.dataset.layout = layout;
    reading.setAttribute('aria-labelledby', 'oda30-title');
    const shell = main.querySelector(':scope > .life-page') || main;
    const lifeHead = shell.querySelector(':scope > .life-head');
    const heading = lifeHead?.querySelector('h1') || shell.querySelector(':scope > h1');
    const oldHeading = plain(heading?.textContent);
    const label = plain(root.TAMGA.content?.definition(view, section)?.[0]);
    const heading2 = heading?.nextElementSibling;
    const duplicate = heading2?.tagName === 'H2' && label && equivalent(plain(heading2.textContent), label) ? heading2 : null;
    const trail = shell.querySelector(':scope > .back:first-child, :scope > h1 + .back');
    const rail = toolbar(doc);
    reading.append(createHeader(doc, module, layout, label, oldHeading, heading, trail, rail));
    if (duplicate) duplicate.remove();
    (lifeHead || heading)?.remove();

    const marker = create(doc, 'div', 'oda30-scroll-marker');
    const bar = create(doc, 'div', 'oda30-bar');
    const compact = create(doc, 'div', 'oda30-mini-name');
    compact.setAttribute('aria-hidden', 'true');
    compact.innerHTML = root.TAMGA.hub.art(module[2]) + '<span></span>';
    compact.lastChild.textContent = module[0];
    bar.append(compact, rail);
    reading.append(marker, bar);
    const feature = showcases[moduleKey] && shell.querySelector(`:scope > :is(${showcases[moduleKey]})`);
    const rates = moduleKey === 'gundem' && shell.querySelector(':scope > [data-ahval-kurlar]');
    if (rates || feature) {
      const stage = create(doc, 'div', 'oda30-feature');
      stage.append(...[rates, feature].filter(Boolean));
      reading.append(stage);
    }

    const division = create(doc, 'div', 'oda30-division');
    const primary = create(doc, 'div', 'oda30-primary');
    if (shell !== main) primary.classList.add('life-page');
    const form = shell.querySelector(':scope > .content-form[data-content-action="save"], :scope > .life-add, :scope > .pform:is([data-form="exp"], [data-form="bud"])');
    const editor = form && create(doc, 'div', 'oda30-editor');
    if (form) editor.append(form);
    buildChapters(doc, [...shell.childNodes], primary);
    division.append(primary);
    if (editor) division.append(editor);
    reading.append(division);
    main.replaceChildren(reading);
    doc.body.classList.toggle('oda30-active', Boolean(rail.childElementCount));
    if (rail.childElementCount) alignActive(rail);
    compactNavigation(doc, bar, marker, rail);
  }

  root.TAMGA ||= {};
  root.TAMGA.oda30 = { after, sectionIcon };
})(globalThis);
