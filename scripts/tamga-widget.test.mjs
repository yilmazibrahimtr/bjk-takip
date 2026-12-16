import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { nextAppointment, nextGames, monthAppointments, monthGames, katAnahtar, liderler, ligMerkezi, deadlines } from '../docs/widget-veri.js';

const android = new URL('../android/app/src/main/', import.meta.url);
const read = relative => readFile(new URL(relative, android), 'utf8');

test('deadline widget only projects actionable dates, resolves legacy routes, and keeps sensitive fields out', () => {
  const row = (id, route, due) => ({ id, route, due, title: id, excerpt: 'Gizli not', body: 'Belge içeriği' });
  const result = deadlines([
    row('geciken', 'kasa/sureler', '2026-12-10'),
    row('bakim', 'arac/bakim', '2026-12-14'),
    row('son-gun', 'seyahat/planlar', '2027-01-13'),
    row('pencere-disi', 'ajanda/uyarilar', '2027-01-14'),
    row('ilac', 'saglik/ilaclar', '2026-12-14'),
    row('parola', 'kasa/sifreler', '2026-12-14'),
    row('taslak', 'ajanda/uyarilar', ''),
    row('gecersiz', 'ajanda/uyarilar', '2026-11-31'),
  ], '2026-12-14');
  assert.deepEqual(result.rows, [
    { title: 'geciken', date: '2026-12-10', route: 'kasa/belgeler?kayit=geciken' },
    { title: 'bakim', date: '2026-12-14', route: 'arac/bakim?kayit=bakim' },
    { title: 'son-gun', date: '2027-01-13', route: 'seyahat/planlar?kayit=son-gun' },
  ]);
});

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
    { sport: 'f', opp: 'Bu akşam', timed: true, date: '2026-12-11T10:00:00Z', state: 'upcoming', venue: 'Deneme Stadyumu', home: true },
  ], now);
  assert.equal(result.futbol.title, 'Bu akşam');
  assert.equal(result.futbol.date, '2026-12-11');
  assert.equal(result.futbol.venue, 'Deneme Stadyumu');
  assert.equal(result.futbol.home, true);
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

test('league centre lists every club and player, keeping Beşiktaş visible', () => {
  const teams = Array.from({ length: 12 }, (_, i) => ({ team: i === 11 ? 'Beşiktaş' : 'Takım ' + i, m: 10, w: 10 - i, d: 0, l: i,
    sum: { Puan: 30 - i * 2, 'Atılan': 20 - i, 'Yenilen': 5 + i, xG: 15, 'Topa sahip %': 500, 'Şut': 100, 'İsabetli şut': 40, 'Gol yemedi': 3, 'İkili mücadele %': 500 } }));
  const lig = { sl: { note: '13. hafta sonu itibarıyla', teams, leaders: [{ k: 'ASIST', list: Array.from({ length: 10 }, (_, i) => ({ r: i + 1, name: 'O' + i, team: i === 9 ? 'Beşiktaş' : 'X', v: 10 - i })) }] } };
  const basket = { bsl: { players: [
    { team: 'Beşiktaş', name: 'A', m: 9, pts: 15.5, reb: 3, ast: 6.2, pir: 14, stl: 1, blk: 0, min: 28, p3m: 2, p3a: 5 },
    { team: 'Efes', name: 'B', m: 9, pts: 18.1, reb: 4, ast: 2, pir: 16, stl: 1, blk: 1, min: 30, p3m: 1, p3a: 2 },
    { team: 'Efes', name: 'Az oynayan', m: 1, pts: 40, reb: 0, ast: 0, pir: 0, stl: 0, blk: 0, min: 5, p3m: 0, p3a: 0 }],
    teamStats: [{ 'Takım': 'Efes', 'Maç': 9, G: 6, M: 3, 'Attığı / maç': 88 }], standings: [{ 'Sıra': 1, 'Takım': 'Efes', G: 6, M: 3, Averaj: 40 }] } };
  const r = ligMerkezi(lig, basket);
  assert.deepEqual(r.futbol.kapsam, [['sl', 'Süper Lig']]);
  assert.equal(r.futbol.kat.sl[0][1], 'Asist');
  const asist = r.futbol.tablo.sl['o:asist'];
  assert.equal(asist.length, 8);
  assert.deepEqual([asist[7].s, asist[7].ad, asist[7].bjk], [10, 'O9', true]);   // 10. sıradaki Beşiktaşlı 8. satırda
  const puan = r.futbol.tablo.sl['t:puan'];
  // 2.61: puan durumu bütün takımları gösterir (8 satırla sınırlı değil).
  assert.equal(puan.length, 12);
  assert.deepEqual([puan[0].ad, puan[11].ad, puan[11].s], ['Takım 0', 'Beşiktaş', 12]);
  assert.equal(r.futbol.tablo.sl['t:topa'][0].v, '%50');
  const sayi = r.basketbol.tablo.bsl['o:sayi'];
  assert.deepEqual(sayi.map(x => [x.ad, x.v]), [['B', '18,1'], ['A', '15,5']]);   // tek maç oynayan elenir
  assert.equal(r.basketbol.tablo.bsl['t:sira'][0].v, '6-3');
});

test('all six widget providers have home-screen previews and device-only cached data', async () => {
  const manifest = await read('AndroidManifest.xml');
  const providers = [
    ['BugunWidget', 'bugun'], ['GarajSaglikWidget', 'garaj'], ['HizliWidget', 'hizli'],
    ['DefterdarWidget', 'defterdar'], ['MacGunuWidget', 'mac'], ['SaatlerWidget', 'saatler'], ['GunlukWidget', 'gunluk'],
  ];
  for (const [provider, key] of providers) {
    assert.ok(manifest.includes('android:name=".' + provider + '" android:exported="false"'));
    const xml = await read('res/xml/tw_' + key + '.xml');
    assert.ok(xml.includes('android:previewLayout="@layout/widget_' + key + '"'));
    assert.ok(xml.includes('android:widgetCategory="home_screen"'));
    assert.match(await read('res/layout/widget_' + key + '.xml'), /@drawable\/tw_bg/);
  }
  // 2.19 telefon faturası widget'ı: kendi obsidyen zemini, aynı önbellek
  assert.ok(manifest.includes('android:name=".FaturaWidget" android:exported="false"'));
  assert.ok((await read('res/xml/tw_fatura.xml')).includes('android:previewLayout="@layout/widget_fatura"'));
  assert.match(await read('res/layout/widget_fatura.xml'), /@drawable\/tw_bg_obsidyen/);
  assert.match(await read('java/com/bjk/takip/TamgaWidgets.kt'), /FaturaWidget\(\)/);
  assert.match(await read('res/xml/tamga_backup_rules.xml'), /domain="sharedpref" path="tamga_widget.xml"/);
  const backup = await read('res/xml/tamga_data_extraction_rules.xml');
  assert.equal((backup.match(/domain="sharedpref" path="tamga_widget.xml"/g) || []).length, 2);
});

test('calendar widget shows both teams (home first) and the venue for matches', () => {
  const [f, b, x] = monthGames([
    { sport: 'f', opp: 'Gaziantep FK', home: false, date: '2026-12-14T17:00:00Z', timed: true, venue: 'Gaziantep Stadyumu', teams: [{ name: 'Gaziantep FK' }, { name: 'Beşiktaş' }] },
    { sport: 'b', opp: 'Armani Olimpia Milano', home: true, date: '2026-12-18T17:00:00Z', timed: true },
    { sport: 'f', opp: 'Samsunspor', home: true, date: '2026-12-20', timed: false },
  ], '2026-12-11');
  assert.equal(f.title, 'Gaziantep FK - Beşiktaş');
  assert.equal(f.venue, 'Gaziantep Stadyumu');
  assert.equal(b.title, 'Beşiktaş Fuzul İstanbul - Armani Olimpia Milano');
  assert.equal(x.title, 'Beşiktaş - Samsunspor');
  assert.equal(x.venue, '');
});

test('yığın/merkez widget yok; her içerik tek widget ve standart hücre boyutunda', async () => {
  const manifest = await read('AndroidManifest.xml');
  assert.doesNotMatch(manifest, /Yigin|MerkezWidget/);
  for (const k of ['HizliWidget','DefterdarWidget','GarajSaglikWidget','SaatlerWidget','MacGunuWidget','FaturaWidget','LigWidget','FixtureWidget','ElcilikProgramWidget','SonTarihlerWidget'])
    assert.match(manifest, new RegExp('android:name="\\.' + k + '"[^>]*android:label="TAMGA · [^"]+"[\\s\\S]*?android:name="android.appwidget.provider"'), k);
  for (const [f, w, h] of [['tw_hizli', 2, 2], ['tw_defterdar', 2, 2], ['tw_garaj', 2, 2], ['tw_saatler', 2, 2], ['tw_bugun', 4, 3], ['widget_lig', 4, 2], ['widget_leaders', 4, 3], ['widget_odeme', 4, 2], ['widget_fixture', 4, 2]]) {
    const x = await read('res/xml/' + f + '.xml');
    assert.match(x, new RegExp('targetCellWidth="' + w + '"'), f);
    assert.match(x, new RegExp('targetCellHeight="' + h + '"'), f);
  }
});

test('Bugün: kompakt program satırı ve kaydırılabilir gün grupları', async () => {
  const kayit = await read('res/layout/widget_gunluk_kayit.xml');
  for (const id of ['ay_kayit', 'ay_simge', 'ay_ad', 'ay_zaman', 'ay_yer', 'ay_tur']) assert.match(kayit, new RegExp('@\\+id/' + id + '"'));
  const boyutlar = [...kayit.matchAll(/textSize="([\d.]+)sp"/g)].map(m => +m[1]);
  assert.deepEqual(boyutlar, [11, 9.5, 9.5, 9.5]);
  const kod = await read('java/com/bjk/takip/GunlukWidget.kt');
  assert.match(kod, /programSatiri\(context, event, hidden/);
  assert.match(kod, /setRemoteAdapter\(R.id.g_liste, items.build\(\)\)/);
  assert.match(await read('res/layout/widget_gunluk.xml'), /<ListView android:id="@\+id\/g_liste"/);
  assert.match(await read('java/com/bjk/takip/TamgaWidgets.kt'), /GunlukWidget\(\)/);
});

test('widget chooser offers 18 standalone widgets and no stack/hub widget', async () => {
  const manifest = await read('AndroidManifest.xml');
  assert.equal((manifest.match(/android:name="android.appwidget.provider"/g)||[]).length,18);
  assert.match(manifest, /android:name="\.GunlukWidget"[^>]*android:label="TAMGA · Bugün"[\s\S]*?android:resource="@xml\/tw_gunluk"/);
  for(const k of ['TamgaKompaktYiginWidget','TamgaGenisYiginWidget','TamgaGunlukMerkezWidget','BesiktasMacMerkezWidget']) assert.ok(!manifest.includes(k), k);
  assert.match(manifest, /android:name="\.MacGunuWidget"[^>]*android:label="TAMGA · Maç günü"/);
});

test('daily rate cards display amount and percent differences', async () => {
  const layout = await read('res/layout/widget_gunluk.xml');
  for(const id of ['g_k1_delta','g_k2_delta','g_k3_delta']) assert.ok(layout.includes(id));
  const kur = await read('java/com/bjk/takip/HavaWorker.kt');
  assert.ok(kur.includes('val yuzde') && kur.includes('val fark'));
});

test('puan durumu sütunlu tablo ve bayat veri notu', async () => {
  const kod = await read('java/com/bjk/takip/ListWidgets.kt');
  assert.match(kod, /fun staleNote/);
  assert.match(kod, /veri eski/);
  assert.match(kod, /cells = listOf\("O", "G", "B", "M", "Av", "P"\)/);
  assert.match(kod, /R\.layout\.widget_puan_kayit/);
  const layout = await read('res/layout/widget_puan_kayit.xml');
  for (const id of ['puan_pos','puan_img','puan_team','puan_o','puan_g','puan_b','puan_m','puan_av','puan_p'])
    assert.ok(layout.includes('@+id/' + id), id);
  assert.match(layout, /layout_height="30dp"/);
  assert.ok((layout.match(/layout_width="1dp"/g) || []).length >= 6, 'sütun ayırıcıları');
});

test('sağlık tek widget: bağımsız sağlayıcı, ikonlar ve tazelik notu', async () => {
  const manifest = await read('AndroidManifest.xml');
  assert.match(manifest, /android:name="\.SaglikWidget"[^>]*android:label="TAMGA · Sağlık özeti"[\s\S]*?android:resource="@xml\/tw_saglik_tek"/);
  const kod = await read('java/com/bjk/takip/SaglikOdakWidget.kt');
  assert.match(kod, /class SaglikWidget : SaglikOdakWidget/);
  assert.match(kod, /Veri eski/);
  assert.match(kod, /WidgetYenileActivity/);
  const layout = await read('res/layout/widget_saglik_odak.xml');
  for (const ik of ['sg_ik_kalp', 'sg_ik_adim', 'sg_ik_uyku', 'sg_ik_ilac']) assert.ok(layout.includes(ik), ik);
  for (const id of ['sg_steps', 'sg_sleep', 'sg_meds', 'sg_date', 'sg_yenile']) assert.ok(layout.includes(id), id);
  const merkez = await read('java/com/bjk/takip/TamgaWidgets.kt');
  assert.match(merkez, /SaglikWidget\(\)/);
});

test('BÖRÜ hızlı işlemler: kare kutular ve 3B ikonlar', async () => {
  const layout = await read('res/layout/widget_hizli.xml');
  for (let n = 0; n < 6; n++) {
    assert.ok(layout.includes('@+id/h_s' + n), 'slot ' + n);
    assert.ok(layout.includes('@+id/h_p' + n), 'ikon ' + n);
    assert.ok(layout.includes('@+id/h_l' + n), 'etiket ' + n);
  }
  const kod = await read('java/com/bjk/takip/TamgaWidgets.kt');
  for (const k of ['kamera','dosya','yazi','onay','harcama','randevu','yakit','not','takvim','duzenli','harcamalar','garaj','saglik','radar','serencebey'])
    assert.ok(kod.includes('WidgetIkonlar.bitmap'), k);
  assert.match(kod, /setViewLayoutWidth\(slot\[n\], cell/);
  assert.match(kod, /setViewLayoutHeight\(slot\[n\], cell/);
});
