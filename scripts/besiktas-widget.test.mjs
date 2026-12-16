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

test('pozisyon, kaynakta olan yüzdeler ve oynanan dakika korunur; olmayan metrik uydurulmaz',()=>{
  const data = create({
    matches:[{date:'2026-12-06',Rakip:'A',Organizasyon:'Süper Lig',Atılan:2,Yenilen:0,'Maçın oyuncusu':'Oyuncu A'}],
    players:[{name:'Oyuncu A',pos:'LCB'}],
    details:{'2026-12-06':{team:[],players:[{name:'Oyuncu A',s:{
      'Dakika':90,'Toplam pas':50,'İsabetli Pas':40,
      'Kazanılan hava topu':6,'Toplam hava mücadelesi':8,'Koşu Mesafesi (km)':10.3
    }}]}}
  },{matches:[],players:[]});
  const p=data.f.oyuncular[0];
  assert.equal(p.pos,'LCB');
  assert.equal(p.ms[0].s.pip,80);
  assert.equal(p.ms[0].s.airPct,75);
  assert.equal(p.ms[0].s.km,10.3);
  assert.equal(p.ms[0].s.motm,1);
  assert.equal(p.ms[0].s.penSave,undefined);
});

test('Beşiktaş widget verisi sıfır, eksik hücre ve basketbol atış çiftlerini ayırır', () => {
  const result = create({
    matches: [{date:'2026-12-06', Skor:'0-0'}],
    details: {'2026-12-06': {team: [{k:'Toplam şut', b:0, r:null}, {k:'Korner', b:''}]}}
  }, {
    matches: [{no:1, date:'2026-12-06', pts:84, opp:79,
      team:{'Hücum rib.':9, 'Savunma rib.':null, '2S isabet':15, '2S deneme':20}}],
    players: [{name:'Deneme', games:[
      {'S.N.':1, 'Dakika':20, 'Sayı':0, 'FT İsabet':0, 'FT Deneme':2},
      {'S.N.':1, 'Dakika':0, 'Sayı':0}
    ]}]
  });
  assert.equal(result.f.maclar[0].s.g, 0);
  assert.equal(result.f.maclar[0].s.su, 0);
  assert.equal(result.f.maclar[0].vs.su, undefined);
  assert.equal(result.f.maclar[0].s.kor, undefined);
  assert.equal(result.b.maclar[0].s.oreb, 9);
  assert.equal(result.b.maclar[0].s.dreb, undefined);
  assert.equal(result.b.maclar[0].s.twoTry, 20);
  assert.equal(result.b.oyuncular[0].ms.length, 1);
  assert.equal(result.b.oyuncular[0].ms[0].s.ft, 0);
});
