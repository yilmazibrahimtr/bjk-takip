// BJK Takip veri hattı: Drive'daki Excel'leri indirir, okur ve docs/data altına JSON yazar.
// İsteğe bağlı: API_SPORTS_KEY varsa fikstür / lig maçları / puan durumlarını API-Sports'tan çeker.
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const JSZip = require('jszip');
const X = require('./excel.js');

const ROOT = path.join(__dirname, '..');
const OUT = path.join(ROOT, 'docs', 'data');
const SOURCES = JSON.parse(fs.readFileSync(path.join(ROOT, 'sources.json'), 'utf8'));
const API_KEY = process.env.API_SPORTS_KEY || '';
const FORCE_API = /^(1|true)$/i.test(process.env.FORCE_API || '');
const API_EVERY_H = 6;
fs.mkdirSync(OUT, { recursive: true });

const log = (...a) => console.log('[bjk]', ...a);
const readJSON = f => { try { return JSON.parse(fs.readFileSync(path.join(OUT, f), 'utf8')); } catch (e) { return null; } };
const stable = o => JSON.stringify(o, (k, v) => (k === 'updated' || k === 'checked' ? undefined : v));
function writeIfChanged(file, obj) {
  const prev = readJSON(file);
  if (prev && stable(prev) === stable(obj)) { log('değişmedi:', file); return false; }
  fs.writeFileSync(path.join(OUT, file), JSON.stringify(obj));
  log('yazıldı:', file);
  return true;
}

async function download(id) {
  if (process.env.LOCAL_DIR) { // test için: LOCAL_DIR/<id>.xlsx
    const p = path.join(process.env.LOCAL_DIR, id + '.xlsx');
    return { buf: fs.readFileSync(p), modified: fs.statSync(p).mtime.toISOString() };
  }
  const urls = [
    `https://drive.usercontent.google.com/download?id=${id}&export=download&confirm=t`,
    `https://drive.google.com/uc?export=download&id=${id}&confirm=t`,
    `https://docs.google.com/spreadsheets/d/${id}/export?format=xlsx`
  ];
  let last = '';
  for (const u of urls) {
    try {
      const r = await fetch(u, { redirect: 'follow' });
      const buf = Buffer.from(await r.arrayBuffer());
      if (r.ok && buf.slice(0, 2).toString() === 'PK') return { buf, modified: r.headers.get('last-modified') ? new Date(r.headers.get('last-modified')).toISOString() : null };
      last = `${u} -> ${r.status}, ${buf.length} bayt (xlsx değil)`;
    } catch (e) { last = `${u} -> ${e.message}`; }
  }
  throw new Error('İndirilemedi: ' + last + ' — Drive paylaşımının "Bağlantıya sahip olan herkes" olduğundan emin olun.');
}

// ---------------- API-Sports ----------------
const HOSTS = { futbol: 'https://v3.football.api-sports.io', basketbol: 'https://v1.basketball.api-sports.io' };
let apiCalls = 0;
async function api(sport, p) {
  apiCalls++;
  const r = await fetch(HOSTS[sport] + p, { headers: { 'x-apisports-key': API_KEY } });
  const j = await r.json();
  const errs = j.errors && (Array.isArray(j.errors) ? j.errors : Object.values(j.errors));
  if (errs && errs.length) throw new Error(errs.join(' '));
  return j.response;
}
function normFixtures(sport, list) {
  return (list || []).map(x => sport === 'futbol' ? {
    id: x.fixture.id, date: x.fixture.date, status: x.fixture.status.short,
    league: { id: x.league.id, name: x.league.name, round: x.league.round },
    home: { id: x.teams.home.id, name: x.teams.home.name }, away: { id: x.teams.away.id, name: x.teams.away.name },
    hs: x.goals.home, as: x.goals.away, venue: x.fixture.venue && x.fixture.venue.name
  } : {
    id: x.id, date: x.date, status: x.status.short,
    league: { id: x.league.id, name: x.league.name, round: x.week || x.stage || '' },
    home: { id: x.teams.home.id, name: x.teams.home.name }, away: { id: x.teams.away.id, name: x.teams.away.name },
    hs: x.scores.home.total, as: x.scores.away.total, venue: ''
  }).sort((a, b) => (a.date < b.date ? -1 : 1));
}
function normStandings(sport, resp) {
  const groups = sport === 'futbol' ? ((resp && resp[0] && resp[0].league.standings) || []) : (resp || []);
  return groups.map(rows => ({
    name: (rows[0] && rows[0].group && (rows[0].group.name || rows[0].group)) || '',
    rows: rows.map(r => sport === 'futbol'
      ? { pos: r.rank, team: r.team.name, id: r.team.id, p: r.all.played, w: r.all.win, d: r.all.draw, l: r.all.lose, f: r.all.goals.for, a: r.all.goals.against, pts: r.points, form: r.form || '' }
      : { pos: r.position, team: r.team.name, id: r.team.id, p: r.games.played, w: r.games.win.total, l: r.games.lose.total, f: r.points.for, a: r.points.against, form: r.form || '' })
  }));
}
async function fetchApi(sport, seasonLabel, meta) {
  const y = +seasonLabel.slice(0, 4);
  const season = sport === 'futbol' ? String(y) : `${y}-${y + 1}`;
  const out = { sport, season, checked: new Date().toISOString(), team: null, leagues: [], teamFixtures: [], error: null };
  try {
    let team = meta[sport + 'Team'];
    if (!team) {
      const r = await api(sport, '/teams?search=Besiktas');
      const list = (r || []).map(x => x.team || x);
      const pick = list.find(t => /turkey/i.test(String((t.country && (t.country.name || t.country)) || '')) && !/\bW\b|women|u\d\d/i.test(t.name) && !t.national) || list[0];
      if (!pick) throw new Error('Beşiktaş API’de bulunamadı');
      team = meta[sport + 'Team'] = pick.id;
    }
    out.team = team;
    const tf = normFixtures(sport, await api(sport, sport === 'futbol' ? `/fixtures?team=${team}&season=${season}` : `/games?team=${team}&season=${season}`));
    out.teamFixtures = tf;
    const leagues = [...new Map(tf.map(f => [f.league.id, f.league])).values()].filter(l => !/friendl|club friendlies/i.test(l.name));
    for (const l of leagues) {
      const L = { id: l.id, name: l.name, standings: [], fixtures: [], error: null };
      try { L.standings = normStandings(sport, await api(sport, `/standings?league=${l.id}&season=${season}`)); } catch (e) { L.error = e.message; }
      try { L.fixtures = normFixtures(sport, await api(sport, sport === 'futbol' ? `/fixtures?league=${l.id}&season=${season}` : `/games?league=${l.id}&season=${season}`)); } catch (e) { L.error = (L.error ? L.error + ' / ' : '') + e.message; }
      out.leagues.push(L);
    }
  } catch (e) {
    out.error = /do not have access to this season/i.test(e.message)
      ? 'Ücretsiz API planı bu sezona erişim vermiyor. Fikstür için API-Sports’ta ücretli plan gerekiyor.'
      : e.message;
  }
  return out;
}

// ---------------- widget özeti ----------------
const isBJK = s => /be[sş]ikta[sş]/i.test(s || '');
function tableSnippet(t) {
  if (!t) return null;
  const i = t.rows.findIndex(r => isBJK(r.team));
  if (i < 0) return null;
  const from = Math.max(0, Math.min(i - 2, t.rows.length - 5));
  return { name: t.name, rows: t.rows.slice(from, from + 5).map(r => ({ pos: r.pos, team: r.team, p: r.p, w: r.w, d: r.d, l: r.l, pts: r.pts != null ? r.pts : null, me: isBJK(r.team) })) };
}
function nextMatches(apiData, n = 3) {
  if (!apiData || !apiData.teamFixtures) return [];
  const now = Date.now() - 2 * 3600e3;
  return apiData.teamFixtures.filter(f => new Date(f.date) > now && !['FT', 'AET', 'PEN', 'CANC', 'AOT'].includes(f.status)).slice(0, n)
    .map(f => { const home = f.home.id === apiData.team; return { date: f.date, rival: home ? f.away.name : f.home.name, home, league: f.league.name }; });
}
function lastMatch(d) {
  if (!d) return null;
  const ms = d.matches.filter(m => m.date).sort((a, b) => (a.date < b.date ? 1 : -1));
  const m = ms[0]; if (!m) return null;
  if (d.sport === 'futbol') return { date: m.date, rival: m['Rakip'], home: m['Saha'] === 'İç saha', score: `${m['Atılan']}-${m['Yenilen']}`, res: m['Sonuç'], league: m['Organizasyon'] };
  return { date: m.date, rival: m.rival, home: m.bjkHome, score: `${m.pts}-${m.opp}`, res: m.res, league: m.org };
}

(async () => {
  const meta = readJSON('api-meta.json') || {};
  const index = { updated: new Date().toISOString(), seasons: { futbol: [], basketbol: [] }, errors: [] };
  const current = {};
  for (const src of SOURCES.files) {
    const id = typeof src === 'string' ? src : src.id;
    try {
      const { buf, modified } = await download(id);
      const d = await X.parseExcel(buf, JSZip);
      d.source = id;
      d.updated = modified || new Date().toISOString();
      d.hash = crypto.createHash('sha1').update(buf).digest('hex').slice(0, 12);
      const file = `${d.sport}-${d.season || 'sezon'}.json`;
      // hash aynıysa eski "updated" korunur
      const prev = readJSON(file);
      if (prev && prev.hash === d.hash) d.updated = prev.updated;
      writeIfChanged(file, d);
      index.seasons[d.sport].push({ season: d.season, file, updated: d.updated, matches: d.matches.length, players: d.players.length });
      if (!current[d.sport] || (d.season || '') > (current[d.sport].season || '')) current[d.sport] = d;
      log('okundu:', id, d.sport, d.season, d.matches.length + ' maç');
    } catch (e) {
      log('HATA', id, e.message);
      index.errors.push({ id, error: e.message });
    }
  }
  for (const k of Object.keys(index.seasons)) index.seasons[k].sort((a, b) => (a.season < b.season ? 1 : -1));

  // API (6 saatte bir ya da elle tetiklendiğinde)
  const apiOut = {};
  for (const sport of ['futbol', 'basketbol']) {
    const prev = readJSON(`api-${sport}.json`);
    apiOut[sport] = prev;
    if (!API_KEY || !current[sport] || !current[sport].season) continue;
    const age = prev && prev.checked ? (Date.now() - Date.parse(prev.checked)) / 3600e3 : 1e9;
    if (!FORCE_API && age < API_EVERY_H && prev.season && prev.season.startsWith(current[sport].season.slice(0, 4))) continue;
    const a = await fetchApi(sport, current[sport].season, meta);
    // hata olursa eldeki eski veriyi kaybetme
    if (a.error && prev && prev.teamFixtures && prev.teamFixtures.length) { prev.error = a.error; prev.checked = a.checked; apiOut[sport] = prev; }
    else apiOut[sport] = a;
    fs.writeFileSync(path.join(OUT, `api-${sport}.json`), JSON.stringify(apiOut[sport]));
  }
  if (API_KEY) fs.writeFileSync(path.join(OUT, 'api-meta.json'), JSON.stringify(meta));
  log('API çağrısı:', apiCalls);

  const F = current.futbol, B = current.basketbol;
  const widget = {
    futbol: F ? { season: F.season, last: lastMatch(F), next: nextMatches(apiOut.futbol), table: tableSnippet(F.standings[0]), leaders: { gol: F.leaders.gol.slice(0, 3), asist: F.leaders.asist.slice(0, 3) } } : null,
    basketbol: B ? { season: B.season, last: lastMatch(B), next: nextMatches(apiOut.basketbol), table: tableSnippet(B.standings.find(t => /süper lig|bsl/i.test(t.name)) || B.standings[0]), table2: tableSnippet(B.standings.find(t => /euro/i.test(t.name))), leaders: { sayi: B.leaders.sayi.slice(0, 3), ribaund: B.leaders.ribaund.slice(0, 3) } } : null
  };
  widget.updated = new Date().toISOString();
  writeIfChanged('widget.json', widget);
  index.api = { futbol: apiOut.futbol ? { checked: apiOut.futbol.checked, error: apiOut.futbol.error } : null, basketbol: apiOut.basketbol ? { checked: apiOut.basketbol.checked, error: apiOut.basketbol.error } : null, keySet: !!API_KEY };
  writeIfChanged('index.json', index);
  if (index.errors.length && !index.seasons.futbol.length && !index.seasons.basketbol.length) process.exit(1);
})();
