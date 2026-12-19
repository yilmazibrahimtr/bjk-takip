import test from 'node:test';
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {readFileSync} from 'node:fs';
const read = name => readFileSync(new URL('../docs/'+name,import.meta.url),'utf8');
const source = read('tamga-tema.js');
function start(saved,blocked=false){
  const data={},calls=[],fields={draft:'koru'};
  const context={document:{documentElement:{dataset:data},querySelector:()=>null,fields},
    localStorage:{getItem:()=>saved,setItem:(key,value)=>{if(blocked)throw Error();assert.equal(key,'tamga:tema:v1');saved=value}},
    Android:{setAppearance:b=>calls.push(b)}};
  runInNewContext(source,context);
  return {theme:context.TAMGA.theme,data,calls,stored:()=>saved,fields};
}
test('OTAĞ · eski seçimler ilk açılışta depoya yazılmaz',()=>{
  for(const [v,p] of [['dark','koz'],['light','orhun'],[undefined,'koz'],['invalid','koz']]){
    const app=start(v);assert.equal(app.theme.palette(),p);assert.equal(app.stored(),v);
  }
});
test('OTAĞ · dört tema, Android açık/koyu uyumu ve yeniden açılış',()=>{
  const app=start();
  for(const [p,mode] of [['orhun','light'],['ultra','dark'],['minimal','light'],['koz','dark']]){
    assert.equal(app.theme.set(p),true);assert.equal(app.data.palette,p);
    assert.equal(app.calls.at(-1),mode==='light');assert.equal(app.data.theme,mode);
    assert.equal(start(app.stored()).theme.palette(),p);
    assert.ok(read('tamga-tokens.css').includes('data-palette="'+p+'"'));
    assert.ok(read('tamga-merkez.js').includes("['"+p+"',"));
  }
  assert.equal(app.theme.set('constructor'),false);assert.equal(app.theme.palette(),'koz');
});
test('OTAĞ · depolama kapalıyken görünüm yalnız oturumda değişir',()=>{
  const app=start('dark',true);
  assert.equal(app.theme.set('orhun'),false);assert.equal(app.data.palette,'orhun');assert.equal(app.stored(),'dark');
});
test('OTAĞ · karşılama Seul yerel saatine göre değişir',()=>{
  const app={};
  runInNewContext(read('otag.js'),app);
  for(const [saat,metin] of [['04:59','İyi geceler'],['05:00','Günaydın'],['12:00','İyi günler'],['18:00','İyi akşamlar'],['23:00','İyi geceler']]){
    assert.equal(app.TAMGA.otagParca.selam(new Date('2026-12-19T'+saat+':00+09:00')),metin);
  }
});
test('OTAĞ · Mühür kısa basış ve klavyede ÖRS, uzun basışta yalnız BÖRÜ açar',()=>{
  const events=[], app={bjkNavigate:r=>events.push(r)};
  runInNewContext(read('otag.js'),app);
  const bind=()=>({dataset:{},addEventListener(k,f){this[k]=f}});
  const button=bind(), panel=Object.assign(bind(),{
    showModal(){this.open=true;events.push('ÖRS')},close(){this.open=false}
  });
  app.TAMGA.otagParca.muhruBagla(button,panel);
  function press(ms){
    button.pointerdown({button:0,isPrimary:true,timeStamp:0});
    button.pointerup({isPrimary:true,timeStamp:ms});
    button.click({detail:1});
  }
  press(110);
  assert.equal(panel.open,true);
  panel.click({target:{closest:()=>true}});
  press(650);
  assert.equal(panel.open,false);
  button.click({detail:0});
  assert.deepEqual(events,['ÖRS','ekle','ÖRS']);
});
test('OTAĞ · canlı maç öne çıkar, kart sınırını aşan maç ve randevu programda kalır',()=>{
  const app={};
  runInNewContext(read('otag.js'),app);
  const now=new Date('2026-12-20T09:30:00+09:00');
  const rows=['A','B','C'].map(title=>({title,kind:'mac',due:'2026-12-20',route:'f-fikstur',match:{state:title==='C'?'live':'upcoming'}}));
  rows.push({...rows[0],kind:'randevu'});
  const p=app.TAMGA.otagParca, cards=p.macKartlari(rows,now);
  assert.deepEqual(cards,[rows[2],rows[0]]);
  assert.deepEqual(rows.filter(r=>!cards.includes(r)),[rows[1],rows[3]]);
  const html=p.renderBaglam(rows,[],false,now);
  assert.equal(html.match(/CANLI/g).length,1);
  assert.match(html,/CANLI[\s\S]*Maç günü/);
});
