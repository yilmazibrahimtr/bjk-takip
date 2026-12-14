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
