import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const ctx = {};
vm.runInNewContext(readFileSync(new URL('./ip2c/Pilot.gs',import.meta.url),'utf8'),ctx);
function ortam(kes) {
  const bas = ['Kimlik','Bağlantı','Tutar','Sürüm'];
  const db = {car:[bas],fin:[bas]};
  const io = {oku:ad=>db[ad],ekle(ad,r){
    db[ad].push([...r]);
    if (ad===kes) throw Error('kesildi');
  }};
  return {db,run:()=>ctx.ip2cEkle_(ctx.ip2cOrnek_(),io).sonuc.durum};
}
for(const ad of ['car','fin']) test('İP-2c kesinti '+ad,()=>{
  const {db,run}=ortam(ad);
  assert.throws(run,/kesildi/);
  assert.equal(run(),ad==='car'?'uzlasildi':'zaten-var');
  assert.equal(run(),'zaten-var');
  assert.deepEqual([db.car.length,db.fin.length],[2,2]);
  assert.equal(db.fin[1][1],db.car[1][0]);
});
test('İP-2c değişen tutar ve çift satır korunur',()=>{
  const {db,run}=ortam();
  assert.equal(run(),'eklendi');
  db.fin[1][2]++;
  assert.throws(run,/CAKISMA/);
  assert.equal(db.fin[1][2],20001);
  db.fin[1][2]--;
  db.fin.push([...db.fin[1]]);
  assert.throws(run,/CAKISMA/);
});
