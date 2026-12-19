import test from 'node:test';
import assert from 'node:assert/strict';
import {compareWidgets} from './ergenekon-widget.mjs';
const updated='2026-12-18T12:00:00Z', futbol={results:[1]}, basketbol={results:[]};
const data={updated,futbol,basketbol};
test('Widget anahtar sırası önemsiz',()=>compareWidgets(data,{basketbol,futbol,updated}));
test('Widget eksik veya farklı içerikleri reddeder',()=>{
  for (const bad of [{updated,futbol},{basketbol,futbol},{...data,futbol:basketbol}])
    assert.throws(()=>compareWidgets(data,bad));
});
