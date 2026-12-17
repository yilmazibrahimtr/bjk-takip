import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const ctx = { window: {} };
vm.runInNewContext(fs.readFileSync(new URL('../docs/serencebey-kart.js', import.meta.url), 'utf8'), ctx);
const kart = ctx.window.TAMGA.kart;
const flat = groups => Object.fromEntries(groups.flatMap(([, stats]) => stats.map(([v, l]) => [l, v])));

test('mevki eşlemesi', () => {
  assert.equal(kart.mevkiF('GK'), 'Kaleci');
  assert.equal(kart.mevkiF('RCB'), 'Stoper');
  assert.equal(kart.mevkiF('LB'), 'Bek');
  assert.equal(kart.mevkiF('CMD'), 'Orta saha');
  assert.equal(kart.mevkiF('RW'), 'Kanat');
  assert.equal(kart.mevkiF('ST'), 'Forvet');
  assert.equal(kart.mevkiB('Point Guard (1)'), '1 numara');
  assert.equal(kart.mevkiB('Center (5)'), '5 numara');
  assert.equal(kart.mevkiBAd('Point Guard (1)'), 'Oyun Kurucu');
  assert.equal(kart.mevkiBAd('Shooting Guard (2)'), 'Şutör Gard');
  assert.equal(kart.mevkiBAd('Small Forward (3)'), 'Kısa Forvet');
  assert.equal(kart.mevkiBAd('Power Forward (4)'), 'Uzun Forvet');
  assert.equal(kart.mevkiBAd('Center (5)'), 'Pivot');
  assert.equal(kart.mevkiFKisaltma('GK'), 'GK');
  assert.equal(kart.mevkiFKisaltma('RCB'), 'CB');
  assert.equal(kart.mevkiFKisaltma('LB'), 'LB');
  assert.equal(kart.mevkiFKisaltma('RB'), 'RB');
  assert.equal(kart.mevkiFKisaltma('CMD'), 'CMD');
  assert.equal(kart.mevkiFKisaltma('AMD'), 'AMD');
  assert.equal(kart.mevkiFKisaltma('RW'), 'RW');
  assert.equal(kart.mevkiFKisaltma('LW'), 'LW');
  assert.equal(kart.mevkiFKisaltma('ST'), 'ST');
  assert.equal(kart.mevkiBKisaltma('Point Guard (1)'), 'PG');
  assert.equal(kart.mevkiBKisaltma('Shooting Guard (2)'), 'SG');
  assert.equal(kart.mevkiBKisaltma('Small Forward (3)'), 'SF');
  assert.equal(kart.mevkiBKisaltma('Power Forward (4)'), 'PF');
  assert.equal(kart.mevkiBKisaltma('Center (5)'), 'C');
});

test('stoper 90 dk başı ve koşu süresi', () => {
  const rows = [
    { status: 'İlk 11', conceded: 1, s: { Dakika: 90, Gol: 0, Asist: 0, 'Top çalma müdahalesi': 2, 'Koşu Mesafesi (km)': 9, 'Maksimum Hız (km/sa)': 33 } },
    { status: 'Yedekten girdi', conceded: 0, s: { Dakika: 45, Gol: 1, Asist: 0, 'Top çalma müdahalesi': 1 } },
  ];
  const v = flat(kart.futbolOyuncu(rows, 'Stoper'));
  assert.equal(v['Maç sayısı'], '2');
  assert.equal(v['İlk 11'], '1');
  assert.equal(v['Gol'], '1');
  assert.equal(v['90 dk başı top çalma'], '2,00');
  assert.equal(v['90 dk başı koşu'], '9,00 km');
});

test('kaleci kurtarış yüzdeleri', () => {
  const rows = [{ status: 'İlk 11', conceded: 1, s: { Dakika: 90, 'Kurtarış sayısı': 3, 'Ceza sahası içinden şut kurtarışı': 2 } }];
  const v = flat(kart.futbolOyuncu(rows, 'Kaleci'));
  assert.equal(v['Kurtarış yüzdesi'], '%75');
  assert.equal(v['Ceza sahası içi kurtarış (kurtarışların payı)'], '%67');
  assert.equal(v['Gol yemediği maç'], '0');
});

test('forvet bitiricilik ve xG verimi', () => {
  const rows = [{ status: 'İlk 11', conceded: 0, s: { Dakika: 90, Gol: 2, Asist: 1, 'Toplam Şut': 8, 'İsabetli Şut': 4, 'Gol Beklentisi (xG)': 1.6 } }];
  const v = flat(kart.futbolOyuncu(rows, 'Forvet'));
  assert.equal(v['Bitiricilik (gol / toplam şut)'], '%25');
  assert.equal(v['xG verimi (gol / xG)'], '%125');
  assert.equal(v['Şut isabeti'], '%50');
});

test('basketbol ribaund ayrımı', () => {
  const v = flat(kart.basketOyuncu([{ Dakika: '20:00', 'İLK 5': 'Y', Sayı: 10, 'O.R.': 2, 'D.R.': 4, Total: 6 }]));
  assert.equal(v['Maç başı hücum ribaundu'], '2,0');
  assert.equal(v['Maç başı savunma ribaundu'], '4,0');
  assert.equal(v['İlk 5 sayısı'], '1');
});

test('takım koşu oyuncu başı', () => {
  const v = flat(kart.futbolTakim({ 'Koşu (km)': 1378.2, Sprint: 1634, Atılan: 37, xG: 30.92 }, 15));
  assert.equal(v['90 dk başı koşu (oyuncu başı)'], '8,35 km');
  assert.equal(v['xG verimi (gol / xG)'], '%120');
});

test('mevki bazlı istatistik sıralaması', () => {
  const groups = [['Genel', [['2', 'Maç sayısı'], ['1', 'İlk 11']]], ['Hücum', [['3', 'Gol'], ['%50', '2P isabet yüzdesi']]]];
  const sirali = kart.sirala(groups, ['Gol', '2 sayı isabet yüzdesi', 'Maç sayısı']);
  assert.equal(sirali.flatMap(([, stats]) => stats.map(([, l]) => l)).join('|'),
    'Gol|2P isabet yüzdesi|Maç sayısı|İlk 11');
  assert.equal(kart.siraAnahtar('90 dk başı koşu (km)'), kart.siraAnahtar('90 dk başı koşu'));
  assert.equal(kart.sirala(groups, []), groups);
});
