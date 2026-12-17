{
'use strict';
const normName = s => String(s == null ? '' : s).toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i').replace(/[^a-z0-9]/g, '');
const X = { normName };
const $ = s => document.querySelector(s);
const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const n1 = (v, d = 1) => v == null || isNaN(v) ? '–' : (+v).toLocaleString('tr-TR', { minimumFractionDigits: d, maximumFractionDigits: d });
const n0 = v => v == null || isNaN(v) ? '–' : Math.round(v).toLocaleString('tr-TR');
const pct = v => v == null || isNaN(v) ? '–' : '%' + Math.round(v * 100);
const MON = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
const MATCH_ZONE = 'Asia/Seoul';
const MATCH_DAY = new Intl.DateTimeFormat('sv-SE', { dateStyle: 'short', timeZone: MATCH_ZONE });
const dParts = (iso, timed = iso.includes('T')) => {
  const d = new Date(timed ? iso : iso.slice(0, 10) + 'T12:00:00');
  if (!timed) return { d: d.getDate(), m: MON[d.getMonth()], y: d.getFullYear(), t: '', date: d };
  const p = {}; new Intl.DateTimeFormat('en-GB', { timeZone: MATCH_ZONE, day: 'numeric', month: 'numeric', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(d).forEach(x => p[x.type] = x.value);
  return { d: +p.day, m: MON[+p.month - 1], y: +p.year, t: `${p.hour}:${p.minute}`, date: d };
};
const dLong = iso => { const p = dParts(iso); return `${p.d} ${p.m} ${p.y}`; };
const money = v => v == null || isNaN(v) ? (v ? esc(v) : '–') : (v >= 1e6 ? n1(v / 1e6, v % 1e6 ? 1 : 0) + ' M €' : n0(v / 1e3) + ' B €');
const ago = t => { if (!t) return ''; const m = Math.round((Date.now() - t) / 6e4); return m < 60 ? m + ' dk önce' : m < 1440 ? Math.round(m / 60) + ' sa önce' : Math.round(m / 1440) + ' gün önce'; };
const isBJK = s => window.TAMGA.sports.clubKey(s) === 'besiktas';
const min2 = s => { const m = /^(\d+):(\d+)/.exec(String(s || '')); return m ? +m[1] + m[2] / 60 : 0; };
const ratio = (a, b) => b ? a / b : null;

// ---------- veri (GitHub'daki JSON dosyaları) ----------
const DATA = { f: null, b: null }, API = { f: undefined, b: undefined }, LIG = { f: undefined, b: undefined }, IDX = { v: null };
const SP = { f: 'futbol', b: 'basketbol' };
const SEASON = { f: null, b: null };
try { SEASON.f = localStorage.getItem('bjk:season:f'); SEASON.b = localStorage.getItem('bjk:season:b'); } catch (e) { }
// Drive'dan üretilen sezon ve lig verileri TAMGA dalından okunur.
// Canlı fikstür servisi ve paket içi çevrimdışı kopya mevcut akışlarını kullanır.
const REMOTE_ROOT = 'https://raw.githubusercontent.com/yilmazibrahimtr/bjk-takip/';
const remoteBase = url => REMOTE_ROOT + (/^data\/(index\.json(?:\?|$)|lig-|x-takibi|futbol-|basketbol-)/.test(url) ? 'tamga-development' : 'main') + '/docs/';
function remoteImgs(v, base) {
  if (typeof v === 'string') return /^img\//.test(v) ? base + v : v;
  if (Array.isArray(v)) { for (let i = 0; i < v.length; i++) v[i] = remoteImgs(v[i], base); return v; }
  if (v && typeof v === 'object') { for (const k in v) v[k] = remoteImgs(v[k], base); }
  return v;
}
async function getLocalJSON(url) {
  const r = await fetch(url, { cache: 'no-cache' });
  if (!r.ok) throw new Error('Veri alınamadı (' + r.status + '): ' + url);
  return r.json();
}
async function getJSON(url) {
  if (/^data\//.test(url) && typeof AbortController === 'function') {
    const ac = new AbortController(), t = setTimeout(() => ac.abort(), 6000);
    try {
      const base = remoteBase(url);
      const r = await fetch(base + url, { cache: 'no-cache', signal: ac.signal });
      if (r.ok) { const j = await r.json(); clearTimeout(t); return j; }
    } catch (e) { /* çevrimdışı ya da yavaş: yerel kopya */ }
    clearTimeout(t);
  }
  return getLocalJSON(url);
}
const SPORT_DATA_TTL = 5 * 60_000;
let indexReadAt = 0;
const leagueReadAt = { f: 0, b: 0 };
async function ensureIndex(force) {
  if (!IDX.v || force || Date.now() - indexReadAt >= SPORT_DATA_TTL) {
    IDX.v = await getJSON('data/index.json?t=' + Date.now());
    indexReadAt = Date.now();
  }
  return IDX.v;
}
async function ensureData(k, force) {
  await ensureIndex(force);
  const list = IDX.v.seasons[SP[k]] || [];
  if (!list.length) { DATA[k] = null; return null; }
  const e = list.find(x => x.season === SEASON[k]) || list[0];
  if (force || !DATA[k] || DATA[k].season !== e.season || DATA[k].updated !== e.updated) DATA[k] = await getJSON('data/' + e.file + '?v=' + encodeURIComponent(e.updated || ''));
  return DATA[k];
}
let LOGOS = [], LOGOS_B = [];
let logosJob;
function ensureLogos() {
  const url = 'data/widget.json';
  return logosJob ||= Promise.allSettled([
    getLocalJSON(url), getJSON(url + '?t=' + Math.floor(Date.now() / 6e5)),
  ]).then(results => {
    const catalog = results.flatMap(result =>
      result.status === 'fulfilled' && result.value ? [result.value] : []);
    if (!catalog.length) { logosJob = null; return; }
    LOGOS = catalog.map(value => value.logos);
    LOGOS_B = catalog.map(value => value.logosB);
  });
}
function teamLogos(name, sport = state.s, fixtureLogo) {
  return window.TAMGA.sports.teamLogoCandidates(name, [DATA[sport]?.logos, API[sport]?.logos,
    ...(sport === 'b' ? LOGOS_B : LOGOS)], fixtureLogo);
}
function logoOf(name, sport = state.s) {
  return teamLogos(name, sport)[0] || null;
}
function tlogo(name, cls = 'logo', sport = state.s, fixtureLogo = '') {
  return window.TAMGA.sports.teamBadge({ name, logo: fixtureLogo }, sport, cls);
}
const clubDisplayName = name => window.TAMGA.sports.clubDisplayName(name);
const teamName = (name, sport = state.s) => window.TAMGA.sports.teamName(name, sport);
async function ensureApi(k) {
  if (API[k] == null) { try { API[k] = await getJSON('data/api-' + SP[k] + '.json?t=' + Math.floor(Date.now() / 6e5)); } catch (e) { API[k] = null; console.error(e); } }
  return API[k];
}
async function ensureLig(k, force) {
  if (LIG[k] == null || force || Date.now() - leagueReadAt[k] >= SPORT_DATA_TTL) {
    try {
      LIG[k] = await getJSON('data/lig-' + SP[k] + '.json?t=' + Date.now());
      leagueReadAt[k] = Date.now();
    } catch (e) { /* son iyi lig verisi açık oturumda korunur */ }
  }
  return LIG[k];
}
// Tüm oyuncular: kullanıcının lig dosyaları (varsa) + ücretsiz kaynaklar (ESPN / EuroLeague)
const LGNAME = { el: 'EuroLeague', bsl: 'Basketbol Süper Ligi' };
async function allPlayers() {
  const sport = state.s;
  const [api, lig] = await Promise.all([isLatest() ? ensureApi(sport) : null, isLatest() ? ensureLig(sport) : null]);
  let P = ((api && api.players) || []).slice();
  if (sport !== 'b') return P;
  const displayName = window.TAMGA.basketballNames.leaguePlayerNames(lig, P);
  P = P.map(p => ({ ...p, name: displayName(p.name) }));
  if (lig) for (const k of ['el', 'bsl']) {
    if (!lig[k] || !lig[k].players) continue;
    P = P.filter(p => p.lg !== LGNAME[k]).concat(lig[k].players.map(p => ({
      ...p, name: displayName(p.name, true), lg: LGNAME[k], src: 'excel',
    })));
  }
  return P;
}
function ligComps() { return state.s === 'b' ? [['EuroLeague', 'EuroLeague'], ['Basketbol Süper Ligi', 'BSL']] : [['Süper Lig', 'Süper Lig'], ['UEFA Avrupa Ligi', 'Avrupa Ligi']]; }
const ligKey = lg => state.s === 'b' ? (/euro/i.test(lg) ? 'el' : 'bsl') : (isEuro(lg) ? 'uel' : 'sl');
// ---------- yönlendirme ----------
const PERSONAL = new Set(['otag', 'spor', 'sporhaber', 'sporxtakibi', 'gundem', 'finans', 'arac', 'saglik', 'ajanda', 'kasa',
  'ocak', 'seyahat', 'notlar', 'kunye', 'bilge', 'gorevler', 'belgeler', 'kore', 'ayarlar', 'moduller', 'baglantilar', 'paylasim', 'akis', 'ara', 'ekle', 'ulak']);
let state = { s: 'f', view: 'maclar', section: null, arg: null, filter: {} };
try { const s = localStorage.getItem('bjk:sport'); if (s === 'b' || s === 'f') state.s = s; } catch (e) { }
function go(hash) {
  if (window.TAMGA.ulak?.openRoute(hash)) return;
  if (location.hash === '#' + hash) route(); else location.hash = hash;
}
function route() {
  const [h, query] = location.hash.slice(1).split('?');
  const params = new URLSearchParams(query);
  const m = /^([fb])-([a-z]+)(?:-(.+))?$/.exec(h);
  const [, module, section] = /^([a-z]+)\/([a-z-]+)$/.exec(h) || [];
  const content = window.TAMGA?.content;
  state.section = null;
  if (module === 'ajanda' && ['bugun', 'kronoloji'].includes(section) && !params.has('duzenle') && !params.has('kayit')) {
    state.view = 'akis'; state.arg = section === 'kronoloji' ? 'yasam' : null;
  } else if (content?.definition(module, section)) { state.view = module; state.section = section; state.arg = null; }
  else if (PERSONAL.has(h)) { state.view = h; state.section = h === 'ajanda' ? 'takvim' : content?.defaultSection(h); state.arg = null; }
  else if (m) { state.s = m[1]; state.view = m[2]; state.arg = m[3] || null; }
  else { state.view = 'otag'; state.arg = null; }
  try { localStorage.setItem('bjk:sport', state.s); } catch (e) { }
  render();
}
window.addEventListener('hashchange', route);

const TABS = [['maclar', 'Maçlar'], ['puan', 'Puan'], ['fikstur', 'Fikstür'], ['kadro', 'Kadro']];
const SPORT_TOOLS = [['karsilastir', 'Karşılaştırmalar'], ['transfer', 'Transfer radarı'], ['performans', 'İleri performans analizi']];
const PARENT = { mac: 'maclar', oyuncu: 'kadro', rakip: 'puan', radaroyuncu: 'transfer' };

const MODULE_LINKS = [
  ['gorevler', 'ajanda/gorevler', 'VAKANÜVİS'],
  ['belgeler', 'kasa/belgeler', 'KASA'],
  ['kore', 'notlar/kore', 'NOTLAR'],
];
function sectionNav(view, personal) {
  if (['otag', 'moduller', 'baglantilar', 'paylasim'].includes(view)) return '';
  const icon = window.TAMGA.oda30.sectionIcon;
  const link = ([route, label]) => `<button type="button" data-go="${route}"${view === route ? ' aria-current="page"' : ''}>${icon(route)}<span>${label}</span></button>`;
  if (!personal || ['spor', 'sporhaber', 'sporxtakibi'].includes(view)) {
    const branch = ([key, label]) => `<button type="button" data-sport="${key}" aria-pressed="${!personal && state.s === key}">${icon(key)}<span>${label}</span></button>`;
    return link(['spor', 'Fikstür']) + [['f', 'Futbol'], ['b', 'Basketbol']].map(branch).join('')
      + [['sporhaber', 'Haberler'], ['sporxtakibi', 'X Takibi']].map(link).join('');
  }
  const parent = MODULE_LINKS.find(([route]) => route === view);
  return parent ? link(parent.slice(1)) : '';
}
function centerTab(strip, from) {
  const on = strip && strip.querySelector('[aria-current="page"]');
  if (!on) return;
  strip.scrollLeft = from || 0;
  const to = Math.max(0, on.offsetLeft - (strip.clientWidth - on.offsetWidth) / 2);
  const behavior = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth';
  try { strip.scrollTo({ left: to, behavior }); } catch (e) { strip.scrollLeft = to; }
}
function shell() {
  const cur = PARENT[state.view] || state.view;
  const personal = PERSONAL.has(state.view);
  const icon = window.TAMGA.oda30.sectionIcon;
  const modeNav = $('#seg');
  modeNav.innerHTML = sectionNav(state.view, personal);
  modeNav.hidden = !modeNav.innerHTML;
  document.body.dataset.view = state.view; document.body.dataset.sport = personal ? '' : state.s;
  const act = $('#seg [aria-pressed=true]'); if (act && act.scrollIntoView) act.scrollIntoView({ block: 'nearest', inline: 'center' });
  $('#nav').innerHTML = TABS.map(([k, l]) => `<button type="button" data-tab="${k}" ${cur === k ? 'aria-current="page"' : ''}>${icon(k)}<span>${l}</span></button>`).join('');
  const tools = $('#sport-tools');
  tools.innerHTML = personal ? '' : SPORT_TOOLS.map(([key, label]) =>
    `<button type="button" class="chip" data-tab="${key}" ${cur === key ? 'aria-current="page"' : ''}>${icon(key)}<span>${label}</span></button>`).join('');
  tools.hidden = personal;
  const subnav = $('#content-tools');
  const prevLeft = subnav.scrollLeft;
  subnav.innerHTML = window.TAMGA?.content?.navigation(state.view, state.section) || '';
  if (state.view === 'ajanda') {
    subnav.querySelectorAll('[data-go="ajanda/kronoloji"]').forEach(button => button.remove());
    subnav.insertAdjacentHTML('afterbegin', `<button type="button" class="chip" data-go="akis">${icon('akis')}<span>Yaklaşanlar</span></button>`);
  }
  subnav.hidden = !subnav.innerHTML;
  centerTab(subnav, prevLeft); centerTab(tools, 0);
  document.querySelector('nav.nav').hidden = personal;
  document.body.classList.toggle('personal', personal);
  const sectionTitle = window.TAMGA.content?.definition(state.view, state.section)?.[0] || subnav.querySelector('[aria-current="page"]')?.textContent.trim();
  const sportsTitle = [...TABS, ...SPORT_TOOLS].find(([key]) => key === cur)?.[1];
  const sportLabel = state.s === 'b' ? 'Basketbol' : 'Futbol';
  window.TAMGA.hub.selectNavigation(state.view, personal ? '' : state.s, personal ? sectionTitle : [sportLabel, sportsTitle].filter(Boolean).join(' · '));
}
let renderId = 0;
let lastSig = '', lastView = '', lastIdx = -1;
let countdownTimer;
async function render() {
  clearInterval(countdownTimer);
  shell();
  const seyir = state.view === 'seyahat' && !['plan', 'planlar'].includes(state.section);
  if (!seyir) window.TAMGA?.seyir?.leave?.();
  const id = ++renderId, el = $('#main');
  const V = VIEWS[state.view] || VIEWS.maclar;
  try {
    if (!PERSONAL.has(state.view) && !['transfer', 'radaroyuncu'].includes(state.view)) { el.innerHTML = '<div class="empty"><span class="spin"></span> Yükleniyor…</div>'; await Promise.all([ensureData(state.s), ensureLogos()]); }
    if (['transfer', 'radaroyuncu', 'spor', 'sporhaber', 'sporxtakibi'].includes(state.view)) await ensureLogos();
    if (id !== renderId) return;
    const section = window.TAMGA.content;
    const register = state.view === 'ajanda' && ['bugun', 'uyarilar', 'kronoloji'].includes(state.section) && section.agendaRegister;
    const html = register ? register(state.section) : state.section ? section.render(state.view, state.section) : V();
    if (html && typeof html.then === 'function') {
      el.innerHTML = '<div class="empty"><span class="spin"></span> Yükleniyor…</div>';
      const out = await html;
      if (id === renderId) el.innerHTML = out;
    } else el.innerHTML = html;
  } catch (e) {
    if (id === renderId) el.innerHTML = errBox(e);
  }
  if (id === renderId) {
    const sig = [state.view, state.section || '', state.arg || '', state.s].join('/');
    if (sig !== lastSig) {
      const tabs = [...document.querySelectorAll('#content-tools [data-go], #nav [data-tab]')];
      const idx = tabs.findIndex(b => b.getAttribute('aria-current') === 'page');
      const sameModule = lastView === state.view && idx >= 0 && lastIdx >= 0 && idx !== lastIdx;
      const cls = sameModule ? (idx > lastIdx ? 'gecis-sag' : 'gecis-sol') : 'sayfa-gir';
      el.classList.remove('sayfa-gir', 'gecis-sag', 'gecis-sol'); void el.offsetWidth; el.classList.add(cls);
      lastSig = sig; lastView = state.view; lastIdx = idx;
    }
    window.scrollTo(0, 0); after(); startMatchCountdown();
    if (state.view === 'otag') window.TAMGA.otagAfter();
    if (state.view === 'akis') window.TAMGA.akis?.after();
    window.TAMGA.hub.afterRoute(state.view, state.section);
    window.TAMGA.oda30?.after(state.view, state.section);
    const otherSections = window.TAMGA.content?.secondaryNavigation(state.view, state.section);
    if (otherSections) {
      const moduleBar = el.querySelector('.oda30-bar');
      if (moduleBar) moduleBar.insertAdjacentHTML('afterend', otherSections);
      else el.insertAdjacentHTML('beforeend', otherSections);
    }
    if (state.view === 'otag' || state.view === 'ulak') window.TAMGA.ulak?.refresh();
    if (seyir) window.TAMGA?.seyir?.after?.();
    window.TAMGA.divan20?.afterRoute(state.view);
    window.TAMGA.bankStatement?.afterRoute(state.view);
    window.TAMGA.duzenliListe?.afterRoute(state.view);
    const radar = ['transfer', 'radaroyuncu'].includes(state.view) ? el.querySelector?.('[data-radar-lookup]') : null;
    if (radar) window.TAMGA.radarSearch?.after(radar);
  }
}
let afterHooks = [];
function after() { const h = afterHooks; afterHooks = []; h.forEach(f => { try { f(); } catch (e) { console.error(e); } }); }
function errBox(e) {
  return `<div class="card warn"><b>Veri alınamadı</b><p class="small">${esc(e.message || e)}</p><button class="btn ghost" data-refresh="1">Yeniden dene</button></div>`;
}
const backBtn = (to, label) => `<button class="back" data-go="${to}">‹ ${esc(label)}</button>`;
function toast(msg) { const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.appendChild(t); setTimeout(() => t.remove(), 3200); }

// ---------- ortak parçalar ----------
function formPills(list) { return `<span class="form">${list.map(r => `<span class="r ${esc(r)}">${esc(r)}</span>`).join('')}</span>`; }
function chips(name, opts, cur) {
  return `<div class="chips" role="group">${opts.map(([v, l]) => `<button type="button" class="chip" data-chip="${esc(name)}" data-val="${esc(v)}" aria-pressed="${String(v) === String(cur)}">${esc(l)}</button>`).join('')}</div>`;
}

// SERENCEBEY kartları (2.70): branş topu + turnuva logosu; istatistik alanı ikonu yok.
const SKART_LOGO = { all: null, SL: 'img/lig/superlig.png', UEL: 'img/lig/uel.png',
  EuroLeague: 'img/lig/euroleague.png', BSL: 'img/lig/tbf.png' };
function skartLogo(v) { return v === 'TK' ? (window.TAMGA.amblem || {}).kupa : SKART_LOGO[v]; }
// 2.74: turnuva çiplerinde isim yerine yalnız amblem; Tümü ve mevki kısaltmaları yazıyla.
function skartSekmeler(name, opts, cur) {
  return `<div class="skart-sekmeler" role="group">${opts.map(([v, l]) => {
    const logo = skartLogo(v);
    return `<button type="button" class="skart-sekme${logo ? ' amblem' : ''}" data-chip="${esc(name)}" data-val="${esc(v)}" aria-pressed="${String(v) === String(cur)}" aria-label="${esc(l)}" title="${esc(l)}">${logo ? `<img src="${logo}" alt="${esc(l)}" loading="lazy">` : esc(l)}</button>`;
  }).join('')}</div>`;
}
// 2.75: mevki bazlı istatistik sıralaması cihazda saklanır (localStorage),
// widget verisine de aynı sıra gider. siraKey örn. "f:AMD" / "b:PG".
const SKART_SIRA_KEY = 'tamga:skart-sira:v1';
function skartSiraOku() {
  try { return JSON.parse(localStorage.getItem(SKART_SIRA_KEY) || '{}') || {}; } catch (e) { return {}; }
}
function skartSira(siraKey) {
  if (!siraKey) return null;
  const [spor, mevki] = siraKey.split(':');
  const liste = skartSiraOku()[spor]?.[mevki];
  return Array.isArray(liste) && liste.length ? liste : null;
}
function skartSiraKaydet(siraKey, etiketler) {
  const [spor, mevki] = siraKey.split(':');
  const tumu = skartSiraOku();
  tumu[spor] = tumu[spor] || {};
  if (etiketler && etiketler.length) tumu[spor][mevki] = etiketler; else delete tumu[spor][mevki];
  try { localStorage.setItem(SKART_SIRA_KEY, JSON.stringify(tumu)); } catch (e) { }
  window.TAMGA.widget?.gonder(true);
}
function skartGruplar(groups, siraKey) {
  const duzen = siraKey && state.filter.skartDuzen === siraKey;
  const sirali = window.TAMGA.kart.sirala(groups, skartSira(siraKey));
  const arac = siraKey ? `<div class="skart-arac">${duzen
    ? `<span class="skart-ipucu">Kartları sürükleyerek sırala (${esc(siraKey.split(':')[1])})</span><button type="button" class="skart-dugme" data-sira-sifirla="${esc(siraKey)}">Varsayılana dön</button><button type="button" class="skart-dugme birincil" data-sira-bitti="1">Bitti</button>`
    : `<button type="button" class="skart-dugme" data-sira-duzenle="${esc(siraKey)}">⇅ Sıralamayı düzenle</button>`}</div>` : '';
  // 2.75: grup başlığı yok; kutular tek akışta satırda 4'er (varsayılan sıra korunur).
  const duz = sirali.flatMap(([, stats]) => stats);
  return arac + `<div class="skart-izgara" data-sira-izgara="${esc(siraKey || '')}">${duz.map(([v, l]) => `<div class="skart-alan${duzen ? ' duzenle' : ''}"${duzen ? ` draggable="true" data-sira-alan="${esc(l)}"` : ''}><b>${esc(v)}</b><span>${esc(l)}</span></div>`).join('')}</div>`;
}
function skartBaslik(foto, ad, meta, rozet, logo) {
  const img = foto ? `<img class="${logo ? 'skart-logo' : 'skart-foto'}" src="${esc(foto)}" alt="" loading="lazy" data-image-error="remove">` : '';
  return `<div class="skart-head">${img}<div><div class="skart-ad">${esc(ad)}</div><div class="skart-meta">${esc(meta)}</div>${rozet ? `<span class="skart-rozet">${esc(rozet)}</span>` : ''}</div></div>`;
}

function bars(rows) { // rows: {k, a, b, fa, fb, low}
  return `<div class="card bars">${rows.map(r => {
    const a = +r.a || 0, b = +r.b || 0, tot = Math.abs(a) + Math.abs(b) || 1;
    const aw = !r.noTrack && (r.low ? a < b : a > b), bw = !r.noTrack && (r.low ? b < a : b > a);
    return `<div class="b"><span class="v ${aw ? 'win' : ''}">${r.fa ? r.fa(r.a) : esc(r.a ?? '–')}</span><div><div class="lab">${esc(r.k)}</div>${r.noTrack ? '' : `<div class="track" aria-hidden="true"><i class="a" style="width:${Math.abs(a) / tot * 100}%"></i><i class="z" style="width:${Math.abs(b) / tot * 100}%"></i></div>`}</div><span class="v o ${bw ? 'win' : ''}">${r.fb ? r.fb(r.b) : esc(r.b ?? '–')}</span></div>`;
  }).join('')}</div>`;
}
function noData(sport) {
  return `<div class="card"><b>${sport === 'f' ? 'Futbol' : 'Basketbol'} verisi bulunamadı</b><p class="small mute">Drive’daki Excel dosyası henüz işlenmemiş olabilir. Birkaç dakika sonra yeniden deneyin.</p><button class="btn ghost" data-refresh="1">Yenile</button></div>`;
}
function matchTeam(name, away, wins) {
  return `<div class="nm${away ? ' r' : ''}${wins ? ' sport-team-win' : ''}">${tlogo(name, 'hlogo')}<span>${esc(clubDisplayName(name))}</span></div>`;
}
function logo(src) { return src ? `<img class="logo" src="${esc(src)}" alt="" decoding="async" data-image-error="remove">` : ''; }// ---------- FUTBOL: maçlar ----------
function orgShort(o) { o = o || ''; return /süper lig/i.test(o) ? 'SL' : /şampiyonlar/i.test(o) ? 'UCL' : /konferans/i.test(o) ? 'UECL' : /avrupa ligi/i.test(o) ? 'UEL' : /kupa/i.test(o) ? 'TK' : /süper kupa/i.test(o) ? 'SK' : o; }
const ORG_LONG = { SL: 'Süper Lig', UEL: 'Avrupa Ligi', UECL: 'Konferans Ligi', UCL: 'Şampiyonlar Ligi', TK: 'Türkiye Kupası', SK: 'Süper Kupa' };
function fMatches() {
  const D = DATA.f; if (!D) return [];
  return D.matches.map(m => ({ ...m, org: orgShort(m['Organizasyon']) })).sort((a, b) => a.date < b.date ? 1 : -1);
}
const bjkRow = t => t && t.rows.find(r => isBJK(r.team));
function fSummary(ms) {
  const w = ms.filter(m => m['Sonuç'] === 'G').length, d = ms.filter(m => m['Sonuç'] === 'B').length, l = ms.filter(m => m['Sonuç'] === 'M').length;
  const gf = ms.reduce((s, m) => s + (+m['Atılan'] || 0), 0), ga = ms.reduce((s, m) => s + (+m['Yenilen'] || 0), 0);
  const cs = ms.filter(m => +m['Yenilen'] === 0).length;
  return { w, d, l, gf, ga, cs, n: ms.length };
}
function viewMaclarF() {
  if (!DATA.f) return noData('f');
  const all = fMatches();
  const orgs = [...new Set(all.map(m => m.org))];
  const cur = state.filter.fOrg || 'all';
  const ms = cur === 'all' ? all : all.filter(m => m.org === cur);
  const s = fSummary(ms);
  const last5 = ms.slice(0, 5).map(m => m['Sonuç']).reverse();
  const sl = all.filter(m => m.org === 'SL');
  const slRow = bjkRow((DATA.f.standings || []).find(t => /süper lig/i.test(t.name)));
  const slPts = slRow && slRow.pts != null ? slRow.pts : sl.reduce((t, m) => t + (+m['Puan'] || 0), 0);
  return `<h1>${teamName('Beşiktaş', 'f')} futbol · ${esc(DATA.f.season || '')}</h1>
  ${chips('fOrg', [['all', 'All'], ...orgs.map(o => [o, ORG_LONG[o] || o])], cur)}
  <div class="kpis">
    <div class="kpi"><b>${s.w}-${s.d}-${s.l}</b><span>G-B-M · ${s.n} maç</span></div>
    <div class="kpi"><b>${s.gf}-${s.ga}</b><span>Atılan-yenilen</span></div>
    <div class="kpi"><b>${s.cs}</b><span>Gol yemeden</span></div>
    <div class="kpi"><b>${cur === 'all' || cur === 'SL' ? slPts : n1(s.n ? (s.w * 3 + s.d) / s.n : 0, 2)}</b><span>${cur === 'all' || cur === 'SL' ? (slRow ? 'Süper Lig · ' + slRow.pos + '. sıra' : 'Süper Lig puanı') : 'MB puan'}</span></div>
  </div>
  <div class="card" style="margin-top:10px;display:flex;justify-content:space-between;align-items:center;gap:10px"><span class="small mute">Son 5 maç</span>${formPills(last5)}</div>
  <h2>Sonuçlar</h2>
  <div class="list">${ms.map(m => {
    const p = dParts(m.date), home = m['Saha'] === 'İç saha';
    return `<button class="row" data-go="f-mac-${m.date}"><span class="d"><b>${p.d}</b>${p.m}</span>
      <span class="t"><span class="tn">${tlogo(m['Rakip'])}${esc(clubDisplayName(m['Rakip']))} <span class="mute small">(${home ? 'İç' : 'Dep.'})</span></span><small>${esc(m['Tur'] || m['Organizasyon'])}</small></span>
      <span class="score">${esc(m['Atılan'])}-${esc(m['Yenilen'])} <span class="r ${esc(m['Sonuç'])}">${esc(m['Sonuç'])}</span></span></button>`;
  }).join('')}</div>
  <p class="note">Excel’in son güncellemesi: ${esc(dLong(DATA.f.updated.slice(0, 10)))}</p>`;
}
const PCT_KEYS = /\(%\)|isabeti \(|kazanma \(/;
function fmtStat(k, v) { if (v == null) return '–'; if (PCT_KEYS.test(k) || /%/.test(k)) return pct(v); if (/xG|xA|Beklenti|xGOT|Engellenen Gol|km/i.test(k)) return n1(v, 2); return Number.isInteger(v) ? String(v) : n1(v, 1); }
const P_GROUPS = {
  'Genel': ['Dakika', 'Maç puanı (kaynağa göre)', 'Gol', 'Asist', 'Topla Buluşma', 'Sarı kart (dk)', 'Kırmızı kart (dk)'],
  'Hücum': ['Toplam Şut', 'İsabetli Şut', 'Şut isabeti (%)', 'Gol Beklentisi (xG)', 'Asist Beklentisi (xA)', 'Orta sayısı', 'İsabetli orta', 'Maruz kalınan faul'],
  'Pas': ['Toplam pas', 'İsabetli Pas', 'Pas isabeti (%)', 'Uzun pas sayısı', 'İsabetli uzun pas', 'Uzun pas isabeti (%)'],
  'Savunma': ['Toplam zemin mücadelesi', 'Kazanılan zemin mücadelesi', 'Kazanılan hava topu', 'Top çalma müdahalesi', 'Pas Arası', 'Top kazanma', 'Savunmada engellenen şut', 'Yapılan faul'],
  'Kaleci / fizik': ['Kurtarış sayısı', 'Ceza sahası içinden şut kurtarışı', 'Karşılaşılan x GOT', 'Engellenen Gol', 'Koşu Mesafesi (km)', 'Maksimum Hız (km/s)']
};
const SHORT = { 'Maç puanı (kaynağa göre)': 'Puan', 'Toplam Şut': 'Şut', 'İsabetli Şut': 'İs. şut', 'Şut isabeti (%)': 'Şut %', 'Gol Beklentisi (xG)': 'xG', 'Asist Beklentisi (xA)': 'xA', 'Topla Buluşma': 'Topla buluşma', 'Toplam pas': 'Pas', 'İsabetli Pas': 'İs. pas', 'Pas isabeti (%)': 'Pas %', 'Uzun pas sayısı': 'Uzun pas', 'İsabetli uzun pas': 'İs. uzun', 'Uzun pas isabeti (%)': 'Uzun %', 'Orta sayısı': 'Orta', 'İsabetli orta': 'İs. orta', 'Toplam zemin mücadelesi': 'Zemin ikili', 'Kazanılan zemin mücadelesi': 'Kaz. zemin', 'Kazanılan hava topu': 'Kaz. hava', 'Top çalma müdahalesi': 'Top çalma', 'Pas Arası': 'Pas arası', 'Top kazanma': 'Top kaz.', 'Savunmada engellenen şut': 'Eng. şut', 'Maruz kalınan faul': 'Faul (m.k.)', 'Yapılan faul': 'Faul', 'Kurtarış sayısı': 'Kurtarış', 'Ceza sahası içinden şut kurtarışı': 'CS kurtarış', 'Karşılaşılan x GOT': 'xGOT (karş.)', 'Engellenen Gol': 'Eng. gol', 'Koşu Mesafesi (km)': 'Koşu km', 'Maksimum Hız (km/s)': 'Maks. hız', 'Sarı kart (dk)': 'Sarı', 'Kırmızı kart (dk)': 'Kırmızı' };
function viewMacF() {
  const D = DATA.f; if (!D) return noData('f');
  const m = fMatches().find(x => x.date === state.arg);
  if (!m) return backBtn('f-maclar', 'Maçlar') + '<div class="empty">Maç bulunamadı.</div>';
  const det = D.details[m.date];
  const home = m['Saha'] === 'İç saha';
  const goals = D.goals.filter(g => g.match === m['No']).sort((a, b) => a.min - b.min);
  const bg = goals.filter(g => g.bjk), rg = goals.filter(g => !g.bjk);
  const gl = arr => arr.map(g => `<div>${playerLabel(g.scorer, g.bjk ? "Beşiktaş" : m["Rakip"])} <b>${esc(g.min)}'</b> <span style="color:#9a9a94">${esc(g.note)}</span></div>`).join('');
  const L = home ? ['BEŞİKTAŞ', m['Rakip'], m['Atılan'], m['Yenilen'], gl(bg), gl(rg)] : [m['Rakip'], 'BEŞİKTAŞ', m['Yenilen'], m['Atılan'], gl(rg), gl(bg)];
  const grp = state.filter.pg || 'Genel';
  let html = `${backBtn('f-maclar', 'Maçlar')}
  <div class="hero"><div class="meta"><span>${esc(m['Tur'] || m['Organizasyon'])}</span><span>${esc(dLong(m.date))}</span></div>
    <div class="teams">${matchTeam(L[0], false, Number(L[2]) > Number(L[3]))}<div class="big">${esc(L[2])}–${esc(L[3])}</div>${matchTeam(L[1], true, Number(L[3]) > Number(L[2]))}</div>
    <div class="goals"><div>${L[4]}</div><div class="o">${L[5]}</div></div>
    <div class="meta" style="margin-top:10px"><span>${esc(m['Stadyum'] || '')}</span>${m['Seyirci'] ? `<span>${n0(m['Seyirci'])} seyirci</span>` : ''}${m['İlk yarı'] ? `<span>İY ${esc(m['İlk yarı'])}</span>` : ''}</div></div>
  <div class="kpis" style="margin-top:10px">
    <div class="kpi"><b>${esc(m['Sonuç'])}</b><span>Sonuç</span></div>
    <div class="kpi"><b>${n1(m['Takım ort. puanı'], 2)}</b><span>Takım ort. puanı</span></div>
    <div class="kpi" style="grid-column:span 2"><b style="font-size:20px;white-space:normal;line-height:1.1">${m['Maçın oyuncusu'] ? playerLabel(m['Maçın oyuncusu'], 'Beşiktaş') : '–'}</b><span>Maçın oyuncusu · ${n1(m['En yüksek puan'])}</span></div>
  </div>`;
  if (det && det.team.length) {
    html += `<h2>Takım istatistikleri</h2><div class="vs"><span class="s">${teamName('Beşiktaş', 'f')}</span><span class="mute small">${esc(det.source)}</span><span class="s o">${teamName(m['Rakip'], 'f')}</span></div>`;
    const secs = [...new Set(det.team.map(t => t.sec))];
    for (const sec of secs) {
      html += `<h3>${esc(sec.charAt(0) + sec.slice(1).toLocaleLowerCase('tr'))}</h3>` + bars(det.team.filter(t => t.sec === sec).map(t => ({ k: t.k, a: t.b, b: t.r, low: /faul|kart|ofsayt|kaçırılan|isabetsiz/i.test(t.k), fa: v => fmtStat(t.k, v), fb: v => fmtStat(t.k, v) })));
    }
  }
  if (det && det.players.length) {
    const cols = P_GROUPS[grp];
    const ps = det.players.filter(p => p.status !== 'Süre almadı');
    html += `<h2>Oyuncular</h2>${chips('pg', Object.keys(P_GROUPS).map(k => [k, k]), grp)}
    <div class="tbl"><table><thead><tr><th>Oyuncu</th>${cols.map(c => `<th>${esc(SHORT[c] || c)}</th>`).join('')}</tr></thead><tbody>
    ${ps.map(p => `<tr class="click" data-player="${esc(p.name)}"><td>${playerLabel(p.name, 'Beşiktaş', p.photo)}${p.status === 'Yedekten girdi' ? ' <span class="mute">↑</span>' : ''}</td>${cols.map(c => `<td>${fmtStat(c, p.s[c])}</td>`).join('')}</tr>`).join('')}
    </tbody></table></div>
    <p class="note">↑ yedekten girdi. Süre almayanlar: ${det.players.filter(p => p.status === 'Süre almadı').map(p => playerLabel(p.name, 'Beşiktaş', p.photo)).join(', ') || '—'}</p>`;
  } else html += '<p class="note">Bu maç için detay sayfası yok.</p>';
  return html;
}

// ---------- FUTBOL: kadro ----------
const POSG = [['Kaleci', /^GK/], ['Stoper', /^(RCB|LCB|CB)/], ['Bek', /^(LB|RB|LWB|RWB)/], ['Orta saha', /^(DMD|CMD|AMD|DM|CM|AM|CDM|CAM)/], ['Kanat', /^(LW|RW|LM|RM)/], ['Forvet', /./]];
function fPlayerAgg(name) {
  const D = DATA.f, key = normName(name), games = [];
  for (const m of fMatches().slice().reverse()) {
    const det = D.details[m.date]; if (!det) continue;
    const p = det.players.find(x => normName(x.name) === key);
    if (p) games.push({ m, p });
  }
  const played = games.filter(g => (g.p.s['Dakika'] || 0) > 0);
  const sum = k => played.reduce((t, g) => t + (+g.p.s[k] || 0), 0);
  const has = k => played.some(g => g.p.s[k] != null);
  const mins = sum('Dakika');
  const rated = played.filter(g => g.p.s['Maç puanı (kaynağa göre)'] != null);
  return { games, played, mins, sum, has, rating: rated.length ? rated.reduce((t, g) => t + g.p.s['Maç puanı (kaynağa göre)'], 0) / rated.length : null };
}
function viewKadroF() {
  const D = DATA.f; if (!D) return noData('f');
  const mevki = state.filter.fMevki || 'all';
  // 2.73: kadroda yalnız en az 1 kez ilk 11 çıkmış oyuncular görünür.
  const ilk11 = new Set();
  for (const det of Object.values(D.details || {}))
    for (const x of det.players || [])
      if ((x.s['Dakika'] || 0) > 0 && /ilk 11/i.test(String(x.status || '').toLocaleLowerCase('tr'))) ilk11.add(normName(x.name));
  let html = `<h1>Kadro · futbol</h1>` + skartSekmeler('fMevki', [['all', 'All'], ['Kaleci', 'GK'], ['Stoper', 'CB'], ['Bek', 'LB/RB'], ['Orta saha', 'CMD/AMD'], ['Kanat', 'RW/LW'], ['Forvet', 'ST']], mevki);
  const used = new Set();
  for (const [g, re] of POSG) {
    if (mevki !== 'all' && g !== mevki) { D.players.forEach((p, i) => { if (re.test(p.pos)) used.add(i); }); continue; }
    const ps = D.players.map((p, i) => ({ p, i })).filter(({ p, i }) => !used.has(i) && re.test(p.pos) && ilk11.has(normName(p.name)));
    if (!ps.length) continue;
    ps.forEach(({ i }) => used.add(i));
    html += `<h2>${g}</h2><div class="grid2">${ps.map(({ p, i }) => `<button class="pl" data-go="f-oyuncu-${i}">${playerPortrait(p.name, 'Beşiktaş', p.photo, 'roster')}<span class="n">${esc(p.name)}<small>${esc(p.pos)} · ${p.comp.all.m} maç · ${p.comp.all.g} gol · ${p.comp.all.a} asist${p.comp.all.ort ? ' · ' + n1(p.comp.all.ort, 2) : ''}</small></span></button>`).join('')}</div>`;
  }
  return html;
}
function viewOyuncuF() {
  const D = DATA.f; if (!D) return noData('f');
  const p = D.players[+state.arg]; if (!p) return backBtn('f-kadro', 'Kadro') + '<div class="empty">Oyuncu bulunamadı.</div>';
  const b = p.bio || {};
  const ag = fPlayerAgg(p.name);
  const per90 = v => ag.mins ? v / ag.mins * 90 : null;
  const facts = [['Mevki', b.posLong || p.pos], ['Ülke', p.country], ['Doğum', p.born], ['Doğum yeri', b.place], ['Boy', b.height], ['Ayak', b.foot], ['Milli maç / gol', b.caps], ['Sözleşme', (b.since ? dLong(b.since) + ' → ' : '') + (p.contract && /^\d{4}-/.test(p.contract) ? dLong(p.contract) : p.contract)], ['Önceki takım', p.prevTeam], ['Transfer bedeli', typeof p.fee === 'number' ? money(p.fee) : p.fee], ['Piyasa değeri', money(p.value)], ['Yıllık ücret', money(p.wage)]].filter(f => f[1]);
  const C = [['sl', 'Süper Lig'], ['uel', 'Avrupa Ligi'], ['tk', 'Türkiye Kupası'], ['all', 'Toplam']].filter(([k]) => k === 'all' || p.comp[k].m);
  const s = ag.sum;
  const adv = [
    ['Şut (isabetli)', `${s('Toplam Şut')} (${s('İsabetli Şut')})`, n1(per90(s('Toplam Şut')), 2)],
    ['xG', n1(s('Gol Beklentisi (xG)'), 2), n1(per90(s('Gol Beklentisi (xG)')), 2), 'Gol Beklentisi (xG)'],
    ['xA', n1(s('Asist Beklentisi (xA)'), 2), n1(per90(s('Asist Beklentisi (xA)')), 2), 'Asist Beklentisi (xA)'],
    ['Pas isabeti', pct(ratio(s('İsabetli Pas'), s('Toplam pas'))), n1(per90(s('İsabetli Pas')), 1) + ' isabetli'],
    ['Uzun pas isabeti', pct(ratio(s('İsabetli uzun pas'), s('Uzun pas sayısı'))), n1(per90(s('Uzun pas sayısı')), 1) + ' deneme'],
    ['Orta (isabetli)', `${s('Orta sayısı')} (${s('İsabetli orta')})`, n1(per90(s('Orta sayısı')), 2)],
    ['Zemin ikili kazanma', pct(ratio(s('Kazanılan zemin mücadelesi'), s('Toplam zemin mücadelesi'))), n1(per90(s('Toplam zemin mücadelesi')), 1) + ' ikili'],
    ['Hava topu kazanma', pct(ratio(s('Kazanılan hava topu'), s('Toplam hava mücadelesi'))), n1(per90(s('Kazanılan hava topu')), 1) + ' kazanılan'],
    ['Top kazanma', s('Top kazanma'), n1(per90(s('Top kazanma')), 2)],
    ['Top çalma + pas arası', s('Top çalma müdahalesi') + s('Pas Arası'), n1(per90(s('Top çalma müdahalesi') + s('Pas Arası')), 2)],
    ['Yapılan / maruz faul', `${s('Yapılan faul')} / ${s('Maruz kalınan faul')}`, ''],
    ['Kurtarış', s('Kurtarış sayısı'), n1(per90(s('Kurtarış sayısı')), 2), 'Kurtarış sayısı'],
    ['Koşu mesafesi (ort.)', n1(ratio(s('Koşu Mesafesi (km)'), ag.played.filter(g => g.p.s['Koşu Mesafesi (km)']).length), 2) + ' km', '', 'Koşu Mesafesi (km)']
  ].filter(r => !r[3] || ag.has(r[3])).filter(r => p.pos === 'GK' ? /Pas|Kurtarış|Uzun|Koşu|Hava/.test(r[0]) : r[0] !== 'Kurtarış');
  const kartTurnuva = state.filter.fKartTurnuva || 'all';
  const kartRows = ag.played.filter(g => kartTurnuva === 'all' || g.m.org === kartTurnuva)
    .map(g => ({ org: g.m.org, status: g.p.status, s: g.p.s, conceded: +g.m['Yenilen'] }));
  const kartMevki = window.TAMGA.kart.mevkiF(p.pos);
  const kartHtml = `<div class="skart">${skartBaslik(p.photo, p.no ? `${p.name} · ${p.no}` : p.name, [p.country, b.height].filter(Boolean).join(' · '), window.TAMGA.kart.mevkiFKisaltma(p.pos))}
  ${skartSekmeler('fKartTurnuva', [['all', 'All'], ['SL', 'Süper Lig'], ['UEL', 'Avrupa Ligi'], ['TK', 'Türkiye Kupası']], kartTurnuva)}
  ${skartGruplar(window.TAMGA.kart.futbolOyuncu(kartRows, kartMevki), 'f:' + window.TAMGA.kart.mevkiFKisaltma(p.pos))}</div>`;
  const ratings = ag.played.map(g => ({ r: g.p.s['Maç puanı (kaynağa göre)'], m: g.m })).filter(x => x.r != null);
  const maxR = 10;
  return `${backBtn('f-kadro', 'Kadro')}
  <div class="hero phero">${playerPortrait(p.name, 'Beşiktaş', p.photo, 'profile')}<div class="meta"><span>#${esc(p.no)} · ${esc(p.pos)}</span></div><div class="nm" style="font-size:34px;margin:6px 0">${esc(p.name)}</div>
  <div class="meta"><span>${p.comp.all.m} maç</span><span>${n0(p.comp.all.dk)} dk</span><span>${p.comp.all.g} gol</span><span>${p.comp.all.a} asist</span>${p.comp.all.ort ? `<span>ort. ${n1(p.comp.all.ort, 2)}</span>` : ''}</div></div>
  ${p.photo ? '' : window.TAMGA.logoSecim?.kart(p.name, 'p') || ''}
  ${kartHtml}
  <h2>Künye</h2><div class="facts">${facts.map(([k, v]) => `<div><span>${esc(k)}</span><b>${k === 'Önceki takım' ? teamName(v, 'f') : esc(v)}</b></div>`).join('')}</div>
  ${b.teams ? `<p class="note">Oynadığı takımlar: ${esc(b.teams)}</p>` : ''}
  <!--RANKS-->
  <h2>Kulvarlara göre</h2><div class="tbl"><table><thead><tr><th>Kulvar</th><th>Maç</th><th>Dk</th><th>Gol</th><th>Asist</th><th>Ort.</th></tr></thead><tbody>
  ${C.map(([k, l]) => `<tr class="${k === 'all' ? 'me' : ''}"><td>${l}</td><td>${p.comp[k].m}</td><td>${n0(p.comp[k].dk)}</td><td>${p.comp[k].g}</td><td>${p.comp[k].a}</td><td>${n1(p.comp[k].ort, 2)}</td></tr>`).join('')}</tbody></table></div>
  ${ratings.length ? `<h2>Maç puanları</h2><div class="card"><div class="spark">${ratings.map(x => `<i class="${x.r >= 7.5 ? 'hi' : ''}" style="height:${Math.max(2, (x.r || 0) / maxR * 100)}%" title="${esc(x.m['Rakip'])} ${n1(x.r)}"></i>`).join('')}</div><div class="legend"><span>${esc(dLong(ratings[0].m.date))}</span><span>7,5 ve üzeri kırmızı</span><span>${esc(dLong(ratings[ratings.length - 1].m.date))}</span></div></div>` : ''}
  ${ag.played.length ? `<h2>Detaylı istatistik</h2><div class="tbl"><table><thead><tr><th>İstatistik</th><th>Sezon</th><th>90 dk başına</th></tr></thead><tbody>${adv.map(r => `<tr><td>${esc(r[0])}</td><td>${esc(r[1])}</td><td>${esc(r[2])}</td></tr>`).join('')}</tbody></table></div>
  <p class="note">Detaylı değerler, Excel’deki maç sayfalarından (SofaScore/FotMob) toplanır; ${ag.played.length} maç, ${n0(ag.mins)} dakika.</p>
  <h2>Maç maç</h2><div class="tbl"><table><thead><tr><th>Rakip</th><th>Tarih</th><th>Durum</th><th>Dk</th><th>Puan</th><th>G</th><th>A</th></tr></thead><tbody>
  ${ag.games.slice().reverse().map(g => `<tr class="click" data-go="f-mac-${g.m.date}"><td>${teamName(g.m['Rakip'], 'f')} <span class="mute">${esc(g.m.org)}</span></td><td>${esc(dParts(g.m.date).d + ' ' + dParts(g.m.date).m)}</td><td class="l">${esc(g.p.status)}</td><td>${n0(g.p.s['Dakika'])}</td><td>${n1(g.p.s['Maç puanı (kaynağa göre)'])}</td><td>${g.p.s['Gol'] || 0}</td><td>${g.p.s['Asist'] || 0}</td></tr>`).join('')}</tbody></table></div>` : ''}`;
}

// ---------- BASKETBOL ----------
function bMatches() { return DATA.b ? DATA.b.matches.slice().sort((a, b) => (a.date || '') < (b.date || '') ? 1 : (a.date || '') > (b.date || '') ? -1 : b.no - a.no) : []; }
function viewMaclarB() {
  if (!DATA.b) return noData('b');
  const all = bMatches(), cur = state.filter.bOrg || 'all';
  const orgs = [...new Set(all.map(m => m.org))];
  const ms = cur === 'all' ? all : all.filter(m => m.org === cur);
  const w = ms.filter(m => m.res === 'G').length, l = ms.length - w;
  const pf = ms.reduce((t, m) => t + m.pts, 0), pa = ms.reduce((t, m) => t + m.opp, 0);
  return `<h1>${teamName('Beşiktaş', 'b')} basketbol · ${esc(DATA.b.season || '')}</h1>
  ${chips('bOrg', [['all', 'All'], ...orgs.map(o => [o, o])], cur)}
  <div class="kpis"><div class="kpi"><b>${w}-${l}</b><span>G-M · ${ms.length} maç</span></div>
  <div class="kpi"><b>${n1(ms.length ? pf / ms.length : null)}</b><span>Atılan sayı / maç</span></div>
  <div class="kpi"><b>${n1(ms.length ? pa / ms.length : null)}</b><span>Yenilen sayı / maç</span></div>
  <div class="kpi"><b>${ms.length ? (pf - pa > 0 ? '+' : '') + n1((pf - pa) / ms.length) : '–'}</b><span>Net fark / maç</span></div></div>
  <div class="card" style="margin-top:10px;display:flex;justify-content:space-between;align-items:center;gap:10px"><span class="small mute">Son 5 maç</span>${formPills(ms.slice(0, 5).map(m => m.res).reverse())}</div>
  <h2>Sonuçlar</h2><div class="list">${ms.map(m => { const p = m.date ? dParts(m.date) : { d: m.no, m: 'maç' }; return `<button class="row" data-go="b-mac-${m.no}"><span class="d"><b>${p.d}</b>${p.m}</span>
  <span class="t"><span class="tn">${tlogo(m.rival)}${esc(clubDisplayName(m.rival))} <span class="mute small">(${m.bjkHome ? 'İç' : 'Dep.'})</span></span><small>${esc(m.org)}${m.roundLabel ? ' · ' + esc(m.roundLabel) : ''}</small></span>
  <span class="score">${m.pts}-${m.opp} <span class="r ${m.res}">${m.res}</span></span></button>`; }).join('')}</div>
  <p class="note">Excel’in son güncellemesi: ${esc(dLong(DATA.b.updated.slice(0, 10)))}</p>`;
}
function bGame(p, no) { return p.games.find(g => +g['S.N.'] === +no); }

function basketballStatsView(match) {
  const groups = window.TAMGA.sports.basketballMatchStats(match);
  if (!groups.length) return '';
  const value = (row, side) => row[side] == null ? '–' : row.rate ? pct(row[side]) : n0(row[side]);
  const caption = note => note ? `<small class="bstat-attempts">${esc(note)}</small>` : '';
  const has = (row, side) => row[side] != null || Boolean(side === 'a' ? row.noteA : row.noteB);
  const oneSide = row => {
    const side = has(row, 'a') ? 'a' : 'b';
    const stat = row[side];
    return `<div class="bstat-own-row">
      <div><span>${esc(row.k)}</span>${side === 'b' ? '<small>Rakip</small>' : ''}</div>
      <strong>${value(row, side)}</strong>${caption(side === 'a' ? row.noteA : row.noteB)}
      ${row.rate && stat != null ? `<div class="bstat-meter ${side}" aria-hidden="true"><i style="width:${stat * 100}%"></i></div>` : ''}
    </div>`;
  };
  const matchResult = { G: 'Galibiyet', M: 'Mağlubiyet', B: 'Beraberlik' }[match.res];
  return `<section class="bstat-match" aria-labelledby="bstat-heading">
    <h2 id="bstat-heading">Takım istatistikleri</h2>
    <div class="vs bstat-teams"><span class="s">${teamName('Beşiktaş', 'b')}</span>
      <span class="bstat-result ${matchResult ? esc(match.res) : ''}">${esc(matchResult || 'Maç')}</span>
      <span class="s o">${teamName(match.rival || (match.bjkHome ? match.away : match.home), 'b')}</span></div>
    ${groups.map(([title, rows]) => {
      const compare = rows.filter(row => has(row, 'a') && has(row, 'b'));
      const solo = rows.filter(row => !compare.includes(row));
      return `<div class="bstat-section"><h3>${esc(title)}</h3>
        ${compare.length ? bars(compare.map(row => ({
          ...row, noTrack: row.a == null || row.b == null, fa: () => value(row, 'a') + caption(row.noteA), fb: () => value(row, 'b') + caption(row.noteB),
        }))) : ''}
        ${solo.length ? `<div class="card bstat-own">${solo.some(row => has(row, 'a')) ? '<div class="bstat-own-tag">Beşiktaş</div>' : ''}${solo.map(oneSide).join('')}</div>` : ''}
      </div>`;
    }).join('')}
  </section>`;
}

function viewMacB() {
  if (!DATA.b) return noData('b');
  const m = DATA.b.matches.find(x => x.no === +state.arg);
  if (!m) return backBtn('b-maclar', 'Maçlar') + '<div class="empty">Maç bulunamadı.</div>';
  const ld = (arr, team) => arr.map(x => `<div>${esc(x.k)}: ${playerLabel(x.n, team)} <b>${esc(x.v)}</b></div>`).join('');
  let html = `${backBtn('b-maclar', 'Maçlar')}
  <div class="hero"><div class="meta"><span>${esc(m.org)}${m.roundLabel ? ' · ' + esc(m.roundLabel) : ''}</span>${m.date ? `<span>${esc(dLong(m.date))}</span>` : ''}</div>
  <div class="teams">${matchTeam(m.home, false, Number(m.hs) > Number(m.as))}<div class="big">${m.hs}–${m.as}</div>${matchTeam(m.away, true, Number(m.as) > Number(m.hs))}</div>
  <div class="goals"><div>${ld(m.leadersHome, m.home)}</div><div class="o">${ld(m.leadersAway, m.away)}</div></div>
  <div class="meta" style="margin-top:10px"><span>${esc(m.venue)}</span></div></div>`;
  html += basketballStatsView(m);
  const rows = DATA.b.players.map((p, i) => ({ p, i, g: bGame(p, m.no) })).filter(x => x.g && min2(x.g['Dakika']) > 0).sort((a, b) => (+b.g['Sayı'] || 0) - (+a.g['Sayı'] || 0));
  const dnp = DATA.b.players.filter(p => { const g = bGame(p, m.no); return !g || !min2(g['Dakika']); });
  if (rows.length) html += `<h2>Oyuncular</h2><div class="tbl"><table><thead><tr><th>Oyuncu</th><th>Dk</th><th>Sayı</th><th>2S</th><th>3S</th><th>SA</th><th>Rib</th><th>Ast</th><th>Top ç.</th><th>Top k.</th><th>Blok</th><th>PIR</th></tr></thead><tbody>
  ${rows.map(({ p, i, g }) => `<tr class="click" data-go="b-oyuncu-${i}"><td>${playerLabel(p.name, 'Beşiktaş', p.photo)}${g['İLK 5'] === 'Y' ? ' <span class="mute">★</span>' : ''}</td><td>${esc(g['Dakika'])}</td><td><b>${esc(g['Sayı'])}</b></td><td>${esc(g['2P İsabet'])}/${esc(g['2P Deneme'])}</td><td>${esc(g['3P İsabet'])}/${esc(g['3P Deneme'])}</td><td>${esc(g['FT İsabet'])}/${esc(g['FT Deneme'])}</td><td>${esc(g['Total'])}</td><td>${esc(g['AST'])}</td><td>${esc(g['STL'])}</td><td>${esc(g['TO'])}</td><td>${esc(g['Blocks F'])}</td><td>${esc(g['PIR'])}</td></tr>`).join('')}</tbody></table></div>
  <p class="note">★ ilk 5. Oynamayanlar: ${dnp.map(p => playerLabel(p.name, 'Beşiktaş', p.photo)).join(', ') || '—'}</p>`;
  return html;
}
function bAgg(p, org) {
  const ms = DATA.b.matches;
  const gs = p.games.filter(g => min2(g['Dakika']) > 0 && (!org || (ms.find(m => m.no === +g['S.N.']) || {}).org === org));
  const s = k => gs.reduce((t, g) => t + (+g[k] || 0), 0), n = gs.length;
  return { n, s, gs, min: gs.reduce((t, g) => t + min2(g['Dakika']), 0), avg: k => n ? s(k) / n : null, start: gs.filter(g => g['İLK 5'] === 'Y').length };
}
function viewKadroB() {
  if (!DATA.b) return noData('b');
  const mevki = state.filter.bMevki || 'all';
  const ps = DATA.b.players.map((p, i) => ({ p, i, a: bAgg(p) }))
    .filter(({ p, a }) => a.start >= 1 && (mevki === 'all' || window.TAMGA.kart.mevkiB(p.pos) === mevki));
  return `<h1>Kadro · basketbol</h1>${skartSekmeler('bMevki', [['all', 'All'], ['1 numara', 'PG'], ['2 numara', 'SG'], ['3 numara', 'SF'], ['4 numara', 'PF'], ['5 numara', 'C']], mevki)}<div class="grid2">${ps.map(({ p, i, a }) => `<button class="pl" data-go="b-oyuncu-${i}">${playerPortrait(p.name, 'Beşiktaş', p.photo, 'roster')}<span class="n">${esc(p.name)}<small>${esc(p.pos)} · ${a.n} maç · ${n1(a.avg('Sayı'))} sayı · ${n1(a.avg('Total'))} rib · ${n1(a.avg('AST'))} ast</small></span></button>`).join('')}</div>`;
}
function viewOyuncuB() {
  if (!DATA.b) return noData('b');
  const p = DATA.b.players[+state.arg]; if (!p) return backBtn('b-kadro', 'Kadro') + '<div class="empty">Oyuncu bulunamadı.</div>';
  const tabs = [['', 'Toplam'], ...[...new Set(DATA.b.matches.map(m => m.org))].filter(Boolean).map(o => [o, o])];
  const line = (lab, a) => {
    const fg2 = ratio(a.s('2P İsabet'), a.s('2P Deneme')), fg3 = ratio(a.s('3P İsabet'), a.s('3P Deneme')), ft = ratio(a.s('FT İsabet'), a.s('FT Deneme'));
    return `<tr class="${lab === 'Toplam' ? 'me' : ''}"><td>${lab}</td><td>${a.n}</td><td>${a.start}</td><td>${a.n ? n1(a.min / a.n) : '–'}</td><td>${n1(a.avg('Sayı'))}</td><td>${n1(a.avg('Total'))}</td><td>${n1(a.avg('AST'))}</td><td>${n1(a.avg('STL'))}</td><td>${n1(a.avg('TO'))}</td><td>${n1(a.avg('PIR'))}</td><td>${pct(fg2)}</td><td>${pct(fg3)}</td><td>${pct(ft)}</td></tr>`;
  };
  const a = bAgg(p);
  const kartTurnuva = state.filter.bKartTurnuva || 'all';
  const kartGames = p.games.filter(g => {
    if (kartTurnuva === 'all') return true;
    const m = DATA.b.matches.find(x => x.no === +g['S.N.']);
    return m && m.org === kartTurnuva;
  });
  const kartHtml = `<div class="skart">${skartBaslik(p.photo, p.no ? `${p.name} · ${p.no}` : p.name, [p.country, p.height].filter(Boolean).join(' · '), window.TAMGA.kart.mevkiBKisaltma(p.pos) || p.pos)}
  ${skartSekmeler('bKartTurnuva', [['all', 'All'], ['EuroLeague', 'EuroLeague'], ['BSL', 'BSL']], kartTurnuva)}
  ${skartGruplar(window.TAMGA.kart.basketOyuncu(kartGames), window.TAMGA.kart.mevkiBKisaltma(p.pos) ? 'b:' + window.TAMGA.kart.mevkiBKisaltma(p.pos) : null)}</div>`;
  const ts = a.s('Sayı') / (2 * (a.s('2P Deneme') + a.s('3P Deneme') + 0.44 * a.s('FT Deneme')) || 1);
  const efg = (a.s('2P İsabet') + 1.5 * a.s('3P İsabet')) / ((a.s('2P Deneme') + a.s('3P Deneme')) || 1);
  const pts = a.gs.map(g => ({ v: +g['Sayı'] || 0, g }));
  const mx = Math.max(10, ...pts.map(x => x.v));
  return `${backBtn('b-kadro', 'Kadro')}
  <div class="hero phero">${playerPortrait(p.name, 'Beşiktaş', p.photo, 'profile')}<div class="meta"><span>#${esc(p.no)} · ${esc(p.pos)}</span></div><div class="nm" style="font-size:34px;margin:6px 0">${esc(p.name)}</div>
  <div class="meta"><span>${a.n} maç</span><span>${n1(a.avg('Sayı'))} sayı</span><span>${n1(a.avg('Total'))} ribaund</span><span>${n1(a.avg('AST'))} asist</span><span>${n1(a.avg('PIR'))} PIR</span></div></div>
  ${p.photo ? '' : window.TAMGA.logoSecim?.kart(p.name, 'p') || ''}
  ${kartHtml}
  <h2>Künye</h2><div class="facts">${[['Mevki', p.pos], ['Ülke', p.country], ['Boy', p.height], ['Doğum', p.born], ['Gerçek şut %', pct(ts)], ['Efektif şut %', pct(efg)]].filter(f => f[1]).map(([k, v]) => `<div><span>${esc(k)}</span><b>${esc(v)}</b></div>`).join('')}</div>
  <!--RANKS-->
  <h2>Sezon ortalamaları</h2><div class="tbl"><table><thead><tr><th>Kulvar</th><th>Maç</th><th>İlk 5</th><th>Dk</th><th>Sayı</th><th>Rib</th><th>Ast</th><th>Top ç.</th><th>Top k.</th><th>PIR</th><th>2S %</th><th>3S %</th><th>SA %</th></tr></thead><tbody>
  ${tabs.slice(1).map(([o, l]) => line(l, bAgg(p, o))).join('')}${line('Toplam', a)}</tbody></table></div>
  ${pts.length ? `<h2>Maç maç sayı</h2><div class="card"><div class="spark">${pts.map(x => `<i class="${x.v >= 15 ? 'hi' : ''}" style="height:${Math.max(2, x.v / mx * 100)}%"></i>`).join('')}</div><div class="legend"><span>İlk maç</span><span>15+ sayı kırmızı</span><span>Son maç</span></div></div>` : ''}
  <h2>Maç maç</h2><div class="tbl"><table><thead><tr><th>Rakip</th><th>Kulvar</th><th>Dk</th><th>Sayı</th><th>Rib</th><th>Ast</th><th>PIR</th></tr></thead><tbody>
  ${p.games.slice().reverse().map(g => { const m = DATA.b.matches.find(x => x.no === +g['S.N.']) || {}; const dnp = !min2(g['Dakika']); return `<tr class="click" data-go="b-mac-${esc(g['S.N.'])}"><td>${teamName(g['RAKİP'] || m.rival, 'b')}</td><td>${esc(m.org || '')}</td>${dnp ? '<td colspan="5" class="mute">Oynamadı</td>' : `<td>${esc(g['Dakika'])}</td><td>${esc(g['Sayı'])}</td><td>${esc(g['Total'])}</td><td>${esc(g['AST'])}</td><td>${esc(g['PIR'])}</td>`}</tr>`; }).join('')}</tbody></table></div>
  ${p.career.length ? `<h2>Kariyer</h2><div class="tbl"><table><thead><tr><th>Sezon · takım</th><th>Sayı</th><th>Rib</th><th>Ast</th></tr></thead><tbody>${p.career.map(c => `<tr><td>${esc(c.season)} ${teamName(c.team, 'b')}</td><td>${n1(c.pts)}</td><td>${n1(c.reb)}</td><td>${n1(c.ast)}</td></tr>`).join('')}</tbody></table></div>` : ''}`;
}

// ---------- standings / API / rakip / karşılaştırma ----------
const STOP = new Set(['fk', 'sk', 'jk', 'fc', 'cf', 'ac', 'bc', 'bk', 'kk', 'afc', 'club', 'spor', 'sport', 'istanbul', 'kulubu', 'basket', 'basketball', 'basketbol', 'team', 'the', 'sc', 'calcio', 'cfc', 'olympique', 'real', 'sporting', 'athletic', 'united', 'city']);
const toks = s => String(s || '').toLocaleLowerCase('tr').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ı/g, 'i').replace(/[^a-z0-9 ]/g, ' ').split(/\s+/).map(t => t.replace(/spor$/, '')).filter(t => t.length >= 3 && !STOP.has(t));
function sim(a, b) {
  if (normName(a) === normName(b)) return 99;
  let best = 0;
  for (const x of toks(a)) for (const y of toks(b)) {
    if (x === y) best = Math.max(best, x.length);
    else if (x.length >= 4 && y.length >= 4 && (x.startsWith(y) || y.startsWith(x))) best = Math.max(best, Math.min(x.length, y.length));
  }
  return best;
}
function bestMatch(name, list, key = x => x) { let b = null, bs = 3; for (const x of list) { const s = sim(name, key(x)); if (s > bs) { bs = s; b = x; } } return b; }
const isLatest = () => { const l = IDX.v && IDX.v.seasons[SP[state.s]]; return !!(l && l[0] && DATA[state.s] && l[0].season === DATA[state.s].season); };

function excelTables() { return (DATA[state.s] && DATA[state.s].standings) || []; }
function apiTeams(api) { const m = new Map(); if (!api) return []; for (const l of api.leagues || []) { for (const g of l.standings || []) for (const r of g.rows) m.set(r.id, r.team); for (const f of l.fixtures || []) { m.set(f.home.id, f.home.name); m.set(f.away.id, f.away.name); } } return [...m].map(([id, name]) => ({ id, name })); }
function apiFixturesOf(api, teamId) {
  const all = new Map();
  for (const l of (api && api.leagues) || []) for (const f of l.fixtures || []) if (f.home.id === teamId || f.away.id === teamId) all.set(f.id, f);
  if (api && api.team === teamId) for (const f of api.teamFixtures || []) all.set(f.id, f);
  return [...all.values()].sort((a, b) => a.date < b.date ? -1 : 1);
}
const DONE = new Set(['FT', 'AET', 'PEN', 'AOT', 'AWD', 'WO']);
const isDone = f => DONE.has(f.status) || (f.hs != null && f.as != null && new Date(f.date) < Date.now() - 3 * 3600e3 && !['NS', 'TBD', 'PST', 'CANC'].includes(f.status));
const BSL_FIXTURES = 'https://www.tbf.org.tr/ligler/bsl/haberler';
// Basketbol fikstürü: EuroLeague resmî servisten, BSL (ve servis yoksa EuroLeague) takım Excel'inin Fikstür sayfasından
const BJK_B = 'Beşiktaş Fuzul İstanbul';
const roundTr = r => { const m = /^(Week|Round)\s*(\d+)$/i.exec(r || ''); return m ? m[2] + (/week/i.test(m[1]) ? '. hafta' : '. tur') : (r || ''); };
function bFixtures(api) {
  const me = (api && api.team) || 'BES', now = Date.now(), today = MATCH_DAY.format(now);
  const fromApi = ((api && api.teamFixtures) || []).filter(f => !isDone(f) && !['CANC', 'ABD'].includes(f.status) && !(Date.parse(f.date) < now - 3 * 3600e3)).map(f => ({ ...f, org: 'EuroLeague' }));
  const hasEL = fromApi.length > 0;
  const fromXl = ((DATA.b && DATA.b.fixtures) || []).filter(x => !(hasEL && x.org === 'EuroLeague')).map((x, i) => {
    const bjk = { id: me, name: BJK_B }, opp = { id: 'x-' + normName(x.opp), name: x.opp }, timed = x.date.includes('T');
    return { id: 'xl' + i, date: x.date, status: timed ? 'NS' : 'TBD', org: x.org, league: { name: x.org, round: roundTr(x.round) }, home: x.home ? bjk : opp, away: x.home ? opp : bjk, hs: null, as: null, venue: x.venue };
  }).filter(f => f.status === 'TBD' ? f.date.slice(0, 10) >= today : Date.parse(f.date) > now - 3 * 3600e3);
  return fromApi.concat(fromXl).sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
}
// Futbol: API lig adını Excel kulvar koduna çevirir (Süper Lig → SL, UEFA Avrupa Ligi → UEL …)
function fOrgOf(f) {
  const n = String((f.league && (f.league.id || '') + ' ' + (f.league.name || '')) || '').toLowerCase();
  if (/tur\.1|süper lig|super lig/.test(n)) return 'SL';
  if (/europa\b|avrupa ligi/.test(n) && !/conference|konferans/.test(n)) return 'UEL';
  if (/conference|konferans/.test(n)) return 'UECL';
  if (/champions|şampiyonlar/.test(n)) return 'UCL';
  if (/tur\.cup|türkiye kupas|turkish cup/.test(n)) return 'TK';
  if (/super cup|süper kupa/.test(n)) return 'SK';
  return 'other';
}
const fOrgFilter = list => { const cur = state.filter.fOrg || 'all'; return cur === 'all' ? list.filter(f => fOrgOf(f) !== 'other') : list.filter(f => fOrgOf(f) === cur); };
const bOrgFilter = list => { const cur = state.filter.bOrg || 'all'; return cur === 'all' ? list : list.filter(f => f.org === cur); };
const MATCH_DATE = new Intl.DateTimeFormat('tr-TR', { timeZone: MATCH_ZONE, dateStyle: 'long' });
const MATCH_DATE_TIME = new Intl.DateTimeFormat('tr-TR', { timeZone: MATCH_ZONE, dateStyle: 'long', timeStyle: 'short', hourCycle: 'h23' });
function startMatchCountdown() {
  const node = $('[data-next-kickoff]');
  if (!node) return;
  const time = Number(node.dataset.nextKickoff);
  if (!Number.isFinite(time)) return;
  const sports = window.TAMGA.sports;
  countdownTimer = setInterval(() => {
    const now = Date.now();
    if (!node.isConnected || time <= now) {
      clearInterval(countdownTimer);
      if (node.isConnected) render();
      return;
    }
    node.innerHTML = sports.countdownParts(sports.remaining(time, now));
  }, 1000);
}

async function viewSportMatches() {
  const sport = state.s;
  const results = sport === 'f' ? viewMaclarF() : viewMaclarB();
  if (!isLatest()) return results;
  const api = await ensureApi(sport);
  const now = Date.now();
  const bOrg = state.filter.bOrg || 'all';
  const fOrg = state.filter.fOrg || 'all';
  const match = window.TAMGA.sports.nextFixture(sport === 'b' ? bOrgFilter(bFixtures(api)) : fOrgFilter(api?.teamFixtures ?? []), now);
  const bsl = sport === 'b' ? ` BSL maçları Excel fikstürünüzden. <a href="${BSL_FIXTURES}" target="_blank" rel="noopener noreferrer">BSL’nin resmî program duyuruları</a>` : '';
  const heading = sport === 'b' && bOrg !== 'all' ? `Sıradaki ${bOrg} maçı` : sport === 'f' && fOrg !== 'all' ? `Sıradaki ${ORG_LONG[fOrg] || fOrg} maçı` : 'Sıradaki maç';
  const checked = Date.parse(api?.checked);
  const footer = `<p class="small mute">${api?.source ? `${esc(api.source)}${Number.isFinite(checked) ? ` · Son kontrol ${esc(MATCH_DATE_TIME.format(checked))} (KST)` : ''}.` : ''}${bsl}</p>`;
  let content = '<p>Fikstürde yaklaşan maç görünmüyor.</p>';
  let orgMark = '';
  if (match) {
    const { fixture, timed, time } = match;
    const side = team => `<span>${tlogo(team.name, 'logo', sport, team.logo)}<b>${esc(clubDisplayName(team.name))}</b></span>`;
    const when = timed ? `${MATCH_DATE_TIME.format(time)} (KST)` : `${MATCH_DATE.format(time)} · Saat açıklanmadı`;
    const orgSrc = window.TAMGA.takvimKat?.orgLogo(fixture.league?.name, sport);
    if (orgSrc) orgMark = `<img class="sport-org" src="${esc(orgSrc)}" alt="" width="56" height="56">`;
    content = `<div class="sport-match">${side(fixture.home)}<span aria-hidden="true">–</span>${side(fixture.away)}</div>
      <p>${esc([fixture.league?.name, when].filter(Boolean).join(' · '))}</p>
      ${timed ? window.TAMGA.sports.countdown(time, now) : ''}
      <button type="button" class="btn ghost" data-tab="fikstur">Fikstür</button>`;
  }
  return results.replace('</h1>', `</h1><section class="card sport-next"><div class="sport-next-head"><h2>${heading}</h2>${orgMark}</div>${content}${footer}</section>`);
}
function resOf(f, id) { const h = f.home.id === id, a = h ? f.hs : f.as, b = h ? f.as : f.hs; return a > b ? 'G' : a < b ? 'M' : 'B'; }
function fxRow(f, teamId, next = false) {
  const p = dParts(f.date, f.status !== 'TBD' && f.date.includes('T')), done = isDone(f);
  const meHome = f.home.id === teamId, opp = meHome ? f.away : f.home;
  let score = `<span class="mute small">${esc(p.t)}${p.t && p.t !== '—' ? ' KST' : ''}</span>`;
  if (done && f.hs != null) { const a = meHome ? f.hs : f.as, b = meHome ? f.as : f.hs, r = resOf(f, teamId); score = `${a}-${b} <span class="r ${r}">${r}</span>`; }
  const org = window.TAMGA.takvimKat?.orgLogo(f.league?.name, state.s);
  const sides = meHome ? [f.home, f.away] : [f.home, f.away];
  const meta = [next ? 'Sıradaki maç' : '', f.league.name, f.league.round, meHome ? 'İç saha' : 'Deplasman', f.venue]
    .filter(Boolean).map(esc).join(' · ');
  return `<button class="row fx-kart${next ? ' fx-sonraki' : ''}" data-go="${state.s}-rakip-${normName(opp.name)}"><span class="d"><b>${p.d}</b>${p.m}</span>${org ? `<img class="fx-org" src="${esc(org)}" alt="" width="32" height="32" loading="lazy">` : ''}<span class="t"><span class="tn fx-takimlar">${teamName(sides[0])}<span class="fx-ayrac" aria-hidden="true">–</span>${teamName(sides[1])}</span><small>${meta}</small></span><span class="score">${score}</span></button>`;
}
function apiNote(k) {
  const st = IDX.v && IDX.v.api && IDX.v.api[SP[k]];
  if (!isLatest()) return 'Fikstür yalnızca güncel sezon için gösterilir.';
  if (st && st.error) return st.error;
  if (!st) return 'Fikstür verisi henüz alınmadı.';
  return '';
}

function standingsTable(t, opts = {}) {
  const bb = state.s === 'b', hasPts = t.rows.some(r => r.pts != null), hasD = !bb && t.rows.some(r => r.d != null);
  return `<div class="tbl"><table><thead><tr><th>Takım</th><th>O</th><th>G</th>${hasD ? '<th>B</th>' : ''}<th>M</th><th>${bb ? 'Sayı' : 'Gol'}</th><th>Av.</th>${hasPts ? '<th>P</th>' : '<th>%</th>'}</tr></thead><tbody>
  ${t.rows.map(r => { const me = isBJK(r.team) || (opts.hl && normName(r.team) === opts.hl); const av = r.f != null && r.a != null ? r.f - r.a : null; return `<tr class="click ${me ? 'me' : ''}" data-go="${state.s}-rakip-${normName(r.team)}"><td><span class="tn">${r.pos}. ${tlogo(r.team)}${esc(clubDisplayName(r.team))}</span></td><td>${n0(r.p)}</td><td>${n0(r.w)}</td>${hasD ? `<td>${n0(r.d)}</td>` : ''}<td>${n0(r.l)}</td><td>${r.f != null ? r.f + ":" + r.a : "–"}</td><td>${av == null ? '–' : (av > 0 ? '+' : '') + av}</td>${hasPts ? `<td><b>${n0(r.pts)}</b></td>` : `<td>${r.p ? Math.round(r.w / r.p * 100) : 0}</td>`}</tr>`; }).join('')}
  </tbody></table></div>`;
}
async function viewPuan() {
  const tabs = excelTables();
  let src = 'excel', list = tabs.map(t => ({ name: t.name, rows: t.rows }));
  if (!list.length && isLatest()) {
    const api = await ensureApi(state.s); src = 'api';
    list = ((api && api.leagues) || []).flatMap(l => (l.standings || []).map(g => ({ name: l.name + (g.name && g.name !== l.name ? ' · ' + g.name : ''), rows: g.rows })));
  }
  if (!list.length) return `<h1>Puan durumu</h1><div class="empty">Bu sezon için puan tablosu yok.</div>`;
  const key = state.s + 'Tbl', cur = Math.min(+(state.filter[key] || 0), list.length - 1);
  return `<h1>Puan durumu</h1>${chips(key, list.map((t, i) => [i, t.name]), cur)}${standingsTable(list[cur])}
  <p class="note">Kaynak: ${src === 'excel' ? 'Excel dosyanız' : 'internetten alınan tablo'}. Bir takıma dokunarak rakip sayfasını açın.</p>`;
}
async function viewFikstur() {
  const api = isLatest() ? await ensureApi(state.s) : null;
  const note = apiNote(state.s);
  let html = `<h1>Fikstür</h1>`;
  const bb = state.s === 'b', allB = bb && isLatest() ? bFixtures(api) : [];
  if (bb && allB.length) { const orgs = ['EuroLeague', 'BSL'].filter(o => allB.some(f => f.org === o)); html += chips('bOrg', [['all', 'All'], ...orgs.map(o => [o, o])], state.filter.bOrg || 'all'); }
  const up = bb ? bOrgFilter(allB) : (api && api.teamFixtures ? api.teamFixtures.filter(f => !isDone(f) && !['CANC', 'ABD'].includes(f.status)) : []);
  if (!up.length) return html + `<div class="card"><b>Planlanmış maç görünmüyor</b>${note ? `<p class="small mute">${esc(note)}</p>` : ''}</div>`;
  let month = '';
  up.forEach((f, i) => {
    const p = dParts(f.date, f.status !== 'TBD' && f.date.includes('T')), mk = p.m + ' ' + p.y;
    if (mk !== month) { month = mk; html += `<h3>${esc(mk)}</h3>`; }
    html += `<div class="list" style="margin-bottom:8px">${fxRow(f, (api && api.team) || 'BES', i === 0)}</div>`;
  });
  return html + `<p class="note">Saatler Kore saatiyle (KST). Kaynak: ${bb ? 'EuroLeague resmî fikstürü; BSL maçları Excel dosyanızın Fikstür sayfasından' : esc((api && api.source) || 'API')}.${api && api.checked ? ` Son kontrol: ${esc(ago(Date.parse(api.checked)))}.` : ''}</p>`;
}
function teamNameFromSlug(slug) {
  for (const t of excelTables()) for (const r of t.rows) if (normName(r.team) === slug) return r.team;
  const api = API[state.s]; if (api) for (const t of apiTeams(api)) if (normName(t.name) === slug) return t.name;
  return null;
}
// Kulüp künyesi + kadro (kullanıcının lig dosyalarındaki "Kulüp Bilgileri" ve "Kadro ve Teknik Heyet")
function clubBlock(lig, name) {
  if (!lig) return '';
  let C = null, R = [];
  for (const L of Object.values(lig)) {
    if (!L || !L.clubs) continue;
    const c = bestMatch(name, L.clubs, x => x.team);
    if (c && sim(c.team, name) > 3) { if (!C) C = c; if (!R.length && L.roster) R = L.roster.filter(r => r.team === c.team); }
  }
  if (!C && !R.length) return '';
  const fk = C ? [['Kulüp', C.full], ['Şehir', C.city], ['Kuruluş', C.founded], [state.s === 'b' ? 'Salon' : 'Stadyum', C.venue], [state.s === 'b' ? 'Başantrenör' : 'Teknik direktör', C.coach], ['Lig', C.league]].filter(x => x[1]) : [];
  let h = '';
  if (C) h += `<h2>Kulüp künyesi</h2><div class="facts">${fk.map(([k, v]) => `<div><span>${esc(k)}</span><b>${k === 'Kulüp' ? teamName({ name: v, logo: logoOf(name) }) : esc(v)}</b></div>`).join('')}</div>${C.history || C.honours ? `<div class="card" style="margin-top:10px">${C.history ? `<p class="small" style="margin:0 0 6px"><b>Tarihçe.</b> ${esc(C.history)}</p>` : ''}${C.honours ? `<p class="small" style="margin:0"><b>Öne çıkan başarılar.</b> ${esc(C.honours)}</p>` : ''}</div>` : ''}`;
  const pl = R.filter(r => !r.staff), st = R.filter(r => r.staff);
  if (pl.length) {
    const ord = state.s === 'b' ? ['Gard', 'G', 'PG', 'SG', 'Forvet', 'F', 'SF', 'PF', 'Pivot', 'C'] : ['GK', 'DF', 'D', 'MF', 'M', 'FW', 'F'];
    const oi = r => { const i = ord.findIndex(o => String(r.role).toUpperCase().startsWith(o.toUpperCase())); return i < 0 ? 99 : i; };
    pl.sort((a, b) => oi(a) - oi(b) || (a.no || 999) - (b.no || 999));
    const ages = pl.map(r => r.age).filter(Boolean), hs = pl.map(r => r.h).filter(Boolean);
    h += `<h2>Kadro <span class="mute small" style="font-weight:500">${pl.length} oyuncu${ages.length ? ' · yaş ort. ' + n1(ages.reduce((a, b) => a + b, 0) / ages.length) : ''}${hs.length ? ' · boy ort. ' + n0(hs.reduce((a, b) => a + b, 0) / hs.length) + ' cm' : ''}</span></h2>
    <div class="tbl"><table><thead><tr><th>No</th><th class="l">Oyuncu</th><th class="l">Mevki</th><th class="l">Ülke</th><th>Yaş</th><th>Boy</th></tr></thead><tbody>${pl.map(r => `<tr><td>${r.no ?? ''}</td><td class="l">${playerLabel(r.name, name, r.photo)}</td><td class="l">${esc(r.role)}</td><td class="l mute">${esc(r.c || '')}</td><td>${r.age ?? ''}</td><td>${r.h ?? ''}</td></tr>`).join('')}</tbody></table></div>`;
  }
  if (st.length) h += `<h2>Teknik heyet</h2><div class="tbl"><table><tbody>${st.map(r => `<tr><td class="l">${esc(r.name)}</td><td class="l mute" style="white-space:normal">${esc(r.role)}</td></tr>`).join('')}</tbody></table></div>`;
  return h + `<p class="note">Kulüp ve kadro bilgileri lig dosyalarınızdan.</p>`;
}
async function viewRakip() {
  const slug = state.arg, name = teamNameFromSlug(slug) || slug;
  const api = isLatest() ? await ensureApi(state.s) : null;
  const at = api ? bestMatch(name, apiTeams(api), t => t.name) : null;
  const fx = at ? apiFixturesOf(api, at.id) : [];
  const done = fx.filter(isDone), up = fx.filter(f => !isDone(f) && !['CANC', 'ABD'].includes(f.status));
  const form = done.slice(-5).map(f => resOf(f, at.id));
  const pos = excelTables().map(t => ({ t, r: t.rows.find(r => sim(r.team, name) > 3) })).filter(x => x.r);
  const h2h = state.s === 'f' ? fMatches().filter(m => sim(m['Rakip'], name) > 3) : bMatches().filter(m => sim(m.rival, name) > 3);
  const key = 'rk' + slug, cur = Math.min(+(state.filter[key] || 0), Math.max(0, pos.length - 1));
  const club = isLatest() ? clubBlock(await ensureLig(state.s), name) : '';
  return `${backBtn(state.s + '-puan', 'Puan durumu')}
  <div class="hero"><div class="nm" style="font-size:32px;display:flex;align-items:center;gap:12px">${tlogo(name, 'hlogo big')}${esc(clubDisplayName(name))}</div>
  <div class="meta" style="margin-top:6px">${pos.map(x => `<span>${teamName(x.t.name)}: ${x.r.pos}.${x.r.pts != null ? ' · ' + x.r.pts + ' P' : ' · ' + x.r.w + 'G ' + x.r.l + 'M'}</span>`).join('')}</div>
  ${form.length ? `<div style="margin-top:10px">${formPills(form)}</div>` : ''}</div>
  ${window.TAMGA.logoSecim?.kart(name, state.s) || ''}
  ${isBJK(name) ? '' : `<div class="inline" style="margin:10px 0"><button class="btn" data-go="${state.s}-karsilastir-${slug}">${teamName('Beşiktaş')} ile kıyasla</button></div>`}
  ${h2h.length ? `<h2>Bu sezon ${teamName('Beşiktaş')} ile</h2><div class="list">${h2h.map(m => state.s === 'f'
    ? `<button class="row" data-go="f-mac-${m.date}"><span class="d"><b>${dParts(m.date).d}</b>${dParts(m.date).m}</span><span class="t">${teamName('Beşiktaş', 'f')} ${m['Saha'] === 'İç saha' ? '(İç saha)' : '(Dep.)'}<small>${esc(m['Tur'] || m['Organizasyon'])}</small></span><span class="score">${esc(m['Atılan'])}-${esc(m['Yenilen'])} <span class="r ${esc(m['Sonuç'])}">${esc(m['Sonuç'])}</span></span></button>`
    : `<button class="row" data-go="b-mac-${m.no}"><span class="d"><b>${m.date ? dParts(m.date).d : m.no}</b>${m.date ? dParts(m.date).m : ''}</span><span class="t">${teamName('Beşiktaş', 'b')} ${m.bjkHome ? '(İç saha)' : '(Dep.)'}<small>${esc(m.org)}</small></span><span class="score">${m.pts}-${m.opp} <span class="r ${m.res}">${m.res}</span></span></button>`).join('')}</div>` : ''}
  ${club}
  ${pos.length ? `<h2>Puan durumları</h2>${chips(key, pos.map((x, i) => [i, x.t.name]), cur)}${standingsTable(pos[cur].t, { hl: normName(pos[cur].r.team) })}` : ''}
  ${at ? `<h2>Son maçlar</h2><div class="list">${done.slice(-8).reverse().map(f => fxRow(f, at.id)).join('') || '<div class="empty">Maç yok.</div>'}</div>
  <h2>Gelecek maçlar</h2><div class="list">${up.slice(0, 6).map(f => fxRow(f, at.id)).join('') || '<div class="empty">Planlanmış maç yok.</div>'}</div>
  <p class="note">Maç listeleri Beşiktaş’ın oynadığı turnuvalardan gelir (${esc((api && api.source) || '')}).</p>` : `<p class="note">${esc(apiNote(state.s) || 'Bu takımın maç listesi API verisinde bulunamadı.')}</p>`}`;
}
function apiSplits(api, id, lgName) {
  if (!api || !id) return null;
  let fx = apiFixturesOf(api, id).filter(isDone);
  if (lgName && state.s === 'f') fx = fx.filter(f => f.league && f.league.id === (isEuro(lgName) ? 'uefa.europa' : 'tur.1'));
  if (!fx.length) return null;
  const h = fx.filter(f => f.home.id === id), a = fx.filter(f => f.away.id === id);
  const w = l => l.filter(f => resOf(f, id) === 'G').length;
  const conc = f => f.home.id === id ? f.as : f.hs, scored = f => f.home.id === id ? f.hs : f.as;
  return { homeW: w(h), homeN: h.length, awayW: w(a), awayN: a.length, cs: fx.filter(f => conc(f) === 0).length, fts: fx.filter(f => scored(f) === 0).length, form: fx.slice(-5).map(f => resOf(f, id)) };
}

async function takimKarti() {
  const bb = state.s === 'b';
  const lig = isLatest() ? await ensureLig(state.s) : null;
  const turnuva = state.filter.takimTurnuva || 'all';
  const branş = `<div class="skart-sekmeler" role="group">
    <button type="button" class="skart-sekme amblem top" data-sport="f" aria-pressed="${!bb}" aria-label="Futbol" title="Futbol"><img src="${(window.TAMGA.amblem || {}).futbol || 'img/ikon/futbol.png'}" alt="Futbol"></button>
    <button type="button" class="skart-sekme amblem top" data-sport="b" aria-pressed="${bb}" aria-label="Basketbol" title="Basketbol"><img src="${(window.TAMGA.amblem || {}).basket || 'img/ikon/basket.png'}" alt="Basketbol"></button></div>`;
  const logo = logoOf('Beşiktaş', state.s) || 'img/0d7efc1766c9d8-96.png';
  let groups = [], sekmeler = '';
  if (!bb) {
    sekmeler = skartSekmeler('takimTurnuva', [['all', 'All'], ['SL', 'Süper Lig'], ['UEL', 'Avrupa Ligi'], ['TK', 'Türkiye Kupası']], turnuva);
    const pick = k => lig && lig[k] ? (lig[k].teams || []).find(t => isBJK(t.team)) : null;
    let sum = null, m = 0;
    if (turnuva === 'TK') {
      const ms = fMatches().filter(x => x.org === 'TK');
      m = ms.length;
      sum = { 'Atılan': ms.reduce((t, x) => t + (+x['Atılan'] || 0), 0), 'Yenilen': ms.reduce((t, x) => t + (+x['Yenilen'] || 0), 0),
        'İY atılan': ms.reduce((t, x) => t + (+x['İY atılan'] || 0), 0), 'İY yenilen': ms.reduce((t, x) => t + (+x['İY yenilen'] || 0), 0),
        'Gol yemedi': ms.filter(x => +x['Yenilen'] === 0).length };
    } else {
      const parts = (turnuva === 'all' ? ['sl', 'uel'] : [turnuva === 'SL' ? 'sl' : 'uel']).map(pick).filter(Boolean);
      sum = {}; m = 0;
      for (const part of parts) { m += part.m || 0; for (const [k, v] of Object.entries(part.sum || {})) if (typeof v === 'number') sum[k] = (sum[k] || 0) + v; }
      if (!parts.length) sum = null;
    }
    groups = sum ? window.TAMGA.kart.futbolTakim(sum, m) : [];
  } else {
    sekmeler = skartSekmeler('takimTurnuva', [['all', 'All'], ['EuroLeague', 'EuroLeague'], ['BSL', 'BSL']], turnuva);
    const pick = k => lig && lig[k] ? (lig[k].teamStats || []).find(t => isBJK(t['Takım'])) : null;
    let t = null;
    if (turnuva === 'all') {
      const parts = ['el', 'bsl'].map(pick).filter(Boolean);
      if (parts.length) {
        const m = parts.reduce((x, p) => x + (p['Maç'] || 0), 0);
        const wavg = k => m ? parts.reduce((x, p) => x + (p[k] || 0) * (p['Maç'] || 0), 0) / m : null;
        t = { 'Maç': m, 'G': parts.reduce((x, p) => x + (p.G || 0), 0), 'M': parts.reduce((x, p) => x + (p.M || 0), 0) };
        for (const k of ['Attığı / maç', 'Yediği / maç', 'Fark / maç', 'Ribaund', 'Asist', 'Top çalma', 'Top kaybı', 'Blok', 'PIR', '2S %', '3S %', 'SA %']) t[k] = wavg(k);
      }
    } else t = pick(turnuva === 'EuroLeague' ? 'el' : 'bsl');
    let rib = null;
    if (DATA.b) {
      const ms = DATA.b.matches.filter(x => turnuva === 'all' || x.org === turnuva);
      if (ms.length) rib = {
        oreb: ms.reduce((x, m2) => x + (+(m2.team || {})['Hücum rib.'] || 0), 0) / ms.length,
        dreb: ms.reduce((x, m2) => x + (+(m2.team || {})['Savunma rib.'] || 0), 0) / ms.length,
      };
    }
    groups = window.TAMGA.kart.basketTakim(t, rib);
  }
  const ad = bb ? 'Beşiktaş Fuzul İstanbul' : 'Beşiktaş JK';
  return `<div class="skart">${skartBaslik(logo, ad, bb ? 'Basketbol · Takım' : 'Futbol · Takım', '', true)}${branş}${sekmeler}${groups.length ? skartGruplar(groups) : '<div class="empty">Takım istatistiği verisi yok.</div>'}</div>`;
}

async function viewKarsilastir() {
  const mode = state.filter.cmpMode || 'takim';
  const top = `<h1>Karşılaştırma</h1>${chips('cmpMode', [['takim', 'Takım'], ['oyuncu', 'Beşiktaş içi'], ['dis', 'Diğer takımların oyuncuları'], ['sira', 'Ligde sıralama']], mode).replace('class="chips"', 'class="chips wrap"')}`;
  if (mode === 'oyuncu') return top + playerCompare();
  if (mode === 'dis') return top + await outsideCompare();
  if (mode === 'sira') return top + await rankView();
  const kart = await takimKarti();
  const tabs = excelTables().filter(t => t.rows.some(r => isBJK(r.team)));
  if (!tabs.length) return top + kart + '<div class="empty">Bu sezon için puan tablosu olmadığından takım karşılaştırması yapılamıyor.</div>';
  const slug = state.arg || state.filter.cmpTeam || '';
  let ti = state.filter.cmpTbl != null ? +state.filter.cmpTbl : Math.max(0, tabs.findIndex(t => slug && t.rows.some(r => normName(r.team) === slug)));
  ti = Math.min(ti, tabs.length - 1);
  const T = tabs[ti];
  const rows = T.rows.filter(r => !isBJK(r.team));
  const R = rows.find(r => normName(r.team) === slug) || null;
  let html = top + kart + chips('cmpTbl', tabs.map((t, i) => [i, t.name]), ti) + `<div class="field"><label for="cmpTeam">Rakip</label><select id="cmpTeam"><option value="">Takım seçin…</option>${rows.map(r => `<option value="${normName(r.team)}" ${R && r === R ? 'selected' : ''}>${r.pos}. ${esc(clubDisplayName(r.team))}</option>`).join('')}</select></div>`;
  if (!R) return html + '<div class="empty">Kıyaslamak için bir rakip seçin.</div>';
  const B = T.rows.find(r => isBJK(r.team));
  const pm = (r, k) => r.p ? r[k] / r.p : null, f2 = v => n1(v, 2), f1 = v => n1(v), pc = v => v == null ? '–' : '%' + Math.round(v * 100);
  const X2 = (k, fn, f, low) => ({ k, a: fn(B), b: fn(R), fa: f, fb: f, low });
  const bb = state.s === 'b';
  const list = [X2('Sıra', r => r.pos, null, true), ...(B.pts != null ? [X2('Puan', r => r.pts)] : []), X2('Oynanan', r => r.p), X2('Galibiyet', r => r.w), ...(!bb ? [X2('Beraberlik', r => r.d)] : []), X2('Mağlubiyet', r => r.l, null, true),
    X2('Galibiyet oranı', r => r.p ? r.w / r.p : null, pc), ...(!bb && B.pts != null ? [X2('MB puan', r => pm(r, 'pts'), f2)] : []),
    X2(bb ? 'Atılan sayı / maç' : 'MB gol', r => pm(r, 'f'), bb ? f1 : f2), X2(bb ? 'Yenilen sayı / maç' : 'MB yenilen', r => pm(r, 'a'), bb ? f1 : f2, true),
    X2(bb ? 'Net fark / maç' : 'Averaj', r => bb ? (r.p ? (r.f - r.a) / r.p : null) : r.f - r.a, bb ? f1 : null)];
  const api = isLatest() ? await ensureApi(state.s) : null;
  const teams = apiTeams(api);
  const ab = bestMatch('Beşiktaş', teams, t => t.name), ar = bestMatch(R.team, teams, t => t.name);
  const sa = apiSplits(api, ab && ab.id, T.name), sb = apiSplits(api, ar && ar.id, T.name);
  const lig = isLatest() ? await ensureLig(state.s) : null;
  const xs = ligTeamExtra(lig, T.name, B, R) || teamExtra(api, T.name, B, R);
  if (xs) list.push(...xs.rows.map(r => X2(r[0], x => x === B ? r[1] : r[2], r[3], r[4])));
  if (sa && sb) list.push(X2('İç saha galibiyet', r => r === B ? sa.homeW : sb.homeW), X2('Deplasman galibiyet', r => r === B ? sa.awayW : sb.awayW), ...(!bb ? [X2('Gol yemediği maç', r => r === B ? sa.cs : sb.cs), X2('Gol atamadığı maç', r => r === B ? sa.fts : sb.fts, null, true)] : []));
  html += `<div class="vs"><span class="s tn">${tlogo('Beşiktaş')}Beşiktaş</span><span class="mute small">vs</span><span class="s o tn" style="justify-content:flex-end">${esc(clubDisplayName(R.team))}${tlogo(R.team)}</span></div>
  ${sa && sb ? `<div class="vs"><span>${formPills(sa.form)}</span><span class="mute small">form</span><span style="text-align:right">${formPills(sb.form)}</span></div>` : ''}
  ${bars(list)}
  <p class="note">Kaynak: ${esc(T.name)} tablosu (Excel)${sa && sb ? ', iç saha / deplasman ve form ' + esc(api.source || '') : ''}${xs ? ', maç başı oyun istatistikleri ' + esc(xs.src) : ''}.</p>
  <div class="inline"><button class="btn ghost" data-go="${state.s}-rakip-${normName(R.team)}">${teamName(R.team)} sayfası</button></div>`;
  return html;
}

// ---------- tüm takımların istatistikleri (ESPN / EuroLeague) ----------
const isEuro = n => /avrupa|europa|uefa/i.test(n || '');
function apiPlayers(api, tableName) {
  const P = (api && api.players) || [];
  if (state.s === 'b') return P;
  const want = isEuro(tableName) ? 'UEFA Avrupa Ligi' : 'Süper Lig';
  return P.filter(p => p.lg === want);
}
function ligTeamExtra(lig, tableName, B, R) {
  if (!lig) return null;
  const f1 = v => n1(v), f2 = v => n1(v, 2), pc = v => pct(v);
  if (state.s === 'b') {
    const L = lig[/euro/i.test(tableName) ? 'el' : 'bsl']; if (!L || !L.teamStats || !L.teamStats.length) return null;
    const a = bestMatch('Beşiktaş', L.teamStats, t => t['Takım']), b = bestMatch(R.team, L.teamStats, t => t['Takım']);
    if (!a || !b || a === b) return null;
    const r = (k, h, f, low) => [k, a[h], b[h], f, low];
    return { src: (/euro/i.test(tableName) ? 'EuroLeague' : 'BSL') + ' dosyanız', rows: [r('Ribaund / maç', 'Ribaund', f1), r('Asist / maç', 'Asist', f1), r('Top çalma', 'Top çalma', f1), r('Top kaybı', 'Top kaybı', f1, true), r('Blok', 'Blok', f1), r('PIR / maç', 'PIR', f1), r('2 sayı %', '2S %', pc), r('3 sayı %', '3S %', pc), r('Serbest atış %', 'SA %', pc)] };
  }
  const L = lig[isEuro(tableName) ? 'uel' : 'sl']; if (!L || !L.teams || !L.teams.length) return null;
  const a = bestMatch('Beşiktaş', L.teams, t => t.team), b = bestMatch(R.team, L.teams, t => t.team);
  if (!a || !b || a === b) return null;
  const pm = (t, k) => t.m && t.sum[k] != null ? t.sum[k] / t.m : null, rt = (t, x, y) => ratio(t.sum[x], t.sum[y]);
  const r = (k, fn, f, low) => [k, fn(a), fn(b), f, low];
  const rows = [r('xG / maç', t => pm(t, 'xG'), f2), r('Yenilen xG / maç', t => pm(t, 'xGA'), f2, true), r('xPuan (toplam)', t => t.sum['xPuan'], f1), r('Topa sahip olma', t => pm(t, 'Topa sahip %') == null ? null : pm(t, 'Topa sahip %') / 100, pc),
    r('Şut / maç', t => pm(t, 'Şut'), f1), r('İsabetli şut / maç', t => pm(t, 'İsabetli şut'), f1), r('Net fırsat / maç', t => pm(t, 'Net fırsat'), f1), r('Rakip ceza sahasında topla buluşma', t => pm(t, 'Rakip ceza sahasında topla buluşma'), f1),
    r('Rakip şut / maç', t => pm(t, 'Rakip şut'), f1, true), r('Pas / maç', t => pm(t, 'Pas'), n0), r('Pas isabeti', t => rt(t, 'İsabetli pas', 'Pas'), pc), r('Uzun top isabeti', t => rt(t, 'Uzun top (isabetli)', 'Uzun top (toplam)'), pc), r('Orta isabeti', t => rt(t, 'Orta (isabetli)', 'Orta (toplam)'), pc),
    r('Son 1/3 giriş / maç', t => pm(t, 'Son 1/3 giriş'), f1), r('İkili mücadele', t => pm(t, 'İkili mücadele %') == null ? null : pm(t, 'İkili mücadele %') / 100, pc), r('Hava topu kazanma', t => rt(t, 'Hava topu (kazanılan)', 'Hava topu (toplam)'), pc), r('Başarılı çalım / maç', t => pm(t, 'Çalım (başarılı)'), f1),
    r('Top kapma / maç', t => pm(t, 'Top kapma'), f1), r('Pas arası / maç', t => pm(t, 'Pas arası'), f1), r('Top kazanma / maç', t => pm(t, 'Top kazanma'), f1), r('Top kaybı / maç', t => pm(t, 'Top kaybı'), f1, true),
    r('Koşu (km) / maç', t => pm(t, 'Koşu (km)'), f1), r('Sprint / maç', t => pm(t, 'Sprint'), f1), r('Korner / maç', t => pm(t, 'Korner'), f1), r('Faul / maç', t => pm(t, 'Faul'), f1, true), r('Sarı kart / maç', t => pm(t, 'Sarı kart'), f2, true)];
  return { src: (isEuro(tableName) ? 'Avrupa Ligi' : 'Süper Lig') + ' dosyanız (SofaScore)', rows: rows.filter(x => x[1] != null && x[2] != null && isFinite(x[1]) && isFinite(x[2])) };
}
function teamExtra(api, tableName, B, R) {
  if (!api) return null;
  const f1 = v => n1(v), f2 = v => n1(v, 2), pc = v => pct(v);
  if (state.s === 'b') {
    if (isEuro(tableName) === false && !/euro/i.test(tableName)) return null;
    const TS = api.teamStats || []; if (!TS.length) return null;
    const a = bestMatch('Beşiktaş', TS, t => t.team), b = bestMatch(R.team, TS, t => t.team);
    if (!a || !b) return null;
    const r = (k, fn, f, low) => [k, fn(a), fn(b), f, low];
    return { src: 'EuroLeague', rows: [r('Sayı / maç', t => t.pts, f1), r('Ribaund / maç', t => t.reb, f1), r('Hücum ribaundu', t => t.or, f1), r('Asist / maç', t => t.ast, f1), r('Top çalma', t => t.stl, f1), r('Top kaybı', t => t.to, f1, true), r('Blok', t => t.blk, f1),
      r('2 sayı %', t => ratio(t.p2m, t.p2a), pc), r('3 sayı %', t => ratio(t.p3m, t.p3a), pc), r('Serbest atış %', t => ratio(t.ftm, t.fta), pc), r('PIR / maç', t => t.pir, f1)] };
  }
  const P = apiPlayers(api, tableName); if (!P.length) return null;
  const teams = [...new Set(P.map(p => p.team))];
  const ta = bestMatch('Beşiktaş', teams), tb = bestMatch(R.team, teams);
  if (!ta || !tb) return null;
  const sum = (t, k) => P.filter(p => p.team === t).reduce((x, p) => x + (+p[k] || 0), 0);
  const per = (t, k, row) => row.p ? sum(t, k) / row.p : null;
  const r = (k, fn, f, low) => [k, fn(ta, B), fn(tb, R), f, low];
  return { src: 'ESPN', rows: [r('Şut / maç', (t, w) => per(t, 'sh', w), f1), r('İsabetli şut / maç', (t, w) => per(t, 'sot', w), f1), r('Şut isabeti', t => ratio(sum(t, 'sot'), sum(t, 'sh')), pc),
    r('Gole dönen şut', t => ratio(sum(t, 'g'), sum(t, 'sh')), pc), r('Faul / maç', (t, w) => per(t, 'fc', w), f1, true), r('Sarı kart / maç', (t, w) => per(t, 'yc', w), f2, true), r('Kırmızı kart', t => sum(t, 'rc'), null, true)] };
}
async function outsideCompare() {
  const bb = state.s === 'b';
  const comps = ligComps();
  const lg = state.filter['olg' + state.s] || comps[0][0];
  const all = (await allPlayers()).filter(p => p.lg === lg);
  if (!all.length) return chips('olg' + state.s, comps, lg) + `<div class="empty">Diğer takımların oyuncu istatistikleri yüklenemedi. İnternet bağlantını kontrol edip yeniden dene.<br><br><button class="btn ghost" data-refresh="1">Yeniden dene</button></div>`;
  const teams = [...new Set(all.map(p => p.team))].sort((a, b) => a.localeCompare(b, 'tr'));
  const bjkT = bestMatch('Beşiktaş', teams);
  const mine = all.filter(p => p.team === bjkT).sort((a, b) => (b.m || 0) - (a.m || 0));
  const ot = state.filter['ot' + state.s] && teams.includes(state.filter['ot' + state.s]) ? state.filter['ot' + state.s] : teams.find(t => t !== bjkT);
  const theirs = all.filter(p => p.team === ot).sort((a, b) => (b.m || 0) - (a.m || 0));
  const ai = Math.min(+(state.filter['oa' + state.s] || 0), Math.max(0, mine.length - 1)), bi = Math.min(+(state.filter['ob' + state.s] || 0), Math.max(0, theirs.length - 1));
  const A = mine[ai], Bp = theirs[bi];
  const opt = (L, v) => L.map((p, i) => `<option value="${i}" ${i === v ? 'selected' : ''}>${esc(p.name)}${p.pos ? ' · ' + esc(p.pos) : ''}</option>`).join('');
  let html = chips('olg' + state.s, comps, lg) + `<div class="sel2"><div class="field"><label for="oA">${teamName('Beşiktaş')}</label><select id="oA">${opt(mine, ai)}</select></div>
    <div class="field"><label for="oT">${tlogo(ot)} Rakip takım</label><select id="oT">${teams.filter(t => t !== bjkT).map(t => `<option value="${esc(t)}" ${t === ot ? 'selected' : ''}>${esc(clubDisplayName(t))}</option>`).join('')}</select></div></div>
    <div class="field"><label for="oB">Rakip oyuncu</label><select id="oB">${opt(theirs, bi)}</select></div>`;
  if (!A || !Bp) return html + '<div class="empty">Oyuncu seçin.</div>';
  const R = (k, fn, f, low) => ({ k, a: fn(A), b: fn(Bp), fa: f, fb: f, low });
  const f1 = v => n1(v), f2 = v => n1(v, 2), pc = v => pct(v);
  let rows;
  if (bb) rows = [R('Maç', p => p.m), R('Dakika / maç', p => p.min, f1), R('Sayı', p => p.pts, f1), R('Ribaund', p => p.reb, f1), R('Asist', p => p.ast, f1), R('Top çalma', p => p.stl, f1), R('Top kaybı', p => p.to, f1, true), R('Blok', p => p.blk, f1),
    R('PIR', p => p.pir, f1), R('2 sayı %', p => ratio(p.p2m, p.p2a), pc), R('3 sayı %', p => ratio(p.p3m, p.p3a), pc), R('Serbest atış %', p => ratio(p.ftm, p.fta), pc), R('Faul aldırma', p => p.fd, f1), R('Sayı / 36 dk', p => p.min ? p.pts / p.min * 36 : null, f1)];
  else {
    const gp = p => (p.m || 0) + (p.sub || 0);
    const gk = p => /^G|Goalkeeper/i.test(p.pos || '');
    rows = [R('Maç (ilk 11 + yedek)', gp), R('Gol', p => p.g || 0), R('Asist', p => p.a || 0), R('Gol + asist / maç', p => gp(p) ? ((p.g || 0) + (p.a || 0)) / gp(p) : null, f2), R('Şut / maç', p => gp(p) ? (p.sh || 0) / gp(p) : null, f2),
      R('Şut isabeti', p => ratio(p.sot || 0, p.sh || 0), pc), R('Gol / şut', p => ratio(p.g || 0, p.sh || 0), pc), R('Faul yaptırma / maç', p => gp(p) ? (p.fs || 0) / gp(p) : null, f2), R('Faul / maç', p => gp(p) ? (p.fc || 0) / gp(p) : null, f2, true),
      R('Sarı kart', p => p.yc || 0, null, true), R('Kırmızı kart', p => p.rc || 0, null, true), R('Ofsayt', p => p.off || 0, null, true)];
    if (gk(A) || gk(Bp)) rows.push(R('Kurtarış / maç', p => gp(p) ? (p.sv || 0) / gp(p) : null, f2), R('Yenilen gol / maç', p => gp(p) ? (p.ga || 0) / gp(p) : null, f2, true));
  }
  return html + `<div class="vs"><span class="s tn">${tlogo('Beşiktaş')}${playerLabel(A.name, 'Beşiktaş', A.photo)}</span><span class="mute small">vs</span><span class="s o tn" style="justify-content:flex-end">${playerLabel(Bp.name, ot, Bp.photo)}${tlogo(ot)}</span></div>${bars(rows)}
    <p class="note">${bb ? (A.src === 'excel' ? esc(lg) + ' dosyanızdaki maç maç oyuncu verilerinden, maç başı ortalama.' : 'EuroLeague resmî istatistikleri, maç başı ortalama.') : 'ESPN istatistikleri (' + esc(lg) + '). Tüm takımlar için aynı kaynak kullanıldığından kıyas adildir; Excel’deki ayrıntılı veriler (xG, ikili mücadele vb.) yalnızca Beşiktaş için var.'} Veriler birkaç saatte bir yenilenir.</p>`;
}
// ---------- ligde sıralama ----------
const RANK_STATS = {
  f: [
    ['g', 'Gol', p => p.g || 0], ['a', 'Asist', p => p.a || 0], ['ga', 'Gol + asist', p => (p.g || 0) + (p.a || 0)],
    ['gapm', 'Gol + asist / maç', p => fGp(p) ? ((p.g || 0) + (p.a || 0)) / fGp(p) : null, 'rate', v => n1(v, 2)],
    ['sh', 'Şut', p => p.sh || 0], ['sot', 'İsabetli şut', p => p.sot || 0],
    ['shpm', 'Şut / maç', p => fGp(p) ? (p.sh || 0) / fGp(p) : null, 'rate', v => n1(v, 2)],
    ['acc', 'Şut isabeti', p => (p.sh || 0) >= 5 ? p.sot / p.sh : null, 'rate', v => pct(v)],
    ['fs', 'Faul yaptırma', p => p.fs || 0], ['m', 'Oynanan maç', p => fGp(p)],
    ['sv', 'Kurtarış (kaleci)', p => fGk(p) ? p.sv || 0 : null], ['gapg', 'Yenilen gol / maç (kaleci, az olan önde)', p => fGk(p) && fGp(p) ? (p.ga || 0) / fGp(p) : null, 'rate', v => n1(v, 2), true],
    ['fc', 'Yapılan faul', p => p.fc || 0], ['yc', 'Sarı kart', p => p.yc || 0]
  ],
  b: [
    ['pir', 'PIR', p => p.pir, 'rate'], ['pts', 'Sayı', p => p.pts, 'rate'], ['reb', 'Ribaund', p => p.reb, 'rate'], ['ast', 'Asist', p => p.ast, 'rate'],
    ['stl', 'Top çalma', p => p.stl, 'rate'], ['blk', 'Blok', p => p.blk, 'rate'], ['or', 'Hücum ribaundu', p => p.or, 'rate'], ['min', 'Dakika', p => p.min, 'rate'],
    ['p3', '3 sayı %', p => p.p3a * p.m >= 10 ? p.p3m / p.p3a : null, 'rate', v => pct(v)], ['p2', '2 sayı %', p => p.p2a * p.m >= 15 ? p.p2m / p.p2a : null, 'rate', v => pct(v)],
    ['ft', 'Serbest atış %', p => p.fta * p.m >= 10 ? p.ftm / p.fta : null, 'rate', v => pct(v)], ['fd', 'Faul aldırma', p => p.fd, 'rate'], ['to', 'Top kaybı (az olan önde)', p => p.to, 'rate', null, true]
  ]
};
function fGp(p) { return (p.m || 0) + (p.sub || 0); }
function fGk(p) { return /^G|Goalkeeper/i.test(p.pos || ''); }
function rankList(all, st) {
  const [, , fn, kind, , low] = st;
  const games = p => state.s === 'b' ? (p.m || 0) : fGp(p);
  const maxG = Math.max(0, ...all.map(games));
  const minG = kind === 'rate' ? Math.max(2, Math.ceil(maxG * 0.4)) : 1;
  const L = all.filter(p => games(p) >= minG).map(p => ({ p, v: fn(p) })).filter(x => x.v != null && isFinite(x.v) && (low || kind === 'rate' || x.v > 0));
  L.sort((a, b) => low ? a.v - b.v : b.v - a.v);
  let r = 0; L.forEach((x, i) => { if (i === 0 || x.v !== L[i - 1].v) r = i + 1; x.r = r; });
  return { L, minG };
}
function nameToks(n) { return String(n || '').toLocaleLowerCase('tr').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ı/g, 'i').replace(/[^a-z\s-]/g, ' ').split(/[\s-]+/).filter(t => t.length > 1); }
function samePerson(a, b) {
  const A = nameToks(a), B = nameToks(b); if (!A.length || !B.length) return 0;
  const hit = A.filter(t => B.includes(t)).length;
  return hit / Math.min(A.length, B.length);
}
async function playerRanks() {
  const P = await allPlayers();
  const lig = isLatest() ? await ensureLig(state.s) : null;
  const D = state.s === 'f' ? DATA.f : DATA.b, me = D && D.players[+state.arg]; if (!me) return '';
  const lgs = ligComps();
  const STS = RANK_STATS[state.s];
  let out = '';
  for (const [lg, label] of lgs) {
    const all = P.filter(p => p.lg === lg);
    const items = [];
    const LD = state.s === 'f' && lig && lig[ligKey(lg)] && lig[ligKey(lg)].leaders;
    if (LD) LD.forEach(b => { const x = b.list.find(y => /be[sş]ikta[sş]/i.test(y.team) && samePerson(me.name, y.name) >= 0.5); if (x) items.push({ k: leaderTitle(b.k), r: x.r, n: 0, v: leaderVal(x.v), top: true }); });
    const bjkT = all.length ? bestMatch('Beşiktaş', [...new Set(all.map(p => p.team))]) : null;
    const cand = all.filter(p => p.team === bjkT).map(p => ({ p, sc: samePerson(me.name, p.name) })).sort((a, b) => b.sc - a.sc)[0];
    if (cand && cand.sc >= 0.5) STS.filter(st => st[0] !== 'm').forEach(st => { const { L } = rankList(all, st); const x = L.find(y => y.p === cand.p); if (x) items.push({ k: st[1].replace(/ \(.*\)$/, ''), r: x.r, n: L.length, v: st[4] ? st[4](x.v) : (st[3] === 'rate' ? n1(x.v) : n0(x.v)) }); });
    if (!items.length) continue;
    const seen = new Set(), uniq = items.sort((a, b) => a.r - b.r || (a.top ? -1 : 1)).filter(i => { const k = i.k.toLocaleLowerCase('tr'); if (seen.has(k)) return false; seen.add(k); return true; });
    out += `<h3 class="rkh">${esc(label)}</h3><div class="rkgrid">${uniq.slice(0, 10).map(i => `<div class="rk ${i.r <= 3 ? 'top3' : i.r <= 10 ? 'top10' : ''}"><b>${i.r}.</b><span>${esc(i.k)}</span><small>${esc(i.v)}${i.n ? ' · ' + i.n + ' oyuncu' : ' · ilk 10 listesi'}</small></div>`).join('')}</div>`;
  }
  return out ? `<h2>Ligde sırası</h2>${out}<p class="note">En iyi olduğu istatistikler önce. ${state.s === 'f' ? 'Lig dosyanızdaki ilk 10 listeleri (SofaScore) ve ESPN' : 'Lig dosyalarınız (EuroLeague, BSL)'} verileri. Tüm sıralamalar İleri performans analizi ekranında.</p>` : '';
}
const LEADER_T = { 'GOL': 'Gol', 'ASIST': 'Asist', 'GOL + ASIST': 'Gol + asist', 'REYTING': 'Reyting', 'XG (BEKLENEN GOL)': 'xG (beklenen gol)', 'XA (BEKLENEN ASIST)': 'xA (beklenen asist)', 'ŞUT': 'Şut', 'İSABETLI ŞUT': 'İsabetli şut', 'YARATILAN NET FIRSAT': 'Yaratılan net fırsat', 'KILIT PAS': 'Kilit pas', 'İSABETLI PAS': 'İsabetli pas', 'BAŞARILI ÇALIM': 'Başarılı çalım', 'TOP KAPMA': 'Top kapma', 'PAS ARASI': 'Pas arası', 'UZAKLAŞTIRMA': 'Uzaklaştırma', 'KURTARIŞ (KALECI)': 'Kurtarış (kaleci)', 'GOL YEMEDEN (KALECI)': 'Gol yemeden (kaleci)', 'KURTARILAN GOL (KALECI, XGOT FARKI)': 'Kurtarılan gol (kaleci, xGOT farkı)', 'GOL SIKLIĞI (DAKIKA/GOL)': 'Gol sıklığı (dakika/gol)', 'KAÇIRILAN NET FIRSAT': 'Kaçırılan net fırsat', 'SARI KART': 'Sarı kart', 'KOŞU (KM / 90 DK)': 'Koşu (km / 90 dk)', 'SPRINT (90 DK BAŞINA)': 'Sprint (90 dk başına)', 'EN YÜKSEK HIZ (KM/S)': 'En yüksek hız (km/sa)', 'KURTARILAN GOL (KALECI)': 'Kurtarılan gol (kaleci)', 'GOL SIKLIĞI (DK/GOL)': 'Gol sıklığı (dakika/gol)', 'SPRINT (90 DK)': 'Sprint (90 dk başına)' };
function leaderTitle(k) { k = String(k || '').trim(); if (LEADER_T[k]) return LEADER_T[k]; const t = k.toLocaleLowerCase('tr'); return t.charAt(0).toLocaleUpperCase('tr') + t.slice(1); }
function leaderVal(v) { return typeof v === 'number' ? (Number.isInteger(v) ? n0(v) : n1(v, v < 10 ? 2 : 1)) : String(v == null ? '' : v); }
function rankSelect(STS, cur, LD) {
  const o = (v, l) => `<option value="${v}" ${v === cur ? 'selected' : ''}>${esc(l)}</option>`;
  if (!LD || !LD.length) return `<div class="field"><label for="rkStat">İstatistik</label><select id="rkStat">${STS.map(x => o(x[0], x[1])).join('')}</select></div>`;
  return `<div class="field"><label for="rkStat">İstatistik</label><select id="rkStat"><optgroup label="Tüm oyuncular (ESPN)">${STS.map(x => o(x[0], x[1])).join('')}</optgroup><optgroup label="Detaylı ilk 10 listeleri (lig dosyası)">${LD.map((b, i) => o('L' + i, leaderTitle(b.k))).join('')}</optgroup></select></div>`;
}
function rosterName(name, team) {
  if (!isBJK(team)) return name;
  const p = (DATA[state.s]?.players || []).find(x => normName(x.name) === normName(name));
  return p ? p.name : name;
}
function playerPhotoUri(name, team = '', sport = state.s) {
  const keyOf = value => nameToks(value).sort().join(' ');
  const key = keyOf(name);
  if (!key) return '';
  const local = (!team || isBJK(team) ? DATA[sport]?.players || [] : [])
    .filter(player => keyOf(player.name) === key);
  const inLeague = (API[sport]?.players || []).filter(player => keyOf(player.name) === key &&
    (!team || normName(player.team) === normName(team) || (isBJK(team) && isBJK(player.team))));
  const clubs = new Set(inLeague.map(player => normName(player.team)).filter(Boolean));
  if (!team && clubs.size > 1) return '';
  if (local.length === 1 && local[0].photo && (team || !clubs.size || inLeague.every(player => isBJK(player.team)))) return local[0].photo;
  const photos = new Set(inLeague.map(player => player.photo).filter(Boolean));
  return photos.size === 1 ? photos.values().next().value : '';
}
window.TAMGA.playerPhotoUri = playerPhotoUri;
const playerPortrait = (name, team, source, size) =>
  window.TAMGA.sports.playerBadge(name, source || playerPhotoUri(name, team), size);
const playerLabel = (name, team, photo) => `<span class="tn">${playerPortrait(name, team, photo)}${esc(name)}</span>`;
function leaderView(LD, i, L, lg) {
  const b = LD[i], me = x => /be[sş]ikta[sş]/i.test(x.team);
  let html = rankSelect(RANK_STATS[state.s], 'L' + i, LD);
  html += `<h2>${esc(leaderTitle(b.k))} · ilk 10</h2><div class="tbl"><table><thead><tr><th>#</th><th class="l">Oyuncu</th><th class="l">Takım</th><th>Değer</th></tr></thead><tbody>${b.list.map(x => `<tr class="${me(x) ? 'me' : ''}"><td>${x.r ?? ''}</td><td class="l"><span class="tn">${playerPortrait(x.name, x.team)}${esc(rosterName(x.name, x.team))}</span></td><td class="l mute"><span class="tn">${tlogo(x.team)}${esc(x.team)}</span></td><td><b>${esc(leaderVal(x.v))}</b></td></tr>`).join('')}</tbody></table></div>`;
  const mine = LD.map(bl => ({ k: leaderTitle(bl.k), xs: bl.list.filter(me) })).filter(x => x.xs.length);
  const byP = {}; mine.forEach(m => m.xs.forEach(x => (byP[x.name] = byP[x.name] || []).push({ k: m.k, r: x.r })));
  const rows = Object.entries(byP).sort((a, b) => b[1].length - a[1].length);
  if (rows.length) html += `<h2>Beşiktaş'tan ilk 10 listelerine girenler</h2><div class="tbl"><table><thead><tr><th class="l">Oyuncu</th><th class="l">Listeler</th></tr></thead><tbody>${rows.map(([n, a]) => `<tr class="me"><td class="l">${playerLabel(n, "Beşiktaş")}</td><td class="l" style="white-space:normal">${a.sort((x, y) => x.r - y.r).map(z => `${esc(z.k)} <b>${z.r}.</b>`).join(' · ')}</td></tr>`).join('')}</tbody></table></div>`;
  html += `<p class="note">Kaynak: ${esc(lg)} istatistik dosyanız (${esc(L.note || 'SofaScore')}). Bu listeler ilk 10 ile sınırlıdır; reyting ve yüzde listelerinde yeterli süre almış oyuncular sayılır.</p>`;
  return html;
}
function performanceTeamTable(league, sport) {
  if (!league) return '';
  const bb = sport === 'b';
  const teams = bb ? league.teamStats || [] : league.teams || [];
  if (!teams.length) return '';
  const perMatch = (team, key) => team.m > 0 && Number.isFinite(team.sum?.[key]) ? team.sum[key] / team.m : null;
  const cols = bb ? [
    ['Fark / maç', team => team['Fark / maç']], ['Asist / maç', team => team.Asist],
    ['PIR / maç', team => team.PIR], ['3 sayı isabeti', team => team['3S %'], pct],
  ] : [
    ['xG farkı / maç', team => {
      const scored = perMatch(team, 'xG'), conceded = perMatch(team, 'xGA');
      return scored == null || conceded == null ? null : scored - conceded;
    }], ['xG / maç', team => perMatch(team, 'xG')],
    ['Yenilen xG / maç', team => perMatch(team, 'xGA')], ['Şut / maç', team => perMatch(team, 'Şut')],
  ];
  const rows = teams.map(team => ({ name: bb ? team['Takım'] : team.team, values: cols.map(([, value]) => value(team)) }))
    .filter(row => row.name && row.values.some(Number.isFinite))
    .sort((a, b) => (b.values[0] ?? -Infinity) - (a.values[0] ?? -Infinity));
  if (!rows.length) return '';
  return `<h2>Takım performansı</h2><div class="tbl"><table><thead><tr><th class="l">Takım</th>${cols.map(([label]) => `<th>${label}</th>`).join('')}</tr></thead><tbody>${rows.map(row => `<tr class="${isBJK(row.name) ? 'me' : ''}"><td class="l"><span class="tn">${tlogo(row.name)}${esc(row.name)}</span></td>${row.values.map((value, index) => `<td>${Number.isFinite(value) ? (cols[index][2] || (v => n1(v, bb ? 1 : 2)))(value) : '–'}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
}
async function rankView(teamOverview = false) {
  const bb = state.s === 'b';
  const comps = ligComps();
  const lg = state.filter['olg' + state.s] || comps[0][0];
  const all = (await allPlayers()).filter(p => p.lg === lg);
  const lig = isLatest() ? await ensureLig(state.s) : null;
  const league = lig?.[ligKey(lg)];
  const LD = !bb ? league?.leaders || [] : [];
  const head = chips('olg' + state.s, comps, lg) + (teamOverview ? performanceTeamTable(league, state.s) : '');
  const curK = state.filter['rk' + state.s] || '';
  if (/^L\d+$/.test(curK) && LD[+curK.slice(1)]) return head + leaderView(LD, +curK.slice(1), league, lg);
  if (!all.length) return head + `<div class="empty">Ligdeki oyuncu istatistikleri yüklenemedi. İnternet bağlantını kontrol edip yeniden dene.<br><br><button class="btn ghost" data-refresh="1">Yeniden dene</button></div>`;
  const bjkT = bestMatch('Beşiktaş', [...new Set(all.map(p => p.team))]);
  const isMe = p => p.team === bjkT;
  const STS = RANK_STATS[state.s];
  const sk = STS.find(x => x[0] === state.filter['rk' + state.s]) || STS[0];
  const fmt = v => sk[4] ? sk[4](v) : (sk[3] === 'rate' ? n1(v) : n0(v));
  const { L, minG } = rankList(all, sk);
  const mine = L.filter(x => isMe(x.p));
  // her BJK oyuncusunun en iyi sıraları
  const best = {};
  STS.forEach(st => { const R = rankList(all, st).L; R.forEach(x => { if (!isMe(x.p) || x.r > 10) return; (best[x.p.name] = best[x.p.name] || []).push({ k: st[1], r: x.r, n: R.length }); }); });
  const bestRows = Object.entries(best).map(([n, a]) => ({ n, a: a.sort((x, y) => x.r - y.r) })).sort((x, y) => x.a[0].r - y.a[0].r || y.a.length - x.a.length);
  const row = x => `<tr class="${isMe(x.p) ? 'me' : ''}"><td>${x.r}</td><td class="l"><span class="tn">${playerPortrait(x.p.name, x.p.team, x.p.photo)}${esc(rosterName(x.p.name, x.p.team))}</span></td><td class="l mute"><span class="tn">${tlogo(x.p.team)}${esc(x.p.team)}</span></td><td><b>${fmt(x.v)}</b></td></tr>`;
  const top = L.slice(0, 10);
  const extra = mine.filter(x => !top.includes(x));
  let html = head + rankSelect(STS, sk[0], LD);
  html += `<h2>Beşiktaş oyuncularının sırası</h2>` + (mine.length ? `<div class="tbl"><table><thead><tr><th>Sıra</th><th class="l">Oyuncu</th><th>${esc(sk[1])}</th></tr></thead><tbody>${mine.map(x => `<tr class="me"><td>${x.r}. <span class="mute small">/ ${L.length}</span></td><td class="l"><span class="tn">${playerPortrait(x.p.name, x.p.team, x.p.photo)}${esc(rosterName(x.p.name, x.p.team))}</span></td><td><b>${fmt(x.v)}</b></td></tr>`).join('')}</tbody></table></div>` : `<div class="empty">Bu istatistikte sıralamaya giren Beşiktaş oyuncusu yok.</div>`);
  html += `<h2>${esc(lg)} ilk 10</h2><div class="tbl"><table><thead><tr><th>#</th><th class="l">Oyuncu</th><th class="l">Takım</th><th>${esc(sk[1])}</th></tr></thead><tbody>${top.map(row).join('')}${extra.length ? `<tr><td colspan="4" class="mute small">…</td></tr>` + extra.map(row).join('') : ''}</tbody></table></div>`;
  if (bestRows.length) html += `<h2>Beşiktaş'tan ilk 10'a girenler</h2><div class="tbl"><table><thead><tr><th>Oyuncu</th><th class="l">İlk 10'da olduğu istatistikler</th></tr></thead><tbody>${bestRows.map(b => `<tr class="me"><td>${esc(b.n)}</td><td class="l" style="white-space:normal">${b.a.map(a => `${esc(a.k)} <b>${a.r}.</b>`).join(' · ')}</td></tr>`).join('')}</tbody></table></div>`;
  html += `<p class="note">${bb ? (all[0] && all[0].src === 'excel' ? esc(lg) + ' dosyanızdaki maç maç oyuncu verileri, maç başı ortalama.' : 'EuroLeague resmî istatistikleri, maç başı ortalama.') : 'ESPN istatistikleri (' + esc(lg) + '). xG, xA, reyting, koşu ve sprint gibi detaylı listeler için istatistik menüsündeki “Detaylı ilk 10 listeleri” bölümüne bakın.'} ${sk[3] === 'rate' ? `Ortalama ve yüzde sıralamalarına en az ${minG} maç oynayan oyuncular girer.` : 'Toplam değerler.'} Eşit değerdeki oyuncular aynı sırayı paylaşır. </p>`;
  return html;
}
function playerCompare() {
  const isF = state.s === 'f', D = isF ? DATA.f : DATA.b;
  if (!D) return noData(state.s);
  const ps = D.players;
  const a = +(state.filter['pa' + state.s] ?? 0), b = +(state.filter['pb' + state.s] ?? Math.min(1, ps.length - 1));
  const sel = (id, v) => `<select id="${id}">${ps.map((p, i) => `<option value="${i}" ${i === v ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}</select>`;
  let rows;
  if (isF) {
    const m = i => { const p = ps[i], g = fPlayerAgg(p.name), s = g.sum, p90 = v => g.mins ? v / g.mins * 90 : null; return { p, g, s, p90 }; };
    const A1 = m(a), B1 = m(b);
    const R = (k, fn, f, low) => ({ k, a: fn(A1), b: fn(B1), fa: f, fb: f, low });
    const f2 = v => n1(v, 2), pc = v => pct(v);
    rows = [R('Maç', x => x.p.comp.all.m), R('Dakika', x => x.p.comp.all.dk, n0), R('Gol', x => x.p.comp.all.g), R('Asist', x => x.p.comp.all.a), R('Ortalama puan', x => x.p.comp.all.ort, f2),
      R('Gol / 90', x => x.p90(x.s('Gol')), f2), R('Şut / 90', x => x.p90(x.s('Toplam Şut')), f2), R('xG / 90', x => x.p90(x.s('Gol Beklentisi (xG)')), f2), R('xA / 90', x => x.p90(x.s('Asist Beklentisi (xA)')), f2),
      R('Pas isabeti', x => ratio(x.s('İsabetli Pas'), x.s('Toplam pas')), pc), R('Topla buluşma / 90', x => x.p90(x.s('Topla Buluşma')), n1),
      R('Zemin ikili kazanma', x => ratio(x.s('Kazanılan zemin mücadelesi'), x.s('Toplam zemin mücadelesi')), pc), R('Hava topu kazanma', x => ratio(x.s('Kazanılan hava topu'), x.s('Toplam hava mücadelesi')), pc),
      R('Top kazanma / 90', x => x.p90(x.s('Top kazanma')), f2), R('Faul / 90', x => x.p90(x.s('Yapılan faul')), f2, true)];
  } else {
    const A1 = bAgg(ps[a]), B1 = bAgg(ps[b]);
    const R = (k, fn, f, low) => ({ k, a: fn(A1), b: fn(B1), fa: f, fb: f, low });
    const f1 = v => n1(v), pc = v => pct(v);
    rows = [R('Maç', x => x.n), R('Dakika / maç', x => x.n ? x.min / x.n : null, f1), R('Sayı', x => x.avg('Sayı'), f1), R('Ribaund', x => x.avg('Total'), f1), R('Asist', x => x.avg('AST'), f1),
      R('Top çalma', x => x.avg('STL'), f1), R('Top kaybı', x => x.avg('TO'), f1, true), R('Blok', x => x.avg('Blocks F'), f1), R('PIR', x => x.avg('PIR'), f1),
      R('2 sayı %', x => ratio(x.s('2P İsabet'), x.s('2P Deneme')), pc), R('3 sayı %', x => ratio(x.s('3P İsabet'), x.s('3P Deneme')), pc), R('Serbest atış %', x => ratio(x.s('FT İsabet'), x.s('FT Deneme')), pc),
      R('Sayı / 36 dk', x => x.min ? x.s('Sayı') / x.min * 36 : null, f1)];
  }
  return `<div class="sel2"><div class="field"><label for="pA">1. oyuncu</label>${sel('pA', a)}</div><div class="field"><label for="pB">2. oyuncu</label>${sel('pB', b)}</div></div>${bars(rows)}<p class="note">${isF ? '90 dakika başına değerler Excel’deki maç sayfalarından hesaplanır.' : 'MB ortalamalar; oynamadığı maçlar sayılmaz.'}</p>`;
}


// ---------- ayarlar ----------
function viewAyarlar() {
  if (new URLSearchParams(location.hash.split('?')[1]).get('bilgi') === 'guncellemeler') return window.TAMGA.hub.releaseNotes();
  const I = IDX.v;
  const sel = k => { const list = (I && I.seasons[SP[k]]) || []; const cur = (DATA[k] && DATA[k].season) || (list[0] && list[0].season); return `<div class="field"><label for="season-${k}">${k === 'f' ? 'Futbol' : 'Basketbol'} sezonu</label><select id="season-${k}">${list.map(x => `<option value="${esc(x.season)}" ${x.season === cur ? 'selected' : ''}>${esc(x.season)} · ${x.matches} maç</option>`).join('')}</select><span class="note">${list.map(x => `${esc(x.season)}: Excel güncellemesi ${esc(x.updated ? dLong(x.updated.slice(0, 10)) : '–')}`).join(' · ')}</span></div>`; };
  const apiLine = k => { const a = I && I.api && I.api[SP[k]]; return a ? `${k === 'f' ? 'Futbol' : 'Basketbol'} (${esc(a.source || '')}): ${a.error ? 'hata — ' + esc(a.error) : 'son kontrol ' + esc(ago(Date.parse(a.checked)))}` : ''; };
  return `<h1>Ayarlar</h1>${window.TAMGA.hub.settings()}
  <div class="card"><h2 style="margin-top:0">Sezon</h2>${sel('f')}${sel('b')}</div>
  <div class="card"><h2 style="margin-top:0">Veriler</h2>
  <p class="small">Excel dosyalarınız Google Drive’dan her 30 dakikada bir otomatik okunur. Drive’da kaydettiğiniz değişiklik en geç yarım saat içinde burada görünür.</p>
  <p class="small mute">Son veri değişikliği: ${esc(I ? ago(Date.parse(I.updated)) : '–')}${I && I.errors && I.errors.length ? ' · Okunamayan dosya: ' + I.errors.length : ''}</p>
  ${I && I.errors && I.errors.length ? `<p class="small" style="color:var(--loss)">${I.errors.map(e => esc(e.error)).join('<br>')}</p>` : ''}
  <p class="small mute">Fikstür kaynakları (ücretsiz): futbol için ESPN, basketbol için EuroLeague.<br>${[apiLine('f'), apiLine('b')].filter(Boolean).join('<br>')}</p>
  <button class="btn" data-refresh="1">Şimdi yenile</button></div>`;
}

const radarClubArchives = new Map();
function radarArchive(entry) {
  const url = 'data/' + entry.file + '?v=' + encodeURIComponent(entry.updated || '');
  if (!radarClubArchives.has(url)) {
    radarClubArchives.set(url, getJSON(url).catch(() => { radarClubArchives.delete(url); return null; }));
  }
  return radarClubArchives.get(url);
}

async function viewRadarPlayer() {
  const sport = state.s;
  const record = window.TAMGA.sports.watched(sport, state.arg);
  if (!record) return backBtn(`${sport}-transfer`, 'Transfer radarı') + '<div class="empty">Oyuncu takip listesinde bulunamadı.</div>';
  const [club, api, lig] = await Promise.all([ensureData(sport).catch(() => null), ensureApi(sport), ensureLig(sport)]);
  const radar = window.TAMGA.radarProfile;
  const seasons = IDX.v?.seasons[SP[sport]] || [];
  const latestSeason = seasons[0]?.season || api?.season;
  const team = radar.clubKey(record.team);
  const clubArchives = !team || team === 'besiktas' || radar.hasClubHistory(record, 'besiktas')
    ? await Promise.all(seasons.filter(entry => entry.season !== club?.season).map(radarArchive))
    : [];
  return radar.render(sport, record, { club, clubArchives, api, lig, latestSeason });
}

const VIEWS = {
  gorevler: () => window.TAMGA?.life?.('gorevler') || '<div class="empty">Yükleniyor…</div>',
  belgeler: () => window.TAMGA?.life?.('belgeler') || '<div class="empty">Yükleniyor…</div>',
  seyahat: () => window.TAMGA?.seyir?.view?.() || '<div class="card warn"><b>SEYİR başlatılamadı</b><p class="small">Seyahat modülü yüklenemedi. Güncel TAMGA APK sürümünü yükleyin.</p></div>',
  kore: () => window.TAMGA?.life?.('kore') || '<div class="empty">Yükleniyor…</div>',
  saglik: () => window.TAMGA?.life?.('saglik') || '<div class="empty">Yükleniyor…</div>',
  otag: () => window.TAMGA && window.TAMGA.otag ? window.TAMGA.otag() : '<div class="empty">OTAĞ yükleniyor…</div>',
  moduller: () => window.TAMGA.hub.directory(),
  akis: () => window.TAMGA.akis.view(state.arg),
  ara: () => window.TAMGA.divan20.searchView(),
  ekle: () => window.TAMGA.divan20.intakeView(),
  baglantilar: () => window.TAMGA.hub.links(),
  paylasim: () => window.TAMGA.hub.shareView(),
  spor: () => window.TAMGA.spor(),
  sporhaber: async () => window.TAMGA.sports.news(await window.TAMGA.xFollow.render('haberler')),
  sporxtakibi: async () => '<h1>X Takibi</h1>' + await window.TAMGA.xFollow.render('spor'),
  maclar: viewSportMatches,
  mac: () => state.s === 'f' ? viewMacF() : viewMacB(),
  kadro: () => state.s === 'f' ? viewKadroF() : viewKadroB(),
  oyuncu: async () => { const h = state.s === 'f' ? viewOyuncuF() : viewOyuncuB(); if (!h.includes('<!--RANKS-->')) return h; let r = ''; try { r = await playerRanks(); } catch (e) { console.error(e); } return h.replace('<!--RANKS-->', r); },
  puan: viewPuan, fikstur: viewFikstur, rakip: viewRakip, karsilastir: viewKarsilastir, ayarlar: viewAyarlar,
  transfer: () => window.TAMGA.sports.radar(state.s),
  radaroyuncu: viewRadarPlayer,
  performans: async () => `<h1>İleri performans analizi</h1>${await rankView(true)}`,
  ajanda: () => window.BJKP ? window.BJKP.ajanda() : '<div class="empty">Yükleniyor…</div>',
  finans: () => window.BJKP ? window.BJKP.finans() : '<div class="empty">Yükleniyor…</div>',
  gundem: () => window.BJKP ? window.BJKP.gundem() : '<div class="empty">Yükleniyor…</div>',
  arac: () => window.BJKP ? window.BJKP.arac() : '<div class="empty">Yükleniyor…</div>',
  kasa: () => window.BJKP ? window.BJKP.kasa() : '<div class="empty">Yükleniyor…</div>',
  notlar: () => window.BJKP ? window.BJKP.notlar() : '<div class="empty">Yükleniyor…</div>'
};
window.bjkRender = () => render();
window.bjkNavigate = go;

// ---------- olaylar ----------
// 2.75: istatistik kartı sürükle-bırak (dokunmatik + fare). Bırakınca sıra
// mevki bazlı kaydedilir; widget aynı sırayı kullanır.
(function skartSurukle() {
  let suruklenen = null;
  const siraKeyOf = el => el.closest('[data-sira-izgara]')?.dataset.siraIzgara;
  const kaydet = el => {
    const kart = el.closest('.skart'); if (!kart) return;
    const etiketler = [...kart.querySelectorAll('[data-sira-alan]')].map(x => x.dataset.siraAlan);
    const key = siraKeyOf(el); if (key && etiketler.length) skartSiraKaydet(key, etiketler);
  };
  const tasi = (hedef) => {
    if (!suruklenen || !hedef || hedef === suruklenen) return;
    const izgara = hedef.closest('[data-sira-izgara]');
    if (!izgara || siraKeyOf(hedef) !== siraKeyOf(suruklenen)) return;
    const rect = hedef.getBoundingClientRect();
    const sonra = (event => event.clientX > rect.left + rect.width / 2 || event.clientY > rect.top + rect.height / 2)(tasi.sonOlay || {});
    izgara.insertBefore(suruklenen, sonra ? hedef.nextSibling : hedef);
  };
  document.addEventListener('dragstart', e => {
    suruklenen = e.target.closest('[data-sira-alan]');
    if (suruklenen) { suruklenen.classList.add('surukleniyor'); e.dataTransfer.effectAllowed = 'move'; }
  });
  document.addEventListener('dragover', e => {
    const hedef = e.target.closest('[data-sira-alan]');
    if (suruklenen && hedef) { e.preventDefault(); tasi.sonOlay = e; tasi(hedef); }
  });
  document.addEventListener('dragend', () => {
    if (suruklenen) { suruklenen.classList.remove('surukleniyor'); kaydet(suruklenen); suruklenen = null; }
  });
  document.addEventListener('pointerdown', e => {
    const el = e.target.closest('[data-sira-alan]');
    if (!el || e.pointerType === 'mouse') return;
    suruklenen = el; el.classList.add('surukleniyor');
  });
  document.addEventListener('pointermove', e => {
    if (!suruklenen || e.pointerType === 'mouse') return;
    e.preventDefault();
    const hedef = document.elementFromPoint(e.clientX, e.clientY)?.closest('[data-sira-alan]');
    tasi.sonOlay = e; tasi(hedef);
  }, { passive: false });
  const bitir = e => {
    if (suruklenen && e.pointerType !== 'mouse') {
      suruklenen.classList.remove('surukleniyor'); kaydet(suruklenen); suruklenen = null;
    }
  };
  document.addEventListener('pointerup', bitir);
  document.addEventListener('pointercancel', bitir);
})();
document.addEventListener('click', e => {
  const siraDugme = e.target.closest('[data-sira-duzenle],[data-sira-bitti],[data-sira-sifirla]');
  if (siraDugme) {
    if (siraDugme.dataset.siraDuzenle) state.filter.skartDuzen = siraDugme.dataset.siraDuzenle;
    else if (siraDugme.dataset.siraSifirla) { skartSiraKaydet(siraDugme.dataset.siraSifirla, null); toast('Sıralama varsayılana döndü'); }
    else delete state.filter.skartDuzen;
    const y = window.scrollY; render().then(() => window.scrollTo(0, y)); return;
  }
  const t = e.target.closest('[data-go],button[data-sport],[data-tab],[data-chip],[data-refresh],[data-player],#gear');
  if (!t) return;
  if (t.id === 'gear') return go('ayarlar');
  if (t.dataset.go) return go(t.dataset.go);
  if (t.dataset.sport) { const view = state.view === 'radaroyuncu' ? 'transfer' : state.view; const v = [...TABS, ...SPORT_TOOLS].some(([tab]) => tab === view) ? view : 'maclar'; return go(t.dataset.sport + '-' + v); }
  if (t.dataset.tab) return go(state.s + '-' + t.dataset.tab);
  if (t.dataset.chip) { state.filter[t.dataset.chip] = t.dataset.val; if (t.dataset.chip === 'cmpTbl') delete state.filter.cmpTeam; if (/^olg/.test(t.dataset.chip)) { delete state.filter['ot' + state.s]; state.filter['oa' + state.s] = 0; state.filter['ob' + state.s] = 0; } const y = window.scrollY; render().then(() => window.scrollTo(0, y)); return; }
  if (t.dataset.refresh) {
    API.f = API.b = undefined; LIG.f = LIG.b = undefined;
    Promise.all(['f', 'b'].map(k => ensureLig(k, true)))
      .then(() => ensureIndex(true)).then(() => Promise.all(['f', 'b'].map(k => ensureData(k, true))))
      .then(() => { toast('Veriler yenilendi'); render(); }).catch(err => toast(err.message));
    return;
  }
  if (t.dataset.player) { const i = DATA.f.players.findIndex(p => normName(p.name) === normName(t.dataset.player)); if (i >= 0) go('f-oyuncu-' + i); return; }
});
document.addEventListener('change', e => {
  const t = e.target;
  if (t.id === 'season-f' || t.id === 'season-b') {
    const k = t.id.slice(-1); SEASON[k] = t.value; API[k] = undefined;
    try { localStorage.setItem('bjk:season:' + k, t.value); } catch (er) { }
    ensureData(k).then(() => { toast((k === 'f' ? 'Futbol' : 'Basketbol') + ' sezonu: ' + t.value); render(); });
    return;
  }
  if (t.id === 'cmpTeam') { state.filter.cmpTeam = t.value; return go(state.s + '-karsilastir' + (t.value ? '-' + t.value : '')); }
  if (t.id === 'pA' || t.id === 'pB') { state.filter[(t.id === 'pA' ? 'pa' : 'pb') + state.s] = t.value; return render(); }
  if (t.id === 'oA' || t.id === 'oB') { state.filter[(t.id === 'oA' ? 'oa' : 'ob') + state.s] = t.value; return render(); }
  if (t.id === 'rkStat') { state.filter['rk' + state.s] = t.value; return render(); }
  if (t.id === 'oT') { state.filter['ot' + state.s] = t.value; state.filter['ob' + state.s] = 0; return render(); }
});

if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => { });
// Android uygulaması geri tuşu için
// OTAĞ özet kartı için sıradaki futbol ve basketbol maçı (görünümü değiştirmeden)
window.TAMGA = window.TAMGA || {};
window.TAMGA.teamLogos = teamLogos;
window.TAMGA.teamLogo = (team, cls, sport) => tlogo(team.name, cls, sport, team.logo);
window.TAMGA.nextMatches = async function () {
  const out = [];
  const logos = ensureLogos();
  const football = ensureApi('f');
  const basketball = Promise.allSettled([ensureData('b'), ensureApi('b')]);
  try {
    const fa = await football;
    const id = fa && fa.team;
    const f = ((fa && fa.teamFixtures) || []).filter(x => !isDone(x) && !['CANC', 'ABD', 'PST'].includes(x.status) && Date.parse(x.date) > Date.now() - 2 * 3600e3).sort((a, b) => Date.parse(a.date) - Date.parse(b.date))[0];
    if (f) { const home = f.home.id === id; out.push({ sport: 'f', date: f.date, timed: f.status !== 'TBD', opp: (home ? f.away : f.home).name, home, teams: [f.home, f.away], org: f.league && f.league.name || '' }); }
  } catch (e) { }
  try {
    const [, response] = await basketball;
    const ba = response.value;
    const b = bFixtures(ba)[0];
    if (b) { const home = b.home.name === BJK_B || b.home.id === ((ba && ba.team) || 'BES'); out.push({ sport: 'b', date: b.date, timed: b.status !== 'TBD', opp: (home ? b.away : b.home).name, home, teams: [b.home, b.away], org: b.org || '' }); }
  } catch (e) { }
  await logos;
  return out;
};

// 2.18: Lig merkezi widget'ı için lig/kupa dosyaları (bütün takımlar ve oyuncular)
window.TAMGA.ligVeri = async function () {
  const [f, b] = await Promise.allSettled([ensureLig('f'), ensureLig('b')]);
  return { f: f.status === 'fulfilled' ? f.value : null, b: b.status === 'fulfilled' ? b.value : null };
};
// 2.17: Sezonun enleri widget'ı için sezon verisi (widget-veri.js liderleri turnuvaya göre hesaplar)
window.TAMGA.sporVeri = async function () {
  const [f, b] = await Promise.allSettled([ensureData('f'), ensureData('b')]);
  return { f: f.status === 'fulfilled' ? f.value : null, b: b.status === 'fulfilled' ? b.value : null };
};
window.TAMGA.matchFeed = async function () {
  const live = new Set(['LIVE', 'IN', '1H', 'HT', '2H', 'ET', 'BT', 'P', 'Q1', 'Q2', 'Q3', 'Q4', 'OT']);
  const unavailable = new Set(['CANC', 'ABD', 'PST', 'SUSP', 'INT']);
  await Promise.allSettled([ensureData('f'), ensureData('b'), ensureLogos()]);
  const sources = await Promise.all(['f', 'b'].map(sport => ensureApi(sport)));
  const football = DATA.f?.matches || [], basketball = DATA.b?.matches || [];
  // Excel maç anahtarları kaynak tarihine bağlıdır. Görüntüleme ve bugün filtresi Kore saatini kullanır.
  const sourceDay = new Intl.DateTimeFormat('sv-SE', { dateStyle: 'short', timeZone: 'Europe/Istanbul' });
  const localDay = date => date.includes('T') ? sourceDay.format(new Date(date)) : date;
  const today = MATCH_DAY.format();
  const fromApi = sources.flatMap((api, index) => {
    const sport = index === 0 ? 'f' : 'b';
    const fixtures = sport === 'f' ? api?.teamFixtures || [] : [...(api?.teamFixtures || []).filter(isDone), ...bFixtures(api)];
    return fixtures.flatMap(fixture => {
      if (!fixture.date || !Number.isFinite(Date.parse(fixture.date)) || unavailable.has(fixture.status)) return [];
      const team = api?.team || 'BES';
      const home = fixture.home.id === team || (sport === 'b' && fixture.home.name === BJK_B);
      const opp = (home ? fixture.away : fixture.home).name;
      const state = isDone(fixture) ? 'final' : live.has(fixture.status) ? 'live' : 'upcoming';
      const timed = fixture.date.includes('T') && fixture.status !== 'TBD';
      const displayDay = timed ? MATCH_DAY.format(Date.parse(fixture.date)) : fixture.date.slice(0, 10);
      if (state === 'upcoming' && displayDay < today) return [];
      const final = sport === 'f'
        ? football.find(match => match.date === localDay(fixture.date) && normName(match['Rakip']) === normName(opp))
        : basketball.find(match => match.date === localDay(fixture.date) && normName(match.rival) === normName(opp));
      return [{ sport, id: String(fixture.id), date: fixture.date, timed, opp, home,
        org: fixture.org || fixture.league?.name || '', state, teams: [fixture.home, fixture.away], venue: String(fixture.venue || '').trim(),
        score: fixture.hs != null && fixture.as != null ? `${home ? fixture.hs : fixture.as}–${home ? fixture.as : fixture.hs}` : '',
        route: final ? `${sport}-mac-${sport === 'f' ? final.date : final.no}` : `${sport}-fikstur` }];
    });
  });
  const fallback = [
    ...football.map(match => ({ sport: 'f', id: match.date, date: match.date, opp: match['Rakip'], home: match['Saha'] === 'İç saha', org: match['Organizasyon'], score: `${match['Atılan']}–${match['Yenilen']}`, route: `f-mac-${match.date}` })),
    ...basketball.map(match => ({ sport: 'b', id: String(match.no), date: match.date, opp: match.rival, home: match.bjkHome, org: match.org, score: `${match.pts}–${match.opp}`, route: `b-mac-${match.no}` })),
  ].filter(match => match.date && match.opp).map(match => ({ ...match, timed: false, state: 'final' }));
  const keyed = new Map();
  for (const match of [...fallback, ...fromApi]) keyed.set(`${match.sport}/${localDay(match.date)}/${normName(match.opp)}`, match);
  return [...keyed.values()];
};
window.bjkBack = () => { if (state.view !== 'otag') { go('otag'); return true; } return false; };
route();
}
