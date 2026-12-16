import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createContext, runInContext } from 'node:vm';
import test from 'node:test';

const code = await readFile(new URL('../docs/tamga-bolum.js', import.meta.url), 'utf8');
function yukle(hash) {
  const context = createContext({ location: { hash }, TAMGA: {} });
  runInContext(code, context);
  return context.TAMGA.bolum;
}

test('drawer splits career (ACUN) from the life archive (YADİGÂR) and keeps every old route reachable', () => {
  const B = yukle('');
  assert.deepEqual([...B.BOLUMLER.map(b => b.ad)], ['OTAĞ', 'DEFTERDAR', 'OCAK', 'ACUN', 'YADİGÂR']);
  const rotalar = new Set(B.BOLUMLER.flatMap(b => b.sekme.map(([r]) => r)));
  for (const r of ['kunye/ogrenim', 'kunye/rutbe', 'kunye/meslek', 'kunye/gorevler', 'kunye/egitimler', 'kunye/koordinator', 'kunye/toplantilar',
    'akis?gorunum=yasam', 'seyahat', 'kasa', 'kunye/devlet', 'notlar', 'ajanda/radar']) assert.ok(rotalar.has(r), r);
  const sections = Object.fromEntries(B.BOLUMLER.map(b => [b.k,b.sekme.map(([r])=>r)]));
  for (const route of ['kasa','notlar','kunye/devlet']) {
    assert.ok(sections.defterdar.includes(route));
    assert.ok(!sections.yadigar.includes(route));
  }
  // Ayrı satırı kalmayan sayfalar kardeşlerine bağlanır
  assert.ok(!rotalar.has('kunye/verdigim') && !rotalar.has('kunye/yerler'));
  assert.equal(B.KARDES['kunye/verdigim'], 'kunye/egitimler');
  assert.equal(B.KARDES['kunye/yerler'], 'kunye/meslek');
});

test('the active drawer row follows sibling pages and the Seoul radar', () => {
  assert.equal(yukle('#kunye/verdigim').rotaOf('kunye'), 'kunye/egitimler');
  assert.equal(yukle('#kunye/yerler').rotaOf('kunye'), 'kunye/meslek');
  assert.equal(yukle('#kunye/rutbe').rotaOf('kunye'), 'kunye/rutbe');
  assert.equal(yukle('#ajanda/radar').rotaOf('ajanda'), 'ajanda/radar');
  assert.equal(yukle('#ajanda/takvim').rotaOf('ajanda'), 'ajanda');
  assert.equal(yukle('#kunye/devlet').bolumOf('kunye'), 'defterdar');
  assert.equal(yukle('#kasa').bolumOf('kasa'), 'defterdar');
  assert.equal(yukle('#notlar').bolumOf('notlar'), 'defterdar');
  assert.equal(yukle('#kunye/verdigim').bolumOf('kunye'), 'acun');
  assert.equal(yukle('#ajanda/radar').bolumOf('ajanda'), 'otag');
});
