import assert from 'node:assert/strict';
import test from 'node:test';
import '../docs/radar-gecmisi.js';

const { create } = globalThis.TAMGA.radarHistory;
function memory() {
  const saved = new Map();
  return { getItem: key => saved.get(key) ?? null, setItem: (key, value) => saved.set(key, value) };
}

test('keeps only five recent searches and retains starred players and teams outside those five', () => {
  const storage = memory();
  const history = create(storage);
  const player = history.remember('Arda Güler', 'player');
  const team = history.remember('Beşiktaş', 'team');
  history.toggle(player.key);
  history.toggle(team.key);
  history.remember('Eski arama', 'all');
  for (const query of ['Bursa', 'Samsun', 'Göztepe', 'Kasımpaşa', 'Karagümrük']) history.remember(query, 'team');
  const reopened = create(storage);
  const list = reopened.list();
  assert.deepEqual(list.filter(x => x.recent).map(x => x.query), ['Karagümrük', 'Kasımpaşa', 'Göztepe', 'Samsun', 'Bursa']);
  assert.deepEqual(list.filter(x => !x.recent).map(x => x.query), ['Beşiktaş', 'Arda Güler']);
  assert.equal(list.some(x => x.query === 'Eski arama'), false);
  assert.equal(reopened.toggle(team.key), false);
  assert.equal(reopened.list().some(x => x.key === team.key), false);
});

test('repeating or reopening a search moves it to the top and unstarred recent searches remain visible', () => {
  const history = create(memory());
  const saved = history.remember('Arda Güler', 'all');
  history.remember('Real Madrid', 'all');
  assert.equal(history.remember('  ARDA   GULER  ', 'all').key, saved.key);
  assert.equal(history.list().length, 2);
  const item = history.remember('Arda Güler', 'all', saved.key);
  history.toggle(item.key);
  assert.equal(history.toggle(item.key), false);
  assert.equal(history.list()[0].key, saved.key);
  assert.equal(history.list()[0].recent, true);
});

test('migrates earlier follow lists once and preserves their archive when an alias identifies the same player', () => {
  const phone = memory();
  const originals = [{ id: 'old-row', title: 'Arda Güler', radarEntityId: 'Q108159340',
    radarLinks: { capology: 'https://capology.com/player/arda-guler-38408/' }, profileNotes: { position: 'Orta saha' } }];
  const history = create(phone, () => originals);
  assert.equal(history.list()[0].starred, true);
  const alias = history.remember('Arda', 'all');
  history.resolve(alias.key, { id: 'Q108159340', name: 'Arda Güler', kind: 'player', links: { datamb: 'https://datamb.football/A_Guler_Midfielder_stats/' } });
  const [updated] = history.list();
  assert.equal(history.list().length, 1);
  assert.equal(updated.archiveId, 'old-row');
  assert.equal(updated.starred, true);
  assert.ok(updated.links.capology && updated.links.datamb);
  history.toggle(updated.key);
  assert.equal(create(phone, () => originals).list()[0].starred, false);
  assert.equal(originals[0].profileNotes.position, 'Orta saha');
});

test('keeps basketball history and stars independent of football and retains old basketball records', () => {
  const storage = memory();
  const football = create(storage);
  const legacy = [{ id: 'old-basketball', title: 'Jonah Mathews', profileNotes: { position: 'Gard' } }];
  const basketball = create(storage, () => legacy, 'b');
  const footballEntry = football.remember('Beşiktaş', 'team');
  const basketballEntry = basketball.remember('Beşiktaş', 'team');
  assert.equal(footballEntry.key, basketballEntry.key);
  basketball.toggle(basketballEntry.key);
  for (const query of ['Efes', 'Bursa', 'Karşıyaka', 'Tofaş', 'Darüşşafaka']) basketball.remember(query, 'team');
  assert.deepEqual(create(storage).list().map(x => [x.query, Boolean(x.starred)]), [['Beşiktaş', false]]);
  const basketItems = create(storage, () => legacy, 'b').list();
  assert.equal(basketItems.filter(x => x.recent).length, 5);
  assert.deepEqual(basketItems.filter(x => x.starred).map(x => [x.query, x.archiveId]), [['Beşiktaş', undefined], ['Jonah Mathews', 'old-basketball']]);
  assert.equal(legacy[0].profileNotes.position, 'Gard');
});
