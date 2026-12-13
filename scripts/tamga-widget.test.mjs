import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { nextAppointment, nextGames, monthAppointments, monthGames, katAnahtar, liderler } from '../docs/widget-veri.js';

const android = new URL('../android/app/src/main/', import.meta.url);
const read = relative => readFile(new URL(relative, android), 'utf8');

test('the daily widget keeps today’s next appointment in Seoul time and links to its record', () => {
  const now = new Date('2026-12-11T01:00:00Z');
  const route = 'ajanda/takvim?gun=2026-12-11&randevu=42';
  const result = nextAppointment([
    { title: 'Geçmiş', due: '2026-12-11', time: '09:30' },
    { title: 'Sıradaki', due: '2026-12-11', time: '10:45', route },
  ], now);
  assert.equal(result.baslik, 'Sıradaki');
  assert.equal(result.rota, route);
  assert.equal(result.epoch, Date.parse('2026-12-11T01:45:59Z'));
});

test('the fixture widget selects both sports and ignores expired and finished fixtures', () => {
  const now = new Date('2026-12-11T01:00:00Z');
  const result = nextGames([
    { sport: 'f', opp: 'Bitti', timed: true, date: '2026-12-11T03:00:00Z', state: 'final' },
    { sport: 'b', opp: 'Başladı', timed: true, date: '2026-12-11T00:00:00Z', state: 'upcoming' },
    { sport: 'b', opp: 'Yarın', timed: false, date: '2026-12-12', state: 'upcoming', route: 'b-fikstur' },
    { sport: 'f', opp: 'Bu akşam', timed: true, date: '2026-12-11T10:00:00Z', state: 'upcoming' },
  ], now);
  assert.equal(result.futbol.title, 'Bu akşam');
  assert.equal(result.futbol.date, '2026-12-11');
  assert.equal(result.basketbol.title, 'Yarın');
  assert.equal(result.basketbol.kickoff, 0);
});

test('month widget keeps categories and sports within the selected Seoul month', () => {
  const rows = monthAppointments([
    { title: 'Görüşme', category: 'BÜYÜKELÇİLİK', due: '2026-12-10' },
    { title: 'Özel', category: 'Kişisel', due: '2026-12-12' },
    { title: 'Sonraki ay', due: '2027-01-01' },
  ], '2026-12-11');
  assert.deepEqual(rows.map(row => row.kind), ['embassy', 'appointment']);
  assert.deepEqual(rows.map(row => row.kat), ['buyukelci', 'sahsi']);
  const matches = monthGames([
    { sport: 'f', opp: 'İlk maç', date: '2026-11-30T15:00:00Z', timed: true },
    { sport: 'b', opp: 'Son maç', date: '2026-12-31T15:00:00Z', timed: true },
    { sport: 'b', opp: 'Basketbol', date: '2026-12-20', timed: false },
  ], '2026-12-11');
  assert.deepEqual(matches.map(row => [row.kind, row.date]), [['football', '2026-12-01'], ['basketball', '2026-12-20']]);
  assert.deepEqual(monthGames([{ sport: 'f', opp: 'A', date: '2026-12-02', org: 'UEFA Avrupa Ligi' }, { sport: 'b', opp: 'B', date: '2026-12-03', org: 'Turkish Airlines EuroLeague' }], '2026-12-11').map(row => row.org), ['uel', 'euroleague']);
  assert.deepEqual(monthAppointments([{ title: 'Önceki', due: '2026-11-02' }, { title: 'Sonraki', due: '2027-01-02' }]).map(row => row.date), ['2026-11-02', '2027-01-02']);
  assert.equal(monthGames([{ sport: 'f', opp: 'Sonraki', date: '2027-01-02', timed: false }])[0].date, '2027-01-02');
});

test('widget rows carry the 7 calendar categories for icons and filters', () => {
  const cases = [['Büyükelçi · dış program', 'buyukelci'], ['Büyükelçiyle birlikte', 'birlikte'], ['Elçiliğe ziyaretçi', 'elcilik'],
    ['Ataşelik görevi', 'atase'], ['Şahsi plan', 'sahsi'], ['Doktor randevusu', 'doktor'], ['Gebelik · doktor', 'gebelik'], ['Gebelik / bebek', 'gebelik']];
  for (const [category, kat] of cases) assert.equal(katAnahtar({ title: 'x', category }), kat, category);
  assert.equal(katAnahtar({ title: 'Ev işi', category: 'Kullanıcı kategorisi' }), 'sahsi');
});

test('program widget offers filters, a setup screen and exact reminders', async () => {
  const manifest = await read('AndroidManifest.xml');
  assert.match(manifest, /ProgramConfigActivity/);
  assert.match(manifest, /USE_EXACT_ALARM/);
  assert.match(manifest, /TamgaAlarmReceiver/);
  const xml = await read('res/xml/tw_bugun.xml');
  assert.match(xml, /android:configure="com\.bjk\.takip\.ProgramConfigActivity"/);
  assert.match(xml, /reconfigurable/);
  for (const kat of ['buyukelci', 'birlikte', 'elcilik', 'atase', 'sahsi', 'doktor', 'gebelik', 'futbol', 'basketbol']) {
    await readFile(new URL('res/drawable-nodpi/tw_kat_' + kat + '.png', android));
  }
});

test('season leaders are split by tournament and use per-game averages where sensible', () => {
  const g = (sn, tur, dk, sayi, ast, p3, d3) => ({ 'S.N.': sn, TURNUVA: tur, Dakika: dk, 'Sayı': sayi, AST: ast, Total: 2, PIR: sayi, '3P İsabet': p3, '3P Deneme': d3, STL: 0, 'Blocks F': 0 });
  const basket = { season: '2026-27', matches: [{ no: 1, org: 'EuroLeague' }, { no: 2, org: 'BSL' }, { no: 3, org: 'EuroLeague' }],
    players: [
      { name: 'A Oyuncu', photo: 'img/a.png', games: [g(1, 'Regular Season Round 1', '30:00', 20, 5, 4, 8), g(2, 'Regular Season Week 1', '25:00', 10, 1, 2, 5), g(3, 'Regular Season Round 2', '28:00', 30, 7, 5, 9)] },
      { name: 'B Oyuncu', photo: '', games: [g(1, 'x', '20:00', 12, 9, 1, 2), g(2, 'x', 'DNP', 0, 0, 0, 0), g(3, 'x', '22:00', 14, 9, 0, 1)] },
    ] };
  const r = liderler(null, basket).basketbol;
  assert.deepEqual(r.kapsam.map(k => k[0]), ['tum', 'EuroLeague', 'BSL']);
  assert.equal(r.tablo.tum.sayi[0].ad, 'A Oyuncu');
  assert.equal(r.tablo.tum.sayi[0].v, '20,0');            // 60 sayı / 3 maç
  assert.equal(r.tablo.tum.sayi[1].v, '13,0');            // DNP sayılmaz: 26 / 2
  assert.equal(r.tablo.EuroLeague.asist[0].ad, 'B Oyuncu'); // 9,0 > 6,0
  assert.equal(r.tablo.tum.ucluk[0].v, '%50');            // 11/22, en az 15 deneme
  assert.equal(r.tablo.tum.ucluk.length, 1);
  const futbol = { season: '2026-27', matches: [{ date: '2026-08-01', Organizasyon: 'Süper Lig' }, { date: '2026-08-05', Organizasyon: 'Avrupa Ligi' }],
    players: [{ name: 'Dušan Vlahović', photo: 'img/v.png' }],
    details: { '2026-08-01': { players: [{ name: 'Dusan Vlahovic', s: { Dakika: 90, Gol: 2, Asist: 0 } }, { name: 'Yedek', s: { Dakika: 0 } }] },
      '2026-08-05': { players: [{ name: 'Dusan Vlahovic', s: { Dakika: 45, Gol: 1, Asist: 1 } }] } } };
  const f = liderler(futbol, null).futbol;
  assert.equal(f.tablo.tum.gol[0].ad, 'Dušan Vlahović');
  assert.equal(f.tablo.tum.gol[0].foto, 'img/v.png');
  assert.equal(f.tablo.tum.gol[0].v, '3');
  assert.equal(f.tablo['Süper Lig'].gol[0].v, '2');
  assert.equal(f.tablo.tum.gol.length, 1);
});

test('all six widget providers have home-screen previews and device-only cached data', async () => {
  const manifest = await read('AndroidManifest.xml');
  const providers = [
    ['BugunWidget', 'bugun'], ['GarajSaglikWidget', 'garaj'], ['HizliWidget', 'hizli'],
    ['DefterdarWidget', 'defterdar'], ['MacGunuWidget', 'mac'], ['SaatlerWidget', 'saatler'],
  ];
  for (const [provider, key] of providers) {
    assert.ok(manifest.includes('android:name=".' + provider + '" android:exported="false"'));
    const xml = await read('res/xml/tw_' + key + '.xml');
    assert.ok(xml.includes('android:previewLayout="@layout/widget_' + key + '"'));
    assert.ok(xml.includes('android:widgetCategory="home_screen"'));
    assert.match(await read('res/layout/widget_' + key + '.xml'), /@drawable\/tw_bg/);
  }
  assert.match(await read('res/xml/tamga_backup_rules.xml'), /domain="sharedpref" path="tamga_widget.xml"/);
  const backup = await read('res/xml/tamga_data_extraction_rules.xml');
  assert.equal((backup.match(/domain="sharedpref" path="tamga_widget.xml"/g) || []).length, 2);
});
