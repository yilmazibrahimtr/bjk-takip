import assert from 'node:assert/strict';
import test from 'node:test';
import hava from '../docs/hava.js';

test('Open-Meteo yanıtını şerit verisine çevirir ve PM2.5 için maske uyarısı verir', () => {
  const h = { current: { time: '2026-12-12T15:00', temperature_2m: 5.6, apparent_temperature: 2.2, weather_code: 3, is_day: 1 },
    daily: { temperature_2m_min: [-1.2], temperature_2m_max: [7.4], precipitation_probability_max: [20] },
    hourly: { time: Array.from({ length: 12 }, (_, i) => `2026-12-12T${String(10 + i).padStart(2, '0')}:00`), temperature_2m: Array.from({ length: 12 }, (_, i) => i), precipitation_probability: Array(12).fill(10), weather_code: Array(12).fill(0), is_day: Array(12).fill(1) } };
  const v = hava.coz(h, { current: { pm2_5: 42.4 } });
  assert.equal(v.derece, 6); assert.equal(v.hissedilen, 2); assert.equal(v.enDusuk, -1); assert.equal(v.enYuksek, 7);
  assert.equal(v.saatlik.length, 6); assert.equal(v.saatlik[0].saat, '16:00');
  assert.equal(v.pm25, 42); assert.equal(hava.toz(42).maske, true); assert.equal(hava.toz(12).maske, false);
  assert.match(hava.serit({ t: Date.now(), veri: v }, true), /hava-saatlik[\s\S]*16:00/);
  assert.match(hava.serit(null), /Hava verisi bekleniyor/);
});
