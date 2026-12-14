import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const script = fs.readFileSync('docs/widget-veri.js','utf8');
const context = {module:{exports:{}},Intl,Date,setTimeout,console};
vm.runInNewContext(script, context);
const create = context.module.exports.besiktasWidget;

test('Beşiktaş odak verisi yalnız sezon kaynaklarından üretilir',()=>{
  const data = create({
    matches:[{date:'2026-12-06',Rakip:'Samsunspor',Organizasyon:'Süper Lig',Skor:'3-1',Atılan:3,Yenilen:1}],
    details:{'2026-12-06':{team:[{k:'Toplam şut',b:26},{k:'İsabetli şut',b:14},{k:'Korner',b:11}],
      players:[{name:'Oyuncu A',s:{Gol:2,Asist:1,Dakika:90}}]}},
    players:[{name:'Oyuncu A',photo:'img/oyuncu/a.webp'}]
  },{
    matches:[{no:1,date:'2026-12-06',rival:'Valencia',org:'EuroLeague',pts:90,opp:80,bjkHome:true,
      team:{'Atılan sayı':90,'Ribaund':40}}],
    players:[{name:'Oyuncu B',games:[{'S.N.':1,'Sayı':25,'Dakika':'22:30'}]}]
  });
  assert.equal(data.f.maclar[0].s.su,26);
  assert.equal(data.f.maclar[0].s.si,14);
  assert.equal(data.f.oyuncular[0].ms[0].s.g,2);
  assert.equal(data.b.maclar[0].s.reb,40);
  assert.equal(data.b.oyuncular[0].ms[0].s.dk,22.5);
  assert.ok(JSON.stringify(data).length < 160000);
});

test('Beşiktaş odak: maçlarda rakip istatistikleri de korunur',()=>{
  const result = create({
    matches:[{date:'2026-12-06',Rakip:'Samsunspor',Organizasyon:'Süper Lig',Skor:'6-2',Atılan:6,Yenilen:2}],
    details:{'2026-12-06':{team:[{k:'Toplam şut',b:26,r:7},{k:'Korner',b:11,r:2},{k:'Gol beklentisi (xG)',b:4.11,r:0.85},{k:'Topa sahip olma',b:71,r:29}]}}
  },{
    matches:[{no:1,date:'2026-12-06',rival:'Valencia',org:'EuroLeague',pts:90,opp:80,bjkHome:true,
    team:{'Atılan sayı':90,'Ribaund':40},leadersAway:[{k:'Sayı',n:'Rakip A',v:24}]}],players:[]
  });
  assert.equal(result.f.maclar[0].s.su,26);
  assert.equal(result.f.maclar[0].vs.su,7);
  assert.equal(result.f.maclar[0].vs.xg,0.85);
  assert.equal(result.f.maclar[0].s.pos,71);
  assert.equal(result.b.maclar[0].vs.g,80);
  assert.equal(result.b.maclar[0].leaders.g.v,24);
  assert.equal(result.b.maclar[0].vs.reb,undefined);
});
