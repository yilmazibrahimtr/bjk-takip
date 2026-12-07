/* TAMGA açılış ekranı ve görsel yedekleri. */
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
  if(!splash)return;
  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const skip = document.getElementById('tamga-skip');
  function dismiss() {
    if (splash.classList.contains('is-hidden')) return;
    splash.classList.add('is-hidden');
    splash.setAttribute('aria-hidden', 'true');
    if (skip) skip.disabled = true;
    window.setTimeout(() => splash.remove(), 240);
  }
  skip?.addEventListener('click', dismiss);
  window.setTimeout(dismiss, reduced ? 680 : 950);
})();
