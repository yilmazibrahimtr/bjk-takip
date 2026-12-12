import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { runInNewContext } from 'node:vm';

const source = await readFile(new URL('../docs/tamga-ara.js', import.meta.url), 'utf8');
const setup = (options = {}) => {
  const root = { URLSearchParams, location: { hash: '#ekle' }, ...options };
  runInNewContext(source, root);
  return { root, divan: root.TAMGA.divan20 };
};

test('global search combines title and date, preserves exact visit route and excludes external routes', () => {
  const { divan } = setup();
  const rows = [
    { title: 'Ankara', route: 'seyahat/ziyaretler?ziyaret=trip-a', type: 'record', date: '2024' },
    { title: 'Ankara', route: 'seyahat/ziyaretler?ziyaret=trip-b', type: 'record', date: '2019-02' },
    { title: 'Ankara seyahati', route: 'seyahat/planlar', type: 'section', subtitle: '2024' },
    { title: 'Ankara 2024', route: 'https://example.test/', type: 'record' },
  ];
  assert.deepEqual(Array.from(divan.ranked(rows, 'ANKARA 2024', 'record'), item => item.route), [
    'seyahat/ziyaretler?ziyaret=trip-a',
  ]);
  assert.equal(divan.ranked([{ title: 'İstanbul', route: 'seyahat/ziyaretler', type: 'record' }], 'istanbul').length, 1);
});

test('shared text remains in an escaped draft and opens the Ekle route', async () => {
  const visits = [];
  const { divan } = setup({ bjkNavigate: route => visits.push(route) });
  divan.receiveSharedText('  <img src=https://example.test/x>  ');
  assert.deepEqual(visits, ['ekle']);
  assert.match(await divan.intakeView(), /&lt;img src=https:\/\/example\.test\/x&gt;/);
  assert.doesNotMatch(await divan.intakeView(), /<img src=https:/);
});

test('BÖRÜ shows the processing engine, manual entry chips and older intake options', async () => {
  const opened = [];
  const { divan, root } = setup({ Android: { boruPickDocument() {} }, TAMGA: { localArchive: { unlocked: () => true }, boruMotor: { panel: () => '<section data-boru-motor></section>', bos: tur => opened.push(tur), eylem() {} } } });
  const main = await divan.intakeView();
  assert.match(main, /<h1 id="divan20-intake-title">BÖRÜ<\/h1>/);
  assert.match(main, /data-boru-motor/);
  for (const tur of ['fis', 'randevu', 'yakit', 'tahlil', 'gebelik', 'not']) assert.match(main, new RegExp(`data-boru-m-bos="${tur}"`));
  assert.match(main, /data-go="ajanda\/gorevler\?yeni=1"/);
  assert.match(main, /<details><summary>Diğer ekleme seçenekleri/);
  root.location.hash = '#ekle?islem=randevu';
  await divan.intakeView();
  assert.deepEqual(opened, ['randevu']);
});

test('attachment detection checks bytes and excludes HTML and SVG', () => {
  const { divan } = setup();
  assert.equal(divan.mediaType(Uint8Array.of(0xff, 0xd8, 0xff)), 'image/jpeg');
  assert.equal(divan.mediaType(Buffer.from('RIFF0000WEBP')), 'image/webp');
  assert.equal(divan.mediaType(Buffer.from('%PDF-1.7')), 'application/pdf');
  assert.equal(divan.mediaType(Buffer.from('<svg xmlns="x">')), '');
  assert.equal(divan.mediaType(Buffer.from('<!DOCTYPE html>')), '');
});

test('exact archive opening dispatches within the resolved route', () => {
  const calls = [];
  const { root, divan } = setup({
    location: { hash: '#seyahat/planlar?kayit=ornek-1' },
    TAMGA: { content: { openRecord: (id, scope) => calls.push([id, scope]) } },
  });
  divan.afterRoute('kasa');
  divan.afterRoute('seyahat');
  root.location.hash = '#ajanda/kronoloji?kayit=ornek-2';
  divan.afterRoute('akis');
  assert.deepEqual(calls, [['ornek-1', 'seyahat/planlar'], ['ornek-2', 'ajanda/kronoloji']]);
});
