/* TAMGA launch screen. No dependencies or personal-data access. */
(function(){
  function imageError(image) {
    if (image?.tagName !== 'IMG') return;
    if (image.dataset.imageError === 'remove') image.remove();
    if (image.dataset.imageError === 'hide') image.style.visibility = 'hidden';
  }
  document.addEventListener('error', event => imageError(event.target), true);
  const splash=document.getElementById('tamga-splash');
  if(!splash)return;
  const mark=splash.querySelector('img[data-image-error]');
  if(mark?.complete&&!mark.naturalWidth)imageError(mark);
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
  const reduced=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  window.setTimeout(dismiss,reduced?500:3200);
})();
