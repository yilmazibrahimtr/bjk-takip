import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import test from 'node:test';
import { collectPlayer, officialClient } from './radar-veri.mjs';

const code = await readFile(new URL('../docs/radar-profili.js', import.meta.url), 'utf8');
const context = { TAMGA: { sports: { safeLink: value => /^https:\/\//.test(value || '') ? value : '' } } };
runInNewContext(code, context);
const radar = context.TAMGA.radarProfile;

const player = { id: 9, name: 'M. Yılmaz', firstname: 'Mehmet', lastname: 'Yılmaz Kaya', nationality: 'Türkiye', birth: { date: '1997-04-23' } };
const card = { id: 'watch-1', title: 'Mehmet Yılmaz', team: 'Kulüp A', status: 'Takipte' };
const stat = { team: { id: 30, name: 'Kulüp A' }, league: { id: 40, name: 'Lig', season: 2026 }, games: { appearences: 5, minutes: 400, rating: '7.12' }, goals: { total: 0, assists: 2 }, shots: { on: 4 }, passes: { total: 162, accuracy: null } };
const match = (id, season = 2026) => ({ id, date: `${season}-11-${String(id).padStart(2, '0')}T10:00Z`, opponent: 'Kulüp B', team: 'Kulüp A', statistics: { games: { minutes: 80 }, goals: { total: 0 } } });
const download = (season = 2026) => ({ format: 'tamga-radar', version: 1, source: 'API-Football', retrievedAt: '2026-12-04T10:00Z', season, profile: player, statistics: season === 2026 ? [stat] : [], matches: [match(11, season)], teams: [], transfers: [] });

test('matches complete accented names and confirms the squad before merging local sources', () => {
  const source = {
    latestSeason: '2026-27', api: { season: '2026-27', players: [{ name: 'YILMAZ, MEHMET', team: 'Kulüp A FC', lg: 'Süper Lig', g: 2 }, { name: 'Mehmet Yılmaz', team: 'Kulüp B', g: 9 }] },
    lig: { sl: { roster: [{ name: 'Mehmet Yılmaz', team: 'Kulüp A', role: 'Forvet', no: 9 }, { name: 'Mehmet Yılmazlı', team: 'Kulüp A', role: 'Kaleci', no: 1 }] } },
  };
  const local = radar.matchLocal(card, 'f', source);
  assert.equal(local.rows.length, 2);
  assert.equal(local.rows[0].row.g, 2);
  assert.equal(radar.matchLocal({ ...card, team: '' }, 'f', source).ambiguous, true);
  assert.equal(radar.matchLocal({ ...card, team: 'Kulüp C' }, 'f', source).rows.length, 0);
  assert.equal(radar.matchLocal(card, 'f', { api: { ...source.api, season: '2024-25' }, latestSeason: source.latestSeason }).rows.length, 0);
});

test('keeps a zero statistic distinct from a missing statistic', () => {
  const groups = radar.statGroups([['Hücum', [['Gol', 'goals.total'], ['Şut', 'shots.total']]]], { goals: { total: 0 }, shots: { total: null } });
  assert.equal(JSON.stringify(groups), JSON.stringify([['Hücum', [['Gol', 0]]]]));
});

test('shows the imported identity, season, career and match details together with existing stats', () => {
  const imported = download();
  imported.teams = [{ team: { name: 'Kulüp A' }, seasons: [2024, 2026] }];
  imported.transfers = [{ date: '2026-07-01', teams: { out: { name: 'Eski kulüp' }, in: { name: 'Kulüp A' } }, type: 'Kiralık' }];
  const html = radar.render('f', { ...card, scouting: radar.admit(imported, card) }, { latestSeason: '2026-27' });
  for (const match of [/M\. Yılmaz/, /Türkiye/, /API-Football/, /Maç maç performans/, /Kulüp B/, /Kiralık/]) assert.match(html, match);
  assert.doesNotMatch(html, /Kilit pas/);
});

test('preserves other seasons, cached games and earlier season data without accepting a different player ID', () => {
  const current = { ...card, scouting: radar.admit(download(), card) };
  const second = radar.admit(download(2025), current);
  const newer = { ...download(), statistics: [], matches: [match(14)], retrievedAt: '2026-12-04T11:00Z' };
  const merged = radar.admit(newer, { ...card, scouting: second });
  assert.equal(merged.length, 2);
  assert.equal(merged[0].statistics.length, 1);
  assert.equal(merged[0].statsAt, download().retrievedAt);
  assert.equal(merged[0].matches.map(x => x.id).join(','), '14,11');
  assert.throws(() => radar.admit({ ...download(), profile: { ...player, id: 99 } }, current), /başka bir API-Football kimliğine/);
  assert.throws(() => radar.admit(download(), { ...card, title: 'Başka Oyuncu' }), /tam adı/);
  assert.throws(() => radar.admit({ ...download(), teams: [null] }, card), /tutarsız/);
});

test('uses official API endpoints, sends the key only as a header and blocks redirects', async () => {
  let call;
  const request = officialClient('example-test-key', async (url, options) => {
    call = { url: url.href, options };
    return { status: 200, json: async () => ({ response: [] }) };
  });
  await request('players/profiles', { search: 'Yılmaz' });
  assert.match(call.url, /^https:\/\/v3\.football\.api-sports\.io\/players\/profiles\?/);
  assert.doesNotMatch(call.url, /example-test-key/);
  assert.equal(call.options.headers['x-apisports-key'], 'example-test-key');
  assert.equal(call.options.redirect, 'error');
  await assert.rejects(request('https://invalid.example/', {}), /Desteklenmeyen/);
});

test('normalizes match order and selects the correct player while keeping partial provider results', async () => {
  const provider = async (path, query) => {
    if (path === 'players/profiles') return { response: [{ player }] };
    if (path === 'players') return { response: [{ player, statistics: [stat] }] };
    if (path === 'players/teams') return { response: [{ team: stat.team, seasons: [2026] }] };
    if (path === 'transfers') throw Error('restricted');
    if (path === 'fixtures') {
      assert.deepEqual(query, { team: 30, league: 40, season: 2026, status: 'FT-AET-PEN' });
      const row = (id, status = 'FT') => ({ fixture: { id, date: `2026-12-${id}T10:00Z`, status: { short: status } }, league: { name: 'Lig' }, teams: { home: { id: 60, name: 'Kulüp B' }, away: stat.team }, goals: { home: 0, away: 0 } });
      return { response: [row(11), row(15, 'NS'), row(12), row(14)] };
    }
    if (path === 'fixtures/players') {
      if (query.fixture === 14) return { response: [{ team: stat.team, players: [{ player: { id: 27 }, statistics: [stat] }] }] };
      return { response: [{ team: stat.team, players: [{ player, statistics: [stat] }] }] };
    }
    assert.fail(path);
  };
  const value = await collectPlayer(provider, player.id, 2026, 2);
  assert.deepEqual(value.matches.map(row => row.id), [12, 11]);
  assert.equal(value.matches[0].score, '0–0');
  assert.equal(value.matches[0].home, false);
  assert.equal(value.teams[0].team.name, stat.team.name);
  assert.match(value.warnings[0], /transfer geçmişi kısmen/);
});

test('pulls the existing Amedspor Excel record alongside stats for the selected API player', async () => {
  const lig = JSON.parse(await readFile(new URL('../docs/data/lig-futbol.json', import.meta.url), 'utf8'));
  const selected = { id: 99, name: 'G. Orban', firstname: 'Gift Emmanuel', lastname: 'Orban' };
  const external = { ...card, title: 'Gift', team: 'Amedspor' };
  const competition = { ...stat, team: { name: 'Amedspor' } };
  const value = { ...download(), profile: selected, statistics: [competition], matches: [] };
  const scouting = radar.admit(value, external, selected.id);
  const html = radar.render('f', { ...external, scouting }, { lig, latestSeason: '2026-27' });
  assert.match(html, /Oyuncu sıralamaları · Lig Excel’i/);
  assert.match(html, /Kadro bilgileri · Lig Excel’i/);
  const goals = lig.sl.leaders.find(group => group.k === 'GOL')?.list.find(entry => entry.team === 'Amedspor' && /\bGift\b.*\bOrban\b/i.test(entry.name));
  assert.ok(Number.isInteger(goals?.v), 'Gift Orban için sezon gol toplamı');
  assert.match(html, new RegExp(`<td>Amedspor</td><td>GOL</td><td>${goals.r}</td><td>${goals.v}</td>`));
  assert.match(html, /2026 sezonu · API-Football/);
  assert.doesNotMatch(radar.render('f', { ...external, team: 'Beşiktaş', scouting }, { lig }), /Oyuncu sıralamaları · Lig Excel’i/);
});

test('keeps the selected profile when the API plan restricts stats and gives the user a season error', async () => {
  const request = officialClient('example-test-key', async url => ({ status: 200, json: async () =>
    url.pathname === '/players' ? { errors: { plan: 'Free plans do not have access to this season' }, response: [] } : { response: [] },
  }));
  const result = await collectPlayer(request, player.id, 2026, 0, { profile: player });
  assert.equal(result.profile.id, player.id);
  assert.equal(result.statistics.length, 0);
  assert.match(result.warnings[0], /Başka bir sezon seç/);
});
