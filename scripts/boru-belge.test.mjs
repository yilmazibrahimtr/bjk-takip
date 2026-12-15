import assert from 'node:assert/strict';
import test from 'node:test';
import boru from '../docs/boru-belge.js';

test('prefills a Korean receipt on-device when Nano is unavailable', () => {
  assert.deepEqual(boru.extract('상호: 예제점\n2026.12.10\n합계 24,800원', 'receipt'), {
    title: '예제점', date: '2026-12-10', currency: 'KRW', amount: 24800, installments: 1,
  });
});

test('keeps ambiguous fields empty and strips account identifiers from suggestions', () => {
  const text = 'Başlık: Örnek randevu\n10.12.2026 / 11.12.2026\n9:30 PM\nYer: Örnek merkez';
  assert.deepEqual(boru.extract(text, 'appointment', { title: 'Örnek randevu 9999-9999-9999-9999', start: '25:45' }), {
    title: 'Örnek randevu', date: '', start: '', end: '', place: 'Örnek merkez',
  });
  assert.deepEqual(boru.parseModel('Serbest metin'), {});
});

test('taksit (할부) ifadeleri taksit sayısına çevrilir; 일시불 tek çekimdir', () => {
  assert.equal(boru.extract('상호: 쿠팡\n2026.12.14\n할부(3개월)\n합계 299,000원', 'receipt').installments, 3);
  assert.equal(boru.extract('상호: 쿠팡이츠\n2026.12.14\n일시불\n합계 19,000원', 'receipt').installments, 1);
  for (const [girdi, beklenen] of [['할부(3개월)', 3], ['3개월 할부', 3], ['3 taksit', 3], ['Taksit: 6', 6], ['03', 3], [3, 3], ['일시불', 1], ['', 1], ['1', 1], [1, 1], ['Tek çekim', 1], ['99', 1], [0, 1]]) {
    assert.equal(boru.taksitSayi(girdi), beklenen, String(girdi));
  }
  assert.equal(boru.taksitCoz('결제 299,000원 할부 ( 12 개월 )'), 12);
  assert.equal(boru.taksitCoz('결제 19,000원 일시불'), 1);
  assert.equal(boru.taksitEtiket(3), '3 Taksit');
});
