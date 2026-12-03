import assert from 'node:assert/strict';
import test from 'node:test';
import '../docs/seyir-dates.js';
import '../docs/seyir-archive.js';

const { pack, unpack, photoType, MAX_PHOTO } = globalThis.TAMGA.seyirArchive;
const trip = {
  id: 'trip-old', city: 'Seul 🎞', country: 'Güney Kore', scope: 'yurtdisi',
  start: '2020-05-01', end: '2020-05-05', purposes: ['festival', 'gorev'],
  event: 'Gösteri', notes: 'Anılar, satır 1\nSatır 2'
};
const photo = {
  id: 'photo-old', tripId: trip.id, name: 'Galeri.png', added: 123,
  blob: new Blob([Uint8Array.of(137, 80, 78, 71)])
};

test('preserves original photo bytes and Turkish trip data', async () => {
  const restored = await unpack(pack({ trips: [trip], photos: [photo] }));
  assert.deepEqual(restored.trips, [trip]);
  const [copy] = restored.photos;
  assert.equal(copy.blob.type, 'image/png');
  assert.equal(copy.tripId, trip.id);
  assert.equal(copy.added, 123);
  assert.deepEqual(new Uint8Array(await copy.blob.arrayBuffer()), Uint8Array.of(137, 80, 78, 71));
});

test('restores the original single-trip Android JSON backup', async () => {
  const file = new Blob([JSON.stringify({
    format: 'tamga-seyir-backup-v1', trip,
    photos: [{ id: photo.id, name: photo.name, type: '', data: 'data:application/octet-stream;base64,iVBORw==' }]
  })]);
  const result = await unpack(file);
  assert.deepEqual(result.trips, [trip]);
  assert.equal(result.photos[0].blob.size, 4);
  assert.equal(result.photos[0].blob.type, 'image/png');
});

test('rejects truncated, appended, malformed and unrelated backups', async () => {
  const file = pack({ trips: [trip], photos: [photo] });
  for (const bad of [file.slice(0, 9), file.slice(0, file.size - 1), new Blob([file, 'extra']), new Blob(['{']), new Blob(['{}'])]) {
    await assert.rejects(unpack(bad), /SEYİR yedeği geçersiz/);
  }
});

test('rejects duplicate ids, orphaned photos and oversized photos', () => {
  assert.throws(() => pack({ trips: [trip, trip], photos: [] }), /geçersiz/);
  assert.throws(() => pack({ trips: [trip], photos: [photo, photo] }), /geçersiz/);
  assert.throws(() => pack({ trips: [], photos: [photo] }), /geçersiz/);
  assert.throws(() => pack({ trips: [trip], photos: [{ ...photo, blob: new Blob([new Uint8Array(MAX_PHOTO + 1)]) }] }), /geçersiz/);
  assert.equal(photoType('', 'Samsung Galeri.HEIC'), 'image/heic');
  assert.equal(photoType('text/html', 'example.html'), '');
});
