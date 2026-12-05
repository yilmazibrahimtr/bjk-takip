import assert from 'node:assert/strict';
import test from 'node:test';
import '../docs/basketbol-adlari.js';
import '../docs/radar-arama.js';

const { lookup, cards } = globalThis.TAMGA.radarSearch;
const claim = value => ({ rank: 'normal', mainsnak: { snaktype: 'value', datavalue: { value } } });
const entities = {
  Q11: { claims: { P2446: [claim('4031')], P12302: [claim('86791')], P973: [
    claim('https://www.capology.com/player/deneme-1234/'),
    claim('https://datamb.football.evil.example/Deneme_Striker_stats/'),
  ] } },
  Q12: { claims: { P7223: [claim('426')], P13897: [claim('12345')], P973: [
    claim('https://datamb.football/Deneme_Team_stats/'),
  ] } },
  Q13: { claims: { P31: [claim({ id: 'Q5' })], P12302: [claim('3652')], P3536: [claim('001234')], P3957: [claim('43150')] } },
  Q14: { claims: { P31: [claim({ id: 'Q13393265' })], P13897: [claim('12346')], P973: [
    claim('https://www.euroleaguebasketball.net/en/euroleague/teams/deneme/roster/den/'),
    claim('https://basketball.realgm.com.evil.example/international/league/1/Euroleague/team/123/Deneme'),
  ] } },
};
const rows = [
  { id: 'Q11', label: 'Deneme', description: 'futbolcu' },
  { id: 'Q12', label: 'Deneme', description: 'futbol kulübü' },
  { id: 'Q13', label: 'Deneme', description: 'basketbolcu' },
  { id: 'Q14', label: 'Deneme' },
];

async function fakeFetch(target, options) {
  const url = new URL(target);
  assert.equal(url.origin, 'https://www.wikidata.org');
  assert.equal(url.searchParams.get('origin'), '*');
  assert.equal(options.credentials, 'omit');
  return { ok: true, json: async () => url.searchParams.get('action') === 'wbsearchentities' ? { search: rows } : { entities } };
}

test('resolves clubs and footballers with the same name into different profiles', async () => {
  const results = await lookup('deneme', 'all', undefined, fakeFetch);
  assert.deepEqual(results.map(x => [x.id, x.kind, x.exact]), [['Q11', 'player', true], ['Q12', 'team', true]]);
  assert.match(results[0].links.sofascore, /\/player\/_\/86791$/);
  assert.match(results[0].links.transfermarkt, /\/profil\/spieler\/4031$/);
  assert.match(results[0].links.capology, /^https:\/\/www.capology\.com\/player\//);
  assert.equal(results[0].links.datamb, undefined);
  assert.match(results[1].links.sofascore, /\/football\/team\/deneme\/12345$/);
  assert.match(results[1].links.transfermarkt, /\/startseite\/verein\/426$/);
  assert.match(results[1].links.datamb, /^https:\/\/datamb\.football\//);
  assert.deepEqual((await lookup('Deneme', 'team', undefined, fakeFetch)).map(x => x.id), ['Q12']);
});

test('orders the three requested sites, provides search fallbacks and shows DataMB only for a valid direct profile', async () => {
  const [player, team] = await lookup('Deneme', 'all', undefined, fakeFetch);
  const playerHtml = cards(player);
  assert.deepEqual([...playerHtml.matchAll(/<img src="img\/radar\/[^"]+" alt="([^"]+)"/g)].map(x => x[1]), ['Sofascore', 'Transfermarkt', 'Capology']);
  const teamHtml = cards(team);
  assert.deepEqual([...teamHtml.matchAll(/<img src="img\/radar\/[^"]+" alt="([^"]+)"/g)].map(x => x[1]), ['Sofascore', 'Transfermarkt', 'Capology', 'DataMB']);
  assert.match(teamHtml, /https:\/\/www\.capology\.com\/availability\//);
  assert.doesNotMatch(playerHtml, /evil\.example|FotMob/);
});

test('without a known profile every fallback opens the source site directly', () => {
  for (const kind of ['all', 'player', 'team']) {
    const html = cards({ name: 'Bilinmeyen', kind });
    const urls = [...html.matchAll(/href="([^"]+)"/g)].map(match => new URL(match[1]));
    assert.deepEqual(urls.map(url => url.hostname), ['www.sofascore.com', 'www.transfermarkt.com', 'www.capology.com', ...(kind === 'team' ? [] : ['www.youtube.com'])]);
    assert.match(html, /Siteyi aç/);
    assert.doesNotMatch(html, /google\.com|Profili aç/);
  }
});

test('retains the official checked sample profiles when the directory lacks external identifiers', async () => {
  const empty = async () => ({ ok: true, json: async () => ({ search: [], entities: {} }) });
  const [arda] = await lookup('Arda Guler', 'all', undefined, empty);
  assert.equal(arda.kind, 'player');
  assert.deepEqual(Object.keys(arda.links), ['sofascore', 'transfermarkt', 'capology', 'datamb']);
  const [besiktas] = await lookup('Besiktas', 'all', undefined, empty);
  assert.equal(besiktas.kind, 'team');
  assert.deepEqual(Object.keys(besiktas.links), ['sofascore', 'transfermarkt', 'capology']);
  assert.match(besiktas.links.sofascore, /\/tr\/football\/team\/besiktas\/3050$/);
});

test('keeps basketball and football matches separate and uses official basketball profile identifiers', async () => {
  const [player, team] = await lookup('Deneme', 'all', undefined, fakeFetch, 'b');
  assert.deepEqual([player, team].map(x => [x.id, x.kind]), [['Q13', 'player'], ['Q14', 'team']]);
  assert.deepEqual(player.links, {
    sofascore: 'https://www.sofascore.com/basketball/player/deneme/3652',
    euroleague: 'https://www.euroleaguebasketball.net/euroleague/players/-/001234/',
    realgm: 'https://basketball.realgm.com/player/wd/Summary/43150',
  });
  assert.deepEqual(team.links, {
    sofascore: 'https://www.sofascore.com/basketball/team/deneme/12346',
    euroleague: 'https://www.euroleaguebasketball.net/en/euroleague/teams/deneme/roster/den/',
  });
  const html = cards(team, 'b');
  assert.deepEqual([...html.matchAll(/<img src="img\/radar\/([^"]+)"/g)].map(x => x[1]), ['sofascore.png', 'euroleague.png', 'realgm.png', 'hoopmarkt.svg']);
  assert.equal([...html.matchAll(/Profili aç/g)].length, 2);
  assert.match(html, /href="https:\/\/basketball\.realgm\.com\/"[^]*Siteyi aç/);
  assert.match(html, /href="https:\/\/hoopmarkt\.com\/salaries\/"[^]*Maaş tablosunu aç/);
  assert.doesNotMatch(html, /evil\.example|google\.com|Transfermarkt|Capology/);
});

test('enriches basketball links with the current EuroLeague directory and keeps different people with the same name separate', async () => {
  const row = { id: 'Q15', label: 'Örnek Oyuncu', description: 'basketbolcu' };
  const birth = time => claim({ time, precision: 11 });
  const secondRow = { ...row, id: 'Q16' };
  const directory = {
    Q15: { claims: { P3957: [claim('24684')], P569: [birth('+1995-08-03T00:00:00Z')] } },
    Q16: { claims: { P3957: [claim('34567')], P569: [birth('+1975-08-03T00:00:00Z')] } },
  };
  const roster = { type: 'J', person: { code: '012774', name: 'OYUNCU, ÖRNEK', birthDate: '1995-08-03T00:00:00' },
    club: { name: 'Panathinaikos' } };
  const fetcher = async (target, options) => {
    const url = new URL(target);
    assert.equal(options.credentials, 'omit');
    if (url.hostname === 'api-live.euroleague.net') {
      assert.equal(url.searchParams.get('personType'), 'J');
      return { ok: true, json: async () => ({ data: url.pathname.includes('/E/') ? [roster] : [] }) };
    }
    return { ok: true, json: async () => url.searchParams.get('action') === 'wbsearchentities'
      ? { search: [row, secondRow] } : { entities: directory } };
  };
  const results = await lookup('Ornek Oyuncu', 'player', undefined, fetcher, 'b');
  assert.deepEqual(results.map(item => item.id), ['Q15', 'Q16']);
  assert.match(results[0].links.euroleague, /\/players\/-\/012774\/$/);
  assert.equal(results[1].links.euroleague, undefined);
  const withoutWiki = await lookup('Ornek Oyuncu', 'player', undefined, () => { throw Error('Unavailable'); }, 'b');
  assert.equal(withoutWiki[0].name, 'Örnek Oyuncu');
  assert.equal(withoutWiki[0].links.euroleague, results[0].links.euroleague);
});

test('opens checked profiles directly for Jonah Mathews and Beşiktaş Basketbol', async () => {
  const empty = async () => ({ ok: true, json: async () => ({ search: [], entities: {} }) });
  const [jonah] = await lookup('Jonah Mathews', 'player', undefined, empty, 'b');
  assert.match(jonah.links.euroleague, /\/players\/-\/011936\/$/);
  assert.match(jonah.links.realgm, /\/Jonah-Mathews\/Summary\/85633$/);
  const [besiktas] = await lookup('Besiktas', 'team', undefined, empty, 'b');
  assert.match(besiktas.links.sofascore, /\/basketball\/team\/besiktas-emlakjet\/6678$/);
  assert.match(besiktas.links.euroleague, /\/teams\/besiktas-istanbul\/roster\/bes\/$/);
  assert.match(besiktas.links.realgm, /\/Euroleague\/team\/339\/Besiktas-Icrypex$/);
  assert.equal([...cards(besiktas, 'b').matchAll(/Profili aç/g)].length, 3);
});
