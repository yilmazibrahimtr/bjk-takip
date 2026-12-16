(function (root) {
  'use strict';

  const { modules, sources } = root.TAMGA.contentPlan;
  const archive = root.TAMGA.localArchive;
  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const today = () => new Intl.DateTimeFormat('sv-SE', { dateStyle: 'short' }).format();
  const fmt = value => Number(value).toLocaleString('tr-TR', { maximumFractionDigits: 2 });
  const status = '<p class="content-status" role="status"></p>';
  const empty = value => `<div class="empty">${esc(value)}</div>`;
  const route = (module, id) => `${module}/${id}`;
  const button = (target, label) => `<button type="button" class="btn ghost" data-go="${esc(target)}">${esc(label)}</button>`;
  const dates = () => root.TAMGA.seyirDates;
  const formatDate = value => dates().format(value);
  let edits;
  let newsDraft;

  function definition(module, id) {
    return Object.hasOwn(modules, module) && Object.hasOwn(modules[module].sections, id) ? modules[module].sections[id] : null;
  }

  function defaultSection(module) {
    return Object.hasOwn(modules, module) ? frequentSections[module]?.[0] || Object.keys(modules[module].sections)[0] : null;
  }

  function sectionLinks(module) {
    if (!Object.hasOwn(modules, module)) return [];
    const secondaryLinks = ['bugun', 'drive', 'bakim-drive', 'bulten-arsivi', 'onay', 'acikkaynak', 'baglantilar', 'kariyer', 'kronoloji', 'radar', 'grafikler', 'varliklar', 'analiz', 'sureler', 'tarayici', 'yedek', 'gebelik-randevu', 'gebelik-tarama', 'gebelik-odeme'];
    return Object.entries(modules[module].sections).filter(([id]) => !secondaryLinks.includes(id) && !(module === 'ocak' && id === 'gebelik'))
      .map(([id, [title]]) => [route(module, id), title]);
  }

  const frequentSections = {
    ajanda: ['takvim', 'gorevler', 'uyarilar'],
    finans: ['odemeler', 'harcamalar', 'duzenli'],
    arac: ['guncel', 'giderler', 'bakim'],
    saglik: ['program', 'ilaclar', 'tahliller'],
    seyahat: ['ziyaretler', 'haritalar', 'planlar'],
    gundem: ['bulten', 'piyasa', 'arsiv'],
    ocak: ['tarihler', 'kontroller', 'hazirlik'],
    kasa: ['belgeler', 'sifreler'],
    notlar: ['notlarim'],
    kunye: ['cizelge', 'meslek', 'aktar'],
    bilge: ['arama', 'dokumantasyon'],
    ulak: ['gelen', 'aramalar'],
  };
  const archiveSections = {
    finans: ['onay'],
    arac: ['bakim-drive'],
    seyahat: ['yedek'],
    gundem: ['bulten-arsivi', 'acikkaynak'],
    kasa: ['drive'],
    notlar: ['baglantilar'],
  };

  function moduleSections(module) {
    if (!Object.hasOwn(modules, module)) return [];
    const extra = (archiveSections[module] || []).map(id => [route(module, id), definition(module, id)[0]]);
    return [...sectionLinks(module), ...extra];
  }

  // Kısayol simgeleri: 20×20 çizgi simge, currentColor
  const KISAYOL_SIMGE = {
    hesap: '<path d="M3 7h18v12H3zM3 7l2-3h14l2 3M16 13h2"/>',
    iade: '<path d="M4 9h11a5 5 0 0 1 0 10H9M4 9l4-4M4 9l4 4"/>',
    fis: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6M9 16h3"/>',
    vergi: '<path d="M5 19 19 5M7 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM17 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z"/>',
    onay: '<path d="M4 12l5 5L20 6"/>',
    arsiv: '<path d="M3 6h18v4H3zM5 10v9h14v-9M10 14h4"/>',
    belge: '<path d="M7 3h7l5 5v13H7zM14 3v5h5"/>',
    takvim: '<path d="M4 6h16v14H4zM4 10h16M8 3v5M16 3v5"/>',
    bag: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
    klasor: '<path d="M3 6h7l2 2h9v11H3z"/>',
  };
  function kisayolSimge(target) {
    const art = root.TAMGA.oda30?.sectionIcon(target);
    if (art) return art;
    const id = target.split('/')[1] || '';
    const tur = /hesap|kart|varlik/.test(id) ? 'hesap' : /iade|geri/.test(id) ? 'iade' : /fis|ekstre/.test(id) ? 'fis' : /vergi/.test(id) ? 'vergi'
      : /onay/.test(id) ? 'onay' : /arsiv|drive|yedek/.test(id) ? 'arsiv' : /belge|sure/.test(id) ? 'belge' : /takvim|tarih|randevu|kontrol/.test(id) ? 'takvim'
      : /baglanti|acikkaynak/.test(id) ? 'bag' : 'klasor';
    return `<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${KISAYOL_SIMGE[tur]}</svg>`;
  }

  function secondaryNavigation(module, current) {
    if (!Object.hasOwn(frequentSections, module)) return '';
    const acun = module === 'kunye' && root.TAMGA.bolum?.BOLUMLER.find(b => b.k === 'acun');
    if (acun) {
      const currentRoute = route(module, current);
      const siblings = root.TAMGA.bolum.KARDES;
      const active = siblings[currentRoute] || currentRoute;
      const main = new Set(acun.sekme.map(([target]) => target));
      const tools = moduleSections(module).filter(([target]) =>
        !main.has(target) && !Object.hasOwn(siblings, target) && target !== 'kunye/devlet');
      const buttons = links => links.map(([target, title]) =>
        `<button type="button" class="oda30-kisayol" data-go="${target}"${target === active ? ' aria-current="page"' : ''}><span class="ok-ikon" aria-hidden="true">${kisayolSimge(target)}</span><span class="ok-ad">${esc(title)}</span></button>`).join('');
      return `<nav class="oda30-extra oda30-acun card" aria-label="ACUN alt sekmeleri">
        <h2>ACUN bölümleri</h2><div class="oda30-kisayollar">${buttons(acun.sekme)}</div>
        ${tools.length ? `<details${tools.some(([target]) => target === active) ? ' open' : ''}><summary>Diğer işlemler</summary><div class="oda30-kisayollar">${buttons(tools)}</div></details>` : ''}</nav>`;
    }
    const primary = frequentSections[module];
    const links = moduleSections(module).filter(([target]) => !primary.includes(target.split('/')[1]));
    if (!links.length) return '';
    // 2.44: simgeli kutucuklar (2 sütun); simge alt başlığın türünden, yoksa genel klasör simgesi
    return `<nav class="oda30-extra card" aria-label="Diğer alt başlıklar"><h2>Arşiv ve diğer işlemler</h2><div class="oda30-kisayollar">
      ${links.map(([target, title]) => `<button type="button" class="oda30-kisayol" data-go="${target}"${target === route(module, current) ? ' aria-current="page"' : ''}><span class="ok-ikon" aria-hidden="true">${kisayolSimge(target)}</span><span class="ok-ad">${esc(title)}</span><span class="ok-ok" aria-hidden="true">›</span></button>`).join('')}
      </div></nav>`;
  }

  function navigation(module, current) {
    const all = sectionLinks(module);
    const order = frequentSections[module];
    const bySection = new Map(all.map(item => [item[0].split('/')[1], item]));
    const items = order ? order.map(id => bySection.get(id)).filter(Boolean) : all;
    return items.map(([target, title]) =>
      `<button type="button" class="chip" data-go="${target}" ${target === (module === 'ajanda' && current === 'bugun' ? 'ajanda/uyarilar' : route(module, current)) ? 'aria-current="page"' : ''}>${root.TAMGA.oda30?.sectionIcon(target) || ""}<span>${esc(title)}</span></button>`).join('');
  }

  function context(value) {
    if (typeof value !== 'string') return null;
    const [module, id] = value.split('/');
    const entry = definition(module, id);
    return entry ? { module, id, entry, key: value } : null;
  }

  function heading(module, title) {
    return `<h1>${esc(modules[module].title)}</h1><h2>${esc(title)}</h2>`;
  }

  function safeLink(value) {
    try {
      const url = new URL(value);
      if (['https:', 'http:'].includes(url.protocol) && !url.username && !url.password) return url.href;
    } catch { }
    return '';
  }

  function link(url, label) {
    const safe = safeLink(url);
    return safe ? `<a href="${esc(safe)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a>` : '';
  }

  async function unlockCard() {
    if (!archive.available()) return empty('Şifreli arşiv güvenli bir uygulama veya tarayıcı bağlantısı gerektirir.');
    const create = !await archive.hasProfile();
    return `<form class="card content-form" data-content-action="unlock" data-create="${create}">
      <h3>${create ? 'Yerel arşiv parolası oluştur' : 'Yerel arşivin kilidini aç'}</h3>
      <p class="small mute">${create ? 'Bu parola bu cihazdaki şifreli kayıtları korur. En az 12 karakter kullan ve parolanı sakla.' : 'Şifreli kayıtlar bu cihazda saklanır.'}</p>
      <div class="field"><label for="content-password">Arşiv parolası</label><input id="content-password" name="password" type="password" autocomplete="${create ? 'new-password' : 'current-password'}" required></div>
      ${create ? '<div class="field"><label for="content-confirm">Parolayı tekrar gir</label><input id="content-confirm" name="confirmation" type="password" autocomplete="new-password" required></div>' : ''}
      <button type="submit" class="btn">${create ? 'Arşivi oluştur' : 'Kilidi aç'}</button>${status}</form>${create && root.TAMGA.yedek ? root.TAMGA.yedek.geriYukleKarti() : ''}`;
  }

  const lockButton = () => '<button type="button" class="btn ghost" data-content-action="lock">Arşivi kilitle</button>';

  function input(info, value = '', group = 'content') {
    const { key, label, type, required, options, min, max, step } = info;
    const id = `${group}-${key}`;
    const main = `id="${id}" name="${key}"${required ? ' required' : ''}`;
    let html;
    if (type === 'select') html = `<select ${main}>${options.map(option => `<option${option === value ? ' selected' : ''}>${esc(option)}</option>`).join('')}</select>`;
    else if (type === 'textarea') html = `<textarea ${main} rows="4" maxlength="24000">${esc(value)}</textarea>`;
    else if (type === 'donem') html = `<input ${main} type="text" inputmode="numeric" placeholder="2024, 2024-07 ya da 2024-07-15" value="${esc(value)}" maxlength="10">`;
    else html = `<input ${main} type="${type}" value="${esc(value)}"${type === 'number' ? ` step="${step ?? 'any'}"${min === undefined ? '' : ` min="${min}"`}${max === undefined ? '' : ` max="${max}"`}` : ' maxlength="2048"'}>`;
    return `<div class="field${type === 'textarea' ? ' content-wide' : ''}"><label for="${id}">${esc(label)}</label>${html}</div>`;
  }

  function recordList(spec, key, records, kunyeD) {
    if (!records.length) return empty('Henüz kayıt yok.');
    const kg = kunyeD && root.TAMGA.kunyeGorunum, kid = String(key || '').replace('kunye/', '');
    return `<div class="list content-list${kg ? ' kg-liste kg-' + kid : ''}">${records.map(record => {
      const target = key || record.scope;
      const detail = spec.fields.filter(field => field.key !== 'title' && field.type !== 'url' && record.values[field.key]);
      const oz = kg ? kg.ozet(kid, record.values, kunyeD) : null;
      const baslik = oz ? `<span class="kg-kart">${oz.gorsel || ''}<span class="kg-metin"><b>${esc(oz.b || record.values.title)}</b>${oz.alt ? `<span class="kg-alt">${oz.alt}</span>` : ''}</span></span>`
        : `${esc(record.values.title)}${record.values.date ? ` <small>${esc(formatDate(record.values.date))}</small>` : ''}`;
      return `<details class="card content-record${oz ? ' kg-kayit' : ''}" data-content-record-id="${esc(record.id)}" tabindex="-1"><summary>${baslik}</summary>
        ${detail.length ? `<dl>${detail.map(f => `<div><dt>${esc(f.label)}</dt><dd>${esc(f.type === 'date' ? formatDate(record.values[f.key]) : record.values[f.key])}</dd></div>`).join('')}</dl>` : ''}
        ${record.values.url ? link(record.values.url, 'Kaynağı aç') : ''}
        <div class="inline">
        ${record.attachment ? `<button type="button" class="btn ghost" data-content-action="attachment" data-key="${target}" data-id="${esc(record.id)}">Dosyayı çıkar · ${esc(record.attachment.name)}</button>` : ''}
        <button type="button" class="btn ghost" data-content-action="edit" data-key="${target}" data-id="${esc(record.id)}">Düzenle</button>
        <button type="button" class="btn ghost" data-content-action="remove" data-key="${target}" data-id="${esc(record.id)}">Sil</button></div>${status}</details>`;
    }).join('')}</div>`;
  }

  // OCAK · Bebek hazırlıkları: ilerleme, bütçe, kategori özeti ve hazır öneriler
  const BEBEK_ONERI = [
    ['Hastane çantası', ['Anne için rahat gecelik ve terlik', 'Emzirme sütyeni ve pedleri', 'Bebek için 2–3 zıbın ve tulum', 'Bebek şapkası, çorap, battaniye', 'Yenidoğan bezi ve ıslak mendil', 'Kimlikler, sigorta ve hastane evrakı']],
    ['Bebek odası', ['Beşik ve yatak', 'Alt değiştirme ünitesi', 'Bebek monitörü', 'Gece lambası', 'Oda nem ve sıcaklık ölçer']],
    ['Araç ve puset', ['Yenidoğan oto koltuğu (Torres’e takılacak)', 'Puset / bebek arabası', 'Kanguru / ana kucağı']],
    ['Beslenme', ['Biberon ve emzik seti', 'Biberon sterilizatörü', 'Göğüs pompası', 'Mama sandalyesi (ileride)']],
    ['Bakım ve hijyen', ['Bebek küveti', 'Bebek şampuanı ve losyonu', 'Tırnak makası, burun aspiratörü', 'Bebek ateş ölçer']],
  ];
  const money0 = (v, c) => new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 0 }).format(v) + ' ' + (c === 'TRY' ? '₺' : c === 'USD' ? '$' : '₩');
  function babyPrep(records, key) {
    const rows = records.filter(r => r.scope === key);
    const done = rows.filter(r => ['Alındı', 'Tamamlandı'].includes(r.values.status)).length;
    const pct = rows.length ? Math.round(done / rows.length * 100) : 0;
    const bud = {}, spent = {};
    rows.forEach(r => { const a = +r.values.amount; if (!a) return; const c = r.values.currency || 'KRW'; bud[c] = (bud[c] || 0) + a; if (['Alındı', 'Tamamlandı'].includes(r.values.status)) spent[c] = (spent[c] || 0) + a; });
    const cats = {}; rows.forEach(r => { const c = r.values.cat || 'Diğer'; cats[c] = cats[c] || [0, 0]; cats[c][0]++; if (['Alındı', 'Tamamlandı'].includes(r.values.status)) cats[c][1]++; });
    const have = new Set(rows.map(r => String(r.values.title || '').toLocaleLowerCase('tr')));
    return `<div class="card bebek-ozet"><div class="bebek-bar"><span style="width:${pct}%"></span></div>
      <div class="crow tot"><span>Hazır olan</span><b>${done} / ${rows.length} · %${pct}</b></div>
      ${Object.keys(bud).map(c => `<div class="crow"><span>Bütçe (${c})</span><b>${money0(spent[c] || 0, c)} / ${money0(bud[c], c)}</b></div>`).join('')}
      ${Object.keys(cats).length ? `<div class="bebek-kat">${Object.entries(cats).map(([c, [n, d]]) => `<span>${esc(c)} <b>${d}/${n}</b></span>`).join('')}</div>` : ''}</div>
      <details class="ulke"><summary><span class="ulke-ad">Hazır öneriler</span><span class="ulke-net"></span><small>Dokununca forma eklenir; kaydetmeden önce düzenleyebilirsin</small><i aria-hidden="true"></i></summary><div class="ulke-ic">
      ${BEBEK_ONERI.map(([cat, list]) => `<h4 class="bebek-h">${esc(cat)}</h4><div class="chips">${list.filter(t => !have.has(t.toLocaleLowerCase('tr'))).map(t => `<button type="button" class="chip" data-content-action="oneri-doldur" data-key="${key}" data-id="${esc(cat)}" data-title="${esc(t)}">+ ${esc(t)}</button>`).join('') || '<span class="small mute">Hepsi listede.</span>'}</div>`).join('')}
      </div></details>`;
  }

  // SEYİR · Seyahat planları: geri sayım, süre, vize uyarısı, bütçe
  function tripPlans(records, key) {
    const day = v => /^\d{4}-\d{2}-\d{2}$/.test(v || '') ? new Date(v + 'T00:00:00') : null;
    const today = new Date(); today.setHours(0, 0, 0, 0);
    const rows = records.filter(r => r.scope === key).map(r => ({ r, v: r.values, a: day(r.values.date), b: day(r.values.end) || day(r.values.date) }))
      .filter(x => x.a).sort((x, y) => x.a - y.a);
    const up = rows.filter(x => x.b >= today), past = rows.filter(x => x.b < today).reverse();
    const fmtD = d => d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric' });
    const sym = c => ({ TRY: '₺', USD: '$', EUR: '€', JPY: '¥' }[c] || '₩');
    const card = x => {
      const left = Math.round((x.a - today) / 864e5), len = Math.round((x.b - x.a) / 864e5) + 1;
      const visaWarn = ['Kontrol edilecek', 'Başvurulacak', 'Başvuruldu'].includes(x.v.visa);
      const vdue = day(x.v.due), vleft = vdue ? Math.round((vdue - today) / 864e5) : null;
      const bud = +x.v.budget, sp = +x.v.spent, cur = x.v.currency || 'KRW';
      return `<div class="card sefer"><div class="sefer-ust"><div><b>${esc(x.v.title)}</b><small>${esc(fmtD(x.a))}${len > 1 ? ' – ' + esc(fmtD(x.b)) : ''} · ${len} gün${x.v.purpose ? ' · ' + esc(x.v.purpose) : ''}</small></div>
        <span class="sefer-sayac">${left > 0 ? `<b>${left}</b><small>gün kaldı</small>` : '<b>Yolda</b><small>iyi yolculuklar</small>'}</span></div>
        ${[x.v.transport && ['Ulaşım', x.v.transport], x.v.stay && ['Konaklama', x.v.stay], x.v.people && ['Kimlerle', x.v.people]].filter(Boolean).map(([k, v]) => `<div class="crow"><span>${k}</span><b>${esc(v)}</b></div>`).join('')}
        ${bud ? `<div class="crow"><span>Bütçe</span><b>${sp ? new Intl.NumberFormat('tr-TR').format(sp) + ' / ' : ''}${new Intl.NumberFormat('tr-TR').format(bud)} ${sym(cur)}</b></div><div class="bebek-bar"><span style="width:${Math.min(100, sp / bud * 100)}%"></span></div>` : ''}
        ${x.v.visa ? `<div class="crow"><span>Vize</span><b class="${visaWarn ? 'neg' : 'pos'}">${esc(x.v.visa)}${vleft != null && visaWarn ? ` · son tarih ${vleft >= 0 ? vleft + ' gün' : 'geçti'}` : ''}</b></div>` : ''}</div>`;
    };
    return `${up.length ? `<div class="sefer-list">${up.map(card).join('')}</div>` : '<div class="card"><b>Planlanmış yolculuk yok</b><p class="small mute">Aşağıdan yeni bir plan ekle.</p></div>'}
      ${past.length ? `<details class="ulke"><summary><span class="ulke-ad">Geçmiş planlar</span><span class="ulke-net">${past.length}</span><small>SEYİR arşivine ziyaret olarak da ekleyebilirsin</small><i aria-hidden="true"></i></summary><div class="ulke-ic">${past.map(card).join('')}</div></details>` : ''}`;
  }

  // AHVAL · konu akışları: seçilmiş kaynaklar, hazır haber aramaları ve kaydedilen haberler
  const gn = (q, tr) => `https://news.google.com/search?q=${encodeURIComponent(q)}&hl=${tr ? 'tr&gl=TR&ceid=TR:tr' : 'en-US&gl=US&ceid=US:en'}`;
  const FEEDS = {
    guvenlik: { kaynak: [['Yonhap · Kuzey Kore', 'https://en.yna.co.kr/nk/index'], ['38 North', 'https://www.38north.org/'], ['NK News', 'https://www.nknews.org/'], ['Kore Ulusal Polis Ajansı', 'https://www.police.go.kr/eng/'], ['Kore Savunma Bakanlığı', 'https://www.mnd.go.kr/'], ['The Korea Herald', 'https://www.koreaherald.com/']],
      ara: [['North Korea · son haberler', gn('North Korea when:2d')], ['Kuzey Kore · Türkçe', gn('Kuzey Kore when:3d', true)], ['Seoul police · güvenlik', gn('Seoul police security when:3d')], ['Korea cyber attack', gn('South Korea cyber attack when:7d')], ['Embassy Seoul security', gn('embassy Seoul protest OR security when:7d')]] },
    iliskiler: { kaynak: [['T.C. Seul Büyükelçiliği', 'https://seul.be.mfa.gov.tr/'], ['Kore Cumhuriyeti Ankara Büyükelçiliği', 'https://overseas.mofa.go.kr/tr-tr/index.do'], ['Yonhap · Türkiye aramaları', 'https://en.yna.co.kr/search/index?query=Turkiye'], ['Anadolu Ajansı', 'https://www.aa.com.tr/tr'], ['Korea.net', 'https://www.korea.kr/']],
      ara: [['Türkiye Güney Kore', gn('Türkiye Güney Kore when:7d', true)], ['Turkiye South Korea', gn('Turkiye South Korea when:7d')], ['Savunma sanayii iş birliği', gn('Türkiye Kore savunma sanayii', true)], ['Hyundai Rotem / KAI Türkiye', gn('Turkey Korea defense industry when:30d')], ['Kore Türkiye ticaret', gn('Korea Türkiye trade when:30d')]] },
  };
  function feedView(which) {
    const F = FEEDS[which]; if (!F) return '';
    const row = ([t, u]) => `<a class="feed-link" href="${esc(u)}" target="_blank" rel="noopener noreferrer"><span>${esc(t)}</span><i aria-hidden="true">↗</i></a>`;
    return `<div class="feed-grid"><section class="card"><h4>Hazır aramalar</h4>${F.ara.map(row).join('')}</section><section class="card"><h4>Kaynaklar</h4>${F.kaynak.map(row).join('')}</section></div>
      <p class="small mute">Önemli bulduğun haberi aşağıya kaydet; BÖRÜ ve VAKANÜVİS kronolojisi bu kayıtları da kullanır.</p>`;
  }

  // KÜNYE · kayıtları tek yapıda topla (eski BÖRÜ › Meslek hayatım kayıtları da dahil)
  const KUNYE_BOL = [
    ['ogrenim', 'Öğrenim', 'Education'], ['rutbe', 'Rütbeler', 'Ranks'], ['meslek', 'Görev ve atamalar', 'Professional experience'], ['yerler', 'Görev yerleri', 'Postings'],
    ['gorevler', 'Yurt dışı ve özel görevler', 'Missions and assignments'], ['egitimler', 'Aldığı eğitimler', 'Training and certificates'],
    ['verdigim', 'Verdiği eğitimler', 'Training delivered (trainer)'], ['koordinator', 'Koordinatörlüğünü yaptığı programlar', 'Programmes coordinated'],
    ['toplantilar', 'Katıldığı toplantılar', 'Meetings and conferences attended'],
  ];
  // Program satırındaki rol: eğitmen → Verdiğim eğitimler, koordinatör → Koordinatörlük
  const programRol = v => { const t = [v.kind, v.note, v.role].filter(Boolean).join(' ');
    return /eğitmen|eğitim verdim|trainer/i.test(t) ? 'verdigim' : /koordinat/i.test(t) ? 'koordinator' : ''; };
  // Eski "Gittiğim görevler" kayıtlarını rolüne göre yeni sekmelere bir kez taşı (kayıt kimliği ve eki korunur)
  let gocYapildi = false;
  async function kunyeGoc(records) {
    if (gocYapildi || !archive.unlocked()) return records;
    gocYapildi = true;
    const out = [];
    for (const r of records) {
      const k = r.scope === 'kunye/gorevler' ? programRol(r.values) : '';
      if (!k) { out.push(r); continue; }
      try { out.push(await archive.save({ ...r, scope: 'kunye/' + k }, r, { encrypted: r.encrypted !== false })); } catch (e) { out.push(r); }
    }
    return out;
  }
  function kunyeData(records) {
    const by = {}; KUNYE_BOL.forEach(([id]) => { by[id] = records.filter(r => r.scope === 'kunye/' + id).map(r => r.values); });
    records.filter(r => r.scope === 'bilge/kariyer').forEach(r => { const v = r.values, k = v.kind === 'Görev' ? 'meslek' : 'egitimler'; by[k].push({ ...v, org: v.org || v.institution }); });
    by.gorevler = by.gorevler.filter(v => { const k = programRol(v); if (k) { by[k].push(v); return false; } return true; });
    const key = v => dates().sortKey(v.date || '') || 0;
    Object.values(by).forEach(list => list.sort((a, b) => key(b) - key(a)));
    return by;
  }
  const yil = v => { const p = dates().parse(v || ''); return p ? (p.month ? `${p.month}.${p.year}` : p.year) : ''; };
  const donem = (v, en) => { const a = yil(v.date), b = v.end ? yil(v.end) : ''; return a ? `${a} – ${b || (en ? 'present' : 'devam')}` : b; };
  function cvText(D, opt) {
    const en = opt.lang === 'en', L = [];
    L.push(en ? 'İBRAHİM YILMAZ' : 'İBRAHİM YILMAZ', en ? 'Curriculum Vitae' : 'Özgeçmiş', '');
    const line = (id, v) => {
      if (id === 'ogrenim') return `${donem(v, en)}  ${v.title}${v.dept ? ', ' + v.dept : ''}${v.level ? ' (' + v.level + ')' : ''}${v.lang ? ', ' + (en ? 'language: ' : 'dil: ') + v.lang : ''}${v.place ? ' · ' + v.place : ''}${v.grade ? ' · ' + v.grade : ''}`;
      if (id === 'rutbe') return `${yil(v.date)}  ${v.title}`;
      if (id === 'meslek') return `${donem(v, en)}  ${v.title}${v.institution ? ', ' + v.institution : ''}${v.unit ? ' · ' + v.unit : ''}${v.place ? ' · ' + v.place : ''}`;
      if (id === 'yerler') return `${donem(v, en)}  ${v.title}${v.institution ? ' · ' + v.institution : ''}${v.role ? ' · ' + v.role : ''}`;
      if (id === 'gorevler') return `${donem(v, en)}  ${v.title}${v.place ? ' · ' + v.place : ''}${v.org ? ' · ' + v.org : ''}${v.kind ? ' (' + v.kind + ')' : ''}`;
      return `${donem(v, en)}  ${v.title}${v.org ? ' · ' + v.org : ''}${v.place ? ' · ' + v.place : ''}${v.hours ? ' · ' + v.hours + (en ? ' hrs' : ' saat') : ''}${v.cert === 'Var' ? (en ? ' · certificate' : ' · sertifikalı') : ''}`;
    };
    KUNYE_BOL.filter(([id]) => opt.parts.includes(id)).forEach(([id, tr, eng]) => {
      const list = D[id]; if (!list.length) return;
      L.push((en ? eng : tr).toLocaleUpperCase(en ? 'en' : 'tr'), ...list.map(v => '• ' + line(id, v) + (opt.notes && v.note ? '\n   ' + v.note.replace(/\n/g, '\n   ') : '')), '');
    });
    return L.join('\n').trim();
  }
  function cvBuilder(records) {
    const D = kunyeData(records), say = id => D[id].length;
    const opt = (() => { try { return JSON.parse(root.localStorage.getItem('tamga:cv:v1') || 'null') || {}; } catch (e) { return {}; } })();
    const parts = opt.parts || KUNYE_BOL.map(([id]) => id), lang = opt.lang || 'tr', notes = opt.notes !== false;
    const txt = cvText(D, { parts, lang, notes });
    return `<form class="card cv-ayar" data-content-action="cv-ayar">
        <h3>Özgeçmiş alanları</h3><div class="cv-sec">${KUNYE_BOL.map(([id, tr]) => `<label class="cv-cb"><input type="checkbox" name="parts" value="${id}" ${parts.includes(id) ? 'checked' : ''}><span>${tr} <b>${say(id)}</b></span></label>`).join('')}</div>
        <div class="cv-sec"><label class="cv-cb"><input type="radio" name="lang" value="tr" ${lang === 'tr' ? 'checked' : ''}><span>Türkçe başlıklar</span></label><label class="cv-cb"><input type="radio" name="lang" value="en" ${lang === 'en' ? 'checked' : ''}><span>İngilizce başlıklar</span></label>
        <label class="cv-cb"><input type="checkbox" name="notes" ${notes ? 'checked' : ''}><span>Açıklamaları ekle</span></label></div>
        <button type="submit" class="btn">CV’yi yenile</button></form>
      <div class="card"><textarea class="ozet-metin cv-metin" rows="18" aria-label="Oluşturulan CV">${esc(txt)}</textarea>
      <div class="inline"><button type="button" class="btn" data-content-action="kopyala">Kopyala</button>
      <button type="button" class="btn ghost" data-content-action="cv-word">Word dosyası</button>
      <button type="button" class="btn ghost" data-content-action="export-text" data-name="Ibrahim-Yilmaz-CV.txt">Metin dosyası</button></div></div>
      <p class="small mute">Yalnız bir bölümü istiyorsan diğer kutuları kaldır. Metin kutusunda düzenleyebilirsin; Word dosyası düzenlediğin hâliyle iner. Veriler telefondan yalnız sen paylaşırsan çıkar.</p>`;
  }
  // KÜNYE · Kariyer çizelgesi: öğrenim, rütbe, asli görev ve görevlendirme şeritleri + yıl yıl dönüm noktaları
  const RENK = { ogrenim: ['#5b8def', 'Öğrenim'], rutbe: ['#e0627a', 'Rütbe'], asli: ['#4cc47f', 'Asli görev'], gecici: ['#38b6ff', 'Görevlendirme'], gorevler: ['#f0a33a', 'Görev / program'], egitimler: ['#9b7bff', 'Aldığı eğitim'], verdigim: ['#ff8a4c', 'Verdiği eğitim'], koordinator: ['#d6b56d', 'Koordinatörlük'], toplantilar: ['#f0a33a', 'Toplantı'], kisisel: ['#ff7aa8', 'Kişisel'] };
  const GECICI = /yurt dışı|geçici|görevlendirme/i;
  const SK = v => dates().sortKey(v || '') || 0;
  const ayYil = v => { const p = dates().parse(v || ''); return p ? (p.month ? `${dates().MONTHS[+p.month - 1].slice(0, 3)} ${p.year}` : p.year) : ''; };
  function kariyer(records) {
    const D = kunyeData(records);
    const rutbe = [...D.rutbe.map(v => ({ ...v })), ...D.meslek.filter(v => /terfi/i.test(v.kind || '')).map(v => ({ ...v }))].filter(v => v.date).sort((a, b) => SK(a.date) - SK(b.date));
    rutbe.forEach((v, i) => { v._end = rutbe[i + 1] ? rutbe[i + 1].date : ''; });
    const gorev = D.meslek.filter(v => v.date && !/terfi/i.test(v.kind || '')).map(v => ({ ...v, _gecici: GECICI.test(v.kind || '') }));
    const yer = D.yerler.filter(v => v.date && !gorev.some(g => yil(g.date) === yil(v.date) && (g.place || g.institution || '').toLowerCase().includes(String(v.title).toLowerCase().split(/[ ,/]/)[0]))).map(v => ({ ...v, institution: v.institution, place: v.title, title: v.role || v.title, _gecici: /yurt dışı|irtibat|büyükelçi/i.test((v.institution || '') + (v.role || '')) && !!v.end }));
    const tum = [...gorev, ...yer];
    const asli = tum.filter(v => !v._gecici).sort((a, b) => SK(a.date) - SK(b.date));
    asli.forEach((v, i) => { v._end = v.end || (asli[i + 1] ? asli[i + 1].date : ''); });
    const gecici = tum.filter(v => v._gecici).map(v => ({ ...v, _end: v.end || '' }));
    const ogr = D.ogrenim.filter(v => v.date).map(v => ({ ...v, _end: v.end || '' })).sort((a, b) => SK(a.date) - SK(b.date));
    return { D, rutbe, asli, gecici, ogr };
  }
  function lifeTimeline(records) {
    const K = kariyer(records), D = K.D;
    const olay = [];
    K.ogr.forEach(v => olay.push({ k: 'ogrenim', d: v.date, b: v.title, s: [v.level, v.dept, v.place].filter(Boolean).join(' · '), donem: [ayYil(v.date), ayYil(v._end)].filter(Boolean).join(' – ') }));
    K.rutbe.forEach(v => olay.push({ k: 'rutbe', d: v.date, b: v.title, s: 'Rütbe terfisi', donem: ayYil(v.date) }));
    [...K.asli.map(v => ({ v, k: 'asli' })), ...K.gecici.map(v => ({ v, k: 'gecici' }))].forEach(({ v, k }) => olay.push({ k, d: v.date, b: v.title, s: [v.institution, v.unit, v.place, v.kind].filter(Boolean).join(' · '), donem: `${ayYil(v.date)} – ${v._end ? ayYil(v._end) : 'devam ediyor'}` }));
    ['gorevler', 'egitimler', 'verdigim', 'koordinator', 'toplantilar'].forEach(k => D[k].filter(v => v.date).forEach(v => olay.push({ k, d: v.date, b: v.title, s: [v.org, v.place, v.kind].filter(Boolean).join(' · '), donem: donem(v, false) })));
    records.filter(r => r.scope === 'ajanda/kronoloji' && r.values.date).forEach(r => olay.push({ k: 'kisisel', d: r.values.date, b: r.values.title, s: r.values.kind || '', donem: ayYil(r.values.date) }));
    const bos = !K.ogr.length && !K.rutbe.length && !K.asli.length;
    const giris = `<div class="kc-gir"><a class="btn" href="#kunye/rutbe">+ Yeni rütbe</a><a class="btn" href="#kunye/meslek">+ Yeni görev / atama</a><a class="btn ghost" href="#kunye/ogrenim">+ Öğrenim</a><a class="btn ghost" href="#kunye/aktar">Hızlı giriş</a></div>`;
    if (bos) return `<div class="card"><b>Çizelge henüz boş</b><p class="small mute">Öğrenim, rütbe ve görev kayıtlarını girdikçe kariyer çizelgen burada oluşur. Hepsini bir kerede eklemek için “Hızlı giriş”i kullanabilirsin.</p>${giris}</div>`;
    // üst künye kartı
    const simdi = new Date(), bugun = `${simdi.getFullYear()}-${String(simdi.getMonth() + 1).padStart(2, '0')}`;
    const sonR = K.rutbe[K.rutbe.length - 1], sonG = K.asli[K.asli.length - 1];
    const ilk = [K.rutbe[0]?.date, K.asli[0]?.date].filter(Boolean).sort((a, b) => SK(a) - SK(b))[0];
    const yilFark = ilk ? Math.max(0, simdi.getFullYear() - +String(ilk).slice(0, 4)) : 0;
    const yerSay = new Set([...K.asli, ...K.gecici].map(v => (v.place || v.institution || '').trim()).filter(Boolean)).size;
    const kunye = `<div class="card kc-kunye"><div class="kc-rozet">${esc((sonR?.title || '').split(' ').map(w => w[0]).join('').slice(0, 3) || '★')}</div><div class="kc-k">
      <small>Bugün</small><b>${esc(sonR?.title || 'Rütbe girilmedi')}</b><span>${esc([sonG?.title, sonG?.institution].filter(Boolean).join(' · ') || 'Görev girilmedi')}</span>
      ${sonG ? `<em>${esc([sonG.place, 'göreve başlama ' + ayYil(sonG.date)].filter(Boolean).join(' · '))}</em>` : ''}</div></div>
      <div class="kpis kc-kpi"><div class="kpi"><b>${yilFark}</b><span>yıl meslekte</span></div><div class="kpi"><b>${K.rutbe.length}</b><span>rütbe</span></div><div class="kpi"><b>${yerSay}</b><span>görev yeri</span></div><div class="kpi"><b>${K.gecici.length}</b><span>görevlendirme</span></div><div class="kpi"><b>${D.egitimler.length}</b><span>aldığı eğitim</span></div><div class="kpi"><b>${D.verdigim.length}</b><span>verdiği eğitim</span></div><div class="kpi"><b>${D.koordinator.length}</b><span>koordinatörlük</span></div></div>`;
    // şeritler
    const tumT = [...K.ogr, ...K.rutbe, ...K.asli, ...K.gecici].map(v => v.date);
    const y0 = Math.min(...tumT.map(d => +String(d).slice(0, 4))), y1 = simdi.getFullYear() + 1, span = Math.max(1, y1 - y0);
    const pos = v => { const p = dates().parse(v || ''); if (!p) return 100; return Math.min(100, ((+p.year - y0) + ((+p.month || 1) - 1) / 12) / span * 100); };
    const nowPos = pos(bugun);
    const serit = (k, list, kisa) => `<div class="kc-lane"><small>${RENK[k][1]}</small><div class="kc-bars">${list.map((v, i) => { const a = pos(v.date), b = v._end ? pos(v._end) : nowPos; const w = Math.max(1.6, b - a);
      return `<i class="${v._end ? '' : 'acik'}" style="left:${a}%;width:${w}%;--r:${RENK[k][0]};--o:${k === 'rutbe' ? .45 + .55 * (i + 1) / list.length : 1}" title="${esc(v.title)} · ${esc(ayYil(v.date))}–${esc(v._end ? ayYil(v._end) : 'devam')}"><span>${esc(kisa(v))}</span></i>`; }).join('')}<b class="kc-now" style="left:${nowPos}%"></b></div></div>`;
    const ticks = []; const step = span > 24 ? 5 : span > 12 ? 2 : 1;
    for (let y = Math.ceil(y0 / step) * step; y <= y1; y += step) ticks.push(`<span style="left:${(y - y0) / span * 100}%">${y}</span>`);
    const lanes = serit('ogrenim', K.ogr, v => v.level || v.title) + serit('rutbe', K.rutbe, v => v.title.replace('Komiser Yardımcısı', 'Kom. Yrd.').replace('Emniyet ', 'Em. '))
      + serit('asli', K.asli, v => (v.place || v.institution || v.title).split(/[,·]/)[0]) + (K.gecici.length ? serit('gecici', K.gecici, v => (v.place || v.institution || v.title).split(/[,·]/)[0]) : '');
    const sema = `<div class="card kc-sema"><div class="kc-scroll"><div class="kc-ic">${lanes}<div class="kc-axis">${ticks.join('')}</div></div></div>
      <div class="ct-leg">${['ogrenim', 'rutbe', 'asli', 'gecici'].map(k => `<span><i style="background:${RENK[k][0]}"></i>${RENK[k][1]}</span>`).join('')}</div></div>`;
    // yıl yıl akış
    const byY = {}; olay.forEach(e => { const y = String(e.d).slice(0, 4); (byY[y] = byY[y] || []).push(e); });
    const akis = Object.keys(byY).sort((a, b) => b - a).map(y => `<section class="kc-yil"><h3>${y}</h3>${byY[y].sort((a, b) => SK(b.d) - SK(a.d)).map(e => `<div class="kc-olay k-${e.k}" style="--r:${RENK[e.k][0]}"><i>${e.k === 'rutbe' ? '★' : ''}</i><div><small>${RENK[e.k][1]}${e.donem ? ' · ' + esc(e.donem) : ''}</small><b>${esc(e.b)}</b>${e.s ? `<span>${esc(e.s)}</span>` : ''}</div></div>`).join('')}</section>`).join('');
    return kunye + giris + sema + `<h2>Dönüm noktaları</h2><div class="kc-akis">${akis}</div>`;
  }
  // KÜNYE · Hızlı giriş: satır satır yapıştır, önizle, şifreli arşive kaydet (aynı kayıt iki kez eklenmez)
  const AKTAR_TUR = { 'öğrenim': 'ogrenim', 'ogrenim': 'ogrenim', 'rütbe': 'rutbe', 'rutbe': 'rutbe', 'görev': 'meslek', 'gorev': 'meslek', 'eğitim': 'egitimler', 'egitim': 'egitimler', 'program': 'gorevler', 'verdiğim eğitim': 'verdigim', 'verdigim egitim': 'verdigim', 'koordinatörlük': 'koordinator', 'koordinatorluk': 'koordinator' };
  function tarihOku(t) {
    t = String(t || '').trim().toLocaleLowerCase('tr'); if (!t || /devam|halen|bugün/.test(t)) return '';
    if (/^\d{4}-\d\d-\d\d$/.test(t)) return dates().parse(t) ? t : null;
    let m = /^(\d{4})(?:[-./](\d{1,2}))?$/.exec(t); if (m) return m[2] ? `${m[1]}-${m[2].padStart(2, '0')}` : m[1];
    m = /^(\d{1,2})[./](\d{4})$/.exec(t); if (m) return `${m[2]}-${m[1].padStart(2, '0')}`;
    const ay = dates().MONTHS.findIndex(x => t.startsWith(x.toLocaleLowerCase('tr').slice(0, 3))); m = /(\d{4})/.exec(t);
    if (ay >= 0 && m) return `${m[1]}-${String(ay + 1).padStart(2, '0')}`;
    return null;
  }
  function aktarCoz(text) {
    return String(text || '').split(/\n/).map(l => l.trim()).filter(l => l && !l.startsWith('#')).map(l => {
      const p = l.split('|').map(x => x.trim()); const tur = AKTAR_TUR[(p[0] || '').toLocaleLowerCase('tr')];
      if (!tur) return { hata: 'Tür tanınmadı (öğrenim / rütbe / görev / eğitim)', l };
      const dn = (p[1] || '').trim(), acik = /[-–]\s*$/.test(dn) && !/^\d{4}-\d{1,2}$/.test(dn);
      const [a, b] = (acik ? dn.replace(/\s*[-–]\s*$/, '') + ' - devam' : dn).split(/\s+[-–]\s+|\s*[–]\s*|(?<=\d)\s*-\s*(?=\d{4}|[a-zçğıöşü])/i).map(x => x && x.trim());
      const date = tarihOku(a), end = b === undefined ? '' : tarihOku(b);
      if (date === null || date === '' || end === null) return { hata: 'Tarih okunamadı', l };
      const v = { date };
      if (tur === 'rutbe') { v.title = p[2] || ''; v.note = p[3] || ''; }
      else if (tur === 'ogrenim') { Object.assign(v, { title: p[2] || '', level: p[3] || '', dept: p[4] || '', place: p[5] || '' }); if (end) v.end = end; }
      else if (tur === 'meslek') { Object.assign(v, { title: p[2] || '', institution: p[3] || '', unit: p[4] || '', place: p[5] || '', kind: p[6] || 'Asli görev' }); if (end) v.end = end; }
      else {
        Object.assign(v, { title: p[2] || '', org: p[3] || '', place: p[4] || '', kind: p[5] || '', note: p[6] || '' });
        if (end) v.end = end;
      }
      if (!v.title) return { hata: 'Başlık boş', l };
      if (tur === 'gorevler' && programRol(v)) return { tur: programRol(v), v, l };
      return { tur, v, l };
    });
  }
  const AKTAR_ORNEK = `# tür | dönem | başlık | ... (her satır bir kayıt; # ile başlayan satırlar atlanır)
# öğrenim | başlangıç - bitiş | okul | düzey | bölüm | şehir
# rütbe | tarih | rütbe
# görev | başlangıç - bitiş (boş = devam) | unvan | kurum | birim | şehir / ülke | Asli görev / Vekâlet / Yurt dışı görevlendirme
# eğitim veya program | başlangıç - bitiş | başlık | kurum | yer | tür | not
öğrenim | 2006 - 2010 | Örnek Lisesi | Lise | | Şehir
rütbe | 2015 | Komiser Yardımcısı
görev | 2024-01 - 2024-07 | Polis İrtibat Görevlisi | Büyükelçilik | | Şehir, Ülke | Yurt dışı görevlendirme`;
  // YURT › Devlet kapısı: Türkiye ve Kore resmî siteleri. Siteler telefonun tarayıcısında ya da resmî uygulamada açılır;
  // şifreler TAMGA'da tutulmaz, telefonun şifre yöneticisi (Samsung Pass / Google) parmak iziyle doldurur.
  let devletVeri = null;
  async function devletKapisi() {
    if (!devletVeri) devletVeri = await fetch('data/devlet-kapisi.json?v=1').then(r => r.json()).catch(() => null);
    if (!devletVeri) return empty('Devlet kapısı listesi yüklenemedi.');
    let ulke = 'kr'; try { ulke = root.localStorage.getItem('tamga:devlet:ulke') || 'kr'; } catch (e) { /* yok */ }
    const liste = devletVeri[ulke] || [], gruplar = [...new Set(liste.map(x => x.grup))];
    const kart = x => {
      const ara = [x.ad, x.adEn, x.aciklama, x.grup, x.android].join(' ').toLocaleLowerCase('tr');
      const play = x.android ? `https://play.google.com/store/search?q=${encodeURIComponent(x.android.replace(/\s*\(.*$/, ''))}&c=apps` : '';
      return `<article class="devlet-kart" data-devlet-metin="${esc(ara)}">
        <div class="devlet-bas"><b>${esc(x.ad)}</b>${x.adEn && x.adEn !== x.ad ? `<small>${esc(x.adEn)}</small>` : ''}</div>
        <p>${esc(x.aciklama)}</p>
        <div class="devlet-etiket">${x.ing ? `<span>İngilizce: ${esc(x.ing)}</span>` : ''}${x.giris ? `<span title="${esc(x.giris)}">Giriş: ${esc(x.giris.length > 60 ? x.giris.slice(0, 58) + '…' : x.giris)}</span>` : ''}</div>
        ${x.not ? `<details class="devlet-not"><summary>${ulke === 'kr' ? 'Diplomat notu' : 'Not'}</summary><p>${esc(x.not)}</p></details>` : ''}
        <div class="inline">${x.url ? `<a class="btn" href="${esc(x.url)}" target="_blank" rel="noopener noreferrer">Siteyi aç</a>` : ''}${play ? `<a class="btn ghost" href="${esc(play)}" target="_blank" rel="noopener noreferrer">Uygulama: ${esc(x.android.replace(/\s*\(.*$/, ''))}</a>` : ''}</div></article>`;
    };
    return `<div class="devlet">
      <div class="devlet-ulke" role="tablist">${[['tr', 'Türkiye'], ['kr', 'Kore']].map(([k, ad]) => `<button type="button" role="tab" aria-selected="${k === ulke}" data-devlet-ulke="${k}">${ad}</button>`).join('')}</div>
      <label class="field devlet-ara"><span>Ara</span><input type="search" data-devlet-ara placeholder="${ulke === 'kr' ? 'ör. vergi, hastane, 홈택스' : 'ör. randevu, vergi, tapu'}"></label>
      <div class="card devlet-bilgi"><b>Şifreler TAMGA’da tutulmaz.</b> Siteler telefonun tarayıcısında ya da kurumun resmî uygulamasında açılır; kullanıcı adı ve şifreyi telefonunuzun şifre yöneticisi (Samsung Pass ya da Google Şifre Yöneticisi) parmak izinizle doldurur.${ulke === 'kr' ? `<br><small class="mute">${esc(devletVeri.kaynak.kr)}.</small>` : ''}</div>
      ${gruplar.map(g => `<section class="devlet-grup"><h3>${esc(g)}</h3>${liste.filter(x => x.grup === g).map(kart).join('')}</section>`).join('')}
      <p class="small mute" data-devlet-bos hidden>Aramaya uyan kayıt yok.</p></div>`;
  }
  if (root.document) {
    root.document.addEventListener('click', e => {
      const b = e.target.closest?.('[data-devlet-ulke]'); if (!b) return;
      try { root.localStorage.setItem('tamga:devlet:ulke', b.dataset.devletUlke); } catch (err) { /* yok */ }
      root.bjkRender?.();
    });
    root.document.addEventListener('input', e => {
      const inp = e.target.closest?.('[data-devlet-ara]'); if (!inp) return;
      const q = inp.value.trim().toLocaleLowerCase('tr'), kok = inp.closest('.devlet');
      let n = 0;
      kok.querySelectorAll('.devlet-kart').forEach(k => { const g = !q || k.dataset.devletMetin.includes(q); k.hidden = !g; if (g) n++; });
      kok.querySelectorAll('.devlet-grup').forEach(s => { s.hidden = ![...s.querySelectorAll('.devlet-kart')].some(k => !k.hidden); });
      kok.querySelector('[data-devlet-bos]').hidden = n > 0;
    });
  }
  function kunyeImport(records) {
    return `<form class="card kc-aktar" data-content-action="kunye-onizle"><p class="small mute">Eğitim ve program dosyanı seç veya kayıtlarını kutuya yapıştır. Önizlemeden sonra şifreli arşive kaydet.</p>
      <label>Aktarım dosyası <input name="dosya" type="file" accept=".txt,text/plain,application/octet-stream"></label>
      <textarea name="metin" rows="12" class="ozet-metin" placeholder="${esc(AKTAR_ORNEK)}">${esc(aktarTaslak)}</textarea>
      <div class="inline"><button type="submit" class="btn">Önizle</button><button type="button" class="btn ghost" data-content-action="kunye-ornek">Örnek biçimi göster</button></div><p class="small" role="status"></p></form>${aktarOnizleme(records)}`;
  }
  let aktarTaslak = '', aktarListe = null, kunyeTekrar = [];
  function ayniKayit(records, tur, v) {
    return records.some(r => {
      const kapsam = ['verdigim', 'koordinator'].includes(tur) ? ['kunye/' + tur, 'kunye/gorevler'] : ['kunye/' + tur];
      if (!kapsam.includes(r.scope) || String(r.values.title).trim().toLocaleLowerCase('tr') !== v.title.trim().toLocaleLowerCase('tr')) return false;
      const oldDate = String(r.values.date || '');
      if (!['egitimler', 'gorevler', 'verdigim', 'koordinator'].includes(tur)) return oldDate.slice(0, 4) === v.date.slice(0, 4);
      return oldDate && (oldDate.startsWith(v.date) || v.date.startsWith(oldDate)) &&
        (!r.values.place || !v.place || r.values.place.toLocaleLowerCase('tr') === v.place.toLocaleLowerCase('tr'));
    });
  }
  function aktarOnizleme(records) {
    if (!aktarListe) return '';
    const ad = { ogrenim: 'Öğrenim', rutbe: 'Rütbe', meslek: 'Görev', egitimler: 'Aldığı eğitim', gorevler: 'Görev / program', verdigim: 'Verdiği eğitim', koordinator: 'Koordinatörlük', toplantilar: 'Toplantı' };
    const satir = x => x.hata ? `<div class="kc-on hata"><b>⚠ ${esc(x.hata)}</b><small>${esc(x.l)}</small></div>`
      : `<div class="kc-on${ayniKayit(records, x.tur, x.v) ? ' var' : ''}"><span>${ad[x.tur]}</span><div><b>${esc(x.v.title)}</b><small>${esc([ayYil(x.v.date) + (x.tur === 'rutbe' ? '' : ' – ' + (x.v.end ? ayYil(x.v.end) : 'devam')), x.v.level, x.v.institution, x.v.unit, x.v.place, x.v.kind].filter(Boolean).join(' · '))}</small></div>${ayniKayit(records, x.tur, x.v) ? '<em>zaten var</em>' : ''}</div>`;
    const yeni = aktarListe.filter(x => !x.hata && !ayniKayit(records, x.tur, x.v)).length;
    return `<div class="card"><h3>Önizleme</h3>${aktarListe.map(satir).join('')}
      <div class="inline" style="margin-top:10px"><button type="button" class="btn" data-content-action="kunye-kaydet" ${yeni ? '' : 'disabled'}>${yeni} kaydı ekle</button><button type="button" class="btn ghost" data-content-action="kunye-temizle">Vazgeç</button></div></div>`;
  }

  // SAĞLIK · Ben / Zeynep: kayıtlar kişiye göre ayrılır (eski kayıtlar "Ben" sayılır)
  const KISI_KEY = 'tamga:saglik:kisi';
  const kisiSec = () => { try { return root.localStorage.getItem(KISI_KEY) === 'Zeynep' ? 'Zeynep' : 'Ben'; } catch (e) { return 'Ben'; } };
  const kisiOf = r => (r.values && r.values.kisi) || 'Ben';
  const kisiBar = () => { const k = kisiSec(); return `<div class="kisi-bar" role="group" aria-label="Kişi">${['Ben', 'Zeynep'].map(x => `<button type="button" class="chip" data-content-action="kisi" data-id="${x}" aria-pressed="${k === x}">${x === 'Ben' ? 'Ben' : 'Zeynep'}</button>`).join('')}</div>`; };
  // Yeni kayıt eklemenin tek kapısı BÖRÜ: bu bölümlerde "Yeni kayıt" formu yerine BÖRÜ açılır; düzenleme burada kalır.
  const BORU_EKLE = { 'ocak/kontroller': ['gebelik', 'Gebelik kontrolü'], 'saglik/tahliller': ['tahlil', 'Tahlil sonucu'],
    'kunye/egitimler': ['kunye:egitimler', 'Aldığım eğitim'], 'kunye/verdigim': ['kunye:verdigim', 'Verdiğim eğitim'], 'kunye/koordinator': ['kunye:koordinator', 'Koordinatörlük'] };
  function kunyeUst(id, records) {
    const ust = root.TAMGA.kunyeGorunum.ust(id, kunyeData(records));
    const ad = { rutbe: 'Rütbe basamakları', yerler: 'Görev yaptığım yerler', gorevler: 'Yurt dışı görevler, eğitimler ve toplantılar', toplantilar: 'Toplantılar ve konferanslar' }[id];
    const giris = id === 'meslek' ? `<div class="inline kg-araclar">${button('kunye/aktar', 'Hızlı giriş')}${button('kunye/cv', 'Özgeçmiş oluştur')}${button('kunye/cizelge', 'Kariyer çizelgesi')}</div>` : '';
    if (id === 'ogrenim') return ust;
    return giris + (ust ? `<h3>${esc(ad)}</h3>${ust}<h3>${id === 'rutbe' ? 'Rütbe kayıtları' : 'Kayıtlar'}</h3>` : '');
  }
  // SEYİR'deki yurt dışı seyahatleri mesleki amaçla işaretleme: SEYİR verisi değişmez, YURT'a bağlı kayıt (values.seyirId) oluşur
  const SEYIR_AMAC = [['gorev', 'Görev / çalışma ziyareti', 'kunye/gorevler'], ['verdigim', 'Eğitim verdim', 'kunye/verdigim'], ['egitimler', 'Eğitim aldım', 'kunye/egitimler'],
    ['toplanti', 'Toplantı', 'kunye/toplantilar'], ['konferans', 'Konferans / seminer', 'kunye/toplantilar'], ['koordinator', 'Program koordinatörlüğü', 'kunye/koordinator']];
  const seyirGun = v => String(v || '').slice(0, 10);
  async function seyirMesleki(records, id) {
    let trips = [];
    try { trips = await root.TAMGA.seyirStore?.listTrips() || []; } catch (e) { trips = []; }
    const yurtdisi = trips.filter(t => t?.id && t.start && t.scope !== 'yurtici').sort((a, b) => String(b.start).localeCompare(String(a.start)));
    if (!yurtdisi.length) return '';
    const bagli = new Map(records.filter(r => r.scope.startsWith('kunye/') && r.values?.seyirId).map(r => [r.values.seyirId, r]));
    const amacOf = r => r ? (SEYIR_AMAC.find(([k, , sc]) => sc === r.scope && (sc !== 'kunye/toplantilar' || (k === 'konferans') === /konferans|seminer/i.test(r.values.kind || ''))) || SEYIR_AMAC.find(([, , sc]) => sc === r.scope))[0] : '';
    const satir = t => {
      const r = bagli.get(t.id), v = r?.values || {}, amac = amacOf(r);
      const yer = [t.city, t.country].filter(Boolean).join(', ');
      return `<details class="card seyir-mesleki${r ? ' seyir-mesleki-bagli' : ''}"><summary><span><b>${esc(yer || 'Seyahat')}</b><small>${esc(formatDate(seyirGun(t.start)))}${t.end ? ' – ' + esc(formatDate(seyirGun(t.end))) : ''}${t.event ? ' · ' + esc(t.event) : ''}</small></span>
        <em>${r ? esc((SEYIR_AMAC.find(x => x[0] === amac) || [, 'Mesleki'])[1]) : 'Özel / işaretlenmedi'}</em></summary>
        <form class="pform" data-content-action="seyir-mesleki" data-trip="${esc(t.id)}"${r ? ` data-id="${esc(r.id)}" data-revision="${esc(r.revision)}"` : ''}>
          <label class="field"><span>Seyahatin amacı</span><select name="amac">${[['', 'Özel (kariyere ekleme)'], ...SEYIR_AMAC.map(([k, ad]) => [k, ad])].map(([k, ad]) => `<option value="${k}"${k === amac ? ' selected' : ''}>${esc(ad)}</option>`).join('')}</select></label>
          <label class="field"><span>Etkinlik / görev adı</span><input name="title" maxlength="140" value="${esc(v.title || t.event || '')}"></label>
          <div class="sel2"><label class="field"><span>Düzenleyen / kurum</span><input name="org" maxlength="120" value="${esc(v.org || '')}"></label>
          <label class="field"><span>Kapsam (program, proje)</span><input name="kapsam" maxlength="120" value="${esc(v.kapsam || '')}"></label></div>
          <label class="field"><span>Kime (eğitim verdiysen)</span><input name="audience" maxlength="120" value="${esc(v.audience || '')}"></label>
          <label class="field"><span>Not</span><input name="note" maxlength="300" value="${esc(v.note || '')}"></label>
          <div class="inline"><button class="btn" type="submit">Kaydet</button></div><p class="small" role="status"></p></form></details>`;
    };
    const isaretli = yurtdisi.filter(t => bagli.has(t.id)).length;
    return `<section class="seyir-mesleki-liste"><h3>SEYİR’deki yurt dışı seyahatlerim</h3>
      <p class="small mute">Mesleki amaçla gittiğin seyahatin amacını seç; bilgiler yurt dışı görevlere, eğitimlere, toplantılara, kariyer çizelgesine ve yaşam akışına aktarılır. SEYİR kayıtların değişmez. ${isaretli} / ${yurtdisi.length} seyahat işaretli.</p>
      ${yurtdisi.slice(0, 60).map(satir).join('')}</section>`;
  }
  async function seyirMeslekiKaydet(form, data) {
    const trips = await root.TAMGA.seyirStore?.listTrips() || [];
    const t = trips.find(x => x.id === form.dataset.trip);
    if (!t) throw Error('SEYİR kaydı bulunamadı.');
    const records = await archive.list(true);
    const previous = form.dataset.id ? records.find(r => r.id === form.dataset.id) : null;
    const amac = String(data.get('amac') || ''), tanim = SEYIR_AMAC.find(x => x[0] === amac);
    if (!tanim) { if (previous) await archive.remove(previous); return root.bjkRender(); }
    const values = { title: String(data.get('title') || '').trim() || t.event || [t.city, t.country].filter(Boolean).join(', '),
      place: [t.city, t.country].filter(Boolean).join(', '), date: seyirGun(t.start), end: seyirGun(t.end) || '', org: String(data.get('org') || '').trim(),
      kapsam: String(data.get('kapsam') || '').trim(), audience: String(data.get('audience') || '').trim(), note: String(data.get('note') || '').trim(),
      kind: { gorev: 'Çalışma ziyareti', toplanti: 'Toplantı', konferans: 'Konferans / seminer', verdigim: 'Eğitim verdim' }[amac] || '', seyirId: t.id, kaynak: 'SEYİR' };
    Object.keys(values).forEach(k => { if (values[k] === '') delete values[k]; });
    if (previous && previous.scope !== tanim[2]) { await archive.remove(previous); await archive.save({ scope: tanim[2], values }, null, { encrypted: true }); }
    else await archive.save({ scope: tanim[2], values }, previous, { encrypted: true });
    root.bjkRender();
  }
  function register(ctx, records, { showList = true, spec = ctx.entry[2] } = {}) {
    const items = records.filter(row => row.scope === ctx.key).sort((a, b) => ctx.module === 'kunye' ? kunyeSk(b) - kunyeSk(a) || b.updated - a.updated : b.updated - a.updated);
    const kunyeD = ctx.module === 'kunye' && root.TAMGA.kunyeGorunum ? kunyeData(records) : null;
    if (kunyeD) return registerIc(ctx, records, items, { showList, spec, kunyeD });
    return registerIc(ctx, records, items, { showList, spec });
  }
  const kunyeSk = r => root.TAMGA.kunyeGorunum ? root.TAMGA.kunyeGorunum.sk(r.values?.date) : 0;
  function registerIc(ctx, records, items, { showList, spec, kunyeD }) {
    const edit = edits?.key === ctx.key ? items.find(item => item.id === edits.id) : null;
    const draft = ctx.key === 'gundem/arsiv' ? newsDraft : null;
    const boru = !edit && root.TAMGA.boruMotor && BORU_EKLE[ctx.key];
    if (boru) return `${spec.help ? `<p class="small mute">${esc(spec.help)}</p>` : ''}${showList ? recordList(spec, ctx.key, items, kunyeD) : ''}
      <div class="card boru-ekle-yonlendir"><b>Yeni ${esc(boru[1].toLocaleLowerCase('tr'))}</b><p class="small mute">Belgenin fotoğrafını çek, dosyasını seç ya da elle yaz; BÖRÜ okur ve buraya işler. Mevcut kayıtları yukarıdan düzenleyebilirsin.</p>
      <button type="button" class="btn" data-boru-m-bos="${esc(boru[0])}">BÖRÜ ile ekle</button></div>`;
    return `${spec.help ? `<p class="small mute">${esc(spec.help)}</p>` : ''}${showList ? recordList(spec, ctx.key, items, kunyeD) : ''}
      <form class="card content-form" tabindex="-1" data-content-action="save" data-key="${ctx.key}" data-id="${esc(edit?.id)}" data-revision="${edit?.revision ?? 0}">
        <h3>${edit ? 'Kaydı düzenle' : 'Yeni kayıt'}</h3><div class="content-fields">
        ${spec.fields.map(f => input(f, (edit?.values || draft)?.[f.key] ?? (f.key === 'kisi' ? kisiSec() : undefined), ctx.fieldGroup)).join('')}
        ${spec.files ? `<div class="field content-wide"><label for="content-file">${spec.capture ? 'Fotoğraf veya dosya seç' : 'Dosya seç'}</label><input id="content-file" name="attachment" type="file" accept="image/*,application/pdf,application/octet-stream,.txt,.docx,.xlsx,.pptx"><small>En çok 10 MB.</small></div>
          ${spec.capture ? '<div class="field content-wide"><label class="btn ghost">📷 Fotoğraf çek<input name="attachmentCamera" type="file" accept="image/*,application/pdf" capture="environment" hidden></label></div>' : ''}
          ${edit?.attachment ? `<label class="content-wide"><input name="removeAttachment" type="checkbox"> Eski eki kaldır · ${esc(edit.attachment.name)}</label>` : ''}` : ''}</div>
        <div class="inline"><button type="submit" class="btn">Kaydet</button>${edit ? '<button type="button" class="btn ghost" data-content-action="cancel">Vazgeç</button>' : ''}</div>${status}
      </form>`;
  }

  // AHVAL › Gündem: logolu haber kaynakları (kullanıcıyla birlikte belirlenecek liste)
  const GUNDEM = [
    ['Türkiye', [['aa', 'Anadolu Ajansı', 'https://www.aa.com.tr/tr'], ['trt', 'TRT Haber', 'https://www.trthaber.com'], ['ntv', 'NTV', 'https://www.ntv.com.tr'], ['haberturk', 'Habertürk', 'https://www.haberturk.com'], ['hurriyet', 'Hürriyet', 'https://www.hurriyet.com.tr'], ['sozcu', 'Sözcü', 'https://www.sozcu.com.tr'], ['gzt', 'GZT', 'https://www.gzt.com'], ['qoshe', 'Qoshe', 'https://qoshe.com']],
      'İngilizce yayın', [['anews', 'A News', 'https://www.anews.com.tr'], ['trtworld', 'TRT World', 'https://www.trtworld.com']]],
    ['Kore', [['yonhap', 'Yonhap', 'https://en.yna.co.kr'], ['koreaherald', 'The Korea Herald', 'https://www.koreaherald.com'], ['joongang', 'Korea JoongAng Daily', 'https://koreajoongangdaily.joins.com'], ['kbs', 'KBS World', 'https://world.kbs.co.kr'], ['koreatimes', 'The Korea Times', 'https://www.koreatimes.co.kr'], ['navernews', 'Naver Haber', 'https://news.naver.com']]],
    ['Dünya', [['reuters', 'Reuters', 'https://www.reuters.com'], ['bbc', 'BBC News', 'https://www.bbc.com/news'], ['ap', 'AP News', 'https://apnews.com'], ['aljazeera', 'Al Jazeera', 'https://www.aljazeera.com'], ['guardian', 'The Guardian', 'https://www.theguardian.com/international'], ['googlenews', 'Google Haberler', 'https://news.google.com/?hl=tr&gl=TR&ceid=TR:tr']]],
  ];
  function gundemKaynak() {
    const kart = ([k, ad, u]) => `<a class="kaynak2" href="${esc(u)}" target="_blank" rel="noopener noreferrer"><img src="img/gundem/${k}.webp" alt="${esc(ad)}" loading="lazy" width="360" height="120"><span><b>${esc(ad)}</b><small>${esc(new URL(u).hostname.replace(/^www\./, ''))}</small></span></a>`;
    const grid = list => `<div class="kaynak2-grid">${list.map(kart).join('')}</div>`;
    return GUNDEM.map(([g, list, alt, list2]) => `<div class="kaynak-h">${esc(g)}</div>${grid(list)}${alt ? `<div class="kaynak-alt">${esc(alt)}</div>${grid(list2)}` : ''}`).join('')
      + `<div class="inline" style="margin:12px 0 0">${button('gundem/bulten-arsivi', 'Seoul Gündem arşivi')}</div>`;
  }
  function proposals() {
    return `<h3>Önerilen haber kaynakları</h3><div class="content-source-grid">${sources.map(([title, list]) =>
      `<section class="card"><h4>${esc(title)}</h4><ul>${list.map(([label, url]) => `<li>${link(url, label)}</li>`).join('')}</ul></section>`).join('')}</div>`;
  }

  // Kasa · Belgeler ve süreler: kalan gün sayaçları (belgeler + eski "Belge süreleri" kayıtları)
  const MUST = ['Pasaport', 'Diplomatik kimlik', 'Yabancı kimlik kartı (ARC)', 'Ehliyet'];
  function expiries(records) {
    const day = d => Date.parse(d + 'T00:00:00Z');
    const now = day(today());
    const rows = records.filter(r => ['kasa/belgeler', 'kasa/sureler'].includes(r.scope) && r.values.due)
      .map(r => ({ id: r.id, scope: r.scope, title: r.values.title, kind: r.values.kind || '', owner: r.values.owner || '', due: r.values.due, left: Math.round((day(r.values.due) - now) / 864e5) }))
      .filter(r => Number.isFinite(r.left))
      .sort((a, b) => a.left - b.left);
    const missing = MUST.filter(k => !rows.some(r => r.kind === k));
    const tone = n => n < 0 ? 'neg' : n <= 30 ? 'neg' : n <= 90 ? 'warn' : 'pos';
    const label = n => n < 0 ? `${-n} gün önce doldu` : n === 0 ? 'bugün doluyor' : n < 60 ? `${n} gün kaldı` : n < 730 ? `${Math.round(n / 30)} ay kaldı` : `${(n / 365).toFixed(1).replace('.', ',')} yıl kaldı`;
    const cards = list => `<div class="list mod20-expiries">${list.map(r => `<button type="button" class="card content-expiry" data-content-action="focus-record" data-key="${esc(r.scope)}" data-id="${esc(r.id)}"><b>${esc(r.title)}</b><span class="small mute">${esc([r.kind, r.owner, 'Bitiş ' + formatDate(r.due)].filter(Boolean).join(' · '))}</span><b class="${tone(r.left)}">${label(r.left)}</b></button>`).join('')}</div>`;
    const near = rows.filter(r => r.left <= 90), later = rows.filter(r => r.left > 90);
    return `<h3>Yaklaşan belge süreleri</h3>${near.length ? cards(near) : `<p class="small mute">${rows.length ? '90 gün içinde bitiş tarihi olan belge yok.' : 'Bitiş tarihi girilmiş belge yok.'}</p>`}
      ${later.length ? `<details class="card mod20-expiry-later"><summary>Daha sonraki tarihler (${later.length})</summary>${cards(later)}</details>` : ''}
      ${missing.length ? `<p class="small mute">Henüz eklenmeyen: ${missing.map(esc).join(', ')}.</p>` : ''}
      <div class="inline">${button('akis', 'Akış’ı aç')}</div>`;
  }

  // BÖRÜ · Asistan: cihaz içi Gemini Nano + kayıtlardan bağlam; zor sorularda onayla Claude'a
  const AI = { status: null, wait: new Map(), log: [], last: null, generation: 0 };
  root.bjkAiStatus = st => { AI.status = st; const el = root.document.querySelector('[data-ai-status]'); if (el) el.innerHTML = aiStatusText(); };
  root.bjkAiResult = (id, text, err) => { const w = AI.wait.get(id); if (!w) return; AI.wait.delete(id); err ? w.reject(new Error(err)) : w.resolve(text); };
  const hasAi = () => !!(root.Android && root.Android.aiPrompt);
  function aiStatusText() {
    if (!hasAi()) return 'Cihaz içi BÖRÜ yalnız TAMGA Android uygulamasında çalışır; burada kayıt araması yapılır.';
    return { hazir: '● Cihaz içi BÖRÜ hazır · veriler telefondan çıkmaz', indirilebilir: 'Gemini Nano modeli indirilmeli. <button type="button" class="btn ghost" data-ai-download>İndir</button>', iniyor: 'Model iniyor…', yok: 'Bu cihazda Gemini Nano kullanılamıyor; kayıt araması ve Claude seçeneği çalışır.' }[AI.status] || 'Kontrol ediliyor…';
  }
  function aiAsk(prompt) {
    return new Promise((resolve, reject) => { const id = 'q' + Date.now() + Math.random().toString(36).slice(2, 6); AI.wait.set(id, { resolve, reject }); try { root.Android.aiPrompt(id, prompt); } catch (e) { AI.wait.delete(id); reject(e); } setTimeout(() => { if (AI.wait.has(id)) { AI.wait.delete(id); reject(new Error('BÖRÜ zamanında yanıt veremedi')); } }, 90000); });
  }
  function rank(items, query) {
    const terms = normalize(query).split(/[^\p{L}\p{N}]+/u).filter(t => t.length > 2).map(t => t.slice(0, Math.max(4, t.length - 2)));
    return items.map(item => { const text = normalize([item.title, item.source, item.date, item.due, item.body].join(' ')); return { item, score: terms.reduce((n, t) => n + (text.includes(t) ? 1 : 0), 0) }; })
      .filter(x => x.score > 0).sort((a, b) => b.score - a.score).slice(0, 12).map(x => x.item);
  }
  const line = i => `- ${i.title}${i.date ? ' (' + i.date + ')' : ''}${i.due ? ' [tarih: ' + i.due + (i.time ? ' ' + i.time : '') + ']' : ''}${i.source ? ' · ' + i.source : ''}${i.body ? ': ' + String(i.body).slice(0, 220) : ''}`;
  async function assistantAnswer(question, records) {
    const memory = records.filter(r => r.scope === 'bilge/arama').map(r => `- ${r.values.title}${r.values.note ? ': ' + r.values.note : ''}`).slice(0, 25);
    const items = await withFeed(await relatedItems(records));
    const hits = rank(items, question);
    const context = [`Bugün: ${today()}`, memory.length ? 'Hafıza:\n' + memory.join('\n') : '', hits.length ? 'İlgili kayıtlar:\n' + hits.map(line).join('\n') : 'İlgili kayıt bulunamadı.'].filter(Boolean).join('\n\n').slice(0, 6000);
    AI.last = { question, context, hits };
    if (!hasAi() || AI.status !== 'hazir') return { text: hits.length ? 'Kayıtlarında bulduklarım aşağıda.' : 'Kayıtlarında bununla ilgili bir şey bulamadım.', hits, hard: true };
    const prompt = `Sen BÖRÜ'sün: İbrahim Yılmaz'ın kişisel asistanı. Yalnız aşağıdaki hafıza ve kayıtlara dayanarak kısa, net, Türkçe cevap ver. Kayıtlarda olmayan bir şeyi uydurma; bilmiyorsan "kayıtlarımda yok" de. Soru hesap, uzun metin, çeviri, araştırma ya da genel bilgi gerektiriyorsa cevabın son satırına yalnızca [CLAUDE] yaz.\n\n${context}\n\nSoru: ${question}\nCevap:`;
    const out = String(await aiAsk(prompt)).trim();
    return { text: out.replace(/\[CLAUDE\]\s*$/i, '').trim() || 'Bu soruyu cihazda cevaplayamadım.', hits, hard: /\[CLAUDE\]\s*$/i.test(out) };
  }
  function chatHtml() {
    return AI.log.map((m, i) => m.role === 'user' ? `<div class="ai-msg ai-user">${esc(m.text)}</div>` :
      `<div class="ai-msg ai-bot"><div>${esc(m.text).replace(/\n/g, '<br>')}</div>${m.hits && m.hits.length ? `<details><summary>Dayandığı kayıtlar (${m.hits.length})</summary>${resultList(m.hits)}</details>` : ''}
       ${m.note ? `<p class="small ${m.cls || 'mute'}">${esc(m.note)}</p>` : ''}${m.claude ? `<button type="button" class="btn ghost" data-ai-claude="${i}">${m.hard ? 'Bunu Claude’a sor' : 'Claude’a da sor'}</button>` : ''}</div>`).join('');
  }
  async function assistantView(records) {
    if (hasAi() && !AI.status) { try { root.Android.aiStatus(); } catch (e) { AI.status = 'yok'; } }
    let answers = '';
    try {
      const list = root.BJKP?.claudeAnswers ? (await root.BJKP.claudeAnswers()).slice(0, 8) : [];
      if (list.length) answers = `<h3>Claude’a sorduklarım</h3>${root.BJKP?.gorevBtn ? `<div class="inline" style="margin:0 0 10px">${root.BJKP.gorevBtn('rapor', true)}</div>` : ''}<div class="list">${list.map(q => `<details class="card"><summary><b>${esc(q['Soru'])}</b> <small class="${q['Durum'] === 'Cevaplandı' ? 'pos' : 'mute'}">${esc(q['Durum'] === 'Cevaplandı' ? 'cevaplandı' : 'en geç bir saat içinde')}</small></summary>${q['Cevap'] ? `<p>${esc(q['Cevap']).replace(/\n/g, '<br>')}</p>` : ''}</details>`).join('')}</div>`;
    } catch (e) { }
    return `<p class="small mute" data-ai-status>${aiStatusText()}</p>
      <div class="ai-chat" data-ai-chat>${chatHtml() || '<p class="small mute">Örnek: “Pasaportum ne zaman doluyor?”, “Bu ay yakıta ne harcadım?”, “KNPA’da kimlerle görüştüm?”. “hatırla: …” diye yazarsan hafızasına ekler, “öneri: …” diye yazarsan uygulama için öneri kaydeder.</p>'}</div>
      <form class="card content-form" data-content-action="ask"><div class="field"><label for="ai-q">BÖRÜ’ye sor</label><textarea id="ai-q" name="q" rows="2" required maxlength="2000"></textarea></div><button type="submit" class="btn">Sor</button><p class="small mute" role="status"></p></form>
      ${root.TAMGA.boruBelge?.panel() || ''}
      ${answers}`;
  }
  root.document?.addEventListener('click', async e => {
    const documentButton = e.target.closest('[data-boru-pick]');
    if (documentButton) {
      root.TAMGA.boruBelge?.begin(documentButton, hasAi() && !['indirilebilir', 'iniyor', 'yok'].includes(AI.status) ? aiAsk : null);
      return;
    }
    if (e.target.closest('[data-ai-download]')) { AI.status = 'iniyor'; root.bjkAiStatus('iniyor'); try { root.Android.aiDownload(); } catch (err) { } return; }
    const b = e.target.closest('[data-ai-claude]'); if (!b) return;
    const m = AI.log[+b.dataset.aiClaude], q = AI.log[+b.dataset.aiClaude - 1];
    if (!m || !q || !m.context) return;
    const ok = root.confirm(`Claude’a gönderilecek:\n\nSoru: ${q.text}\n\nBağlam (${m.context.length} karakter, kayıtlarından seçilen parçalar):\n${m.context.slice(0, 600)}${m.context.length > 600 ? '…' : ''}\n\nGönderilsin mi?`);
    if (!ok) return;
    b.disabled = true; b.textContent = 'Gönderiliyor…';
    try { await root.BJKP.askClaude(q.text, m.context); m.claude = false; m.note = 'Claude’a gönderildi. Cevaplatmak için “Rapor ve soruları şimdi işlet”e bas; cevap aşağıda görünür.'; m.cls = 'pos'; }
    catch (err) { m.note = 'Gönderilemedi: ' + (err.message || err); m.cls = 'neg'; }
    const box = root.document.querySelector('[data-ai-chat]'); if (box) box.innerHTML = chatHtml();
  });

  // OCAK · Gebelik sayacı ve genel kontrol takvimi (genel bilgi; doktorun planı esastır)
  const PLAN = [[6, 9, 'İlk ultrason; gebelik ve kalp atımı doğrulaması'], [10, 14, 'NIPT (isteğe bağlı) ve 11–14. hafta ense kalınlığı / ikili tarama'], [15, 20, 'İkinci trimester tarama testleri'],
    [18, 22, 'Ayrıntılı (anomali) ultrasonu'], [24, 28, 'Şeker yükleme testi (gestasyonel diyabet taraması)'], [27, 36, 'Boğmaca (Tdap) aşısı — doktoruna sor'], [28, 32, 'Kan sayımı ve büyüme takibi'],
    [35, 37, 'GBS taraması; doğum planı'], [37, 41, 'Haftalık kontroller; doğum hazırlığı']];
  function pregnancyDate(value) {
    return /^\d{4}-\d{2}-\d{2}$/.test(value || '') ? Date.parse(value + 'T00:00:00Z') : NaN;
  }

  function pregnancy(records, withPlan = true) {
    const g = records.filter(r => r.scope === 'ocak/gebelik').sort((a, b) => b.updated - a.updated)[0];
    const sub = { entry: definition('ocak', 'gebelik'), module: 'ocak', id: 'gebelik', key: 'ocak/gebelik' };
    const now = pregnancyDate(today());
    let lmp = pregnancyDate(g?.values.lmp), edd = pregnancyDate(g?.values.edd);
    if (Number.isFinite(edd)) lmp = edd - 280 * 864e5;
    else if (Number.isFinite(lmp)) edd = lmp + 280 * 864e5;
    if (!Number.isFinite(lmp) || lmp > now) return `<div class="card"><h3>Gebelik sayacı</h3><p class="small mute">Son adet tarihini ya da doktorun verdiği tahmini doğum tarihini gir; hafta, trimester ve kalan gün kendiliğinden hesaplanır.</p></div>${register(sub, records)}`;
    const days = Math.floor((now - lmp) / 864e5), w = Math.floor(days / 7), d = days % 7, left = Math.ceil((edd - now) / 864e5);
    const tri = w < 14 ? '1. trimester' : w < 28 ? '2. trimester' : '3. trimester';
    const pct = Math.max(0, Math.min(100, days / 280 * 100));
    const kontrol = records.filter(r => r.scope === 'ocak/kontroller');
    const next = PLAN.filter(([a, b]) => b >= w).slice(0, 4);
    const fmtD = t => formatDate(new Date(t).toISOString().slice(0, 10));
    return `<div class="card content-preg"><div class="content-preg-top"><b>${w} hafta ${d} gün</b><span>${tri}</span></div>
      <div class="content-preg-bar"><i style="width:${pct}%"></i></div>
      <div class="content-preg-meta"><span>Tahmini doğum: <b>${esc(fmtD(edd))}</b></span><span>${left > 0 ? left + ' gün kaldı' : 'tahmini tarih geçti'}</span></div></div>
      ${withPlan ? `<h3>Önümüzdeki dönem (genel takvim)</h3><div class="list">${next.map(([a, b, t]) => `<div class="card content-expiry"><b>${esc(t)}</b><span class="small mute">${a}–${b}. hafta · ${esc(fmtD(lmp + a * 7 * 864e5))} – ${esc(fmtD(lmp + b * 7 * 864e5))}</span><b class="${w >= a ? 'warn' : 'pos'}">${w >= a ? 'şimdi' : (a - w) + ' hafta sonra'}</b></div>`).join('')}</div>
      <p class="note">Genel bilgi amaçlıdır; tetkiklerin zamanı ve gerekliliği doktorunun planına göre değişir. Kayıtlı ${kontrol.length} kontrol var.</p>` : ''}
      <details class="card"${edits?.key === sub.key ? ' open' : ''}><summary>Gebelik bilgisini düzenle</summary>${register(sub, records)}</details>`;
  }

  function pregnancyHealth(records) {
    const lists = ['gebelik-randevu', 'gebelik-tarama', 'gebelik-odeme'];
    return pregnancy(records, false) + `<div class="inline">${button('ajanda/takvim', 'Vakanüvis’te randevulara bak')}</div>`
      + lists.map(id => {
        const ctx = { ...context(route('saglik', id)), fieldGroup: id };
        const pdf = id === 'gebelik-tarama' ? `<div class="inline"><button type="button" class="btn" data-boru-eylem="boru-gebelik-test">PDF sonucu ekle · BÖRÜ analiz etsin</button></div>` : '';
        return `<section><h3>${esc(ctx.entry[0])}</h3>${pdf}${register(ctx, records)}</section>`;
      }).join('');
  }

  // 2.8: fikstür satırında organizasyon logosu + rakip arması
  function fiksturLogo(row) {
    const m = row.match || {}, org = root.TAMGA.takvimKat?.orgLogo(m.org, m.sport);
    const rakip = m.opp ? root.TAMGA.sports?.teamBadge?.({ name: m.opp }, m.sport, 'vakan-arma') || '' : '';
    return `<span class="vakan-logolar">${org ? `<img class="vakan-org" src="${esc(org)}" alt="${esc(m.org || '')}" width="34" height="34">` : ''}${rakip}</span>`;
  }
  async function calendarFixtures() {
    const matches = await (root.TAMGA.matchFeed?.() || Promise.resolve([])).catch(() => []);
    const params = new URLSearchParams(root.location?.hash.split('?')[1]);
    const day = params.get('gun'), month = params.get('ay');
    const rows = (root.TAMGA.otagAgenda?.rows([], matches, false) || []).filter(row => day ? row.due === day : month ? row.due.startsWith(month + '-') : row.due >= today()).slice(0, 30);
    return `<section class="card"><h3>Spor fikstürü</h3>${rows.length ? `<ul class="vakan-fikstur">${rows.map(row => `<li><button type="button" class="btn ghost" data-go="${esc(row.route)}">${fiksturLogo(row)}<span><b>${esc(row.title)}</b><small>${esc(row.label)}</small></span><small>${esc(formatDate(row.due))} ${esc(row.time)}</small></button></li>`).join('')}</ul>` : '<p>Bu tarihlerde planlanmış maç yok.</p>'}</section>`;
  }

  async function pregnancyAgenda(day) {
    if (day && !archive.unlocked()) return '';
    if (!archive.unlocked()) return `<section class="card"><h3>Yerel randevular</h3>${button('saglik/gebelik', 'Gebelik randevularını aç')}</section>`;
    const local = (await archive.list(true)).filter(row => row.scope === 'saglik/gebelik-randevu' && row.values.status === 'Planlandı' && (!day || row.values.date === day))
      .sort((a, b) => (a.values.date + a.values.time).localeCompare(b.values.date + b.values.time));
    if (day && !local.length) return '';
    const rows = local.map(row => {
      const { date, time, title } = row.values;
      return `<li>${esc([formatDate(date), time, title].filter(Boolean).join(' · '))}</li>`;
    }).join('');
    return `<section class="card"><h3>Yerel gebelik randevuları</h3>${rows ? '<ul>' + rows + '</ul>' : '<p>Planlanmış randevu yok.</p>'}
      ${button('saglik/gebelik', 'Gebelik randevularını düzenle')}</section>`;
  }

  // BÖRÜ · İş birliği dosyaları: durum özeti ve yaklaşan son tarihler
  function cooperation(records, key) {
    const rows = records.filter(r => r.scope === key);
    if (!rows.length) return '';
    const order = ['Yazışmada', 'Toplantı planlandı', 'Devam ediyor', 'Hazırlık', 'Fikir', 'Askıda', 'Tamamlandı'];
    const count = order.map(s => [s, rows.filter(r => (r.values.status || 'Fikir') === s).length]).filter(([, n]) => n);
    const now = today();
    const due = rows.filter(r => r.values.due && r.values.status !== 'Tamamlandı').sort((a, b) => a.values.due.localeCompare(b.values.due)).slice(0, 5);
    return `<div class="chips">${count.map(([s, n]) => `<span class="chip">${esc(s)} · ${n}</span>`).join('')}</div>
      ${due.length ? `<h3>Sıradaki adımlar</h3><div class="list">${due.map(r => `<div class="card content-expiry"><b>${esc(r.values.title)}</b><span class="small mute">${esc([r.values.partner, r.values.next].filter(Boolean).join(' · '))}</span><b class="${r.values.due < now ? 'neg' : 'pos'}">${esc(formatDate(r.values.due))}</b></div>`).join('')}</div>` : ''}`;
  }
  // BÖRÜ · Kurum ve kişi rehberi: kurum grubuna göre özet
  function directory(records, key) {
    const rows = records.filter(r => r.scope === key);
    if (!rows.length) return '';
    const by = {}; rows.forEach(r => { const g = r.values.group || r.values.institution || 'Diğer'; (by[g] ||= []).push(r); });
    return `<div class="list">${Object.entries(by).sort((a, b) => b[1].length - a[1].length).map(([g, list]) => `<details class="card"><summary><b>${esc(g)}</b> <small>${list.length} kişi</small></summary>
      <ul>${list.map(r => `<li><b>${esc(r.values.title)}</b>${r.values.role ? ' · ' + esc(r.values.role) : ''}${r.values.institution && r.values.institution !== g ? ' · ' + esc(r.values.institution) : ''}
      ${r.values.phone ? ` · <a href="tel:${esc(r.values.phone)}">${esc(r.values.phone)}</a>` : ''}${r.values.email ? ` · <a href="mailto:${esc(r.values.email)}">${esc(r.values.email)}</a>` : ''}</li>`).join('')}</ul></details>`).join('')}</div>`;
  }

  function totals(items, key) {
    const currencies = new Map();
    for (const item of items.filter(record => record.scope === key)) {
      const { currency, amount, kind } = item.values;
      if (!currencies.has(currency)) currencies.set(currency, { asset: 0, receivable: 0, debt: 0 });
      const line = currencies.get(currency);
      const field = kind === 'Borç' ? 'debt' : kind === 'Alacak' ? 'receivable' : 'asset';
      line[field] += Number(amount);
    }
    return [...currencies];
  }

  function portfolio(records, key) {
    const balances = totals(records, key);
    if (!balances.length) return '';
    return `<div class="tbl"><table><thead><tr><th>Birim</th><th>Varlık</th><th>Alacak</th><th>Borç</th><th>Net</th></tr></thead><tbody>
      ${balances.map(([unit, { asset, receivable, debt }]) => `<tr><th>${esc(unit)}</th><td>${fmt(asset)}</td><td>${fmt(receivable)}</td><td>${fmt(debt)}</td><td><b>${fmt(asset + receivable - debt)}</b></td></tr>`).join('')}</tbody></table></div>`;
  }

  function projection() {
    return `<form class="card content-form" data-content-action="projection"><h3>Aylık birikim senaryosu</h3>
      <p class="small mute">Başlangıç tutarına her ay aynı katkıyı ekler. Faiz, getiri, enflasyon ve kur değişimi hesaba katılmaz.</p>
      <div class="content-fields">${input({ key: 'balance', label: 'Başlangıç tutarı', type: 'number', required: true }, '0')}
      ${input({ key: 'contribution', label: 'Aylık katkı', type: 'number', required: true })}
      ${input({ key: 'months', label: 'Ay sayısı', type: 'number', min: 1, max: 600, step: 1, required: true }, '12')}
      ${input({ key: 'currency', label: 'Birim', type: 'select', options: ['TRY', 'KRW', 'USD', 'EUR'] }, 'TRY')}</div>
      <button type="submit" class="btn">Hesapla</button>${status}</form>`;
  }

  // İlaç hatırlatma tekrarı: her sabah / öğlen / akşam / her gün → bugünün tarihi ve dilim saati
  const ILAC_SAAT = { 'Her sabah': '08:00', 'Her öğlen': '12:30', 'Her akşam': '20:00' };
  const ilacTekrar = v => v && v.repeat && !/tek sefer/i.test(v.repeat);
  const ilacSaat = v => v.time || ILAC_SAAT[v.repeat] || '';
  const bugunYmd = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
  let rutbeCache = [];
  function itemFromRecord(entry) {
    const ctx = context(entry.scope);
    if (!ctx) return null;
    const values = ctx.entry[2]?.fields.filter(f => f.type !== 'url').map(f => entry.values[f.key]).filter(Boolean) || [];
    const closed = ['Alındı', 'Tamamlandı'].includes(entry.values.status);
    return { id: entry.id, title: entry.values.title, source: `${modules[ctx.module].title} · ${ctx.entry[0]}`, route: entry.scope,
      timeline: ['ajanda/kronoloji', 'bilge/kariyer', 'ocak/anilar', 'ocak/tarihler', 'arac/bakim'].includes(entry.scope) || entry.scope.startsWith('kunye/'),
      date: entry.values.date, end: entry.values.end, time: entry.scope === 'saglik/ilaclar' && ilacTekrar(entry.values) ? ilacSaat(entry.values) : entry.values.time,
      due: closed ? '' : entry.scope === 'saglik/ilaclar' && ilacTekrar(entry.values) ? bugunYmd() : entry.values.due,
      body: entry.scope.startsWith('kunye/') && root.TAMGA.kunyeGorunum ? root.TAMGA.kunyeGorunum.akisAyrinti(entry.scope, entry.values, { rutbe: rutbeCache }) : values.join(' · '), excerpt: entry.values.note };
  }

  async function homeReminders() {
    const records = await archive.list(archive.unlocked());
    return records.map(itemFromRecord).filter(item => item?.due);
  }

  async function recordEntries() {
    const records = await archive.list(archive.unlocked());
    return records.flatMap(entry => {
      const item = itemFromRecord(entry);
      if (!item?.title || ['kasa/sifreler', 'bilge/arama'].includes(item.route)) return [];
      return [{ id: item.id, title: item.title, subtitle: item.source, route: item.route, date: item.date, due: item.due, kind: item.route.split('/')[0] }];
    });
  }

  const agendaRegisters = new Set(['bugun', 'uyarilar', 'kronoloji']);
  const reminderScope = 'ajanda/uyarilar';
  const oldReminderScope = 'ajanda/bugun';
  const isReminder = key => key === reminderScope || key === oldReminderScope;

  async function reminderManager() {
    const head = heading('ajanda', 'Hatırlatmalar');
    if (!archive.unlocked()) return head + await unlockCard();
    const records = await archive.list(true);
    const reminders = records.filter(row => isReminder(row.scope)).sort((a, b) =>
      (a.values.due || '').localeCompare(b.values.due || '') || (a.values.time || '').localeCompare(b.values.time || ''));
    const completed = reminders.filter(row => row.values.status === 'Tamamlandı');
    const open = reminders.filter(row => row.values.status !== 'Tamamlandı');
    const current = reminders.some(row => row.scope === edits?.key && row.id === edits?.id) ? edits.key : reminderScope;
    const spec = context(reminderScope).entry[2];
    const linked = records.filter(row => !isReminder(row.scope)).map(itemFromRecord).filter(item => item?.due)
      .sort((a, b) => a.due.localeCompare(b.due));
    const subscriptions = await root.TAMGA.bankStatement?.agendaPanel();
    return head + `<div class="inline content-lock">${lockButton()}</div>` +
      register(context(current), records, { showList: false, spec }) +
      '<h3>Açık hatırlatmalar</h3>' + recordList(spec, null, open) +
      (completed.length ? '<details class="card"><summary>Tamamlananlar</summary>' + recordList(spec, null, completed) + '</details>' : '') +
      (linked.length || subscriptions ? '<details class="card"><summary>Diğer modüllerden gelen hatırlatmalar</summary>' +
        (linked.length ? resultList(linked, 'due') : '') + (subscriptions || '') + '</details>' : '');
  }

  async function agendaRegister(section) {
    if (section === 'bugun' || section === 'uyarilar') return reminderManager();
    if (!agendaRegisters.has(section)) return '';
    const entry = definition('ajanda', section);
    if (!entry) return '';
    const head = heading('ajanda', entry[0]);
    if (!archive.unlocked()) return head + await unlockCard();
    return head + `<div class="inline content-lock">${lockButton()}</div>` + register({ entry, module: 'ajanda', id: section, key: `ajanda/${section}` }, await archive.list(true));
  }

  async function openRecord(id, scope) {
    if (!id || !scope || !context(scope)) return false;
    const entry = (await archive.list(archive.unlocked())).find(record => record.id === id && (record.scope === scope || (isReminder(scope) && isReminder(record.scope))));
    if (!entry) return false;
    const hash = root.location.hash.slice(1);
    const [base, query] = hash.split('?');
    const agenda = scope.startsWith('ajanda/') && agendaRegisters.has(scope.slice(7));
    const target = isReminder(scope) ? reminderScope : scope;
    const matchingRoute = base === target || (isReminder(base) && isReminder(scope));
    if (!matchingRoute || (agenda && !isReminder(scope) && new URLSearchParams(query).get('duzenle') !== '1')) {
      root.bjkNavigate(`${target}?kayit=${encodeURIComponent(id)}${agenda && !isReminder(scope) ? '&duzenle=1' : ''}`);
      return true;
    }
    if (scope.startsWith('saglik/') && entry.values.kisi && kisiOf(entry) !== kisiSec()) {
      root.localStorage.setItem(KISI_KEY, kisiOf(entry));
      root.bjkRender();
      return true;
    }
    const detail = [...root.document.querySelectorAll('[data-content-record-id]')].find(el => el.dataset.contentRecordId === id);
    if (!detail) return false;
    const group = detail.parentElement?.closest('details');
    if (group) group.open = true;
    detail.open = true;
    detail.focus({ preventScroll: true });
    detail.scrollIntoView({ block: 'center', behavior: 'instant' });
    return true;
  }

  function prefillNews(url) {
    const safe = safeLink(url);
    if (!safe) return;
    edits = null;
    newsDraft = { url: safe, date: today() };
  }

  async function relatedItems(records) {
    let trips = await root.TAMGA.seyirStore?.listTrips().catch(() => []) || [];
    const birlesik = root.TAMGA.kunyeBirlesik;
    const esle = birlesik ? birlesik.seyirEsle(records, trips) : null;
    if (esle) trips = trips.filter(trip => !esle.tripKayit.has(trip.id));
    const kayitOgesi = entry => {
      const item = itemFromRecord(entry);
      const ziyaret = item && esle?.kayitTrip.get(entry.id);
      return ziyaret ? { ...item, body: [item.body, 'SEYİR: ' + birlesik.seyirEtiketi(ziyaret)].filter(Boolean).join(' · ') } : item;
    };
    return [
      ...records.map(kayitOgesi).filter(Boolean),
      ...(root.BJKP?.contentSnapshot?.() || []),
      ...trips.map(trip => ({ title: [trip.city, trip.country].filter(Boolean).join(', '), source: 'SEYİR · Ziyaretler', route: root.TAMGA.seyir20?.recordRoute?.(trip.id) || 'seyahat/ziyaretler', date: trip.start, body: [trip.event, trip.notes].filter(Boolean).join(' · ') })),
    ];
  }

  const chronology = rows => rows.filter(row => row.date && row.timeline !== false).sort((a, b) => dates().sortKey(b.date) - dates().sortKey(a.date));
  const upcoming = (rows, start) => rows.filter(row => row.due && row.due >= start).sort((a, b) => (a.due + (a.time || '')).localeCompare(b.due + (b.time || '')));
  const normalize = value => String(value || '').toLocaleLowerCase('tr').normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/ı/g, 'i');
  function search(items, query) {
    const terms = normalize(query).trim().split(/\s+/).filter(Boolean);
    return terms.length ? items.filter(item => {
      const combined = normalize([item.title, item.source, item.date, item.body].join(' '));
      return terms.every(term => combined.includes(term));
    }).slice(0, 50) : [];
  }

  function resultList(items, dateKey = 'date', preview = false) {
    if (!items.length) return empty('Gösterilecek kayıt yok.');
    const locate = item => item.id && item.route === 'finans/harcamalar' ? `<button type="button" class="btn ghost" data-content-action="focus-expense" data-id="${esc(item.id)}">Harcamayı aç</button>` : item.id && context(item.route) ? `<button type="button" class="btn ghost" data-content-action="focus-record" data-key="${esc(item.route)}" data-id="${esc(item.id)}">Kaydı aç</button>` : button(item.route, 'Bölümü aç');
    return `<div class="list content-results">${items.map(item => `<div class="card"><b>${esc(item.title)}</b><p class="small mute">${esc([item.date || item.due ? formatDate(item[dateKey] || item.date) : '', dateKey === 'due' ? item.time : '', item.source].filter(Boolean).join(' · '))}</p>
       ${preview && item.body ? `<p>${esc(item.body.slice(0, 260))}</p>` : ''}${locate(item)}</div>`).join('')}</div>`;
  }

  // VAKANÜVİS · Hayat akışı: bütün tarihli kayıtlar yıl yıl, alana göre renkli ve süzülebilir
  const AKIS_ALAN = [
    ['kariyer', 'Kariyer', '#4cc47f', /^kunye\/(rutbe|meslek|yerler)|^bilge\/kariyer/],
    ['gorev', 'Yurt dışı görevler', '#38b6ff', /^kunye\/gorevler/],
    ['egitim', 'Eğitimler', '#9b7bff', /^kunye\/(egitimler|verdigim|koordinator)/],
    ['ogrenim', 'Öğrenim', '#5b8def', /^kunye\/ogrenim/],
    ['garaj', 'Garaj', '#f0a33a', /^arac|GARAJ/],
    ['seyahat', 'Seyahat', '#3fc6b0', /^seyahat|SEYİR/],
    ['aile', 'Aile ve kişisel', '#ff7aa8', /^ocak|^ajanda\/kronoloji/],
  ];
  const AKIS_ETIKET = { 'kunye/rutbe': 'Rütbe', 'kunye/meslek': 'Görev / atama', 'kunye/yerler': 'Görev yeri', 'kunye/gorevler': 'Yurt dışı görev', 'kunye/egitimler': 'Aldığı eğitim',
    'kunye/verdigim': 'Verdiği eğitim', 'kunye/koordinator': 'Koordinatörlük', 'kunye/ogrenim': 'Öğrenim', 'kunye/toplantilar': 'Toplantı' };
  function hayatAkisi(items) {
    if (!items.length) return empty('Akışta gösterilecek tarihli kayıt yok.');
    const alanOf = it => (AKIS_ALAN.find(([, , , re]) => re.test(it.route || '') || re.test(it.source || '')) || ['diger', 'Diğer', '#9aa6b3'])[0];
    const renk = Object.fromEntries([...AKIS_ALAN.map(a => [a[0], a[2]]), ['diger', '#9aa6b3']]);
    const say = {}; items.forEach(it => { const a = alanOf(it); say[a] = (say[a] || 0) + 1; });
    const tarih = v => { const p = dates().parse(v || ''); if (!p) return String(v || ''); return p.day ? formatDate(v) : p.month ? `${dates().MONTHS[+p.month - 1]} ${p.year}` : String(p.year); };
    const byY = {}; items.forEach(it => { const y = String(it.date).slice(0, 4); (byY[y] = byY[y] || []).push(it); });
    const acik = it => it.id && context(it.route) ? `data-content-action="focus-record" data-key="${esc(it.route)}" data-id="${esc(it.id)}"`
      : it.id && it.route === 'finans/harcamalar' ? `data-content-action="focus-expense" data-id="${esc(it.id)}"` : '';
    const satir = it => { const a = alanOf(it), et = AKIS_ETIKET[it.route] || (it.source || '').split(' · ').pop();
      const donem = it.end ? `${tarih(it.date)} – ${tarih(it.end)}` : tarih(it.date);
      const ic = `<small>${esc(donem)} · ${esc(et)}</small><b>${esc(it.title || '')}</b>${it.body ? `<span>${esc(String(it.body).slice(0, 140))}</span>` : ''}`;
      const at = acik(it);
      return `<div class="ha-olay a-${a}" style="--r:${renk[a]}">${at ? `<button type="button" ${at}>${ic}</button>` : `<a href="#${esc(it.route || '')}">${ic}</a>`}</div>`; };
    const filtre = `<div class="ha-filtre" role="radiogroup" aria-label="Alan"><label><input type="radio" name="ha-f" value="hepsi" checked><span>Tümü <b>${items.length}</b></span></label>${[...AKIS_ALAN.map(a => [a[0], a[1]]), ['diger', 'Diğer']].filter(([k]) => say[k]).map(([k, t]) => `<label><input type="radio" name="ha-f" value="${k}"><span style="--r:${renk[k]}">${t} <b>${say[k]}</b></span></label>`).join('')}</div>`;
    const yillar = Object.keys(byY).sort((a, b) => b - a);
    return `<div class="ha">${filtre}<p class="small mute">${yillar.length} yıl · ${items.length} olay. Bir olaya dokunarak kaydını aç.</p>${yillar.map(y => `<section class="ha-yil"><h3>${y}</h3>${byY[y].map(satir).join('')}</section>`).join('')}</div>`;
  }

  async function withFeed(items) {
    const ext = root.BJKP?.feed ? await root.BJKP.feed(45).catch(() => []) : [];
    return items.concat(ext);
  }

  // VAKANÜVİS · Bugün: bugünün ve önümüzdeki 7 günün özeti
  async function todayView(items) {
    const now = today(), week = new Date(Date.parse(now + 'T00:00:00') + 7 * 864e5);
    const end = new Intl.DateTimeFormat('sv-SE', { dateStyle: 'short' }).format(week);
    const tomorrow = new Intl.DateTimeFormat('sv-SE', { dateStyle: 'short' }).format(new Date(Date.parse(now + 'T00:00:00') + 864e5));
    const dated = items.filter(i => i.due);
    const sortT = rows => rows.sort((a, b) => (a.due + (a.time || '')).localeCompare(b.due + (b.time || '')));
    const todayRows = sortT(dated.filter(i => i.due === now)), tomorrowRows = sortT(dated.filter(i => i.due === tomorrow));
    const late = dated.filter(i => i.due < now && i.kind !== 'tatil' && i.kind !== 'randevu').sort((a, b) => b.due.localeCompare(a.due)).slice(0, 8);
    const weekRows = sortT(dated.filter(i => i.due > tomorrow && i.due <= end));
    const tasks = root.BJKP?.lifeTasks ? root.BJKP.lifeTasks() : [];
    const row = i => `<div class="card content-today"><span class="small mute">${esc(i.time || (i.kind === 'tatil' ? 'tatil' : 'gün boyu'))}</span><b>${esc(i.title)}</b><span class="small mute">${esc(i.source || '')}</span>${i.route ? button(i.route, 'Aç') : ''}</div>`;
    const day = new Intl.DateTimeFormat('tr-TR', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());
    return `<p class="content-day">${esc(day)}</p>
      <h3>Bugün</h3>${todayRows.length ? todayRows.map(row).join('') : empty('Bugün için kayıt yok.')}
      ${late.length ? `<h3>Gecikenler</h3>${late.map(row).join('')}` : ''}
      <h3>Yarın</h3>${tomorrowRows.length ? tomorrowRows.map(row).join('') : empty('Yarın için kayıt yok.')}
      <h3>Bu hafta</h3>${weekRows.length ? weekRows.map(row).join('') : empty('Önümüzdeki günlerde kayıt yok.')}
      ${tasks.length ? `<h3>Açık görevler</h3><div class="list">${tasks.slice(0, 8).map(t => `<div class="card">${esc(t.title)}</div>`).join('')}</div>${button('ajanda/gorevler', 'Görevlere git')}` : ''}`;
  }

  function alerts(items) {
    const now = today();
    const overdue = items.filter(row => row.due && row.due < now).sort((a, b) => b.due.localeCompare(a.due));
    return `<h3>Yaklaşan</h3>${resultList(upcoming(items, now), 'due')}${overdue.length ? '<h3>Geçmiş tarihli</h3>' + resultList(overdue, 'due') : ''}`;
  }

  function measurementHistory(entries, key) {
    const groups = new Map();
    for (const { values } of entries.filter(row => row.scope === key && row.values.date && row.values.value)) {
      const name = `${normalize(values.title).trim()}|${normalize(values.unit).trim()}`;
      if (!groups.has(name)) groups.set(name, []);
      groups.get(name).push(values);
    }
    const sets = [...groups.values()].filter(group => group.length > 1);
    if (!sets.length) return '';
    return `<h3>Tarihsel görünüm</h3><div class="list content-list">${sets.map(group => {
      group.sort((a, b) => b.date.localeCompare(a.date));
      return `<details class="card content-record" open><summary>${esc([group[0].title, group[0].unit].filter(Boolean).join(' · '))} <span class="small mute">son: ${esc(group[0].value)}</span></summary>${trendChart(group)}
        <div class="tbl"><table><thead><tr><th>Tarih</th><th>Değer</th></tr></thead><tbody>
          ${group.map(row => `<tr><td>${esc(formatDate(row.date))}</td><td>${esc(row.value)}</td></tr>`).join('')}</tbody></table></div></details>`;
    }).join('')}</div>`;
  }

  // Ölçüm ve tahlil grafiği: tarih sırasıyla çizgi; "130/85" gibi değerler iki çizgi; rapordaki aralık gölge bant
  function trendChart(group) {
    const pts = group.slice().sort((a, b) => a.date.localeCompare(b.date)).map(r => {
      const nums = String(r.value).replace(',', '.').match(/-?\d+(?:\.\d+)?/g) || [];
      return { d: Date.parse(String(r.date).length === 10 ? r.date + 'T00:00:00' : r.date), a: +nums[0], b: String(r.value).includes('/') && nums[1] != null ? +nums[1] : null, range: r.range };
    }).filter(p => Number.isFinite(p.a) && Number.isFinite(p.d));
    if (pts.length < 2) return '';
    const W = 320, H = 120, P = 14, vals = pts.flatMap(p => p.b != null ? [p.a, p.b] : [p.a]);
    const rg = String(pts[pts.length - 1].range || '').replace(/,/g, '.').match(/(\d+(?:\.\d+)?)\s*[-–]\s*(\d+(?:\.\d+)?)/);
    if (rg) vals.push(+rg[1], +rg[2]);
    let lo = Math.min(...vals), hi = Math.max(...vals); if (hi === lo) { hi += 1; lo -= 1; } const pad = (hi - lo) * .12; lo -= pad; hi += pad;
    const d0 = pts[0].d, d1 = pts[pts.length - 1].d || d0 + 1;
    const X = d => P + (d1 === d0 ? 0 : (d - d0) / (d1 - d0)) * (W - 2 * P), Y = v => H - P - (v - lo) / (hi - lo) * (H - 2 * P);
    const line = key => pts.filter(p => p[key] != null).map((p, i) => `${i ? 'L' : 'M'}${X(p.d).toFixed(1)} ${Y(p[key]).toFixed(1)}`).join(' ');
    const dots = key => pts.filter(p => p[key] != null).map(p => `<circle cx="${X(p.d).toFixed(1)}" cy="${Y(p[key]).toFixed(1)}" r="3"/>`).join('');
    const band = rg ? `<rect x="${P}" y="${Y(+rg[2]).toFixed(1)}" width="${W - 2 * P}" height="${Math.max(1, Y(+rg[1]) - Y(+rg[2])).toFixed(1)}" class="tc-band"/>` : '';
    const two = pts.some(p => p.b != null);
    return `<svg class="trend" viewBox="0 0 ${W} ${H}" role="img" aria-label="Değişim grafiği">${band}
      <path d="${line('a')}" class="tc-a"/><g class="tc-a-d">${dots('a')}</g>${two ? `<path d="${line('b')}" class="tc-b"/><g class="tc-b-d">${dots('b')}</g>` : ''}
      <text x="${P}" y="11" class="tc-t">${esc(String(Math.round(hi)))}</text><text x="${P}" y="${H - 3}" class="tc-t">${esc(String(Math.round(lo)))}</text></svg>
      ${rg ? '<p class="small mute">Gölgeli alan rapordaki referans aralığı.</p>' : ''}`;
  }

  // SAĞLIK · İlaç programı: bugün alınacaklar (işaretler yalnız bu cihazda, gün gün)
  function medSchedule(records) {
    const k = kisiSec(), today = new Date().toISOString().slice(0, 10), KEY = 'tamga:ilac:' + k + ':' + today;
    let taken = []; try { taken = JSON.parse(root.localStorage.getItem(KEY) || '[]'); } catch (e) { }
    const meds = records.filter(r => r.scope === 'saglik/ilaclar' && kisiOf(r) === k && (ilacTekrar(r.values) || !r.values.repeat || !r.values.due || r.values.due === today)).sort((a, b) => String(ilacSaat(a.values) || '99').localeCompare(String(ilacSaat(b.values) || '99')));
    if (!meds.length) return `<div class="card"><b>${k === 'Ben' ? 'Kayıtlı ilacın' : 'Zeynep için kayıtlı ilaç'} yok</b><p class="small mute">İlaçlar bölümünden ekle; saati yazılanlar burada sırayla görünür.</p><button type="button" class="btn ghost" data-go="saglik/ilaclar">İlaçlara git</button></div>`;
    const n = meds.filter(m => taken.includes(m.id)).length;
    return `<div class="card"><div class="bebek-bar"><span style="width:${n / meds.length * 100}%"></span></div><div class="crow tot"><span>Bugün</span><b>${n} / ${meds.length} alındı</b></div></div>
      <div class="ilac-list">${meds.map(m => { const on = taken.includes(m.id); return `<button type="button" class="card ilac${on ? ' alindi' : ''}" data-content-action="ilac" data-key="${KEY}" data-id="${esc(m.id)}" aria-pressed="${on}">
        <span class="ilac-saat">${esc(ilacSaat(m.values) || '—')}</span><span class="ilac-ad"><b>${esc(m.values.title)}</b><small>${esc([m.values.repeat, m.values.instructions].filter(Boolean).join(' · '))}</small></span><span class="ilac-tik" aria-hidden="true">${on ? '✓' : ''}</span></button>`; }).join('')}</div>
      <p class="note">Bu liste reçetedeki kullanım notunu gösterir; doz ya da saat değişikliğini doktorunla konuş.</p>`;
  }

  // SAĞLIK · Doktor özeti: seçili kişi için ilaçlar, son ölçümler ve tahliller; kopyalanabilir metin
  function doctorSummary(records) {
    const k = kisiSec(), mine = sc => records.filter(r => r.scope === sc && kisiOf(r) === k).map(r => r.values);
    const last = sc => { const m = new Map(); mine(sc).filter(v => v.date).sort((a, b) => b.date.localeCompare(a.date)).forEach(v => { const key = (v.title + '|' + (v.unit || '')).toLowerCase(); if (!m.has(key)) m.set(key, v); }); return [...m.values()]; };
    const meds = mine('saglik/ilaclar'), olc = last('saglik/olcumler'), tah = last('saglik/tahliller');
    const L = [`Hasta: ${k === 'Ben' ? 'İbrahim Yılmaz' : 'Zeynep Yılmaz'}`, `Tarih: ${new Date().toLocaleDateString('tr-TR')}`, ''];
    L.push('Kullandığı ilaçlar:', ...(meds.length ? meds.map(v => `- ${v.title}${v.instructions ? ' (' + v.instructions + ')' : ''}${v.time ? ', ' + v.time : ''}`) : ['- Kayıt yok']), '');
    L.push('Son ölçümler:', ...(olc.length ? olc.map(v => `- ${v.title}: ${v.value}${v.unit ? ' ' + v.unit : ''} (${formatDate(v.date)})`) : ['- Kayıt yok']), '');
    L.push('Son tahliller:', ...(tah.length ? tah.map(v => `- ${v.title}: ${v.value}${v.unit ? ' ' + v.unit : ''}${v.range ? ' [ref: ' + v.range + ']' : ''} (${formatDate(v.date)})`) : ['- Kayıt yok']), '', 'Doktora sorularım:', '- ');
    return `<p class="small mute">${k} için kayıtlardan hazırlandı. Muayeneden önce soruları ekle, kopyala ya da metin dosyası olarak kaydet. Metin telefondan yalnız sen paylaşırsan çıkar.</p>
      <div class="card"><textarea rows="16" class="ozet-metin" aria-label="Doktor özeti">${esc(L.join('\n'))}</textarea>
      <div class="inline"><button type="button" class="btn" data-content-action="kopyala">Kopyala</button><button type="button" class="btn ghost" data-content-action="export-text" data-name="TAMGA-Doktor-ozeti-${k}.txt">Metin dosyası</button></div></div>`;
  }

  function career(records) {
    const rows = records.filter(row => row.scope === 'bilge/kariyer').map(row => row.values).sort((a, b) => dates().sortKey(b.date) - dates().sortKey(a.date));
    return rows.map(row => [row.title, [row.kind, row.institution, row.place].filter(Boolean).join(' · '),
      [row.date && formatDate(row.date), row.end && formatDate(row.end)].filter(Boolean).join(' – '), row.note].filter(Boolean).join('\n')).join('\n\n');
  }

  function draft() {
    return `<form class="card content-form" data-content-action="draft">
      <p class="small mute">Yerel belge notlarından ya da yapıştırdığın metinden kısa bir özet ve düzenlenebilir taslak oluştur.</p>
      <div class="field"><label for="content-draft-title">Taslak başlığı</label><input id="content-draft-title" name="title" maxlength="150" required></div>
      <div class="field"><label for="content-draft-query">Belge arama sözcükleri</label><input id="content-draft-query" name="query" maxlength="140"></div>
      <div class="field"><label for="content-draft-source">Özetlenecek ek metin</label><textarea id="content-draft-source" name="source" rows="5" maxlength="24000"></textarea></div>
      <button type="submit" class="btn">Yazı taslağını oluştur</button>${status}<textarea rows="12" aria-label="Düzenlenebilir taslak" data-content-output hidden></textarea><button type="button" class="btn ghost" data-content-action="export-text" data-name="TAMGA-Taslak.txt" hidden>Metin dosyasını kaydet</button>
    </form>`;
  }

  function makeDraft(title, source, documents) {
    const text = source.trim() || documents.slice(0, 5).map(doc => doc.excerpt).filter(Boolean).join('\n');
    const intro = typeof Intl.Segmenter === 'function' ? [...new Intl.Segmenter('tr', { granularity: 'sentence' }).segment(text)].slice(0, 4).map(part => part.segment.trim()).filter(Boolean) : [text.slice(0, 800)].filter(Boolean);
    const references = documents.slice(0, 5).map(doc => `• ${doc.title}${doc.body ? `\n  ${doc.body.slice(0, 400)}` : ''}`);
    return [title, 'Özet\n' + (intro.join('\n') || (references.length ? 'Konuya ilişkin kayıtlar aşağıda listelenmiştir.' : '[Kısa konu özeti]')),
      'İlgili kayıtlar\n' + (references.join('\n') || '[Kaynak veya belge adı]'), 'Değerlendirme\n[Görüş ve sonraki adımlar]'].join('\n\n');
  }

  function vaultCard(backup) {
    const text = backup ? 'Android şifre kasasının menüsünden şifreli yedeği dışa aktarabilir veya geri yükleyebilirsin.' : 'Şifre kasası Android telefonunda ana parola veya parmak iziyle açılır.';
    return `<div class="card"><p>${text}</p>${root.Android?.openVault ? '<button type="button" class="btn" data-p="vault">Şifre kasasını aç</button>' : ''}</div>`;
  }

  function backupCard() {
    return `${root.TAMGA.yedek ? root.TAMGA.yedek.durumKarti() : ''}<div class="card content-backup"><h3>Şifreli yerel arşiv</h3>
      <p class="small mute">Yerel şifreli kayıtları ve eklerini yedekle. Aynı arşivden geri yüklemede cihazdaki kayıtlar korunur.</p>
      <button type="button" class="btn ghost" data-content-action="backup">Şifreli yedeği dışa aktar</button>${status}
      <form class="content-form" data-content-action="restore">
        <div class="field"><label for="content-backup-file">Yedek dosyası</label><input id="content-backup-file" name="backup" type="file" accept=".tamgayerel,application/octet-stream" required><small>En çok 64 MB.</small></div>
        <div class="field"><label for="content-backup-password">Yedek parolası</label><input id="content-backup-password" name="password" type="password" autocomplete="current-password" required></div>
        <button type="submit" class="btn">Arşivi geri yükle</button>${status}</form></div>`;
  }

  // 2.27: çekmecede tek satırda birleşen kardeş sayfalar arasında sekme
  const KARDES_SEKME = { kunye: [[['egitimler', 'Aldığım'], ['verdigim', 'Verdiğim']], [['meslek', 'Görev ve atamalar'], ['yerler', 'Görev yerleri']]] };
  function kardesSekme(module, id) {
    const grup = (KARDES_SEKME[module] || []).find(g => g.some(([x]) => x === id));
    return grup ? `<div class="kardes-sekme" role="tablist">${grup.map(([x, ad]) => `<button type="button" role="tab" class="chip" data-go="${module}/${x}" aria-selected="${x === id}"${x === id ? ' aria-current="page"' : ''}>${root.TAMGA.oda30?.sectionIcon(route(module, x)) || ""}<span>${esc(ad)}</span></button>`).join('')}</div>` : '';
  }
  async function render(module, id) {
    const entry = definition(module, id);
    if (!entry) return '';
    const [title, kind, spec] = entry;
    const head = heading(module, title) + kardesSekme(module, id) +
      (module === 'ajanda' && id === 'kronoloji' ? '<div class="kardes-sekme"><button type="button" class="chip" data-go="akis?gorunum=yasam">‹ YADİGÂR · Yaşam akışı</button></div>' : '');
    const ctx = { entry, module, id, key: route(module, id) };
    if (kind === 'ulak') return head + root.TAMGA.ulak.view(id);
    if (kind === 'news') return root.BJKP.gundem('bulten');
    if (kind === 'market') return head + await root.BJKP.piyasa();
    if (kind === 'navigation') return head + root.TAMGA.yol.render();
    if (kind === 'xFollow') return head + await root.TAMGA.xFollow.render('ahval');
    if (kind === 'bulletinArchive') return head + await root.BJKP.gundem('arsiv');
    if (kind === 'finance' && module === 'finans' && id === 'odemeler') return await root.BJKP.finans(id) + projection();
    if (kind === 'finance' && module === 'finans' && id === 'hesaplar') {
      const sub = { entry: definition('finans', 'varliklar'), module: 'finans', id: 'varliklar', key: 'finans/varliklar' };
      let extra = '<h2>Varlıklar, alacaklar ve borçlar</h2><p class="small mute">Bankada görünmeyen kalemler: verilen borçlar, alacaklar, altın, Türkiye bakiyeleri. Yalnız bu cihazda, şifreli tutulur.</p>';
      if (!archive.unlocked()) extra += await unlockCard();
      else { const records = await archive.list(true); extra += `<div class="inline content-lock">${lockButton()}</div>` + portfolio(records, sub.key) + register(sub, records); }
      return await root.BJKP.finans(id) + extra;
    }
    if (kind === 'finance') return root.BJKP.finans(id);
    if (kind === 'financeStats') return head + await root.BJKP.finans('analiz');
    if (kind === 'garage') return root.BJKP.arac(id);
    if (kind === 'calendar') {
      const params = new URLSearchParams(root.location.hash.split('?')[1]);
      const calendar = await root.BJKP.ajanda();
      if (['yeni', 'taslak', 'randevu'].some(key => params.has(key))) return calendar;
      const day = params.get('gun');
      const reminders = day ? (await homeReminders().catch(() => [])).filter(item => item.due === day) : [];
      const tasks = day === today() ? root.BJKP.lifeTasks() : [];
      const subscriptions = day ? await root.TAMGA.bankStatement?.agendaPanel({ day }) : '';
      return calendar + (reminders.length ? '<h3>Hatırlatmalar</h3>' + resultList(reminders, 'due') : '') +
        (tasks.length ? '<h3>Açık görevler</h3><div class="list">' +
          tasks.map(task => '<div class="card">' + esc(task.title) + '</div>').join('') +
          button('ajanda/gorevler', 'Görevleri aç') + '</div>' : '') +
        await calendarFixtures() + (params.has('ay') ? '' : await pregnancyAgenda(day)) +
        (subscriptions ? '<section class="card fin-abonelik-agenda" data-subscription-agenda>' + subscriptions + '</section>' : '');
    }
    if (kind === 'notes') return root.BJKP.notlar();
    if (kind === 'life') return root.TAMGA.life(spec || module);
    if (kind === 'drive') return root.BJKP.kasa();
    if (kind === 'vault') return head + vaultCard(false);
    if (kind === 'suggestions') return head + (root.BJKP?.oneriler ? await root.BJKP.oneriler() : empty('Öneriler yüklenemedi.'));
    if (kind === 'vaultBackup') return head + backupCard() + vaultCard(true) +
      `<div class="card" style="margin-top:12px"><h3>SEYİR arşivi</h3><p class="small mute">Seyahat ziyaretleri, harita ve fotoğrafların yedeği ayrı dosyaya alınır.</p>${button('seyahat/yedek', 'SEYİR yedeğini al veya geri yükle')}</div>`;
    if (kind === 'seyir') return root.TAMGA.seyir.view(id);
    if (kind === 'projection') return head + projection() + button('finans/odemeler', 'Bu ay');

    if (kind === 'newsArchive') return head + gundemKaynak() + '<h3>Haber kaydet</h3>' + register(ctx, await archive.list());

    const additional = kind === 'documents' ? `<div class="inline">${button('kasa/drive', 'Google Drive belgeleri')}${button('belgeler', 'Belge kontrol listesi')}</div>` :
      kind === 'carMaintenance' ? `<div class="inline">${button('arac/bakim-drive', 'Drive bakım kayıtları')}</div>` :
      ctx.key === 'bilge/dokumantasyon' && root.BJKP?.raporlar ? await root.BJKP.raporlar() + '<h3>Mesleki belgeler</h3>' : '';
    if (kind === 'devletKapisi') return head + await devletKapisi();
    if (kind === 'seulRadar') return head + (root.TAMGA.seulRadar ? await root.TAMGA.seulRadar.gorunum() : '');
    if (kind === 'onThisDay') return head + (root.TAMGA.tarihteBugun ? root.TAMGA.tarihteBugun() : '');
    if (kind === 'healthConnect') return head + (root.TAMGA.aktivite ? root.TAMGA.aktivite() : '');
    if (!spec?.public && !archive.unlocked()) {
      if (kind === 'alerts' || kind === 'timeline' || kind === 'today') {
        const views = await relatedItems(await archive.list());
        if (kind === 'today') return head + await todayView(await withFeed(views)) + '<p class="small mute">Şifreli kayıtlarındaki tarihleri de görmek için arşivi aç.</p>' + await unlockCard();
        return head + (kind === 'alerts' ? alerts(await withFeed(views)) : hayatAkisi(chronology(views))) + '<p class="small mute">Rütbe, görev ve eğitimlerin de akışta görünmesi için arşivi aç.</p>' + await unlockCard();
      }
      if (kind === 'assistant') return head + await assistantView([]) + '<p class="small mute" style="margin-top:12px">Hafızayı ve şifreli kayıtlarını (belgeler, OCAK, rehber) da kullanması için arşivi aç.</p>' + await unlockCard();
      if (kind === 'pregnancy' || kind === 'pregnancyHealth') return head + '<div class="card"><h3>Gebelik sayacı</h3><p class="small mute">Gebelik bilgileri sağlık verisi olduğu için şifreli tutulur. Sayacı ve kontrol takvimini görmek için arşivi aç.</p></div>' + await unlockCard();
      const garage = kind === 'carMaintenance' ? await root.BJKP?.garajBakim?.() || '' : '';
      return head + garage + additional + await unlockCard();
    }

    let records = await archive.list(!spec?.public);
    rutbeCache = records.filter(r => r.scope === 'kunye/rutbe').map(r => r.values);
    let tekrarKarti = '';
    if (ctx.module === 'kunye' || kind === 'timeline') {
      records = await kunyeGoc(records);
      const birlesik = root.TAMGA.kunyeBirlesik?.tekillestir(records);
      if (birlesik) {
        records = birlesik.kayitlar;
        kunyeTekrar = birlesik.tekrarlar;
        if (ctx.module === 'kunye' && kunyeTekrar.length) tekrarKarti = `<div class="card kunye-tekrar"><b>${kunyeTekrar.length} kayıt tekrar ediyordu</b><p class="small mute">Aynı rütbe, görev ya da eğitimin tekrarları tek kayıtta gösteriliyor; eksik alanlar birbirinden tamamlandı.</p>
          <details><summary>Hangileri?</summary><ul class="small">${kunyeTekrar.map(t => `<li>${esc(t.birlesik.title)} · ${esc(t.birlesik.date || '')} <span class="mute">(${t.sil.length + 1} kayıt)</span></li>`).join('')}</ul></details>
          <button type="button" class="btn ghost" data-content-action="kunye-birlestir">Arşivde de tek kayda indir</button><p class="small" role="status"></p></div>`;
      }
    }
    let content = (spec?.public ? '' : `<div class="inline content-lock">${lockButton()}</div>`) + tekrarKarti;
    if (kind === 'carMaintenance') content = (await root.BJKP?.garajBakim?.(records) || '') + content;
    if (kind === 'pregnancyHealth') return head + content + pregnancyHealth(records);
    if (ctx.module === 'saglik' && (spec?.fields?.some(f => f.key === 'kisi') || ['medSchedule', 'doctorSummary'].includes(kind))) { const k = kisiSec(); records = records.filter(r => r.scope !== ctx.key || kisiOf(r) === k); content = kisiBar() + content; }
    if (ctx.key === 'saglik/tahliller' && root.BJKP?.tahlilPanel) { try { content += await root.BJKP.tahlilPanel(kisiSec()); } catch (e) { } }
    if (kind === 'search') content += `<form class="card content-form" data-content-action="search">
        <p class="small mute">Cihazındaki kayıtlar ve bu oturumda açılmış bölümler içinde ara.</p>
        <div class="field"><label for="content-query">Aranacak sözcükler</label><input id="content-query" name="query" required maxlength="180"></div>
        <button type="submit" class="btn">Ara</button>${status}<div data-content-results></div></form>`;
    else if (kind === 'draft') content += draft();
    else if (kind === 'assistant') content += await assistantView(records);
    else {
      if (kind === 'portfolio') content += portfolio(records, ctx.key);
      if (ctx.module === 'kasa' && id === 'belgeler') content += expiries(records);
      if (ctx.key === 'ocak/hazirlik') content += babyPrep(records, ctx.key);
      if (kind === 'tripPlan') content += tripPlans(records, ctx.key);
      if (kind === 'feed') content += feedView(spec.feed);
      if (kind === 'cvBuilder') { content += cvBuilder(records); return head + additional + content; }
      if (kind === 'lifeTimeline') { content += lifeTimeline(records); return head + additional + content; }
      if (kind === 'kunyeImport') { content += kunyeImport(records); return head + additional + content; }
      if (kind === 'medSchedule') { content += medSchedule(records); return head + additional + content; }
      if (kind === 'doctorSummary') { content += doctorSummary(records); return head + additional + content; }
      if (ctx.key === 'saglik/olcumler') content += `<div class="chips olcum-hazir">${[['Tansiyon', 'mmHg', 'ör. 128/82'], ['Nabız', 'atım/dk'], ['Kilo', 'kg'], ['Kan şekeri', 'mg/dL'], ['Ateş', '°C']].map(([t, u]) => `<button type="button" class="chip" data-content-action="oneri-doldur" data-key="${ctx.key}" data-title="${t}" data-unit="${u}">+ ${t}</button>`).join('')}</div>`;
      if (kind === 'pregnancy') content += pregnancy(records) + (root.BJKP?.ocakPay ? root.BJKP.ocakPay(records.filter(r => r.scope === ctx.key)) : '');
      if (kind === 'cooperation') content += cooperation(records, ctx.key);
      if (kind === 'directory') content += directory(records, ctx.key);
      if (kind === 'alerts') content += alerts(await withFeed(await relatedItems(records)));
      if (kind === 'today') return head + `<div class="inline content-lock">${lockButton()}</div>` + await todayView(await withFeed(await relatedItems(records)));
      if (kind === 'timeline') content += hayatAkisi(chronology(await relatedItems(records)));
      if (ctx.module === 'kunye' && root.TAMGA.kunyeGorunum) {
        const seyirPanel = id === 'gorevler' || id === 'toplantilar' ? await seyirMesleki(records, id) : '';
        content += kunyeUst(id, records).replace(/(<h3>(?:Rütbe kayıtları|Kayıtlar)<\/h3>)$/, seyirPanel + '$1') + (/(<h3>(?:Rütbe kayıtları|Kayıtlar)<\/h3>)$/.test(kunyeUst(id, records)) ? '' : seyirPanel);
      }
      if (ctx.module === 'saglik' && ['tahliller', 'olcumler'].includes(id)) content += measurementHistory(records, ctx.key);
      if (kind === 'career') content += '<div class="inline"><button type="button" class="btn ghost" data-content-action="cv">Özgeçmişi hazırla</button></div><textarea rows="12" aria-label="Düzenlenebilir özgeçmiş" data-content-output hidden></textarea><button type="button" class="btn ghost" data-content-action="export-text" data-name="TAMGA-Ozgecmis.txt" hidden>Metin dosyasını kaydet</button>';
      content += register(ctx, records);
    }
    return head + additional + content;
  }

  function validate(spec, fields) {
    const values = {};
    for (const item of spec.fields) {
      const value = String(fields.get(item.key) ?? '').trim();
      if (item.required && !value) throw Error(`${item.label} alanını doldur.`);
      if (value && item.type === 'url' && !safeLink(value)) throw Error('Geçerli bir web bağlantısı gir.');
      if (value && item.type === 'date' && !dates().parse(value)?.day) throw Error('Geçerli bir tarih gir.');
      if (value && item.type === 'donem' && !dates().parse(value)) throw Error(`${item.label}: yıl (2024), yıl-ay (2024-07) ya da tam tarih (2024-07-15) gir.`);
      if (value && item.type === 'number' && (!Number.isFinite(Number(value)) || Number(value) < (item.min ?? -Infinity) || Number(value) > (item.max ?? Infinity))) throw Error(`${item.label} geçerli aralıkta olmalı.`);
      if (value && item.type === 'select' && !item.options.includes(value)) throw Error(`${item.label} için listeden seçim yap.`);
      if (value.length > (item.type === 'textarea' ? 24000 : 2048)) throw Error(`${item.label} alanı çok uzun.`);
      values[item.key] = value;
    }
    return values;
  }

  function showOutput(element, value) {
    element.hidden = false;
    element.value = value;
    element.focus();
    if (element.nextElementSibling?.dataset.contentAction === 'export-text') element.nextElementSibling.hidden = false;
  }

  async function save(form, fields) {
    const ctx = context(form.dataset.key);
    const spec = ctx?.key === oldReminderScope ? context(reminderScope).entry[2] : ctx?.entry[2];
    if (!spec?.fields) return;
    const values = validate(spec, fields);
    if (ctx.key === 'ocak/gebelik' && !values.lmp && !values.edd) throw Error('Son adet tarihini veya tahmini doğum tarihini gir.');
    const pickFile = key => { const f = fields.get(key); return f && f.size ? f : null; };
    const file = spec.files ? (pickFile('attachment') || pickFile('attachmentCamera')) : null;
    if (ctx.key === 'bilge/dokumantasyon' && !values.note && file?.size && /\.(?:txt|md|csv)$/i.test(file.name)) {
      values.note = (await file.slice(0, 96000).text()).slice(0, 24000);
    }
    const records = await archive.list(!spec.public);
    const previous = form.dataset.id ? records.find(row => row.id === form.dataset.id && row.scope === ctx.key) : null;
    if (form.dataset.id && (!previous || previous.revision !== Number(form.dataset.revision))) throw Error('Kayıt değişmiş. Yenileyip yeniden dene.');
    await archive.save({ scope: ctx.key, values }, previous, { encrypted: !spec.public,
      file, removeAttachment: fields.get('removeAttachment') === 'on' });
    if (values.due || previous?.values.due) root.TAMGA.widget?.gonder?.(true);
    if (ctx.key === 'gundem/arsiv' && !previous) newsDraft = null;
    // Gebelik randevusu kaydedilince ana takvime de aktarılır
    if (ctx.key === 'saglik/gebelik-randevu' || ctx.key === 'ocak/kontroller') root.TAMGA.boruMotor?.takvimEsitle?.(true).then(n => n && root.TAMGA.toast?.('Randevu VAKANÜVİS takvimine de eklendi')).catch(() => {});
    edits = null;
    root.bjkRender();
  }

  async function submit(event) {
    const form = event.target.closest('form[data-content-action]');
    if (!form) return;
    event.preventDefault();
    const data = new FormData(form);
    if (form.dataset.contentAction === 'kunye-onizle') {
      const file = data.get('dosya');
      const feedback = form.querySelector('[role="status"]');
      try {
        if (file?.size > 500_000) throw Error('KÜNYE aktarım dosyası en fazla 500 KB olabilir.');
        aktarTaslak = file?.size ? await file.text() : String(data.get('metin') || '');
        aktarListe = aktarCoz(aktarTaslak);
      } catch (error) {
        feedback.textContent = error.message || 'Dosya okunamadı.';
        return;
      }
      await root.bjkRender(); return;
    }
    if (form.dataset.contentAction === 'cv-ayar') {
      try { root.localStorage.setItem('tamga:cv:v1', JSON.stringify({ parts: data.getAll('parts'), lang: data.get('lang') || 'tr', notes: data.get('notes') === 'on' })); } catch (e) { }
      await root.bjkRender(); return;
    }
    const feedback = form.querySelector('[role="status"]');
    const button = form.querySelector('button[type="submit"]');
    if (button.disabled) return;
    button.disabled = true;
    feedback.textContent = '';
    try {
      switch (form.dataset.contentAction) {
        case 'save': await save(form, data); break;
        case 'seyir-mesleki': await seyirMeslekiKaydet(form, data); break;
        case 'restore': {
          const count = await archive.restoreBackup(data.get('backup'), data.get('password'));
          form.reset();
          feedback.textContent = `${count} şifreli kayıt eklendi.`;
          break;
        }
        case 'unlock': {
          const password = String(data.get('password'));
          const create = form.dataset.create === 'true';
          if (create && password !== data.get('confirmation')) throw Error('Parolalar eşleşmiyor.');
          await archive.unlock(password, create);
          form.reset();
          root.bjkRender();
          break;
        }
        case 'projection': {
          const months = Number(data.get('months'));
          const result = Number(data.get('balance')) + months * Number(data.get('contribution'));
          if (!Number.isInteger(months) || months < 1 || months > 600 || !Number.isFinite(result)) throw Error('Tutarları ve ay sayısını kontrol et.');
          feedback.textContent = `${months} ay sonunda ${fmt(result)} ${data.get('currency')}`;
          break;
        }
        case 'search': {
          const items = await relatedItems(await archive.list(true));
          if (!archive.unlocked()) break;
          form.querySelector('[data-content-results]').innerHTML = resultList(search(items, data.get('query')), 'date', true);
          break;
        }
        case 'ask': {
          const q = String(data.get('q')).trim(); if (!q) break;
          const generation = AI.generation;
          const box = root.document.querySelector('[data-ai-chat]');
          const paint = () => { if (box) box.innerHTML = chatHtml(); };
          if (!AI.log.length && box) box.innerHTML = '';
          AI.log.push({ role: 'user', text: q }); paint(); form.reset();
          const records = await archive.list(archive.unlocked());
          let m;
          if (/^hatırla\s*:/i.test(q)) {
            if (!archive.unlocked()) throw Error('Hafızaya eklemek için önce şifreli arşivi aç.');
            await archive.save({ scope: 'bilge/arama', values: { title: q.replace(/^hatırla\s*:\s*/i, '').slice(0, 180), note: '', date: today() } }, null, { encrypted: true });
            m = { role: 'bot', text: 'Hafızama ekledim.' };
          } else if (/^öneri\s*:/i.test(q)) {
            await root.BJKP.addOneri({ bolum: 'Genel / arayüz', baslik: q.replace(/^öneri\s*:\s*/i, '').slice(0, 120), aciklama: q.replace(/^öneri\s*:\s*/i, ''), oncelik: 2 });
            m = { role: 'bot', text: 'Öneriyi kaydettim; pazar akşamı Claude’a aktarılacak.' };
          } else {
            feedback.textContent = 'BÖRÜ düşünüyor…';
            try { const r = await assistantAnswer(q, records.filter(row => !row.scope.startsWith('saglik/gebelik') && row.scope !== 'ocak/gebelik')); m = { role: 'bot', text: r.text, hits: r.hits, context: AI.last.context, claude: true, hard: r.hard }; }
            catch (err) { m = { role: 'bot', text: 'Cihaz içi BÖRÜ yanıt veremedi (' + (err.message || err) + ').', context: AI.last?.context || '', claude: true, hard: true }; }
            feedback.textContent = '';
          }
          if (generation === AI.generation) { AI.log.push(m); paint(); }
          break;
        }
        case 'draft': {
          const entries = (await archive.list(true)).filter(row => ['bilge/dokumantasyon', 'bilge/kariyer'].includes(row.scope)).map(itemFromRecord);
          if (!archive.unlocked()) break;
          showOutput(form.querySelector('[data-content-output]'), makeDraft(data.get('title'), data.get('source'), search(entries, data.get('query'))));
          break;
        }
      }
    } catch (error) { feedback.textContent = error.message || 'İşlem tamamlanamadı.'; }
    finally { button.disabled = false; }
  }

  async function download(blob, name) {
    if (root.Android?.isApp?.()) {
      if (!root.TAMGA.localDownloads) throw Error('Dosyayı indirmek için güncel TAMGA sürümü gerekir.');
      return root.TAMGA.localDownloads(blob, name);
    }
    const object = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = object;
    a.download = name;
    document.body.append(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(object), 30000);
  }

  async function click(event) {
    const target = event.target.closest('button[data-content-action]');
    if (!target) return;
    const { contentAction: action, key, id } = target.dataset;
    const feedback = target.closest('.content-record, .content-backup')?.querySelector('[role="status"]');
    try {
      if (action === 'focus-record') { await openRecord(id, key); return; }
      if (action === 'focus-expense') { root.BJKP?.openExpense(id); return; }
      if (action === 'ilac') {
        let L = []; try { L = JSON.parse(root.localStorage.getItem(key) || '[]'); } catch (e) { }
        L = L.includes(id) ? L.filter(x => x !== id) : L.concat(id);
        try { root.localStorage.setItem(key, JSON.stringify(L)); } catch (e) { }
        await root.bjkRender(); return;
      }
      if (action === 'kunye-ornek') { const t = target.closest('form').querySelector('textarea'); if (t && !t.value.trim()) t.value = AKTAR_ORNEK; return; }
      if (action === 'kunye-temizle') { aktarListe = null; await root.bjkRender(); return; }
      if (action === 'kunye-birlestir') {
        const st = target.parentElement.querySelector('[role="status"]');
        const n = kunyeTekrar.reduce((t, x) => t + x.sil.length, 0);
        if (!kunyeTekrar.length || !root.confirm(`${n} tekrar kaydı, eksik bilgileri ana kayda aktarılarak arşivden kaldırılacak. Günlük Drive yedeğinde önceki hâli durur. Devam edilsin mi?`)) return;
        target.disabled = true;
        try {
          for (const t of kunyeTekrar) {
            await archive.save({ ...t.tut, values: t.birlesik }, t.tut, { encrypted: t.tut.encrypted !== false });
            for (const r of t.sil) if (!r.attachment) await archive.remove(r); // ekli belgesi olan tekrar silinmez
          }
          kunyeTekrar = [];
          await root.bjkRender();
        } catch (e) { if (st) st.textContent = 'Birleştirilemedi: ' + (e.message || e); target.disabled = false; }
        return;
      }
      if (action === 'kunye-kaydet') {
        target.disabled = true;
        const records = await archive.list(true); let n = 0;
        for (const x of (aktarListe || [])) {
          if (x.hata || ayniKayit(records, x.tur, x.v)) continue;
          const v = Object.fromEntries(Object.entries(x.v).filter(([, val]) => val !== ''));
          records.push(await archive.save({ scope: 'kunye/' + x.tur, values: v }, null, { encrypted: true })); n++;
        }
        aktarListe = null; aktarTaslak = '';
        await root.bjkRender();
        const st = document.querySelector('.kc-aktar [role="status"]'); if (st) st.textContent = `${n} kayıt eklendi. Kariyer çizelgesi güncellendi.`;
        return;
      }
      if (action === 'cv-word') {
        const t = document.querySelector('.cv-metin'); if (!t) return;
        const html = '<html><head><meta charset="utf-8"><style>body{font-family:Calibri,Arial,sans-serif;font-size:11pt;line-height:1.4}h1{font-size:20pt;margin:0}h2{font-size:12pt;color:#8c6a2a;border-bottom:1px solid #c9a25a;margin-top:14pt}</style></head><body>' +
          t.value.split('\n').map((l, i) => { const x = esc(l); if (i === 0) return '<h1>' + x + '</h1>'; if (/^[A-ZÇĞİÖŞÜ ]{4,}$/.test(l.trim()) && i > 1) return '<h2>' + x + '</h2>'; return x ? '<p style="margin:2pt 0">' + x + '</p>' : ''; }).join('') + '</body></html>';
        await download(new Blob(['\ufeff' + html], { type: 'application/msword' }), 'Ibrahim-Yilmaz-CV.doc'); return;
      }
      if (action === 'kopyala') {
        const t = document.querySelector('.cv-metin') || document.querySelector('.ozet-metin'); if (!t) return;
        try { await navigator.clipboard.writeText(t.value); target.textContent = 'Kopyalandı'; } catch (e) { t.select(); }
        return;
      }
      if (action === 'oneri-doldur') {
        const form = document.querySelector(`form[data-content-action="save"][data-key="${key}"]`);
        if (form) { const t = form.elements.namedItem('title'), c = form.elements.namedItem('cat'), u = form.elements.namedItem('unit'); if (t) t.value = target.dataset.title; if (c && id) c.value = id; if (u && target.dataset.unit) u.value = target.dataset.unit; form.scrollIntoView({ behavior: 'smooth', block: 'center' }); if (t) t.focus(); }
        return;
      }
      if (action === 'kisi') { try { root.localStorage.setItem(KISI_KEY, id); } catch (e) { } edits = null; await root.bjkRender(); return; }
      if (action === 'lock' || action === 'cancel') {
        if (action === 'lock') { archive.lock(); AI.generation++; AI.log = []; AI.last = null; }
        edits = null;
        await root.bjkRender();
      } else if (action === 'cv') {
        const output = document.querySelector('[data-content-output]');
        const contents = career(await archive.list(true));
        if (archive.unlocked()) showOutput(output, contents ? `ÖZGEÇMİŞ\n[Ad ve soyad]\n\n${contents}` : 'Özgeçmiş için önce görev veya eğitim ekle.');
      } else if (action === 'export-text') {
        if (!archive.unlocked()) return;
        const value = target.previousElementSibling?.value || target.closest('.card')?.querySelector('textarea')?.value;
        if (value) await download(new Blob([value], { type: 'text/plain;charset=utf-8' }), target.dataset.name);
      } else if (action === 'backup') {
        const file = await archive.exportBackup();
        const stamp = new Date().toISOString().replace(/[:.]/g, '-');
        const outcome = await download(file, `TAMGA-YEREL-${stamp}.tamgayerel`);
        feedback.textContent = outcome === 'cancel' ? 'Yedekleme iptal edildi.' : 'Şifreli yedek kaydetmeye gönderildi.';
      } else if (action === 'edit') {
        edits = { key, id };
        await root.bjkRender();
        document.getElementById('content-title')?.focus();
      } else if (action === 'remove' || action === 'attachment') {
        const scope = context(key);
        if (!scope) return;
        if (action === 'remove' && !root.confirm('Bu kayıt ve varsa eki silinsin mi?')) return;
        const record = (await archive.list(!scope.entry[2].public)).find(row => row.scope === key && row.id === id);
        if (!record) throw Error('Kayıt bulunamadı.');
        if (action === 'remove') {
          await archive.remove(record);
          if (record.values.due) root.TAMGA.widget?.gonder?.(true);
          await root.bjkRender();
        } else {
          const file = await archive.attachment(record);
          await download(file, record.attachment.name);
        }
      }
    } catch (error) { if (feedback) feedback.textContent = error.message || 'İşlem tamamlanamadı.'; }
  }

  root.document?.addEventListener('submit', submit);
  root.document?.addEventListener('click', click);
  // BÖRÜ işleme motoru cihaz içi modeli buradan kullanır.
  root.TAMGA.boruAi = {
    hazir() {
      if (!hasAi()) return false;
      if (!AI.status) { try { root.Android.aiStatus(); } catch (e) { AI.status = 'yok'; } }
      return !['indirilebilir', 'iniyor', 'yok'].includes(AI.status);
    },
    sor: aiAsk,
  };
  root.TAMGA.content = { aktarCoz, kunyeData, definition, defaultSection, sectionLinks, moduleSections, navigation, secondaryNavigation, render, totals, chronology, upcoming, search, makeDraft, homeReminders, prefillNews, recordEntries, openRecord, agendaRegister, unlockCard };
})(globalThis);
