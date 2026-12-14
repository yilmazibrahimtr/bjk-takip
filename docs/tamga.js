/* TAMGA açılış ekranı: amblem mühür gibi basılır, ardından yazı belirir. */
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
  // 2.34: açılış yalnız iki katman (amblem + yazı) ve yalnız transform/opacity ile canlanır; uygulama
  // betikleri yüklenirken ana iş parçacığı meşgul olsa da animasyon ekran kartında akıcı sürer.
  // (Eski 61 parçalı birleşme ve parlama efekti telefonda takılıyordu.)
  splash.classList.add(short ? 'is-static' : 'is-stamping');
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
  window.setTimeout(dismiss,short ? 900 : 2300);
})();
