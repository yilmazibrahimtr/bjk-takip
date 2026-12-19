import test from 'node:test';
import assert from 'node:assert/strict';
import {check,sensitive} from './ergenekon-check.mjs';
const html = 'docs/index.html', sw = 'docs/sw.js', app = 'docs/a.js';
const dir = v => '"a.js?v=' + v + '"';
const cache = (v,c) => "const C = 'tamga-v" + c + "'; " + dir(v);
const base = {[html]:dir(1),[sw]:cache(1,8), 'docs/tamga-merkez.js':"const RELEASES = [['3.1']]",
  'android/app/build.gradle.kts':'versionName = "3.1"'};
const verify = (patch, touched=[app], exists=()=>true) =>
  check(p=>base[p],p=>patch[p]??base[p],[...touched,...Object.keys(patch)],exists);
test('Sürümlü kaynak ve önbellek birlikte ilerler',()=>{
  assert.deepEqual(verify({[html]:dir(2),[sw]:cache(2,9)}),[]);
  assert.ok(verify({}).length);
  assert.ok(verify({[html]:dir(2),[sw]:cache(1,9)}).length);
  assert.ok(verify({[html]:dir(2),[sw]:cache(2,8)}).length);
});
test('Eksik ve listelenmeyen dosya yakalanır',()=>{
  assert.ok(verify({},[],()=>false).length);
  assert.ok(verify({[sw]:cache(1,9)},['docs/new.css']).length);
});
test('Belge ve canlı JSON değişikliği sürüm gerektirmez',()=>{
  assert.deepEqual(verify({},['docs/ergenekon/SAHIPLIK.md','docs/data/widget.json']),[]);
});
test('Android ve web sürümü ayrılamaz',()=>{
  assert.ok(verify({'android/app/build.gradle.kts':'versionName = "3.2"'},[]).length);
});
test('Örnek sır, e-posta ve tablo kimliğini ayırır',()=>{
  for (const s of ['ghp_'+'X'.repeat(36),'test'+'@'+'example.invalid','spreadsheets/d/'+'x'.repeat(32),'TR'+'0'.repeat(24)])
    assert.equal(sensitive(s),true);
  assert.equal(sensitive('Yalnızca genel spor verisi'),false);
});

test('Birden çok artış yalnız toplu gönderimde geçer',()=>{
  const now=p=>({[html]:dir(3),[sw]:cache(3,10)})[p]??base[p];
  const run=push=>check(p=>base[p],now,[app,html,sw],()=>true,push);
  assert.ok(run(false).length);
  assert.deepEqual(run(true),[]);
});
test('Ham tablo kimliği ve örnek kart yakalanır, görsel adı geçer',()=>{
  assert.ok(sensitive("'1"+'x'.repeat(43)+"'"));
  assert.ok(sensitive('4'+'1'.repeat(15)));
  assert.ok(!sensitive('4'+'1'.repeat(14)+'2'));
  assert.ok(!sensitive('logo@2x.png'));
});
test('Yayın yalnız onaylı elle çalıştırmada ve sabit imzayla mümkündür',async()=>{
  const {readFileSync}=await import('node:fs');
  const yaml=readFileSync('.github/workflows/tamga-apk.yml','utf8');
  assert.match(yaml,/publish:\s+description:.*\s+type: boolean\s+required: false\s+default: false/);
  const steps=yaml.split(/^      - /m).filter(s=>s.includes('gh release '));
  assert.equal(steps.length,1);
  const gate="github.event_name == 'workflow_dispatch' && github.ref == 'refs/heads/tamga-development' && inputs.publish == true && env.IMZA == 'sabit'";
  assert.equal(steps[0].split('\n')[1].trim(),'if: '+gate);
});

test('Z3 ondalık basamakları atlar, JSON ve gruplu kart adaylarını korur',()=>{
  const pan='4'+'1'.repeat(15);
  for (const sep of ['',' ','-']) {
    assert.ok(sensitive(pan.match(/.{4}/g).join(sep)));
  }
  assert.ok(sensitive('[1,'+pan+',2]'));
  assert.ok(sensitive('Kart '+pan+'.'));
  for(const value of ['0.123456789012347','0.'+pan,'-31.'+pan,'a'+pan,pan+'x'])
    assert.equal(sensitive(value),false);
});
test('Z3 spor verisi ve SEYİR koordinatları taramadan geçer',async()=>{
  const {readFileSync,readdirSync}=await import('node:fs');
  const files=[...readdirSync('docs/data').filter(f=>f.endsWith('.json')).map(f=>'docs/data/'+f),
    'docs/seyir-map-tr.js','docs/seyir-map-world.js'];
  assert.ok(files.includes('docs/data/futbol-2026-27.json'));
  for(const file of files)
    assert.equal(readFileSync(file,'utf8').split('\n').some(sensitive),false,file);
});
