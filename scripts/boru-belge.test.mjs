import assert from 'node:assert/strict';
import test from 'node:test';
import boru from '../docs/boru-belge.js';

test('prefills a Korean receipt on-device when Nano is unavailable', () => {
  assert.deepEqual(boru.extract('상호: 예제점\n2026.12.10\n합계 24,800원', 'receipt'), {
    title: '예제점', date: '2026-12-10', currency: 'KRW', amount: 24800,
  });
});

test('keeps ambiguous fields empty and strips account identifiers from suggestions', () => {
  const text = 'Başlık: Örnek randevu\n10.12.2026 / 11.12.2026\n9:30 PM\nYer: Örnek merkez';
  assert.deepEqual(boru.extract(text, 'appointment', { title: 'Örnek randevu 9999-9999-9999-9999', start: '25:45' }), {
    title: 'Örnek randevu', date: '', start: '', end: '', place: 'Örnek merkez',
  });
  assert.deepEqual(boru.parseModel('Serbest metin'), {});
});
