import assert from 'node:assert/strict';
import test from 'node:test';
import '../docs/seyir-city-media.js';
import '../docs/seyir-city-covers.js';

const { find, blob } = globalThis.TAMGA.seyirCityCovers;

test('matches city aliases without assigning a cover to a different country', () => {
  assert.equal(find({ city: ' Ljublijana ', country: 'Slovenya' }), 'ljubljana');
  assert.equal(find({ city: 'Ljubljana', country: 'Slovenya', scope: 'yurtdisi', mapRegion: 'SVN' }), 'ljubljana');
  assert.equal(find({ city: 'Buxoro', country: 'Özbekistan' }), 'buhara');
  assert.equal(find({ city: 'Seoul', country: 'Güney Kore' }), 'seul');
  assert.equal(find({ city: 'Rotterdam', country: 'Amerika Birleşik Devletleri', scope: 'yurtdisi', mapRegion: 'USA' }), '');
  assert.equal(find({ city: 'Prag', country: 'Çekya' }), '');
  assert.equal(find({ city: 'Edirne', country: 'Türkiye' }), '');
});

test('the 13 selected city covers decode from bundled WebP data', async () => {
  const ids = Object.keys(globalThis.TAMGA.seyirCityMedia);
  assert.deepEqual(ids, ['atina', 'budapeste', 'ljubljana', 'viyana', 'seul', 'graz', 'almaty', 'tunis',
    'buhara', 'zagreb', 'madrid', 'bruksel', 'rotterdam']);
  for (const id of ids) {
    const image = blob(id);
    const bytes = Buffer.from(await image.arrayBuffer());
    assert.equal(image.type, 'image/webp');
    assert.equal(bytes.toString('ascii', 0, 4), 'RIFF');
    assert.equal(bytes.toString('ascii', 8, 12), 'WEBP');
  }
  assert.equal(blob('unlisted'), null);
});
