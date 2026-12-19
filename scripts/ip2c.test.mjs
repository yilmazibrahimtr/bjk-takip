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

import {createRequire} from 'node:module';
const M = createRequire(import.meta.url)('../docs/merkezi-yazici.js');
function demo() {
  const dosyalar = new Map(), ayar = new Map();
  let kilit = false;
  const env = {
    LockService:{getScriptLock:()=>({
      waitLock(){ if(kilit) throw Error('DOLU'); kilit=true; },
      releaseLock(){ assert.ok(kilit); kilit=false; }
    })},
    PropertiesService:{getScriptProperties:()=>({
      getProperty:k=>ayar.get(k),setProperty:(k,v)=>ayar.set(k,v)
    })},
    SpreadsheetApp:{flush(){},openById:id=>dosyalar.get(id),create(isim){
      const rows=[];
      const sheet={setName(){return sheet;},appendRow(r){assert.ok(kilit);rows.push([...r]);},
        getDataRange:()=>({getValues:()=>structuredClone(rows)})};
      const file={rows,getId:()=>isim,getName:()=>isim,getSheets:()=>[sheet],getSheetByName:()=>sheet};
      dosyalar.set(isim,file);
      return file;
    }}
  };
  vm.runInNewContext(readFileSync(new URL('./ip2c/Pilot.gs',import.meta.url),'utf8'),env);
  return {env,dosyalar,ayar,kilit:()=>kilit};
}
test('İP-2c · gerçek istemci, kesinti ve kayıp yanıt sonrasında tek çift',async()=>{
  const {env,dosyalar,ayar,kilit}=demo();
  let n=0;
  const c=M.istemci({deneme:3,bekle:async()=>{},gonder:async g=>{
    const yanit=env.ip2cYurut_(g,++n===1);
    if(n===2) throw Error('yanıt kayıp');
    return yanit;
  }});
  const g=env.ip2cOrnek_();
  assert.equal((await c.bagliEkle(g)).durum,'zaten-var');
  assert.equal(n,3);
  assert.equal(kilit(),false);
  assert.equal(ayar.get('ip2c_adim_'+g.istekNo),'TAMAM');
  assert.deepEqual([...dosyalar.values()].map(d=>d.rows.length),[2,2]);
  assert.equal((await c.yedekVerisi()).istekler.length,0);
});
test('İP-2c · yarım işlemde sonraki çağrı, tamamlanmış kayıpta durma',()=>{
  const {env,dosyalar,kilit}=demo(),g=env.ip2cOrnek_();
  assert.throws(()=>env.ip2cYurut_(g,true),/PILOT_KESINTI/);
  assert.equal(kilit(),false);
  assert.equal(env.ip2cYurut_(g).sonuc.durum,'uzlasildi');
  const fin=[...dosyalar.values()][1];
  fin.rows.pop();
  assert.throws(()=>env.ip2cYurut_(g),/KAYIT_EKSIK/);
  assert.equal(fin.rows.length,1);
  assert.equal(kilit(),false);
});
test('İP-2c · farklı içerik dosya oluşturmadan reddedilir',()=>{
  const {env,dosyalar}=demo(),g=env.ip2cOrnek_();
  g.hedef.kayit.Bağlantı='yanlış';
  assert.throws(()=>env.ip2cYurut_(g),/PILOT_DISI/);
  assert.equal(dosyalar.size,0);
});
