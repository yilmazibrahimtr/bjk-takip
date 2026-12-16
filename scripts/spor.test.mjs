import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { access, readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import test from 'node:test';
import '../docs/basketbol-adlari.js';

const script = await readFile(new URL('../docs/spor.js', import.meta.url), 'utf8');

test('renders local player portraits and initials without accepting a remote image', () => {
  const { sports } = setup();
  const name = 'Rıdvan Yılmaz';
  const local = 'img/oyuncu/0123456789abcdef01234567.webp';
  assert.match(sports.playerBadge(name, local, 'roster'), /sport-portrait-roster[\s\S]*src="img\/oyuncu\/0123456789abcdef01234567\.webp\?paket=1"/);
  assert.match(sports.playerBadge(name, 'https://example.com/player.png'), />RY<\/span>/);
  assert.doesNotMatch(sports.playerBadge(name, 'https://example.com/player.png'), /<img|example\.com/);
});

test('displays given names first across the existing basketball sheets and EuroLeague feed', async () => {
  const { playerName, leaguePlayerNames } = globalThis.TAMGA.basketballNames;
  const leagues = JSON.parse(await readFile(new URL('../docs/data/lig-basketbol.json', import.meta.url), 'utf8'));
  const api = JSON.parse(await readFile(new URL('../docs/data/api-basketbol.json', import.meta.url), 'utf8'));
  const display = leaguePlayerNames(leagues, api.players);
  assert.equal(display('BIRSEN, METECAN'), 'Metecan Birsen');
  assert.equal(display('Fodzo Dada Marc-Owen', true), 'Marc-Owen Fodzo Dada');
  assert.equal(display('Da Silva Oscar', true), 'Oscar Da Silva');
  assert.equal(display('Walker Iv Lonnie', true), 'Lonnie Walker IV');
  assert.equal(display('Van Der Vuurst De Vries Keye', true), 'Keye Van Der Vuurst De Vries');
  assert.equal(display('Abmas Max', true), 'Max Abmas');
  assert.equal(display('Nicola Akele', true), 'Nicola Akele');
  assert.equal(display('Abdrahamane Kone', true), 'Abdrahamane Kone');
  assert.equal(display('Brissett Oshae', true), "O'Shae Brissett");
  assert.equal(playerName('B.J. Boston, Jr.'), 'B.J. Boston, Jr.');
  assert.equal(playerName('LARKIN, SHANE'), 'Shane Larkin');
  assert.equal(playerName('LEAF, TJ'), 'TJ Leaf');
  assert.equal(display(leagues.el.players[0].name, true), 'Bruno Fernando');
});

test('links news cards to the requested sites and keeps the saved-news form', () => {
  const { sports } = setup();
  const html = sports.news();
  const cards = [...html.matchAll(/class="radar-site radar-site-([a-z]+) sport-news-site" href="([^"]+)"/g)];
  assert.equal(cards.length, 13);
  assert.deepEqual(cards.map(([, , url]) => new URL(url).hostname.replace(/^www\./, '')), [
    'bjk.com.tr', 'uefa.com', 'tff.org', 'transfermarkt.com.tr', 'capology.com', 'ortacizgi.com',
    'kartalrecord.com', 'beinsports.com.tr', 'euroleaguebasketball.net', 'hoopmarkt.com', 'tblstat.net',
    'nba.com', 'cbssports.com',
  ]);
  assert.match(html, /<b>TBLStat\.net<\/b>/);
  assert.match(html, /img\/radar\/hoopmarkt\.svg/);
  assert.match(html, /data-sport-form="haberler"/);
  // 2.58: manşetler üstte, site bağlantıları altta.
  assert.ok(html.indexOf('Beşiktaş haberleri') < html.indexOf('Kaydedilen haberler'));
  assert.ok(html.indexOf('Kaydedilen haberler') < html.indexOf('Haber siteleri'));
  assert.ok(html.indexOf('Haber siteleri') < html.indexOf('sport-news-site'));
});

test('parses Beşiktaş headlines with images and merges duplicates', () => {
  const { sports } = setup();
  const feed = { id: 'sabah', name: 'Sabah' };
  const xml = `<rss><channel>
    <item><title><![CDATA[Beşiktaş galibiyetle döndü]]></title><link>https://www.sabah.com.tr/haber/1</link>
      <description>Kartal sahadan üç puanla ayrıldı.</description>
      <pubDate>Wed, 16 Dec 2026 12:00:00 +0300</pubDate>
      <media:content url="https://iasbh.tmgrup.com.tr/ornek.jpg" type="image/jpeg"/></item>
    <item><title>Rakip takımda sakatlık</title><link>https://www.sabah.com.tr/haber/2</link>
      <description>Beşiktaş maçı öncesi gelişme.</description>
      <pubDate>Wed, 16 Dec 2026 11:00:00 +0300</pubDate></item>
    <item><title>Alakasız haber</title><link>https://www.sabah.com.tr/haber/3</link>
      <description>Başka konu.</description><pubDate>Wed, 16 Dec 2026 10:00:00 +0300</pubDate></item>
  </channel></rss>`;
  const items = sports.parseHeadlines(xml, feed);
  assert.equal(items.length, 2);
  assert.equal(items[0].image, 'https://iasbh.tmgrup.com.tr/ornek.jpg');
  assert.equal(items[0].source, 'Sabah');
  const merged = sports.mergeHeadlines([items, [{ ...items[0], image: '', source: 'Diğer' }]]);
  assert.equal(merged.length, 2);
  assert.equal(merged[0].image, 'https://iasbh.tmgrup.com.tr/ornek.jpg');
});

function setup(storage = new Map(), matchFeed) {
  const listeners = {};
  const window = {
    TAMGA: { matchFeed },
    crypto: { randomUUID },
    document: { addEventListener: (event, handler) => { listeners[event] = handler; } },
    localStorage: { getItem: key => storage.get(key), setItem: (key, value) => storage.set(key, value) },
    confirm: () => true,
    bjkRender: async () => {},
  };
  runInNewContext(script, { window, URL, FormData: class {
    constructor(form) { this.fields = form.fields; }
    get(key) { return this.fields[key]; }
  } });
  const submit = (scope, fields, id) => {
    const status = {};
    const form = { dataset: { sportForm: scope, id }, fields, querySelector: () => status };
    listeners.submit({ target: { closest: () => form }, preventDefault() {} });
    return status.textContent;
  };
  const remove = (scope, sportRemove) => listeners.click({ target: { closest: () => ({ dataset: { scope, sportRemove } }) } });
  return { sports: window.TAMGA.sports, submit, remove, storage, listeners };
}

test('basketball match cards compare supplied scores and preserve missing, zero and historical opponent statistics', () => {
  const { sports } = setup();
  const groups = Object.fromEntries(sports.basketballMatchStats({ pts: 94, opp: 96, team: {
    '2S isabet': 19, '2S deneme': 31, 'Rak. 2S isabet': 0, 'Rak. 2S deneme': 4,
    '3S isabet': 0, '3S deneme': 0, 'SA isabet': '', 'SA deneme': '',
    Ribaund: 29, 'Rak. ribaund': 37, Blok: 0, PIR: 103,
  } }));
  assert.deepEqual([groups.Skor[0].a, groups.Skor[0].b], [94, 96]);
  const [twos, threes] = groups['Şut isabeti'];
  assert.equal(twos.a, 19 / 31);
  assert.equal(twos.b, 0);
  assert.equal(twos.noteB, '0/4');
  assert.equal(threes.a, null);
  assert.equal(threes.noteA, '0/0');
  assert.equal(threes.b, null);
  assert.equal(groups['Şut isabeti'].length, 2);
  assert.deepEqual([groups.Ribaundlar[0].a, groups.Ribaundlar[0].b], [29, 37]);
  assert.equal(groups['Oyun istatistikleri'].find(row => row.k === 'Blok').a, 0);
  assert.equal(groups['Oyun istatistikleri'].find(row => row.k === 'Verimlilik (PIR)').b, null);
});

test('lists the earliest five upcoming fixtures across both sports', async () => {
  const make = (date, sport, opp, state = 'upcoming') => ({ sport, date, timed: date.includes('T'), opp, home: true, state });
  const { sports } = setup(new Map(), async () => [
    make('2026-12-09','f','Sonraki altıncı'),
    make('2026-12-05','b','Satır üç'),
    make('2026-12-04T17:30:00+03:00','f','Canlı maç','live'),
    make('2026-12-04T16:00:00Z','f','Satır bir'),
    make('2026-12-05','b','Satır iki'),
    make('2026-12-04','b','Kore saatine göre dün'),
    make('2026-12-08','b','Satır beş'),
    make('2026-12-07','f','Satır dört'),
  ]);
  const html = await sports.matchDay(Date.parse('2026-12-04T15:00:00Z'));
  assert.equal((html.match(/class="spor-fikstur-kart"/g) || []).length, 5);
  assert.match(html, /Satır bir[\s\S]*Saat açıklanmadı[\s\S]*Satır üç[\s\S]*Satır dört[\s\S]*Satır beş/);
  assert.match(html, /5 Ara[^<]*<\/b><small>01:00 KST<\/small>/);
  assert.doesNotMatch(html, /Canlı maç|Sonraki altıncı|Kore saatine göre dün/);
});

test('shows both club marks and starts a countdown only for an upcoming timed kickoff', async () => {
  const now = Date.parse('2026-12-04T14:59:30Z');
  const fixture = { sport: 'f', date: '2026-12-04T15:01:00Z', timed: true, home: true, state: 'upcoming',
    opp: 'Örnek Takım', teams: [{ name: 'Beşiktaş', logo: 'img/crest.png' }, { name: 'Örnek Takım' }] };
  const { sports } = setup(new Map(), async () => [fixture]);
  const html = await sports.matchDay(now);
  assert.match(html, /spor-fikstur-takimlar[\s\S]*src="img\/0d7efc1766c9d8-96\.png#kulup-armasi"[\s\S]*data-initials="ÖT"/);
  assert.match(html, /5 Ara[^<]*<\/b><small>00:01 KST<\/small>/);
  assert.match(html, /role="timer"[^>]*data-next-kickoff="\d+"[\s\S]*<b>01<\/b><small>dk<\/small>[\s\S]*<b>30<\/b><small>sn<\/small>/);
  assert.doesNotMatch(await sports.matchDay(now + 120000), /data-next-kickoff/);
  assert.doesNotMatch(sports.teamName({ name: 'Örnek', logo: 'https://user:pass@example.com/crest.png' }, 'b'), /<img/);
});

test('normalizes the verified fixture aliases and prefers the bundled crest over provider variants', () => {
  const { sports } = setup();
  const chosen = 'img/0d7efc1766c9d8-96.png';
  const oldProviderLogo = 'https://example.com/alternate-besiktas.png';
  for (const name of [
    'Beşiktaş', 'Besiktas', 'BEŞİKTAŞ JK', 'Beşiktaş J.K.', 'J.K. Beşiktaş',
    'B.J.K.', 'Beşiktaş Jimnastik Kulübü', 'Besiktas Fuzul Istanbul', 'Beşiktaş Fuzul İstanbul',
  ]) {
    assert.equal(sports.clubKey(name), 'besiktas', name);
    for (const sport of ['f', 'b']) {
      const html = sports.teamBadge({ name, logo: oldProviderLogo }, sport);
      assert.ok(html.includes(chosen), name + '/' + sport);
      assert.ok(!html.includes(oldProviderLogo), name + '/' + sport);
    }
  }
  assert.equal(sports.teamLogoCandidates('Leverkusen')[0], 'img/kulup/bayerleverkusen.png');
  assert.equal(sports.clubDisplayName('Besiktas Fuzul Istanbul'), 'Beşiktaş Fuzul İstanbul');
  assert.equal(sports.clubDisplayName('Istanbul Basaksehir'), 'Başakşehir');
  assert.equal(sports.teamLogoCandidates('Pizzabulls Bordo Bandırma')[0], 'img/425315fe487cf1-96.png');
  assert.equal(sports.teamLogoCandidates('Dubai Basketball', [], 'https://example.com/remote.png')[0], 'img/85a81708974ce7-96.png');
  const both = { 'Manchester United': 'img/united.png', 'Manchester City': 'img/city.png' };
  assert.equal(sports.teamLogoCandidates('Manchester', [both]).length, 0);
  assert.equal(sports.teamLogoCandidates('Manchester United City', [both]).length, 1);
  assert.equal(sports.teamLogoCandidates('Manchester City Manchester United', [both]).length, 0);
  assert.equal(sports.clubKey('Banvit Bandırma'), 'banvitbandirma');
});

test('uses initials after the matching crest URLs fail', () => {
  const { listeners } = setup();
  let removed = false;
  const image = { tagName: 'IMG', dataset: { teamLogo: '["img/yerel.png","https://example.com/ok.png"]' },
    remove: () => { removed = true; } };
  listeners.error({ target: image });
  assert.equal(image.src, 'img/yerel.png#kulup-armasi');
  assert.equal(removed, false);
  listeners.error({ target: image });
  assert.equal(image.src, 'https://example.com/ok.png#kulup-armasi');
  listeners.error({ target: image });
  assert.equal(removed, true);
});

test('uses the verified Milano crest when the season catalog supplies the Beşiktaş crest', async () => {
  const { sports } = setup();
  const season = JSON.parse(await readFile(new URL('../docs/data/basketbol-2026-27.json', import.meta.url), 'utf8'));
  const api = JSON.parse(await readFile(new URL('../docs/data/api-basketbol.json', import.meta.url), 'utf8'));
  const milano = api.teamFixtures.find(match => match.away.id === 'MIL').away;
  for (const name of [milano.name, 'Armani Olimpia Milano', 'Olimpia Milano']) {
    const logos = sports.teamLogoCandidates(name, [season.logos, api.logos], milano.logo);
    assert.equal(logos[0], 'img/f6b6a2a0aca5a9-96.png');
    assert.ok(!logos.includes('img/96fe0cfb0af34f-96.png'));
  }
});

test('packages an offline crest for every fixture opponent in the current-season datasets', async () => {
  const { sports } = setup();
  const read = async name => JSON.parse(await readFile(new URL('../docs/data/' + name + '.json', import.meta.url), 'utf8'));
  const [widget, football, basketball, footballSeason, basketballSeason] = await Promise.all(
    ['widget', 'api-futbol', 'api-basketbol', 'futbol-2026-27', 'basketbol-2026-27'].map(read));
  const fixtures = api => api.teamFixtures.map(match => match.home.id === api.team ? match.away : match.home);
  for (const [api, season, catalog, extra] of [
    [football, footballSeason, widget.logos, []],
    [basketball, basketballSeason, widget.logosB, basketballSeason.fixtures.map(row => ({ name: row.opp }))],
  ]) {
    for (const team of [...fixtures(api), ...extra]) {
      const candidates = sports.teamLogoCandidates(team.name, [season.logos, api.logos, catalog], team.logo);
      const bundled = candidates.find(path => path.startsWith('img/'));
      assert.ok(bundled, team.name);
      await access(new URL('../docs/' + bundled, import.meta.url));
    }
  }
});

const match = (id, date, status = 'NS') => ({ id, date, status, home: { name: 'Beşiktaş' }, away: { name: 'Rakip' } });

test('selects the earliest future game and skips finished, live, postponed or invalid fixtures', () => {
  const { sports } = setup();
  const now = Date.parse('2026-12-04T11:00:00Z');
  const future = match('next', '2026-12-06T16:00:00+03:00');
  assert.equal(sports.nextFixture([
    match('later', '2026-12-11T12:00Z'),
    match('finished', '2026-12-04T12:00Z', 'FT'),
    match('live', '2026-12-04T12:00Z', 'LIVE'),
    match('postponed', '2026-12-04T12:00Z', 'PST'),
    match('cancelled', '2026-12-04T12:00Z', 'CANC'),
    match('elapsed', '2026-12-04T11:00Z'),
    match('invalid', '2027-02-30'),
    future,
  ], now).fixture, future);
  assert.equal(sports.nextFixture([future], Date.parse(future.date)), null);
  const night = match('night', '2026-12-04T19:00+03:00');
  const next = sports.nextFixture([night], now);
  assert.equal(next.day, '2026-12-05');
  assert.equal(next.time, Date.parse(night.date));
});

test('keeps a scheduled date without creating a countdown before the time is confirmed', () => {
  const { sports } = setup();
  const now = Date.parse('2026-12-04T12:00Z');
  const dateOnly = match('unknown', '2026-12-04');
  const provisional = match('provisional', '2026-12-05T18:30Z', 'TBD');
  const future = match('later', '2026-12-06T12:00Z');
  assert.equal(sports.nextFixture([future, dateOnly], now).timed, false);
  assert.equal(sports.nextFixture([future, provisional], now).fixture.id, 'provisional');
  assert.equal(sports.nextFixture([dateOnly], Date.parse('2026-12-04T15:01Z')), null);
});

test('counts down across day boundaries and clamps expired matches to zero', () => {
  const { sports } = setup();
  assert.deepEqual(Array.from(sports.remaining(90061999, 0)), [1, 1, 1, 2]);
  assert.deepEqual(Array.from(sports.remaining(1000, 999)), [0, 0, 0, 1]);
  assert.deepEqual(Array.from(sports.remaining(1000, 1001)), [0, 0, 0, 0]);
});

test('stores football, basketball and saved news independently and supports editing and deletion', () => {
  const { sports, submit, remove, storage } = setup();
  assert.equal(submit('f', { title: 'Futbolcu <örnek>', team: 'Takım', status: 'İddia' }), undefined);
  assert.equal(submit('b', { title: 'Basketbolcu', status: 'Takipte' }), undefined);
  assert.equal(submit('haberler', { title: 'Resmî haber', url: 'https://www.tbf.org.tr/ligler/bsl/haberler' }), undefined);
  assert.match(sports.radar('f'), /Futbolcu &lt;örnek&gt;/);
  assert.doesNotMatch(sports.radar('f'), /Basketbolcu/);
  assert.match(setup(storage).sports.news(), /Resmî haber/);
  const id = JSON.parse([...storage.values()][0]).f[0].id;
  assert.equal(submit('f', { title: 'Güncel oyuncu' }, id), undefined);
  assert.match(sports.radar('f'), /Güncel oyuncu/);
  remove('f', id);
  assert.doesNotMatch(sports.radar('f'), /Güncel oyuncu/);
  assert.match(sports.radar('b'), /Basketbolcu/);
});

test('rejects unsafe links and requires a source URL for saved news', () => {
  const { sports, submit, storage } = setup();
  for (const url of ['javascript:alert(1)', 'file:///private', 'https://name:password@example.com', '']) {
    assert.equal(sports.safeLink(url), '');
    assert.match(submit('haberler', { title: 'Haber', url }), /Geçerli/);
  }
  assert.equal(storage.size, 0);
});

test('Drive spor aktarımı widget.json özetini de üretir (bayatlık düzeltmesi)', async () => {
  const update = await readFile(new URL('./update.js', import.meta.url), 'utf8');
  // Erken dönüş widget üretimini atlamamalı; hata durumunda hâlâ durur.
  assert.match(update, /if \(TAMGA_DRIVE && index\.errors\.length\) \{ process\.exitCode = 1; return; \}/);
  assert.doesNotMatch(update, /if \(TAMGA_DRIVE\) \{\s*if \(index\.errors\.length\)[^}]*return;\s*\}/);
  assert.match(update, /writeIfChanged\('widget\.json', widget\)/);
  // Yerel armalar önceki widget.json'dan korunur (Valencia vb. kaybolmasın).
  assert.match(update, /prevWidget\.logosB/);
  const app = await readFile(new URL('../docs/app.js', import.meta.url), 'utf8');
  assert.match(app, /fx-kart/);
  assert.match(app, /Sıradaki maç/);
});
