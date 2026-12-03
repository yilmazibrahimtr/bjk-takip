import assert from 'node:assert/strict';
import test from 'node:test';
import '../docs/seyir-dates.js';
import '../docs/seyir-map-tr.js';
import '../docs/seyir-map-world.js';
import '../docs/seyir-map.js';
import '../docs/seyir-visits.js';
import '../docs/seyir-archive.js';

const { groupCountries, byYear } = globalThis.TAMGA.seyirVisits;
const { pack, unpack } = globalThis.TAMGA.seyirArchive;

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
