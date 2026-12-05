// EuroLeague: bir turun bütün maçlarını (sonuç, periyotlar, oyuncu kutu skorları) ve
// güncel puan durumunu resmî servisten indirir. Kullanım:
//   node scripts/euroleague-tur.mjs 15 [E2026]
// Çıktı: kaynak/euroleague/E2026-tur-15.json
import { mkdir, writeFile } from 'node:fs/promises';

const round = Number(process.argv[2]);
const season = process.argv[3] || 'E2026';
if (!round) { console.error('Tur numarası gerekli: node scripts/euroleague-tur.mjs 15'); process.exit(1); }

const tag = (xml, name) => { const m = new RegExp(`<${name}>([^<]*)</${name}>`).exec(xml); return m ? m[1] : null; };
const block = (xml, name) => { const m = new RegExp(`<${name}>([\\s\\S]*?)</${name}>`).exec(xml); return m ? m[1] : ''; };

async function get(url, json) {
  for (let i = 0; i < 3; i++) {
    try {
      const r = await fetch(url, { headers: { Accept: json ? 'application/json' : 'application/xml' } });
      if (r.ok) return json ? r.json() : r.text();
      console.warn(url, r.status);
    } catch (e) { console.warn(url, e.message); }
    await new Promise(res => setTimeout(res, 1500 * (i + 1)));
  }
  throw new Error('İndirilemedi: ' + url);
}

const listRaw = await get(`https://api-live.euroleague.net/v2/competitions/E/seasons/${season}/games?roundNumber=${round}`, false);
let games;
if (/^\s*[{[]/.test(listRaw)) {
  // JSON yanıtı
  const j = JSON.parse(listRaw), arr = j.data || j;
  games = arr.map(g => ({
    code: +g.gameCode, round: +g.round, played: !!g.played, utc: g.utcDate,
    home: { code: g.local.club.code, name: g.local.club.name, score: +g.local.score },
    away: { code: g.road.club.code, name: g.road.club.name, score: +g.road.score },
    venue: g.venue && g.venue.name, audience: +g.audience || null,
  }));
} else {
  games = [...listRaw.matchAll(/<GameDetailsModel>([\s\S]*?)<\/GameDetailsModel>/g)].map(m => {
    const g = m[1], loc = block(g, 'Local'), road = block(g, 'Road');
    return {
      code: +tag(g, 'GameCode'), round: +tag(g, 'Round'), played: tag(g, 'Played') === 'true', utc: tag(g, 'UtcDate'),
      home: { code: tag(block(loc, 'Club'), 'Code'), name: tag(block(loc, 'Club'), 'Name'), score: +tag(loc, 'Score') },
      away: { code: tag(block(road, 'Club'), 'Code'), name: tag(block(road, 'Club'), 'Name'), score: +tag(road, 'Score') },
      venue: tag(block(g, 'Venue'), 'Name'), audience: +tag(g, 'Audience') || null,
    };
  });
}
if (!games.length) throw new Error('Maç listesi boş geldi: ' + listRaw.slice(0, 200));

const COLS = ['no', 'player', 'starter', 'min', 'pts', 'fg2m', 'fg2a', 'fg3m', 'fg3a', 'ftm', 'fta', 'or', 'dr', 'reb', 'ast', 'stl', 'to', 'blk', 'blka', 'pf', 'fd', 'pir', 'pm'];
for (const g of games) {
  if (!g.played) continue;
  const b = await get(`https://live.euroleague.net/api/Boxscore?gamecode=${g.code}&seasoncode=${season}`, true);
  g.quarters = b.ByQuarter;
  g.teams = b.Stats.map(t => ({
    team: t.Team, coach: t.Coach, tot: t.totr,
    p: t.PlayersStats.map(p => [p.Dorsal, p.Player, p.IsStarter, p.Minutes, p.Points, p.FieldGoalsMade2, p.FieldGoalsAttempted2, p.FieldGoalsMade3, p.FieldGoalsAttempted3,
      p.FreeThrowsMade, p.FreeThrowsAttempted, p.OffensiveRebounds, p.DefensiveRebounds, p.TotalRebounds, p.Assistances, p.Steals, p.Turnovers, p.BlocksFavour, p.BlocksAgainst,
      p.FoulsCommited, p.FoulsReceived, p.Valuation, p.Plusminus]),
  }));
  // doğrulama: oyuncu sayıları toplamı takım skoruna eşit olmalı
  g.teams.forEach((t, i) => {
    const sum = t.p.reduce((s, p) => s + (+p[4] || 0), 0), want = i === 0 ? g.home.score : g.away.score;
    if (sum !== want) throw new Error(`Toplam tutmuyor: maç ${g.code} ${t.team} ${sum} ≠ ${want}`);
  });
}

let standings = null;
try {
  standings = await get(`https://api-live.euroleague.net/v3/competitions/E/seasons/${season}/rounds/${round}/basicstandings`, true);
} catch (e) { console.warn('Puan durumu alınamadı:', e.message); }

await mkdir('kaynak/euroleague', { recursive: true });
const out = { season, round, fetched: new Date().toISOString(), cols: COLS, games, standings };
await writeFile(`kaynak/euroleague/${season}-tur-${round}.json`, JSON.stringify(out, null, 1));
console.log(`${games.length} maç (${games.filter(g => g.played).length} oynandı) → kaynak/euroleague/${season}-tur-${round}.json`);
