import assert from 'node:assert/strict';
import test from 'node:test';
import '../docs/seyir-city-media.js';
import '../docs/seyir-city-covers.js';

const { find, blob } = globalThis.TAMGA.seyirCityCovers;

test('matches city aliases without assigning a cover to a different country', () => {
  assert.equal(find({ city: ' Praha ', country: 'Çek Cumhuriyeti' }), 'prag');
  assert.equal(find({ city: 'Prag', country: 'Çekya', scope: 'yurtdisi', mapRegion: 'CZE' }), 'prag');
  assert.equal(find({ city: 'ISTANBUL', country: 'Türkiye', scope: 'yurtici', mapRegion: '34' }), 'istanbul');
  assert.equal(find({ city: 'Seoul', country: 'Güney Kore' }), 'seul');
  assert.equal(find({ city: 'Paris', country: 'Amerika Birleşik Devletleri', scope: 'yurtdisi', mapRegion: 'USA' }), '');
  assert.equal(find({ city: 'Edirne', country: 'Türkiye' }), '');
});

test('all nine city covers decode from bundled WebP data', async () => {
  const ids = Object.keys(globalThis.TAMGA.seyirCityMedia);
  assert.equal(ids.length, 9);
  for (const id of ids) {
    const image = blob(id);
    const bytes = Buffer.from(await image.arrayBuffer());
    assert.equal(image.type, 'image/webp');
    assert.equal(bytes.toString('ascii', 0, 4), 'RIFF');
    assert.equal(bytes.toString('ascii', 8, 12), 'WEBP');
  }
  assert.equal(blob('unlisted'), null);
});
