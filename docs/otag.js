/* OTAĞ dashboard: links only to existing modules; never reads or stores sensitive data. */
(function(){
  'use strict';
  const sections=[
    {title:'Spor merkezi',subtitle:'Beşiktaş futbol ve basketbol',items:[['Futbol','f-maclar','⚽'],['Basketbol','b-maclar','🏀'],['Fikstür','f-fikstur','📅'],['Puan durumu','f-puan','🏆']]},
    {title:'Günlük yaşam',subtitle:'Kişisel araçların tek yerde',items:[['Ajanda','ajanda','🗓️'],['Finans','finans','₩'],['Garaj','arac','🚙'],['Notlar','notlar','✎']]},
    {title:'Yaşam merkezi',subtitle:'Yeni kişisel araçlar',items:[['Görevlerim','gorevler','✓'],['Belge Merkezi','belgeler','▤'],['SEYİR · Seyahatlerim','seyahat','✈'],['Kore Rehberim','kore','⌖'],['Sağlık Merkezi','saglik','✚']]},
    {title:'Bilgi ve arşiv',subtitle:'Mevcut bölümlere hızlı erişim',items:[['Gündem','gundem','◈'],['Kasa','kasa','▣']]}
  ];
  const safe=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  window.TAMGA=window.TAMGA||{};
  window.TAMGA.otag=function(){
    const date=new Intl.DateTimeFormat('tr-TR',{weekday:'long',day:'numeric',month:'long',year:'numeric'}).format(new Date());
    return '<section class="otag-home" aria-label="OTAĞ ana ekranı">'+
      '<div class="otag-hero"><div class="otag-eyebrow">TAMGA / KİŞİSEL MERKEZ</div><h1>OTAĞ</h1><p>Geçmişin mührü, geleceğin imzası.</p><div class="otag-date">'+safe(date)+'</div></div>'+
      sections.map(section=>'<section class="otag-section"><div class="otag-section-heading"><h2>'+safe(section.title)+'</h2><p>'+safe(section.subtitle)+'</p></div><div class="otag-grid">'+
        section.items.map(([label,route,icon])=>'<button type="button" class="otag-tile" data-go="'+safe(route)+'"><span class="otag-tile-icon" aria-hidden="true">'+safe(icon)+'</span><span class="otag-tile-label">'+safe(label)+'</span><span class="otag-tile-arrow" aria-hidden="true">↗</span></button>').join('')+
        '</div></section>').join('')+
      '<p class="otag-footnote">Yeni bölümler kontrol listeleri ve hızlı erişim sağlar. Hassas verilerini şifrelenmemiş listelere yazma.</p></section>';
  };
})();
