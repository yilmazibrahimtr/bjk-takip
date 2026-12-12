/* BÖRÜ baloncuğu: her ekranda sürüklenebilir yüzen düğme.
   Dokun → BÖRÜ · uzun bas → hızlı yazı girişi · sürükle → bırakınca en yakın kenara yaslanır, konum saklanır.
   Onay bekleyen sayısı rozette. Klavye, pencere ya da BÖRÜ ekranı açıkken gizlenir; boşta saydamlaşır, kaydırırken küçülür. */
(function (root) {
  'use strict';
  const doc = root.document;
  const tamga = root.TAMGA ||= {};
  const ANAHTAR = 'tamga:baloncuk:v1';
  const ESIK = 8, UZUN = 550, BOYUT = 58, KENAR = 12, BOSTA = 3500;
  let el, rozet, konum = { kenar: 'sag', oran: null }, rotaGizli = false, klavye = false, pencere = false;
  let basla = null, surukle = false, uzunBasti = false, uzunZaman, bostaZaman, kaydirZaman, sayi = 0;

  function oku() { try { const k = JSON.parse(root.localStorage.getItem(ANAHTAR) || 'null'); if (k && ['sag', 'sol'].includes(k.kenar)) konum = k; } catch { /* varsayılan */ } }
  function sakla() { try { root.localStorage.setItem(ANAHTAR, JSON.stringify(konum)); } catch { /* isteğe bağlı */ } }

  // Dikey sınırlar: üst çubuğun altı ile alt menünün üstü arası
  function sinirlar() {
    const ust = (doc.querySelector('header.kabuk-ust')?.getBoundingClientRect().bottom || 0) + 8;
    const nav = doc.getElementById('merkez-nav');
    const navUst = nav && root.getComputedStyle(nav).display !== 'none' ? nav.getBoundingClientRect().top : root.innerHeight - 12;
    const alt = Math.max(ust + BOYUT, navUst - BOYUT - 10);
    return { ust, alt, sag: root.innerWidth - BOYUT - KENAR, sol: KENAR };
  }
  function yerlestir(animasyon = true) {
    if (!el) return;
    const s = sinirlar();
    const y = konum.oran == null ? s.alt : s.ust + Math.min(1, Math.max(0, konum.oran)) * (s.alt - s.ust);
    el.classList.toggle('boru-balon-kayar', animasyon);
    el.style.transform = `translate3d(${konum.kenar === 'sol' ? s.sol : s.sag}px, ${Math.round(y)}px, 0)`;
  }
  function gorunurluk() {
    if (!el) return;
    el.hidden = rotaGizli || klavye || pencere;
  }
  function uyan() {
    el?.classList.remove('boru-balon-dinlen');
    clearTimeout(bostaZaman);
    bostaZaman = setTimeout(() => el?.classList.add('boru-balon-dinlen'), BOSTA);
  }
  function ac() { root.bjkNavigate ? root.bjkNavigate('ekle') : (root.location.hash = 'ekle'); }
  function hizli() {
    try { root.Android?.haptic?.(); } catch { /* isteğe bağlı */ }
    if (tamga.boruMotor?.eylem) tamga.boruMotor.eylem('boru-yazi'); else ac();
  }

  function kur() {
    if (el || !doc?.body) return;
    oku();
    el = doc.createElement('button');
    el.type = 'button';
    el.id = 'boru-baloncuk';
    el.className = 'boru-balon';
    el.setAttribute('aria-label', 'BÖRÜ: belge, fotoğraf ya da yazı ver; okusun ve işlesin. Uzun basınca hızlı yazı.');
    el.innerHTML = '<img src="img/simge/bilge.webp" alt="" width="40" height="40" draggable="false"><span class="boru-balon-rozet" hidden></span>';
    rozet = el.querySelector('.boru-balon-rozet');
    doc.body.appendChild(el);
    yerlestir(false);
    gorunurluk();
    uyan();

    el.addEventListener('pointerdown', e => {
      if (e.button !== 0) return;
      basla = { x: e.clientX, y: e.clientY, ox: el.getBoundingClientRect().left, oy: el.getBoundingClientRect().top };
      surukle = false; uzunBasti = false;
      el.setPointerCapture?.(e.pointerId);
      uyan();
      clearTimeout(uzunZaman);
      uzunZaman = setTimeout(() => { if (!surukle && basla) { uzunBasti = true; hizli(); } }, UZUN);
    });
    el.addEventListener('pointermove', e => {
      if (!basla) return;
      const dx = e.clientX - basla.x, dy = e.clientY - basla.y;
      if (!surukle && Math.hypot(dx, dy) > ESIK) { surukle = true; clearTimeout(uzunZaman); el.classList.add('boru-balon-tut'); }
      if (!surukle) return;
      const s = sinirlar();
      const x = Math.min(s.sag, Math.max(s.sol, basla.ox + dx)), y = Math.min(s.alt, Math.max(s.ust, basla.oy + dy));
      el.classList.remove('boru-balon-kayar');
      el.style.transform = `translate3d(${Math.round(x)}px, ${Math.round(y)}px, 0)`;
    });
    const bitir = (e, iptal) => {
      clearTimeout(uzunZaman);
      if (!basla) return;
      if (surukle) {
        const r = el.getBoundingClientRect(), s = sinirlar();
        konum = { kenar: r.left + BOYUT / 2 < root.innerWidth / 2 ? 'sol' : 'sag', oran: (Math.min(s.alt, Math.max(s.ust, r.top)) - s.ust) / Math.max(1, s.alt - s.ust) };
        sakla();
        el.classList.remove('boru-balon-tut');
        yerlestir(true);
      } else if (!iptal && !uzunBasti) ac();
      basla = null;
      // sürükleme ya da uzun basma sonrası gelen tıklama BÖRÜ'yü ikinci kez açmasın
      el.dataset.yut = '1'; setTimeout(() => { delete el.dataset.yut; }, 350);
      uyan();
    };
    el.addEventListener('pointerup', e => bitir(e, false));
    el.addEventListener('pointercancel', e => bitir(e, true));
    el.addEventListener('click', e => { e.preventDefault(); if (!el.dataset.yut && e.detail === 0) ac(); }); // klavye ile Enter/Boşluk
    el.addEventListener('contextmenu', e => e.preventDefault());

    root.addEventListener('resize', () => yerlestir(false));
    root.addEventListener('orientationchange', () => setTimeout(() => yerlestir(false), 250));
    root.addEventListener('scroll', () => {
      if (!el || el.hidden) return;
      el.classList.add('boru-balon-kucuk');
      clearTimeout(kaydirZaman);
      kaydirZaman = setTimeout(() => { el.classList.remove('boru-balon-kucuk'); uyan(); }, 700);
    }, { passive: true });
    // Klavye açıkken gizle
    const yaziAlani = t => t?.matches?.('input:not([type=checkbox]):not([type=radio]):not([type=button]):not([type=submit]):not([type=file]), textarea, select, [contenteditable="true"]');
    doc.addEventListener('focusin', e => { if (yaziAlani(e.target)) { klavye = true; gorunurluk(); } });
    doc.addEventListener('focusout', () => setTimeout(() => { klavye = yaziAlani(doc.activeElement); gorunurluk(); }, 120));
    root.visualViewport?.addEventListener('resize', () => { klavye = root.visualViewport.height < root.innerHeight * 0.72 || yaziAlani(doc.activeElement); gorunurluk(); });
    // Pencere / modal açıkken gizle
    setInterval(() => {
      const acik = Boolean(doc.querySelector('dialog[open], [role="dialog"]:not([hidden]), [aria-modal="true"]:not([hidden]), .tamga-muhur'));
      if (acik !== pencere) { pencere = acik; gorunurluk(); }
    }, 800);
    root.addEventListener('tamga:onay-sayisi', e => sayiYaz(+e.detail || 0));
  }
  function sayiYaz(n) {
    sayi = n;
    if (!rozet) return;
    rozet.hidden = !(n > 0);
    rozet.textContent = n > 99 ? '99+' : String(n);
    el.setAttribute('aria-label', `BÖRÜ${n > 0 ? `, ${n} kayıt onay bekliyor` : ''}: belge, fotoğraf ya da yazı ver; okusun ve işlesin. Uzun basınca hızlı yazı.`);
  }
  function rota(view) {
    kur();
    rotaGizli = ['ekle', 'bilge'].includes(view);
    gorunurluk();
    if (!rotaGizli) yerlestir(false);
  }

  tamga.boruBaloncuk = { rota, sayi: sayiYaz, kur };
  if (doc) { if (doc.readyState === 'loading') doc.addEventListener('DOMContentLoaded', kur); else kur(); }
})(typeof window !== 'undefined' ? window : globalThis);
