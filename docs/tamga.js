/* TAMGA açılış ekranı: amblem parçaları birleşir, ardından yazı belirir. */
(function(){
  // Yerel görsel yoksa önce depodaki kopyalar denenir, sonra gizlenir/kaldırılır.
  const ROOTS=['https://raw.githubusercontent.com/yilmazibrahimtr/bjk-takip/tamga-development/docs/','https://raw.githubusercontent.com/yilmazibrahimtr/bjk-takip/main/docs/'];
  function imageError(image) {
    if (image?.tagName !== 'IMG') return;
    const m=/(?:^|\/)(img\/[^?#]+)$/.exec(image.getAttribute('src')||''), n=+(image.dataset.fb||0);
    if (m && n < ROOTS.length) { image.dataset.fb=n+1; image.src=ROOTS[n]+m[1]; return; }
    if (image.dataset.imageError === 'remove') image.remove();
    if (image.dataset.imageError === 'hide') image.style.visibility = 'hidden';
  }
  document.addEventListener('error', event => imageError(event.target), true);
  const splash=document.getElementById('tamga-splash');
  if (!splash) return;
  try {
    if (sessionStorage.getItem("tamga:splash:played")) { splash.remove(); return; }
    sessionStorage.setItem("tamga:splash:played", "1");
  } catch { }
  splash.hidden = false;
  splash.querySelectorAll('img[data-image-error]').forEach(img=>{ if(img.complete&&!img.naturalWidth)imageError(img); });
  const short = Boolean(location.hash) || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  // Amblemin dolu bölgelerini kaplayan üçgen parçalar (9×9 ızgara, saydam parçalar ayıklandı).
  const SHARDS=["44.4% 0.0%, 55.6% 11.1%, 44.4% 11.1%", "33.3% 11.1%, 44.4% 11.1%, 44.4% 22.2%", "33.3% 11.1%, 44.4% 22.2%, 33.3% 22.2%", "44.4% 11.1%, 55.6% 11.1%, 44.4% 22.2%", "55.6% 11.1%, 55.6% 22.2%, 44.4% 22.2%", "55.6% 11.1%, 66.7% 22.2%, 55.6% 22.2%", "0.0% 22.2%, 11.1% 22.2%, 11.1% 33.3%", "11.1% 22.2%, 22.2% 22.2%, 11.1% 33.3%", "22.2% 22.2%, 22.2% 33.3%, 11.1% 33.3%", "22.2% 22.2%, 33.3% 22.2%, 33.3% 33.3%", "22.2% 22.2%, 33.3% 33.3%, 22.2% 33.3%", "33.3% 22.2%, 44.4% 22.2%, 33.3% 33.3%", "44.4% 22.2%, 44.4% 33.3%, 33.3% 33.3%", "44.4% 22.2%, 55.6% 22.2%, 55.6% 33.3%", "44.4% 22.2%, 55.6% 33.3%, 44.4% 33.3%", "55.6% 22.2%, 66.7% 22.2%, 55.6% 33.3%", "66.7% 22.2%, 66.7% 33.3%, 55.6% 33.3%", "66.7% 22.2%, 77.8% 22.2%, 77.8% 33.3%", "66.7% 22.2%, 77.8% 33.3%, 66.7% 33.3%", "77.8% 22.2%, 88.9% 22.2%, 77.8% 33.3%", "88.9% 22.2%, 88.9% 33.3%, 77.8% 33.3%", "88.9% 22.2%, 100.0% 22.2%, 100.0% 33.3%", "88.9% 22.2%, 100.0% 33.3%, 88.9% 33.3%", "11.1% 33.3%, 22.2% 33.3%, 22.2% 44.4%", "11.1% 33.3%, 22.2% 44.4%, 11.1% 44.4%", "22.2% 33.3%, 33.3% 33.3%, 22.2% 44.4%", "33.3% 33.3%, 33.3% 44.4%, 22.2% 44.4%", "33.3% 33.3%, 44.4% 33.3%, 44.4% 44.4%", "33.3% 33.3%, 44.4% 44.4%, 33.3% 44.4%", "44.4% 33.3%, 55.6% 33.3%, 44.4% 44.4%", "55.6% 33.3%, 55.6% 44.4%, 44.4% 44.4%", "55.6% 33.3%, 66.7% 33.3%, 66.7% 44.4%", "55.6% 33.3%, 66.7% 44.4%, 55.6% 44.4%", "66.7% 33.3%, 77.8% 33.3%, 66.7% 44.4%", "77.8% 33.3%, 77.8% 44.4%, 66.7% 44.4%", "77.8% 33.3%, 88.9% 33.3%, 88.9% 44.4%", "77.8% 33.3%, 88.9% 44.4%, 77.8% 44.4%", "22.2% 44.4%, 33.3% 44.4%, 33.3% 55.6%", "22.2% 44.4%, 33.3% 55.6%, 22.2% 55.6%", "33.3% 44.4%, 44.4% 44.4%, 33.3% 55.6%", "44.4% 44.4%, 44.4% 55.6%, 33.3% 55.6%", "44.4% 44.4%, 55.6% 44.4%, 55.6% 55.6%", "44.4% 44.4%, 55.6% 55.6%, 44.4% 55.6%", "55.6% 44.4%, 66.7% 44.4%, 55.6% 55.6%", "66.7% 44.4%, 66.7% 55.6%, 55.6% 55.6%", "66.7% 44.4%, 77.8% 44.4%, 77.8% 55.6%", "66.7% 44.4%, 77.8% 55.6%, 66.7% 55.6%", "33.3% 55.6%, 44.4% 55.6%, 44.4% 66.7%", "33.3% 55.6%, 44.4% 66.7%, 33.3% 66.7%", "44.4% 55.6%, 55.6% 55.6%, 44.4% 66.7%", "55.6% 55.6%, 55.6% 66.7%, 44.4% 66.7%", "55.6% 55.6%, 66.7% 55.6%, 66.7% 66.7%", "55.6% 55.6%, 66.7% 66.7%, 55.6% 66.7%", "33.3% 66.7%, 44.4% 66.7%, 33.3% 77.8%", "44.4% 66.7%, 44.4% 77.8%, 33.3% 77.8%", "44.4% 66.7%, 55.6% 66.7%, 55.6% 77.8%", "44.4% 66.7%, 55.6% 77.8%, 44.4% 77.8%", "55.6% 66.7%, 66.7% 66.7%, 55.6% 77.8%", "44.4% 77.8%, 55.6% 77.8%, 44.4% 88.9%", "55.6% 77.8%, 55.6% 88.9%, 44.4% 88.9%", "44.4% 88.9%, 55.6% 88.9%, 55.6% 100.0%"];
  const emblem=document.getElementById('tamga-emblem');
  if (emblem && !short){
    const frag=document.createDocumentFragment();
    // 2.33: her parça yalnız kendi karesi kadar katman (eskiden 61 tam boy katman → telefonda takılma).
    // Arka plan görseli kareye göre kaydırılır; görünüm aynıdır.
    SHARDS.forEach(poly=>{
      const pts=poly.split(',').map(p=>p.trim().split(/\s+/).map(v=>parseFloat(v)/100));
      const xs=pts.map(p=>p[0]), ys=pts.map(p=>p[1]);
      const x=Math.min(...xs), y=Math.min(...ys), w=Math.max(...xs)-x, h=Math.max(...ys)-y;
      if(!(w>0&&h>0))return;
      const pct=v=>(v*100).toFixed(3)+'%';
      const el=document.createElement('span');
      el.className='tamga-shard';
      el.style.left=pct(x); el.style.top=pct(y); el.style.width=pct(w); el.style.height=pct(h);
      el.style.backgroundSize=pct(1/w)+' '+pct(1/h);
      el.style.backgroundPosition=(w<1?pct(x/(1-w)):'0%')+' '+(h<1?pct(y/(1-h)):'0%');
      el.style.clipPath='polygon('+pts.map(p=>pct((p[0]-x)/w)+' '+pct((p[1]-y)/h)).join(', ')+')';
      const ang=Math.random()*Math.PI*2, dist=60+Math.random()*90;
      el.style.setProperty('--dx',(Math.cos(ang)*dist).toFixed(1)+'vmin');
      el.style.setProperty('--dy',(Math.sin(ang)*dist).toFixed(1)+'vmin');
      el.style.setProperty('--r',((Math.random()-.5)*220).toFixed(0)+'deg');
      el.style.setProperty('--d',(Math.random()*.75).toFixed(2)+'s');
      frag.appendChild(el);
    });
    emblem.appendChild(frag);
    splash.classList.add('is-assembling');
  } else splash.classList.add('is-static');
  let dismissed=false;
  function dismiss(){
    if(dismissed)return;
    dismissed=true;
    splash.classList.add('is-hidden');
    splash.setAttribute('aria-hidden','true');
    window.setTimeout(()=>splash.remove(),650);
  }
  const skip=document.getElementById('tamga-skip');
  if(skip)skip.addEventListener('click',dismiss);
  window.setTimeout(dismiss,short ? 900 : 3600);
})();
