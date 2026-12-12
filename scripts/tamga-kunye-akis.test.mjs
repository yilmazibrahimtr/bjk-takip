import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { createContext, runInContext, runInNewContext } from 'node:vm';

const names = ['seyir-dates.js', 'alt-basliklar.js', 'tamga-icerik.js'];
const src = await Promise.all(names.map(n => readFile(new URL(`../docs/${n}`, import.meta.url), 'utf8')));
const content = () => { const c = createContext({ URL, TextEncoder, TextDecoder }); src.forEach((s, i) => runInContext(s, c, { filename: names[i] })); return c.TAMGA.content; };

test('hızlı giriş program satırlarını role göre verdiğim eğitimler ve koordinatörlük sekmelerine ayırır', () => {
  const rows = content().aktarCoz([
    'eğitim | 2017-01-16 - 2017-01-20 | KOM Temel Eğitimi | | TADOC | |',
    'program | 2017-08-14 - 2017-08-18 | Gizli Soruşturmacı Eğitimi | TİKA | Karadağ | Diğer | Programdaki görev · Koordinatör',
    'program | 2019-11-25 - 2019-11-29 | Eğiticilerin Eğitimi | İkili Güvenlik İşbirliği | Tunus | Eğitim verdim | Programdaki görev · Eğitmen',
    'program | 2024-05-01 - 2024-05-03 | Çalışma ziyareti | OSCE | Viyana | Toplantı |',
  ].join('\n'));
  assert.deepEqual(Array.from(rows, r => r.tur), ['egitimler', 'koordinator', 'verdigim', 'gorevler']);
});

test('eski "görevler" kayıtları KÜNYE verisinde rolüne göre ayrı bölümlerde görünür', () => {
  const D = content().kunyeData([
    { scope: 'kunye/gorevler', values: { title: 'Kara Para Aklama', date: '2022-06', note: 'Programdaki görev · Koordinatör' } },
    { scope: 'kunye/gorevler', values: { title: 'Eğiticilerin Eğitimi', date: '2021-11', kind: 'Eğitim verdim' } },
    { scope: 'kunye/verdigim', values: { title: 'Kaçakçılıkla Mücadele', date: '2025-03' } },
  ]);
  assert.equal(D.koordinator.length, 1);
  assert.equal(D.verdigim.length, 2);
  assert.equal(D.gorevler.length, 0);
});

test('Yaşam Akışı rütbe, görev ve eğitimleri ayrı alanlarla, araç kayıtlarıyla birlikte listeler', async () => {
  const akis = await readFile(new URL('../docs/tamga-divan.js', import.meta.url), 'utf8');
  const root = { URLSearchParams, location: { hash: '' } };
  runInNewContext(akis, root);
  const rows = root.TAMGA.akis.timelineRows([
    { id: 'a', scope: 'kunye/rutbe', values: { title: 'Komiser', date: '2019' } },
    { id: 'b', scope: 'kunye/gorevler', values: { title: 'Gizli Soruşturmacı Eğitimi', date: '2017-08-14', end: '2017-08-18', place: 'Karadağ', note: 'Koordinatör' } },
    { id: 'c', scope: 'kunye/egitimler', values: { title: 'KOM Temel Eğitimi', date: '2017-01-16', org: 'TADOC' } },
    { id: 'd', scope: 'kunye/verdigim', values: { title: 'Eğiticilerin Eğitimi', date: '2019-11-25', place: 'Tunus' } },
  ], [], [{ key: 'torres', title: 'Torres · Alış', date: '2026-10-20' }]);
  assert.deepEqual(Array.from(rows, r => r.kind), ['Garaj', 'Verdiği eğitim', 'Rütbe', 'Koordinatörlük', 'Aldığı eğitim']);
  assert.match(rows.find(r => r.key === 'arsiv:b').subtitle, /Karadağ/);
});
