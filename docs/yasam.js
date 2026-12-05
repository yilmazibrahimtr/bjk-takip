/* TAMGA Yaşam Merkezi v1. Local checklists only; no medical records or document contents. */
(function(){
'use strict';
const KEY='tamga:life:v1';
const defs={
 gorevler:{title:'Görevlerim',sub:'İş ve kişisel yapılacaklar',icon:'✓',kind:'tasks',examples:['Haftalık planı gözden geçir','Bekleyen işleri kontrol et']},
 belgeler:{title:'Belge Merkezi',sub:'Belge ve süre kontrol listeleri',icon:'▤',kind:'check',examples:['Pasaport ve kimlik geçerliliğini kontrol et','Araç ve sigorta belgelerini gözden geçir','Önemli evrakların yedeğini kontrol et']},
 seyahat:{title:'Seyahat Planlayıcı',sub:'Yolculuk öncesi hazırlık',icon:'✈',kind:'check',examples:['Ulaşım ve konaklamayı kontrol et','Pasaport ve vize koşullarını doğrula','Seyahat sigortasını kontrol et','Telefon ve şarj ekipmanını hazırla']},
 kore:{title:'Kore Rehberim',sub:'Günlük yaşamda hızlı bağlantılar',icon:'⌖',kind:'links'},
 dogum:{title:'Doğum ve resmî işlemler',sub:'Kore, Büyükelçilik ve Türkiye tarafındaki adımlar',icon:'⌂',kind:'check',examples:[
  'Doğum yapılacak hastaneyi ve doğum paketini netleştir; hastaneye diplomatik kimlik ve sigorta bilgisini sor',
  'Hastaneden doğum belgesini (출생증명서) İngilizce/Korece al',
  'Doğumu Büyükelçilik konsolosluk birimine bildir; nüfus kaydı için gereken belgeleri ve süreyi önceden sor',
  'Bebeğin Türk nüfus cüzdanı ve pasaport başvurusunu planla (vesikalık fotoğraf dahil)',
  'Kore Dışişleri Bakanlığı (MOFA) üzerinden bebeğin diplomatik kimlik / statü işlemini başlat; süreyi ve belgeleri protokolden teyit et',
  'Kurumuna (EGM) doğum bildirimini yap; aile ve çocuk yardımı için bordro bilgisini güncelle',
  'Sağlık sigortası / tedavi yardımı kapsamına bebeği ekle; hastane masraflarının iade usulünü öğren',
  'Türkiye’deki doğum yardımı gibi hakları ve yurt dışından başvuru koşullarını e-Devlet’ten kontrol et',
  'Aşı takvimini doğum yapılan hastaneden al ve OCAK › Önemli tarihler’e ekle',
  'Araç için bebek koltuğunu doğumdan önce tak'
 ]},
 saglik:{title:'Sağlık',sub:'Randevu ve sağlık hazırlığı',icon:'✚',kind:'check',examples:['Bir sonraki kontrol tarihini ajandaya ekle','Sorularımı doktor görüşmesi öncesi hazırla','İlaç listemi güvenli bir yerde güncelle']}
};
const links=[['HiKorea · Göçmenlik','https://www.hikorea.go.kr'],['Government24 · Resmî işlemler','https://www.gov.kr'],['Korea Tourism · Seyahat','https://english.visitkorea.or.kr'],['Naver Map · Haritalar','https://map.naver.com'],['Papago · Çeviri','https://papago.naver.com']];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function read(){try{const v=JSON.parse(localStorage.getItem(KEY)||'{}');return v&&typeof v==='object'?v:{}}catch(_){return {}}}
function write(v){try{localStorage.setItem(KEY,JSON.stringify(v));return true}catch(_){return false}}
function get(name){const all=read();return Array.isArray(all[name])?all[name]:[]}
function save(name,items){const all=read();all[name]=items;return write(all)}
function init(name){const all=read();if(Object.prototype.hasOwnProperty.call(all,name))return;const d=defs[name];if(d.examples)save(name,d.examples.map((title,i)=>({id:'starter-'+i,title,done:false,starter:true})))}
function view(name){
 const d=defs[name];if(!d)return '';
 if(d.kind==='check')init(name);
 const items=get(name);
 const list=d.kind==='links'?'<div class="life-list">'+links.map(([label,url])=>'<a class="life-row" href="'+esc(url)+'" target="_blank" rel="noopener noreferrer"><span>'+esc(label)+'</span><span aria-hidden="true">↗</span></a>').join('')+'</div>':
 '<div class="life-list">'+(items.length?items.map(item=>'<div class="life-row'+(item.done?' is-done':'')+'"><label><input type="checkbox" data-life-check="'+esc(name)+'" data-id="'+esc(item.id)+'" '+(item.done?'checked':'')+'><span>'+esc(item.title)+'</span></label><button type="button" data-life-remove="'+esc(name)+'" data-id="'+esc(item.id)+'" aria-label="Kaydı sil">×</button></div>').join(''):'<div class="life-empty">Henüz kayıt yok. Aşağıdan ekleyebilirsin.</div>')+'</div>'+
 '<form class="life-add" data-life-form="'+esc(name)+'"><label for="life-new-'+esc(name)+'">Yeni madde</label><div><input id="life-new-'+esc(name)+'" name="title" maxlength="160" required placeholder="Yapılacak iş veya kontrol maddesi"><button type="submit">Ekle</button></div></form>';
 return '<section class="life-page"><div class="life-head"><div class="life-glyph" aria-hidden="true">'+esc(d.icon)+'</div><div><h1>'+esc(d.title)+'</h1><p>'+esc(d.sub)+'</p></div></div>'+list+
 (name==='saglik'?'<p class="life-note">Sağlık kayıtlarını, tanıları ve ilaç ayrıntılarını bu listede saklama. Bu alan şifreli sağlık dosyası değildir.</p>':'')+
 (name==='dogum'?'<p class="life-note">Genel bir kontrol listesidir; süreler ve belgeler değişebilir. Her adımı konsolosluk birimi, kurumun ve hastaneyle teyit et.</p>':'')+
 (name==='belgeler'?'<p class="life-note">Belge dosyaları, kimlik numaraları veya gizli içerikler burada tutulmaz. Yalnızca kontrol maddeleri kaydedilir.</p>':'')+
 (d.kind==='links'?'<p class="life-note">Bağlantılar ilgili resmî veya üçüncü taraf siteleri açar; uygulama bu sitelerin içeriğini yönetmez.</p>':'<p class="life-note">Kontrol listesi yalnızca bu cihazdaki uygulama verilerinde saklanır. Uygulama kaldırılırsa silinebilir; şifreli depolama değildir.</p>')+
 '</section>';
}
function rerender(){if(window.bjkRender)window.bjkRender()}
document.addEventListener('submit',e=>{const form=e.target.closest('form[data-life-form]');if(!form)return;e.preventDefault();const name=form.dataset.lifeForm;const title=(new FormData(form).get('title')||'').toString().trim();if(!defs[name]||!title)return;const items=get(name);items.push({id:'item-'+Date.now()+'-'+Math.random().toString(36).slice(2,7),title,done:false});if(save(name,items))rerender();else alert('Kayıt yapılamadı. Cihaz depolamasını kontrol et.');});
document.addEventListener('change',e=>{const input=e.target.closest('input[data-life-check]');if(!input)return;const name=input.dataset.lifeCheck;const items=get(name);const item=items.find(x=>x.id===input.dataset.id);if(item){item.done=input.checked;save(name,items);rerender();}});
document.addEventListener('click',e=>{const btn=e.target.closest('button[data-life-remove]');if(!btn)return;const name=btn.dataset.lifeRemove;save(name,get(name).filter(x=>x.id!==btn.dataset.id));rerender();});
window.TAMGA=window.TAMGA||{};window.TAMGA.life=view;
})();
