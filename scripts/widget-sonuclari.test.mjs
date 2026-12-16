import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { widgetResults } from './widget-sonuclari.js';

test('Fikstür yalnızca tamamlanan sonuçları işler, gerçek 0-0 skorunu korur', () => {
  const futbol = { sport: 'futbol', matches: [
    { date: '2026-12-20', Rakip: 'Gelecek', Atılan: '', Yenilen: null },
    { date: '2026-12-12', Rakip: 'Ev sahibi', Saha: 'İç saha', Atılan: 0, Yenilen: 0 },
    { date: '2026-11-11', Rakip: 'Konuk', Saha: 'Deplasman', Atılan: 1, Yenilen: 2 },
  ] };
  const basketbol = { sport: 'basketbol', matches: [
    { date: '2026-12-20', rival: 'Gelecek', pts: null, opp: '' },
    { date: '2026-12-14', rival: 'Rakip', bjkHome: false, pts: 90, opp: 91, venue: 'Deneme Salonu' },
  ] };
  assert.deepEqual(widgetResults(futbol).map(r => r.score), ['0-0', '1-2']);
  assert.equal(widgetResults(basketbol)[0].venue, 'Deneme Salonu');
  assert.equal(widgetResults(basketbol)[0].res, 'M');
  assert.equal(widgetResults(basketbol).length, 1);
});

test('Paketlenen widget verisi her iki branşta sezonun bütün kayıtlı maç sonuçlarını içerir', () => {
  const read = file => JSON.parse(readFileSync(new URL('../docs/data/' + file, import.meta.url), 'utf8'));
  const widget = read('widget.json');
  for (const sport of ['futbol', 'basketbol']) {
    const season = widget[sport].season;
    assert.deepEqual(widget[sport].results, widgetResults(read(sport + '-' + season + '.json')));
    assert.ok(widget[sport].results.length > 8);
  }
});
