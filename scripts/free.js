// Ücretsiz fikstür kaynakları:
//  - Futbol: ESPN'in herkese açık JSON servisi (Süper Lig, UEFA kupaları, kupa maçları; logolar dahil)
//  - Basketbol: EuroLeague'in resmi açık API'si (EuroLeague maçları; armalar dahil)
// Çıktı, uygulamanın beklediği ortak biçimdedir: { team, teamFixtures, leagues:[{id,name,fixtures,standings}], logos }
'use strict';

const UA = { 'User-Agent': 'Mozilla/5.0 (KafkasKartali; kisisel kullanim)', Accept: 'application/json' };
async function getJSON(url) {
  const r = await fetch(url, { headers: UA });
  if (!r.ok) throw new Error(`${url} → ${r.status}`);
  return r.json();
}
const pick = (...v) => v.find(x => x != null && x !== '');
const num = v => (v == null || v === '' || isNaN(+v) ? null : +v);

// ---------------- ESPN futbol ----------------
const ESPN = 'https://site.api.espn.com/apis/site/v2/sports/soccer';
const ESPN_BJK = 1895;
const ESPN_LEAGUES = [['tur.1', 'Süper Lig'], ['uefa.europa', 'UEFA Avrupa Ligi'], ['uefa.champions', 'UEFA Şampiyonlar Ligi'], ['uefa.europa.conf', 'UEFA Konferans Ligi'], ['tur.cup', 'Türkiye Kupası']];

function espnEvent(ev, leagueFallback) {
  const c = (ev.competitions && ev.competitions[0]) || {};
  const comps = c.competitors || [];
  const H = comps.find(x => x.homeAway === 'home') || comps[0] || {}, A = comps.find(x => x.homeAway === 'away') || comps[1] || {};
  const st = (c.status && c.status.type) || (ev.status && ev.status.type) || {};
  const done = !!st.completed || st.state === 'post';
  const sc = x => { const s = x.score; return num(s && typeof s === 'object' ? pick(s.value, s.displayValue) : s); };
  const tm = x => ({ id: num(x.team && x.team.id) || num(x.id), name: (x.team && pick(x.team.displayName, x.team.shortDisplayName, x.team.name)) || '', logo: x.team && (x.team.logo || (x.team.logos && x.team.logos[0] && x.team.logos[0].href)) });
  const lg = ev.league || c.league || {};
  const leagueName = pick(lg.name, lg.abbreviation, leagueFallback && leagueFallback[1], ev.season && ev.season.slug, '');
  return {
    id: 'e' + ev.id, date: pick(ev.date, c.date), status: done ? 'FT' : (st.state === 'in' ? 'LIVE' : (/postpon/i.test(st.name || st.description || '') ? 'PST' : 'NS')),
    league: { id: pick(lg.slug, lg.id, leagueFallback && leagueFallback[0], leagueName), name: trLeague(leagueName), round: pick(ev.week && ev.week.text, c.notes && c.notes[0] && c.notes[0].headline, '') },
    home: tm(H), away: tm(A), hs: done ? sc(H) : null, as: done ? sc(A) : null,
    venue: (c.venue && pick(c.venue.fullName, c.venue.shortName)) || ''
  };
}
function trLeague(n) {
  if (/turkish super lig|süper lig|super lig/i.test(n)) return 'Süper Lig';
  if (/europa conference|conference/i.test(n)) return 'UEFA Konferans Ligi';
  if (/europa/i.test(n)) return 'UEFA Avrupa Ligi';
  if (/champions/i.test(n)) return 'UEFA Şampiyonlar Ligi';
  if (/turkish cup|kupa|cup/i.test(n)) return 'Türkiye Kupası';
  return n;
}
async function espnFootball(seasonLabel, log, prev) {
  const out = { sport: 'futbol', source: 'ESPN', season: seasonLabel, team: ESPN_BJK, teamFixtures: [], leagues: [], logos: {}, error: null };
  const addLogo = (t) => { if (t && t.name && t.logo) out.logos[t.name] = t.logo; };
  // Beşiktaş'ın oynanmış ve oynanacak maçları
  const seen = new Map();
  for (const q of ['', '?fixture=true']) {
    try {
      const j = await getJSON(`${ESPN}/all/teams/${ESPN_BJK}/schedule${q}`);
      for (const ev of j.events || []) { const f = espnEvent(ev); seen.set(f.id, f); addLogo(f.home); addLogo(f.away); }
    } catch (e) { log('ESPN takım fikstürü alınamadı:', e.message); }
  }
  out.teamFixtures = [...seen.values()].sort((a, b) => (a.date < b.date ? -1 : 1));
  // Rakip takımların maçları (rakip sayfaları ve karşılaştırma için) — 6 saatte bir
  const fresh = prev && prev.leaguesChecked && (Date.now() - Date.parse(prev.leaguesChecked)) < 6 * 3600e3 && prev.leagues && prev.leagues.length;
  if (fresh) { out.leagues = prev.leagues; out.leaguesChecked = prev.leaguesChecked; Object.assign(out.logos, prev.logos || {}); }
  else {
    const ids = new Set();
    try {
      const t = await getJSON(`${ESPN}/tur.1/teams`);
      const teams = (((t.sports || [])[0] || {}).leagues || [{}])[0].teams || [];
      for (const x of teams) { const tt = x.team || x; ids.add(num(tt.id)); const logo = tt.logos && tt.logos[0] && tt.logos[0].href; if (logo) out.logos[tt.displayName] = logo; }
    } catch (e) { log('ESPN takım listesi alınamadı:', e.message); }
    // Avrupa kupaları ve büyük ligler: yalnızca logo için takım listeleri (rakip ve puan tablosu logoları)
    for (const lg of ['uefa.europa', 'uefa.champions', 'uefa.europa.conf', 'eng.1', 'esp.1', 'ger.1', 'ita.1', 'fra.1', 'por.1', 'ned.1', 'bel.1', 'aut.1', 'sco.1', 'gre.1', 'cze.1', 'den.1', 'nor.1', 'swe.1', 'sui.1', 'pol.1', 'cro.1', 'srb.1', 'hun.1', 'tur.2', 'svk.1', 'arm.1', 'cyp.1', 'isr.1', 'rou.1', 'bul.1', 'ukr.1', 'svn.1', 'fin.1']) {
      try {
        const t = await getJSON(`${ESPN}/${lg}/teams`);
        const teams = (((t.sports || [])[0] || {}).leagues || [{}])[0].teams || [];
        for (const x of teams) { const tt = x.team || x; const logo = tt.logos && tt.logos[0] && tt.logos[0].href; if (logo) for (const n of [tt.displayName, tt.shortDisplayName, tt.name, tt.location]) if (n && !out.logos[n]) out.logos[n] = logo; }
      } catch (e) { /* lig yoksa geç */ }
    }
    out.teamFixtures.forEach(f => { ids.add(f.home.id); ids.add(f.away.id); });
    ids.delete(ESPN_BJK); ids.delete(null);
    const all = new Map(out.teamFixtures.map(f => [f.id, f]));
    for (const id of ids) {
      for (const q of ['', '?fixture=true']) {
        try { const j = await getJSON(`${ESPN}/all/teams/${id}/schedule${q}`); for (const ev of j.events || []) { const f = espnEvent(ev); all.set(f.id, f); addLogo(f.home); addLogo(f.away); } }
        catch (e) { /* tek takım alınamazsa devam */ }
      }
    }
    const byLeague = new Map();
    for (const f of all.values()) {
      const nm = trLeague(f.league.name); const L = ESPN_LEAGUES.find(l => l[1] === nm);
      if (!L) continue;
      f.league = { id: L[0], name: L[1], round: f.league.round };
      if (!byLeague.has(L[0])) byLeague.set(L[0], { id: L[0], name: L[1], standings: [], fixtures: [] });
      byLeague.get(L[0]).fixtures.push(f);
    }
    out.leagues = [...byLeague.values()].map(l => ({ ...l, fixtures: l.fixtures.sort((a, b) => (a.date < b.date ? -1 : 1)) }));
    out.leaguesChecked = new Date().toISOString();
    log('ESPN rakip maçları:', ids.size, 'takım,', all.size, 'maç');
  }
  // takım fikstüründeki lig adlarını eşitle
  out.teamFixtures.forEach(f => { const L = ESPN_LEAGUES.find(l => l[1] === trLeague(f.league.name)); if (L) f.league = { id: L[0], name: L[1], round: f.league.round }; });
  if (!out.teamFixtures.length) out.error = 'ESPN’den fikstür alınamadı.';
  return out;
}

// ---------------- EuroLeague basketbol ----------------
const EL = 'https://api-live.euroleague.net/v2/competitions/E/seasons';
function elGame(g) {
  const side = s => { const c = (s && (s.club || s.team)) || {}; return { id: pick(c.code, c.id, c.name), name: pick(c.name, c.editorialName, c.abbreviatedName, ''), logo: c.images && pick(c.images.crest, c.images.logo) } };
  const H = side(g.local || g.home), A = side(g.road || g.away);
  const played = !!(g.played || (g.status && /result|final|played/i.test(g.status)));
  const sc = s => num(s && pick(s.score, s.points));
  return {
    id: 'el' + pick(g.gameCode, g.id, g.identifier), date: pick(g.utcDate, g.date), status: played ? 'FT' : 'NS',
    league: { id: 'E', name: 'EuroLeague', round: g.round ? (typeof g.round === 'object' ? pick(g.round.name, g.round.round && g.round.round + '. tur') : g.round + '. tur') : '' },
    home: H, away: A, hs: played ? sc(g.local || g.home) : null, as: played ? sc(g.road || g.away) : null,
    venue: (g.venue && pick(g.venue.name, g.venue.code)) || ''
  };
}
async function euroleague(seasonLabel, log) {
  const y = +String(seasonLabel).slice(0, 4);
  const out = { sport: 'basketbol', source: 'EuroLeague', season: seasonLabel, team: 'BES', teamFixtures: [], leagues: [], logos: {}, error: null };
  try {
    const j = await getJSON(`${EL}/E${y}/games`);
    const list = (j.data || j.games || j || []).map(elGame).sort((a, b) => (a.date < b.date ? -1 : 1));
    list.forEach(f => { for (const t of [f.home, f.away]) if (t.name && t.logo) out.logos[t.name] = t.logo; });
    out.leagues.push({ id: 'E', name: 'EuroLeague', standings: [], fixtures: list });
    out.teamFixtures = list.filter(f => f.home.id === 'BES' || f.away.id === 'BES');
    if (!out.teamFixtures.length) {
      const k = list.find(f => /be[sş]ikta[sş]/i.test(f.home.name) || /be[sş]ikta[sş]/i.test(f.away.name));
      if (k) { out.team = /be[sş]ikta[sş]/i.test(k.home.name) ? k.home.id : k.away.id; out.teamFixtures = list.filter(f => f.home.id === out.team || f.away.id === out.team); }
    }
  } catch (e) { out.error = 'EuroLeague verisi alınamadı: ' + e.message; log(out.error); }
  if (!out.error && !out.teamFixtures.length) out.error = 'EuroLeague verisinde Beşiktaş maçı bulunamadı.';
  return out;
}

module.exports = { espnFootball, euroleague };
