/* TAMGA launch screen. No dependencies or personal-data access. */
(function(){
  const splash=document.getElementById('tamga-splash');
  if(!splash)return;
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
