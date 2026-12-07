import assert from 'node:assert/strict';
import test from 'node:test';
import '../docs/seyir-dates.js';
import '../docs/seyir-map-tr.js';
import '../docs/seyir-map-world.js';
import '../docs/seyir-map.js';
import '../docs/seyir-visits.js';
import '../docs/seyir-archive.js';
import '../docs/seyir-dosya.js';

const { groupCountries, byYear } = globalThis.TAMGA.seyirVisits;
const { pack, unpack, mergeDossier } = globalThis.TAMGA.seyirArchive;

const base = { country: 'Güney Kore', city: 'Seul', scope: 'yurtdisi',
  end: '', purposes: ['turistik'], event: '', notes: '' };
const first = { ...base, id: 'visit-a', start: '2021', visitedPeople: ['Deniz'] };
const second = { ...base, id: 'visit-b', start: '2024-06', country: 'South Korea', city: 'Busan' };
const third = { ...base, id: 'visit-c', start: '2024-09-12', mapRegion: 'KOR', notes: 'Festival' };
const endOnly = { ...base, id: 'visit-d', start: '', end: '2023-03' };
const undated = { ...base, id: 'visit-e', start: '' };

test('groups mapped and legacy country names, preserving all visits in descending order', () => {
  const records = [first, second, { ...base, id: 'domestic', country: 'Türkiye', scope: 'yurtici' },
    third, endOnly, undated, { ...base, id: 'visit-f', country: 'Japonya', start: '2022' }];
  const groups = groupCountries(records);
  assert.equal(groups.length, 2);
  assert.deepEqual(groups[0], { key: 'region:KOR', country: 'Güney Kore', region: 'KOR',
    trips: [third, second, endOnly, first, undated] });
  assert.deepEqual(byYear(groups[0].trips), [['2024', [third, second]], ['2023', [endOnly]], ['2021', [first]], ['', [undated]]]);
  assert.equal(groups[1].country, 'Japonya');
  assert.equal(records[0], first);
});

test('groups custom country names that differ only by case or spaces', () => {
  const records = [
    { ...first, country: '  Örnek   Bölge  ' },
    { ...second, country: 'örnek bölge' }
  ];
  const [group, unexpected] = groupCountries(records);
  assert.equal(unexpected, undefined);
  assert.equal(group.key, 'name:örnek bölge');
  assert.deepEqual(group.trips, [records[1], records[0]]);
});

test('a backup preserves dates, names and photos for distinct visits to the same country', async () => {
  const attachment = { id: 'photo-a', tripId: first.id, name: '2021.png', blob: new Blob(['A'], { type: 'image/png' }) };
  const photos = [attachment, { ...attachment, id: 'photo-c', tripId: third.id }];
  const restored = await unpack(pack({ trips: [first, third], photos }));
  assert.deepEqual(restored.trips, [first, third]);
  assert.deepEqual(restored.photos.map(({ id, tripId }) => [id, tripId]), [['photo-a', first.id], ['photo-c', third.id]]);
});

test('a dossier backup preserves date precision, phase, checklist, and references', async () => {
  const dossier = {
    phase: 'plan', tasks: [{ id: 'check-ticket', title: 'Bileti kontrol et', checked: true }],
    documents: ['document-1'], expenses: ['approved-ledger-line'], plan: 'plan-1',
  };
  const row = { ...first, dossier };
  assert.deepEqual(await unpack(pack({ trips: [row, second], photos: [] })), { trips: [row, second], photos: [] });
  assert.deepEqual(mergeDossier(dossier, {
    phase: 'visit', tasks: [{ id: 'check-ticket', title: 'Yeni metin', checked: false }],
    documents: ['document-1', 'document-2'], expenses: [], plan: '',
  }), { ...dossier, documents: ['document-1', 'document-2'] });
  assert.throws(() => pack({ trips: [{ ...row, dossier: { ...dossier, phase: 'unknown' } }], photos: [] }), /geçersiz/);
});

test('search entries link separately to repeated visits and keep the saved date precision', async () => {
  const tamga = globalThis.TAMGA;
  tamga.seyirStore = { listTrips: async () => [first, second, third, endOnly, undated] };
  const rows = await tamga.seyir20.searchEntries();
  assert.equal(rows.length, 5);
  assert.equal(rows[0].date, '2021');
  assert.equal(rows[1].date, '2024-06');
  assert.equal(rows[1].route, 'seyahat/ziyaretler?ziyaret=visit-b');
  assert.equal(rows[2].route, 'seyahat/ziyaretler?ziyaret=visit-c');
  assert.equal(rows[3].date, '2023-03');
  assert.equal(rows[4].date, '');
  assert.equal(tamga.seyir20.recordRoute('distinct?/id'), 'seyahat/ziyaretler?ziyaret=distinct%3F%2Fid');
});
