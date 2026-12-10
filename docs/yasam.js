/* TAMGA Yaşam Merkezi v1. Local checklists only; no medical records or document contents. */
(function(){
'use strict';
const KEY='tamga:life:v1';
const defs={
 gorevler:{title:'Görevlerim',sub:'İş ve kişisel yapılacaklar',icon:'✓',kind:'tasks',examples:['Haftalık planı gözden geçir','Bekleyen işleri kontrol et']},
 belgeler:{title:'Belge Merkezi',sub:'Belge ve süre kontrol listeleri',icon:'▤',kind:'check',examples:['Pasaport ve kimlik geçerliliğini kontrol et','Araç ve sigorta belgelerini gözden geçir','Önemli evrakların yedeğini kontrol et']},
 seyahat:{title:'Seyahat Planlayıcı',sub:'Yolculuk öncesi hazırlık',icon:'✈',kind:'check',examples:['Ulaşım ve konaklamayı kontrol et','Pasaport ve vize koşullarını doğrula','Seyahat sigortasını kontrol et','Telefon ve şarj ekipmanını hazırla']},
 kore:{title:'Kore Rehberim',sub:'Bağlantılar, acil hatlar, pratik bilgiler ve Korece kalıplar',icon:'⌖',kind:'links'},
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
const links=[['hikorea','HiKorea','Göçmenlik, yabancı kayıt','https://www.hikorea.go.kr'],['gov24','Government24','Resmî işlemler, belgeler','https://www.gov.kr'],['hometax','Hometax','Vergi işlemleri','https://www.hometax.go.kr'],['nhis','NHIS','Ulusal sağlık sigortası','https://www.nhis.or.kr/english'],['seoul','Seoul Metropolitan Gov.','Şehir hizmetleri (İngilizce)','https://english.seoul.go.kr'],['visitkorea','Visit Korea','Seyahat ve turizm','https://english.visitkorea.or.kr'],['navermap','Naver Map','Harita, toplu taşıma','https://map.naver.com'],['kakaomap','Kakao Map','Harita, yol tarifi','https://map.kakao.com'],['kakaot','Kakao T','Taksi, park, araç','https://www.kakaomobility.com'],['papago','Papago','Çeviri','https://papago.naver.com'],['coupang','Coupang','Alışveriş, hızlı teslimat','https://www.coupang.com'],['tmoney','T-money','Ulaşım kartı','https://www.t-money.co.kr']];
const hotlines=[['112','Polis'],['119','İtfaiye ve ambulans'],['1345','Göçmenlik danışma hattı (yabancı dil desteği)'],['1330','Kore turizm danışma hattı (çok dilli)'],['120','Seoul Dasan çağrı merkezi'],['1339','Kore Hastalık Kontrol Ajansı (KDCA)']];
const tips=[
 ['Çöp ve geri dönüşüm',['Genel çöp ilçenin satın alınan standart çöp torbasına (종량제 봉투) konur.','Yemek atıkları ayrı toplanır; apartmanların çoğunda kartlı ya da torbalı yemek atığı kutusu bulunur.','Plastik, cam, metal ve kâğıt ayrı kutulara; büyük eşya için ilçeye başvurulup etiket alınır.','Elektronik atıklar için güvenlik ofisine (경비실) danışılabilir.']],
 ['Ulaşım',['T-money kart metro, otobüs ve taksilerde geçer; marketlerden alınıp yüklenir.','Taksi için Kakao T uygulaması yaygın; adresi Korece yazmak işi kolaylaştırır.','Metro ve otobüs arasında kısa süre içinde yapılan aktarmalarda indirim uygulanır.']],
 ['Günlük işler',['Kargo ve teslimatlar genellikle kapıya bırakılır; apartman giriş şifresini teslimat notuna yazmadan önce güvenliği düşün.','Bankada ve resmî işlemlerde ARC (yabancı kimlik kartı) ve pasaport birlikte istenebilir.','Resmî tatillerde (Seollal, Chuseok) birçok dükkân ve hastane kapalı olur; VAKANÜVİS’teki tatil listesine bak.']],
];
const phrases=[
 ['Apartman ve güvenlik ofisi (경비실)',[['안녕하세요. ○○동 ○○호입니다. 택배가 도착했는지 확인 부탁드립니다.','Merhaba, ○○ blok ○○ numara. Kargomun gelip gelmediğini kontrol eder misiniz?'],['전자제품 폐기물은 어디에 두면 되는지 알려 주세요.','Elektronik atığı nereye bırakacağımı söyler misiniz?'],['부재중이니 택배를 경비실에 맡겨 주세요.','Evde yokum, kargoyu güvenlik ofisine bırakın lütfen.']]],
 ['Araç ve park',[['차량 이동 부탁드립니다. 대사관 차량 출입구를 막고 있습니다.','Aracınızı çeker misiniz? Büyükelçilik araç girişini kapatıyor.'],['방문 차량 주차 등록 부탁드립니다. 차량 번호는 ○○○○입니다.','Ziyaretçi araç park kaydı yapar mısınız? Plaka ○○○○.'],['주유 영수증 부탁드립니다.','Yakıt fişini verir misiniz?']]],
 ['Kargo ve teslimat',[['문 앞에 놓아 주세요.','Kapının önüne bırakın lütfen.'],['배송 예정 시간을 알려 주세요.','Tahmini teslim saatini bildirir misiniz?']]],
 ['Servis ve tamir',[['수리 방문 가능한 날짜와 시간을 알려 주세요.','Tamir için gelebileceğiniz tarih ve saati bildirir misiniz?'],['보증 기간 내 무상 수리가 가능한지 확인 부탁드립니다.','Garanti kapsamında ücretsiz onarım mümkün mü, kontrol eder misiniz?']]],
 ['Hastane',[['예약을 변경하고 싶습니다. 가능한 날짜를 알려 주세요.','Randevumu değiştirmek istiyorum; uygun tarihleri söyler misiniz?'],['영어로 설명해 주실 수 있나요?','İngilizce açıklayabilir misiniz?'],['진료비 영수증과 진료비 세부내역서를 발급해 주세요.','Ödeme makbuzunu ve ayrıntılı ücret dökümünü verir misiniz? (iade için gerekir)']]],
 ['Restoran',[['임산부가 먹어도 되는 음식인가요?','Hamileler bu yemeği yiyebilir mi?'],['고기는 완전히 익혀 주세요.','Eti tamamen pişirin lütfen.'],['맵지 않게 해 주세요.','Acısız olsun lütfen.']]],
 ['Taksi',[['이 주소로 가 주세요.','Bu adrese gidin lütfen.'],['카드로 결제할게요.','Kartla ödeyeceğim.']]],
 ['Resmî yazışma',[['안녕하세요. 주한 튀르키예 대사관의 이브라힘 일마즈입니다.','Merhaba, Türkiye\'nin Seul Büyükelçiliğinden İbrahim Yılmaz.'],['확인 후 회신 부탁드립니다.','Kontrol edip dönüş yapar mısınız?'],['관련 자료를 이메일로 보내 주시면 감사하겠습니다.','İlgili belgeleri e-postayla gönderirseniz memnun oluruz.']]]
];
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
 const adding = name === 'gorevler' && new URLSearchParams(location.hash.split('?')[1]).has('yeni');
 const list=d.kind==='links'?'<div class="life-list">'+links.map(([k,ad,ac,url])=>'<a class="life-row life-logo" href="'+esc(url)+'" target="_blank" rel="noopener noreferrer">'+((window.TAMGA&&window.TAMGA.logo)?window.TAMGA.logo(k,36):'')+'<span class="ll-ad"><b>'+esc(ad)+'</b><small>'+esc(ac)+'</small></span><span aria-hidden="true">↗</span></a>').join('')+'</div>':
 '<div class="life-list">'+(items.length?items.map(item=>'<div class="life-row'+(item.done?' is-done':'')+'"><label><input type="checkbox" data-life-check="'+esc(name)+'" data-id="'+esc(item.id)+'" '+(item.done?'checked':'')+'><span>'+esc(item.title)+'</span></label><button type="button" data-life-remove="'+esc(name)+'" data-id="'+esc(item.id)+'" aria-label="Kaydı sil">×</button></div>').join(''):'<div class="life-empty">Henüz kayıt yok. Aşağıdan ekleyebilirsin.</div>')+'</div>'+
 '<form class="life-add" data-life-form="'+esc(name)+'"><label for="life-new-'+esc(name)+'">Yeni madde</label><div><input id="life-new-'+esc(name)+'" name="title" maxlength="160" required placeholder="Yapılacak iş veya kontrol maddesi"><button type="submit">Ekle</button></div></form>';
 return '<section class="life-page"><div class="life-head"><div class="life-glyph" aria-hidden="true">'+esc(d.icon)+'</div><div><h1>'+esc(d.title)+'</h1><p>'+esc(d.sub)+'</p></div></div>'+(adding ? '<form class="life-add" data-life-form="gorevler"><label for="life-quick-title">Yeni görev</label><div><input id="life-quick-title" name="title" maxlength="160" required><button type="submit">Kaydet</button></div></form>' : list)+
 (name==='saglik'?'<p class="life-note">Sağlık kayıtlarını, tanıları ve ilaç ayrıntılarını bu listede saklama. Bu alan şifreli sağlık dosyası değildir.</p>':'')+
 (name==='dogum'?'<p class="life-note">Genel bir kontrol listesidir; süreler ve belgeler değişebilir. Her adımı konsolosluk birimi, kurumun ve hastaneyle teyit et.</p>':'')+
 (name==='belgeler'?'<p class="life-note">Belge dosyaları, kimlik numaraları veya gizli içerikler burada tutulmaz. Yalnızca kontrol maddeleri kaydedilir.</p>':'')+
 (name==='kore'?'<h2 class="life-sub">Acil ve yardım hatları</h2><div class="life-list">'+hotlines.map(([n,l])=>'<a class="life-row life-tel" href="tel:'+n+'"><span><b>'+n+'</b> '+esc(l)+'</span><span aria-hidden="true">Ara</span></a>').join('')+'</div>'+'<h2 class="life-sub">Pratik bilgiler</h2>'+tips.map(([g,list])=>'<details class="life-phrases"><summary>'+esc(g)+'</summary><ul class="life-tips">'+list.map(t=>'<li>'+esc(t)+'</li>').join('')+'</ul></details>').join('')+'<h2 class="life-sub">Korece mesaj kalıpları</h2><p class="life-note">Dokununca Korece metin kopyalanır; ○ işaretli yerleri kendi bilginle değiştir.</p>'+phrases.map(([g,list])=>'<details class="life-phrases"><summary>'+esc(g)+'</summary>'+list.map(([ko,tr])=>'<button type="button" class="life-phrase" data-life-copy="'+esc(ko)+'"><span lang="ko">'+esc(ko)+'</span><small>'+esc(tr)+'</small></button>').join('')+'</details>').join(''):'')+
 (d.kind==='links'?'<p class="life-note">Bağlantılar ilgili resmî veya üçüncü taraf siteleri açar; uygulama bu sitelerin içeriğini yönetmez.</p>':'<p class="life-note">Kontrol listesi yalnızca bu cihazdaki uygulama verilerinde saklanır. Uygulama kaldırılırsa silinebilir; şifreli depolama değildir.</p>')+
 '</section>';
}
function rerender(){if(window.bjkRender)window.bjkRender()}
document.addEventListener('submit',e=>{const form=e.target.closest('form[data-life-form]');if(!form)return;e.preventDefault();const name=form.dataset.lifeForm;const title=(new FormData(form).get('title')||'').toString().trim();if(!defs[name]||!title)return;const items=get(name);items.push({id:'item-'+Date.now()+'-'+Math.random().toString(36).slice(2,7),title,done:false});if(save(name,items)){if(form.querySelector('#life-quick-title'))window.bjkNavigate('ajanda/gorevler');else rerender();}else alert('Kayıt yapılamadı. Cihaz depolamasını kontrol et.');});
document.addEventListener('change',e=>{const input=e.target.closest('input[data-life-check]');if(!input)return;const name=input.dataset.lifeCheck;const items=get(name);const item=items.find(x=>x.id===input.dataset.id);if(item){item.done=input.checked;save(name,items);rerender();}});
document.addEventListener('click',e=>{const btn=e.target.closest('button[data-life-remove]');if(!btn)return;const name=btn.dataset.lifeRemove;save(name,get(name).filter(x=>x.id!==btn.dataset.id));rerender();});
document.addEventListener('click',e=>{const b=e.target.closest('[data-life-copy]');if(!b)return;const t=b.dataset.lifeCopy;const done=()=>{b.classList.add('is-copied');setTimeout(()=>b.classList.remove('is-copied'),1200)};if(navigator.clipboard&&navigator.clipboard.writeText)navigator.clipboard.writeText(t).then(done,()=>{});else{const a=document.createElement('textarea');a.value=t;document.body.appendChild(a);a.select();try{document.execCommand('copy');done()}catch(_){}a.remove()}});
window.TAMGA=window.TAMGA||{};window.TAMGA.life=view;
})();
