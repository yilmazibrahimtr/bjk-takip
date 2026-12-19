import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import test from 'node:test';

const source = await readFile(new URL('../docs/kisisel.js', import.meta.url), 'utf8');

test('ACUN uses seven compact sections and groups auxiliary links', async () => {
  const window = { Intl, TAMGA: {} };
  window.window = window;
  for (const file of ['alt-basliklar.js', 'tamga-bolum.js', 'tamga-icerik.js']) {
    const js = await readFile(new URL('../docs/' + file, import.meta.url), 'utf8');
    runInNewContext(js, window);
  }
  const html = window.TAMGA.content.secondaryNavigation('kunye', 'verdigim');
  const [main] = html.split('<details');
  assert.match(main, /oda30-acun/);
  assert.equal((main.match(/data-go="kunye\//g) || []).length, 7);
  assert.match(main, /data-go="kunye\/egitimler" aria-current="page"/);
  assert.match(main, /Yurt dışı ve özel görevler/);
  assert.doesNotMatch(html, /data-go="kunye\/devlet"/);
  assert.match(html, /Diğer işlemler/);
});

test('Hazine shows percentage of the savings target and the excess amount', async () => {
  const lira = ['1 USD = ? won (canlı)', 1000];
  const target = ['Aylık birikim hedefi', 3000, 'USD'];
  const now = new Date();
  const day = (Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.UTC(1899, 11, 30)) / 864e5;
  const { api } = setup({ sheets: {
    'Hedefler!A1:C20': [['Hedef', 'Tutar', 'Para birimi'], ['Aylık net gelir', 4000, 'USD'], target],
    'Kurlar!A1:B10': [lira],
    'Harcamalar!A1:O1501': [['Tarih', 'Tutar (kart para birimi)', 'Para birimi', 'Kategori'], [day, 700000, 'KRW', 'Market']],
  } });
  const html = await api.finans('odemeler');
  assert.match(html, /Hedef ilerlemesi %110,0/);
  assert.match(html, /Hedefi [^<]*300[^<]*\(%10,0\) aştın/);
  assert.match(html, /Gelir ve harcama ayrıntıları/);
});

test('Samsung aliases match approved expenses and cut-off gaps stay unknown', async () => {
  const now = new Date();
  const day = (Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) - Date.UTC(1899, 11, 30)) / 864e5;
  const { api } = setup({ sheets: {
    'Kartlar!A1:Z40': [['Kart / hesap', 'Tür', 'Durum', 'Para birimi', 'Hesap kesim günü', 'Son ödeme günü'],
      ['Samsung Card', 'Kredi kartı', 'Aktif', 'KRW', 31, 15],
      ['Örnek kart', 'Kredi kartı', 'Aktif', 'KRW', '', 15]],
    'Harcamalar!A1:O1501': [['Tarih', 'Kart / hesap', 'Tutar (kart para birimi)', 'Kategori', 'Durum'],
      [day, '삼성카드', 12000, 'Market', 'Onaylandı'],
      [day, 'Samsung Kart', 9000, 'Market', 'Onay bekliyor']],
  } });
  const [samsung, missing] = await api.kartDonemleri();
  assert.equal((samsung.acik || samsung.donem).tutar, 12000);
  assert.equal(missing.kesin, null);
  assert.equal(missing.donem, undefined);
  assert.equal(missing.sorun, 'Hesap kesim günü eksik.');
});

function setup({ sheets = {}, silentToken = '', denied = false, trips = [], simulatedSheets = false, financeWriteFailures = 0, TestDate = Date, status = {}, documentHooks = {}, timer = () => {} } = {}) {
  const headings = ['Tarih', 'Açıklama / işyeri', 'Kategori', 'Tutar (kart para birimi)', 'Para birimi', 'Durum'];
  const expenses = [headings,
    [45658, 'Deneme kaydı', 'Yeme içme', 500, 'KRW', 'Onaylandı'],
    [45658, 'Deneme kaydı', 'Yeme içme', 500, 'KRW', 'Onaylandı'],
    [45658, 'Aktarma', 'Para transferi', 200, 'KRW', 'Onaylandı'],
    [45658, 'Onaysız örnek', 'Yeme içme', 42, 'KRW', 'Onay bekliyor'],
    [45659, 'İkinci kayıt', 'Giyim', 900, 'TRY'],
  ];
  const requests = [], reads = [], sheetRequests = [], login = { interactive: 0, silent: 0 }, location = { hash: '' };
  const renders = [];
  const window = {
    TAMGA: {}, crypto: { randomUUID }, navigator: { onLine: true },
    Android: {
      getTrips: () => JSON.stringify(trips),
      getTripStatus: () => JSON.stringify(status),
      requestToken: () => { login.interactive++; window.bjkOnToken('fixture'); },
      requestTokenSilently: id => { login.silent++; window.bjkOnSilentToken(id, silentToken); },
    },
    bjkNavigate(route) { location.hash = `#${route}`; },
    bjkRender() { renders.push(location.hash); },
  };
  const document = { addEventListener() {}, ...documentHooks };
  runInNewContext(source, { window, document, location, navigator: window.navigator, URL, URLSearchParams, Blob, Date: TestDate, setTimeout: timer, clearTimeout() {}, fetch: async (url, options) => {
    const path = new URL(url);
    if (path.pathname.endsWith('/values:batchUpdate')) {
      const body = JSON.parse(options.body);
      if (financeWriteFailures > 0 && body.data.some(({ range }) => range.startsWith("'Harcamalar'!"))) {
        financeWriteFailures--;
        return { ok: false, status: 500, json: async () => ({ error: { message: 'Geçici hata' } }) };
      }
      requests.push(body);
      for (const { range, values } of body.data) {
        const [, sheet, column, row] = /^'([^']+)'!([A-Z])(\d+)$/.exec(range);
        const key = Object.keys(sheets).find(key => key.startsWith(sheet + '!') || key.startsWith("'" + sheet + "'!"));
        const value = values[0][0];
        const date = simulatedSheets && column === 'A' && /^(\d{2})\.(\d{2})\.(\d{4})$/.exec(value);
        (sheets[key][Number(row) - 1] ||= [])[column.charCodeAt(0) - 65] = date ? sheetDay(+date[3], +date[2], +date[1]) : value;
      }
      return { ok: true, json: async () => ({}) };
    }
    if (path.pathname.includes('/upload/')) {
      requests.push(options);
      return { ok: true, json: async () => ({ id: 'fixture' }) };
    }
    const ranges = path.searchParams.getAll('ranges');
    if (!ranges.length) return { ok: true, json: async () => ({ TR: [], KR: [] }) };
    sheetRequests.push({ method: options.method || 'GET', authorization: options.headers.Authorization, ranges });
    reads.push(...ranges);
    if (denied) return { ok: false, status: 403, json: async () => ({}) };
    // İP-2b (T10): GARAJ okumaları sınırsız aralığa geçti; Sheets'te aynı sayfanın aynı satırlarını verdiği için eski fikstür anahtarına bağlanır.
    const esdeger = { 'Yakıt!A1:AZ': 'Yakıt!A1:M2001', 'Harcamalar!A1:AZ': 'Harcamalar!A1:O1501' };
    const valueRanges = ranges.map(range => ({ values: sheets[range] ?? sheets[esdeger[range]] ?? (range.startsWith('Harcamalar!') ? expenses : []) }));
    return { ok: true, json: async () => ({ valueRanges }) };
  } });
  return { window, api: window.BJKP, login, reads, sheetRequests, requests, location, renders, tripStatusChanged: window.bjkTripStatusChanged };
}

const sheetDay = (year, month, day) => (Date.UTC(year, month - 1, day) - Date.UTC(1899, 11, 30)) / 864e5;
class FuelTestDate extends Date {
  constructor(...args) { super(...(args.length ? args : [2026, 11, 16, 9])); }
}
const fuelHeaders = ['Tarih', 'Litre', 'Tutar (₩)', 'Ekstre tutarı (₩)', 'Diplomatik indirim (₩)', 'Kart', 'Kaynak', 'İstasyon', 'Tam depo'];
const expenseHeaders = ['Tarih', 'Açıklama / işyeri', 'Kategori', 'Kart / hesap', 'Tutar (kart para birimi)', 'Para birimi', 'Kaynak', 'Not', 'Durum'];

test('GARAJ shows calendar month and year fuel totals with saved card amounts and excludes future purchases', async () => {
  const { api } = setup({ TestDate: FuelTestDate, sheets: {
    'Yakıt!A1:M2001': [fuelHeaders,
      [sheetDay(2025, 12, 30), 99, 90000, 30000, 60000],
      [sheetDay(2026, 11, 30), 15.5, 30000, '', 7000],
      [sheetDay(2026, 12, 16), 30.5, 100000, 60000, 1],
      [sheetDay(2026, 12, 17), 99, 90000, 30000, 60000]],
  } });
  for (const page of ['guncel', 'giderler']) {
    const summary = (await api.arac(page)).match(/<section aria-labelledby="garaj-yakit">[\s\S]*?<\/section>/)[0];
    assert.match(summary, /Aralık 2026[\s\S]*30,5 L[\s\S]*Pompa <strong>100\.000 ₩[\s\S]*İndirimli ödeme <strong>60\.000 ₩[\s\S]*Diplomatik indirim <strong>40\.000 ₩/);
    assert.match(summary, /2026 toplamı[\s\S]*46,0 L[\s\S]*Pompa <strong>130\.000 ₩[\s\S]*İndirimli ödeme <strong>83\.000 ₩[\s\S]*Diplomatik indirim <strong>47\.000 ₩/);
  }
});

test('BÖRÜ applies the configured discount to Shinhan and retries an interrupted finance write without double counting', async () => {
  const sheets = {
    'Araç!A1:C40': [['Alan', 'Değer'], ['Diplomatik indirim (%)', '25,0']],
    'Yakıt!A1:M2001': [fuelHeaders],
    'Harcamalar!A1:O1501': [expenseHeaders],
    'Kartlar!A1:Z40': [['Kart / hesap', 'Tür', 'Durum', 'Para birimi', 'Hesap kesim günü', 'Son ödeme günü'],
      ['신한카드', 'Kredi kartı', 'Aktif', 'KRW', 1, 15]],
  };
  const { api } = setup({ sheets, simulatedSheets: true, financeWriteFailures: 1, TestDate: FuelTestDate });
  const fuel = { date: '2026-12-16', amount: 100000, litre: 35, station: 'Örnek istasyon' };
  await assert.rejects(api.boruYakit(fuel), /Geçici hata/);
  assert.equal(sheets['Yakıt!A1:M2001'].length, 2);
  assert.equal(sheets['Harcamalar!A1:O1501'].length, 1);
  assert.equal(await api.boruYakit(fuel), true);
  assert.equal(await api.boruYakit(fuel), false);
  assert.equal(sheets['Yakıt!A1:M2001'].length, 2);
  assert.deepEqual(sheets['Yakıt!A1:M2001'][1].slice(1, 7), [35, 100000, 75000, 25000, '신한카드', 'BÖRÜ']);
  const movement = sheets['Harcamalar!A1:O1501'][1];
  assert.equal(sheets['Harcamalar!A1:O1501'].length, 2);
  assert.deepEqual(movement.slice(2, 6), ['Yakıt', '신한카드', 75000, 'KRW']);
  assert.equal(api.kartAnahtar('Shinhan Kartı'), api.kartAnahtar('신한카드'));
  const [shinhan] = await api.kartDonemleri();
  assert.equal(shinhan.donem.tutar, 75000);
  assert.equal(shinhan.kesin, null);
});

test('Bakım ve sigorta uses the trip odometer, policy end date and the existing insurance schedule', async () => {
  const { window, api } = setup({ TestDate: FuelTestDate, trips: [{ start: +new Date(2026, 11, 16, 10), km: 345 }],
    sheets: { 'Araç!A1:C40': [['Alan', 'Değer'], ['Başlangıç kilometresi', 14000], ['Kilometre kayıt zamanı', '16.12.2026 08:00']] } });
  window.window = window;
  window.Intl = Intl;
  window.Date = FuelTestDate;
  window.location = { hash: '#arac/bakim' };
  const records = [
    { scope: 'arac/bakim', id: 'insurance', values: { title: 'Araç poliçesi', kind: 'Sigorta', due: '2027-01-10' } },
    { scope: 'arac/bakim', id: 'maintenance', values: { title: 'Servis', kind: 'Bakım', due: '2026-12-17' } },
    { scope: 'finans/duzenli-liste', values: { items: [
      { id: 'arac-sigorta', ad: 'Araç sigortası', tur: 'sigorta', gun: 15, taksit: { baslangic: '2026-12', bitis: '2027-03' } },
      { id: 'ev-sigorta', ad: 'Ev sigortası', tur: 'sigorta', gun: 16, taksit: { bitis: '2027-11' } },
    ] } },
  ];
  let unlocked = true;
  window.TAMGA.seyirDates = { format: value => value };
  window.TAMGA.localArchive = { unlocked: () => unlocked, list: async () => records };
  for (const file of ['duzenli-liste.js', 'alt-basliklar.js', 'tamga-icerik.js']) {
    runInNewContext(await readFile(new URL('../docs/' + file, import.meta.url), 'utf8'), window);
  }
  const html = await window.TAMGA.content.render('arac', 'bakim');
  assert.match(html, /15\.000 km bakımı<\/span><b>655 km kaldı/);
  assert.match(html, /Sigorta bitişi<\/span><b>25 gün kaldı/);
  assert.match(html, /3 taksit kaldı/);
  assert.doesNotMatch(html, /Ev sigortası/);
  assert.match(html, /Drive bakım kayıtları/);
  assert.match(html, /Bakım veya sigorta kaydı/);
  unlocked = false;
  const locked = await api.garajBakim();
  assert.match(locked, /655 km kaldı/);
  assert.match(locked, /Ödeme planını görmek için arşivi aç/);
  assert.doesNotMatch(locked, /3 taksit kaldı/);
});

test('GARAJ updates live GPS fuel, then uses the saved rate for the completed drive', async () => {
  const status = { recording: true, km: 12.5, fuelL100: 8 };
  const trips = [];
  const metrics = { '[data-trip-litres]': {}, '[data-trip-km]': {} };
  const panel = { dataset: {}, isConnected: true, querySelector: key => metrics[key] };
  const timers = [];
  const { api, location } = setup({ TestDate: FuelTestDate, status, trips,
    timer: callback => timers.push(callback),
    documentHooks: { getElementById: () => null, querySelector: () => panel },
    sheets: { 'Araç!A1:C40': [['Alan', 'Değer'], ['Ortalama tüketim (son yakıttan beri)', '10,0']] },
  });
  location.hash = '#arac/surusler';
  let html = await api.arac('surusler');
  assert.match(html, /Devam eden sürüş[\s\S]*data-trip-litres>1,00 L/);
  assert.match(html, /data-trip-km>12,5 km/);
  status.km = 15;
  for (const callback of timers.splice(0)) callback();
  assert.equal(metrics['[data-trip-litres]'].textContent, '1,20 L');
  assert.equal(metrics['[data-trip-km]'].textContent, '15,0 km');
  trips.push({ start: +new Date(2026, 11, 16, 8), end: +new Date(2026, 11, 16, 9), km: 15, fuelL100: 8, min: 60, avgKmh: 15, maxKmh: 40 });
  status.recording = false;
  html = await api.arac('surusler');
  assert.match(html, /Son tamamlanan sürüş[\s\S]*data-trip-litres>1,20 L[\s\S]*Toplam tahmini yakıt/);
  assert.doesNotMatch(html, /Devam eden sürüş/);
  const car = await api.widgetArac();
  assert.equal(car.surusL100, 10);
});

test('GARAJ keeps distance visible while consumption is unknown', async () => {
  const { api } = setup({ status: { recording: true, km: 2.5 } });
  const html = await api.arac('surusler');
  assert.match(html, /data-trip-litres>Ortalama tüketim gerekli/);
  assert.match(html, /data-trip-km>2,5 km/);
});

test('GARAJ refreshes the odometer after Android saves the completed drive', async () => {
  const trips = [{ start: +new Date(2026, 11, 15), km: 85 }];
  const garage = setup({ trips, sheets: {
    'Araç!A1:C40': [['Alan', 'Değer'], ['Başlangıç kilometresi', 1000], ['Kilometre kayıt zamanı', '16.12.2026 09:00']],
  } });
  garage.location.hash = '#arac/guncel';
  assert.match(await garage.api.arac('guncel'), /class="c3stat"><b>1\.000 km/);
  trips.push({ start: +new Date(2026, 11, 16, 10), km: 12.4 });
  garage.tripStatusChanged();
  assert.deepEqual(garage.renders, ['#arac/guncel']);
  assert.match(await garage.api.arac('guncel'), /class="c3stat"><b>1\.012 km/);
  assert.match(await garage.api.arac('guncel'), /1 sürüş \(12,4 km\)/);
  assert.equal(garage.reads.filter(range => range === 'Araç!A1:C40').length, 1);
});

test('keeps the GARAJ photo chooser mounted on Android resume and available without Sheets', async () => {
  const garage = setup({ denied: true });
  garage.location.hash = '#arac/gecmis';
  garage.tripStatusChanged();
  assert.equal(garage.renders.length, 0);
  const html = await garage.api.arac('gecmis');
  assert.match(html, /accept="\.tamgagaraj,\.json,application\/octet-stream,application\/json"/);
  garage.location.hash = '#arac/surusler';
  garage.tripStatusChanged();
  assert.deepEqual(garage.renders, ['#arac/surusler']);
});

test('OTAĞ reads current receipt and movement approvals silently on a fresh session', async () => {
  const range = "'Onay kuyruğu'!A1:S500";
  const sheets = { [range]: [
    ['ID', 'Durum', 'Tür', 'Açıklama'],
    ['f1', 'Onay bekliyor', 'Harcama', 'Örnek fiş'],
    ['h1', ' ONAY BEKLiYOR ', 'Transfer', 'Örnek hareket'],
    ['h2', 'Onaylandı', 'Gelen para', 'Örnek hareket'],
    ['', 'Onay bekliyor', '', ''],
  ] };
  const active = setup({ sheets, silentToken: 'authorized' });
  const summaries = await Promise.all([active.api.otagOzet(), active.api.otagOzet()]);
  const summary = summaries[0];
  assert.deepEqual(summaries.map(item => item.pending), [2, 2]);
  assert.doesNotMatch(JSON.stringify(summary), /Örnek (fiş|hareket)/);
  const calRanges = ['Randevular!A1:O400', 'Yerler!A1:C200', 'Listeler!A1:C30'];
  assert.deepEqual(active.reads, [range, ...calRanges]);
  assert.deepEqual(active.login, { interactive: 0, silent: 1 });
  assert.deepEqual(active.sheetRequests.map(request => request.ranges), [[range], calRanges]);
  assert.equal((await active.api.otagOzet()).pending, 2);
  assert.deepEqual(active.reads, [range, ...calRanges]);
  const disconnected = setup();
  const unavailable = await disconnected.api.otagOzet();
  assert.equal(unavailable.pending, null);
  assert.equal(unavailable.approvalUnavailable, false);
  assert.equal(unavailable.approvalAwaitingSignIn, true);
  assert.deepEqual(disconnected.login, { interactive: 0, silent: 1 });
  assert.deepEqual(disconnected.reads, []);
  const denied = setup({ silentToken: 'expired', denied: true });
  const failed = await denied.api.otagOzet();
  assert.equal(failed.pending, null);
  assert.equal(failed.approvalUnavailable, true);
  assert.deepEqual(denied.login, { interactive: 0, silent: 1 });
});

test('DEFTERDAR and OTAĞ reuse the same pending count and manual refresh picks up changes', async () => {
  const range = "'Onay kuyruğu'!A1:S500";
  const sheets = { [range]: [
    ['ID', 'Durum', 'Tür', 'Açıklama'],
    ['f1', 'Onay bekliyor', 'Harcama', 'Örnek fiş'],
    ['h1', 'Onay bekliyor', 'Transfer', 'Örnek hareket'],
  ] };
  const tabs = setup({ sheets });
  const before = await tabs.api.otagOzet();
  assert.equal(before.pending, null);
  const finance = await tabs.api.finans('onay');
  assert.match(finance, /Onay bekleyenler <span class="sayi">2<\/span>/);
  assert.deepEqual(tabs.login, { interactive: 1, silent: 1 });
  const reads = [...tabs.reads];
  const home = await tabs.api.otagOzet();
  assert.equal(home.pending, 2);
  assert.deepEqual(tabs.reads, [...reads, 'Randevular!A1:O400', 'Yerler!A1:C200', 'Listeler!A1:C30']);

  sheets[range][2][1] = 'Onaylandı';
  const refreshed = await tabs.api.otagOzet(true);
  assert.equal(refreshed.pending, 1);
  assert.notEqual(refreshed.updated, undefined);
  assert.match(await tabs.api.finans('onay'), /Onay bekleyenler <span class="sayi">1<\/span>/);
  assert.ok(tabs.sheetRequests.every(request => request.method === 'GET'));
});

test('BÖRÜ sends a receipt only to the approval queue and retries without a duplicate', async () => {
  const range = "'Onay kuyruğu'!A1:S500";
  const sheets = { [range]: [['ID', 'Tarih', 'Tür', 'Açıklama', 'Tutar', 'Para birimi', 'Durum', 'Kaynak']] };
  const { api, requests } = setup({ sheets });
  const receipt = { date: '2026-12-10', title: 'Örnek market', amount: 24800, currency: 'KRW' };
  assert.equal(await api.queueBoruReceipt('boru-fixture', receipt), true);
  assert.equal(await api.queueBoruReceipt('boru-fixture', receipt), true);
  assert.equal(requests.length, 1);
  assert.equal(requests[0].valueInputOption, 'RAW');
  assert.deepEqual(sheets[range][1].slice(2), ['Harcama', receipt.title, 24800, 'KRW', 'Onay bekliyor', 'BÖRÜ · Fiş']);
  const summary = await api.otagOzet(false, true);
  assert.equal(summary.pending, 1);
  assert.equal(summary.review[0].route, 'finans/onay?fis=boru-fixture');
});

test('OTAĞ sees a BÖRÜ appointment only after confirmation and the retry is idempotent', async () => {
  const range = 'Randevular!A1:O400';
  const sheets = { [range]: [['Tarih', 'Başlangıç', 'Bitiş', 'Başlık', 'Yer', 'Kaynak', 'Durum', 'Hatırlatma (dk önce)']] };
  const { api, requests, location } = setup({ sheets, silentToken: 'fixture' });
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  const date = [tomorrow.getFullYear(), String(tomorrow.getMonth() + 1).padStart(2, '0'), String(tomorrow.getDate()).padStart(2, '0')].join('-');
  const event = { date, start: '14:30', end: '15:00', title: 'Örnek randevu', place: 'Örnek yer' };
  assert.ok(!(await api.otagOzet()).items.some(item => item.title === event.title));
  await api.approveBoruAppointment('event-fixture', event);
  await api.approveBoruAppointment('event-fixture', event);
  assert.equal(requests.length, 1);
  const found = (await api.otagOzet()).items.filter(item => item.title === event.title);
  assert.equal(found.length, 1);
  assert.equal(found[0].due, date);
  assert.equal(found[0].time, '14:30');
  const summary = await api.otagOzet(false, true);
  assert.equal(summary.appointments[0].route, 'ajanda/takvim?gun=' + date + '&randevu=2');
  location.hash = '#ajanda/takvim?gun=' + date;
  assert.match(await api.ajanda(), /programı[\s\S]*Örnek randevu/);
  location.hash = '#ajanda/takvim?gun=2000-01-01';
  assert.doesNotMatch(await api.ajanda(), /Örnek randevu/);
});

test('Düzenli ödemeler keeps the same local records available without a Sheets login', async () => {
  const { api, login, reads } = setup({ denied: true });
  const html = await api.finans('duzenli');
  assert.match(html, /Düzenli ödemeler[\s\S]*Elle kaydedilen otomatik ödemeler/);
  assert.match(html, /data-form="auto-payment"/);
  assert.equal(login.interactive, 0);
  assert.deepEqual(reads, []);
});

test('AHVAL keeps source exchange rates and directional close changes without rendering the market bulletin', async () => {
  const { api } = setup({ sheets: {
    "'Gündem arşivi'!A1:G400": [['Tarih', 'Sayı', 'Manşet', 'Piyasa özeti', 'Başlıklar'], ['07.12.2026', 12, 'Deneme sayısı', 'Örnek piyasa içeriği', 'Örnek başlık']],
    'Piyasa!A1:E12': [['Kur', 'Güncel', 'Önceki kapanış', 'Değişim', 'Not'], ['USD/KRW', 1400, 1390, .012, ''], ['USD/TRY', 43, 44, -.011, '']],
  } });
  const bulletin = await api.gundem('bulten');
  assert.match(bulletin, /USD\/KRW[\s\S]*1\.400 <em>₩<\/em>[\s\S]*para-ch pos[\s\S]*%1,20/);
  assert.match(bulletin, /para-ch neg[\s\S]*%1,10/);
  assert.match(bulletin, /Önceki kapanışa göre/);
  assert.match(bulletin, /Örnek başlık/);
  assert.doesNotMatch(bulletin, /<h2>Piyasa<\/h2>|Örnek piyasa içeriği/);
  assert.match(await api.piyasa(), /Kur çevirici/);
});

test('the visit linking picker exposes approved expenses without payout or transfer rows', async () => {
  const { api, location } = setup();
  const items = await api.approvedExpenses({ start: '2025', end: '2025-01' });
  assert.equal(items.length, 3);
  assert.equal(new Set(items.map(x => x.id)).size, 3);
  assert.doesNotMatch(JSON.stringify(items), /Onaysız örnek|Aktarma|Kart \/ hesap/);
  const item = items.find(x => x.title === 'İkinci kayıt');
  assert.equal(api.openExpense(item.id), true);
  assert.match(location.hash, /^#finans\/harcamalar\?harcama=h-/);
  assert.match(await api.finans('harcamalar'), /Seçilen harcama[\s\S]*İkinci kayıt/);
});

test('sending a confirmed receipt creates a metadata-and-file multipart Drive request', async () => {
  const { api, requests } = setup();
  assert.throws(() => api.uploadReceiptFile(new Blob(['sample'], { type: 'text/html' })), /fotoğraf ya da PDF/);
  const fixture = Object.assign(new Blob(['fixture PDF'], { type: 'application/pdf' }), { name: 'ornek.pdf' });
  assert.equal(await api.uploadReceiptFile(fixture), 1);
  const request = requests[0];
  assert.match(request.headers['Content-Type'], /^multipart\/related; boundary=tamga_/);
  const body = await request.body.text();
  assert.match(body, /Content-Type: application\/json; charset=UTF-8[\s\S]*ornek.pdf[\s\S]*"parents"[\s\S]*Content-Type: application\/pdf[\s\S]*fixture PDF/);
});

test('DEFTERDAR uses Turkish month names in the selector and offered month chips', async () => {
  const { api } = setup();
  const date = new Date();
  const month = date.toLocaleString('tr-TR', { month: 'long' });
  const selected = `${month} ${date.getFullYear()}`;
  for (const section of ['harcamalar', 'odemeler']) {
    const html = await api.finans(section);
    assert.ok(html.includes(`aria-pressed="true">${selected}</button>`));
    assert.ok(html.includes(`<summary><span>Başka ay</span><strong>${selected}</strong></summary>`));
    assert.ok(html.includes(`<option value="${date.getMonth()}" selected>${month}</option>`));
    assert.ok(html.includes('<option value="1900">1900</option>'));
    if (date.getMonth() < 11) assert.ok(html.includes('<option value="11" disabled>Aralık</option>'));
  }
});

test('old car photos resolve from the bundled studio gallery without imports', async () => {
  const { api } = setup({ sheets: {
    "'Eski araçlar'!A1:L40": [['Marka', 'Model'], ['Škoda', 'Kamiq'], ['Peugeot', '208'], ['SEAT', 'León'], ['SsangYong', 'Tivoli'], ['Ford', 'Fiesta'], ['Diğer', 'Deneme']],
    'Araç!A1:C40': [['Alan', 'Değer'], ['Marka / model', 'KGM Torres']],
  } });
  const html = await api.arac('gecmis');
  for (const path of ['kamiq', 'peugeot-208', 'seat-leon', 'tivoli', 'fiesta']) {
    assert.ok(html.includes('src="img/garaj/' + path + '.jpg"'));
    const jpeg = await readFile(new URL('../docs/img/garaj/' + path + '.jpg', import.meta.url));
    assert.deepEqual([...jpeg.slice(0, 2)], [255, 216]);
  }
  assert.match(html, /src="img\/otag\/garaj-arac.webp"/);
  assert.match(html, /Fotoğraf yok/);
});
test('GARAJ shows ownership duration and three scenarios (vehicle, dollar, gold)', async () => {
  const { api } = setup({ sheets: {
    'Piyasa!A1:E12': [['Parite', 'Güncel'], ['USD/TRY', 43], ['USD/KRW', 1400], ['Gram altın (TRY, yaklaşık)', 6000]],
    "'Eski araçlar'!A1:L40": [
      ['Marka', 'Model', 'Dönem', 'Model yılı'],
      ['Örnek', 'Kent', '2011–2013', 2010],
      ['Örnek', 'Yıldız', '2021–2024', 2020],
    ],
    "'Alım-satım'!A1:AA30": [
      ['Araç', 'Alış (ay/yıl)', 'Satış (ay/yıl)', 'Alış ₺', 'Satış ₺', 'Alış ₩', 'Satış ₩', 'Alış $', 'Satış $'],
      ['Örnek Kent', '02/2011', '10/2013', 100000, 120000, 18000000, 14000000, 12000, 10000],
      ['Örnek Yıldız', '2021-01', '2024-01', 213000, '', '', 34900000],
    ],
  } });
  const [first, second] = [...(await api.arac('gecmis')).matchAll(/<article class="gcar"[^>]*>([\s\S]*?)<\/article>/g)].map(match => match[1]);
  assert.match(first, /<dt>Sahiplik süresi<\/dt><dd>2 yıl 8 ay<\/dd>/);
  assert.match(first, /<strong>Alış<\/strong><small>Şubat 2011<\/small>[\s\S]*?₺\s?100\.000/);
  assert.match(first, /<strong>Satış<\/strong><small>Ekim 2013<\/small>[\s\S]*?₺\s?120\.000/);
  assert.match(first, /1 · Araç[\s\S]*?\+₺\s?20\.000/);
  assert.match(first, /2 · Dolar \(satıp dolar tutsaydım\)[\s\S]*?₺\s?430\.000[\s\S]*?\+₺\s?310\.000/);
  assert.match(first, /3 · Altın[\s\S]*?tarihsel gram fiyatı kayıtlı değil/);
  assert.match(second, /<dt>Sahiplik süresi<\/dt><dd>3 yıl<\/dd>[\s\S]*₺\s?213\.000/);
  assert.doesNotMatch(second, /gtrade-diff/);
});

test('calendar edit writes only the changed cells as serial date and time', () => {
  const { api } = setup();
  const event = { d: new Date(2026, 11, 18), start: '14:00', end: '15:00', title: 'Toplantı', place: 'BE', cat: 'Şahsi plan', status: 'Planlandı', note: '' };
  const ayni = { date: '2026-12-18', start: '14:00', end: '15:00', title: 'Toplantı', place: 'BE', cat: 'Şahsi plan', status: 'Planlandı', note: '' };
  assert.deepEqual({ ...api.calDegisiklik(event, ayni) }, {});
  const d = api.calDegisiklik(event, { ...ayni, date: '2026-12-19', start: '14:30', end: '', cat: 'Doktor randevusu' });
  assert.deepEqual(Object.keys(d).sort(), ['Bitiş', 'Başlangıç', 'Kategori', 'Tarih'].sort());
  assert.equal(d['Tarih'], 46375);          // 19.12.2026 seri tarihi (E-Tablolar)
  assert.equal(d['Başlangıç'], (14 * 60 + 30) / 1440);
  assert.equal(d['Bitiş'], '');             // bitiş silindi
  assert.equal(d['Kategori'], 'Doktor randevusu');
});
