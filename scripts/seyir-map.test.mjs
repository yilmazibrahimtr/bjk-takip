import assert from 'node:assert/strict';
import test from 'node:test';
import '../docs/seyir-map-tr.js';
import '../docs/seyir-map-world.js';
import '../docs/seyir-dates.js';
import '../docs/seyir-map.js';
import '../docs/seyir-archive.js';

const { layer, find, tripRegions } = globalThis.TAMGA.seyirMap;
const archive = globalThis.TAMGA.seyirArchive;

test('Türkiye has exactly one selectable shape for each of its 81 provinces', () => {
  const { regions } = layer('yurtici');
  assert.equal(regions.length, 81);
  assert.deepEqual(regions.map(([id]) => id).sort(),
    Array.from({ length: 81 }, (_, index) => String(index + 1).padStart(2, '0')));
  assert.equal(regions.find(([id]) => id === '34')[1], 'İstanbul');
  assert.equal(regions.find(([id]) => id === '06')[1], 'Ankara');
  assert.equal(regions.find(([id]) => id === '81')[1], 'Düzce');
  assert.ok(regions.every(([, , path]) => /^M[\d.M Z-]+Z$/.test(path)));
});

test('world map has unique selectable regions and markers for small countries', () => {
  const { width, height, regions } = layer('yurtdisi');
  assert.ok(regions.length >= 240);
  assert.equal(new Set(regions.map(([id]) => id)).size, regions.length);
  for (const [id, name, path, point] of regions) {
    assert.ok(id && name);
    assert.ok(path || point);
    if (path) assert.match(path, /^M[\d.M Z-]+Z$/);
    if (point) assert.ok(point[0] >= 0 && point[0] <= width && point[1] >= 0 && point[1] <= height);
  }
  assert.equal(regions.find(([id]) => id === 'KOR')[1], 'Güney Kore');
  assert.ok(regions.find(([id]) => id === 'VAT')[3]);
  assert.ok(regions.find(([id]) => id === 'SGP')[3]);
});

test('map-derived places round-trip through the existing SEYİR archive format', async () => {
  const trip = { id: 'trip-ankara', country: 'Türkiye', city: 'Ankara', scope: 'yurtici',
    start: '2025', end: '2026-01', purposes: [], event: '', notes: '', mapRegion: '06' };
  const abroad = { ...trip, id: 'trip-seul', country: 'Güney Kore', city: 'Seul', scope: 'yurtdisi', mapRegion: 'KOR' };
  const trips = [trip, abroad];
  assert.deepEqual(await archive.unpack(archive.pack({ trips, photos: [] })), { trips, photos: [] });
});

test('older trip names and saved map selections group under the same province', () => {
  const trip = { id: 'old', scope: 'yurtici', city: 'İstanbul / Kadıköy', purposes: ['festival'] };
  const newer = { ...trip, id: 'new', city: 'Beşiktaş', mapRegion: '34', purposes: ['gorev'] };
  const abroad = { ...trip, id: 'outside', scope: 'yurtdisi', country: 'Güney Kore' };
  const regions = new Map(layer('yurtici').regions.map(row => [row[0], row]));
  assert.deepEqual([...tripRegions('yurtici', [trip, newer, abroad], regions)], [['34', [trip, newer]]]);
  assert.equal(find('yurtdisi', 'ABD'), 'USA');
  assert.equal(find('yurtici', '  istanbul '), '34');
});

test('partial dates keep their precision and chronological validation uses possible days', () => {
  const { fromFields, format, isBefore } = globalThis.TAMGA.seyirDates;
  assert.equal(fromFields('2024', '', ''), '2024');
  assert.equal(fromFields('2024', '02', ''), '2024-02');
  assert.equal(fromFields('2024', '02', '29'), '2024-02-29');
  assert.equal(fromFields('', '', ''), '');
  assert.throws(() => fromFields('2023', '02', '29'), /Geçerli bir tarih/);
  assert.throws(() => fromFields('', '02', ''), /Yılı/);
  assert.equal(format('2024-02'), 'Şubat 2024');
  assert.equal(isBefore('2024-02', '2024-03-01'), true);
  assert.equal(isBefore('2024', '2024-03-01'), false);
});
