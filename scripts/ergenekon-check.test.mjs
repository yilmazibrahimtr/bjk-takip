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
