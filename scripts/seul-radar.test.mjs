import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import fs from 'node:fs';
const require = createRequire(import.meta.url);
const { hazirla } = require('../docs/seul-radar.js');

const E = [
  { id: 'a', category: 'baby', priority: 1, title: 'A', startDate: '2026-12-17', endDate: '2026-12-20' },
  { id: 'b', category: 'sports', priority: 2, title: 'B', startDate: '2026-12-25', endDate: '2026-12-25' },
  { id: 'c', category: 'fashion', priority: 3, title: 'C', startDate: '2026-12-11', endDate: '2026-12-20' },
  { id: 'd', category: 'tech', priority: 3, title: 'D', startDate: '2026-11-01', endDate: '2026-12-01' },
];

test('Seoul radar hides finished events, sorts by start date and marks the coming days', () => {
  const l = hazirla(E, '2026-12-14');
  assert.deepEqual(l.map(e => e.id), ['c', 'a', 'b']);
  assert.equal(l[0].rozet, 'Sürüyor');
  assert.equal(l[1].rozet, 'D-3');
  assert.equal(l[1].buHafta, true);
  assert.equal(l[2].rozet, '');
  assert.equal(hazirla(E, '2026-12-20')[0].rozet, 'Son gün');
  assert.equal(hazirla(E, '2026-12-16').find(e => e.id === 'a').rozet, 'Yarın');
});

test('Seoul radar category chips group fashion and festival together', () => {
  assert.deepEqual(hazirla(E, '2026-12-14', 'baby').map(e => e.id), ['a']);
  assert.deepEqual(hazirla([...E, { id: 'f', category: 'festival', startDate: '2026-12-30' }], '2026-12-14', 'moda').map(e => e.id), ['c', 'f']);
});

test('the published event list carries no personal notes', () => {
  const s = fs.readFileSync(new URL('../docs/data/seul-etkinlikleri.json', import.meta.url), 'utf8');
  const d = JSON.parse(s);
  assert.ok(d.events.length > 0 && d.events.every(e => e.id && e.startDate && e.category));
  assert.doesNotMatch(s, /Eşiniz|doğum|Seobinggo|Yongsan/);
});
