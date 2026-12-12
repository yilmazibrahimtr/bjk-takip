/* TAMGA · Beş bölümlü kabuk
   OTAĞ · DEFTERDAR · (+) · OCAK · YURT · SERENCEBEY
   Eski modüller rotalarıyla aynen çalışır; her biri bir bölümün altında sekme olarak görünür. */
(function (root) {
  'use strict';
  const BOLUMLER = [
    { k: 'otag', ad: 'OTAĞ', git: 'otag', simge: 'img/otag-v30/otag-diorama.webp',
      sekme: [['otag', 'Bugün'], ['ajanda', 'Vakanüvis'], ['gundem', 'Ahval'], ['ulak', 'Ulak']] },
    { k: 'defterdar', ad: 'DEFTERDAR', git: 'finans', simge: 'img/simge/finans.webp',
      sekme: [['finans', 'Defterdar'], ['arac', 'Garaj']] },
    { k: 'ocak', ad: 'OCAK', git: 'saglik', simge: 'img/simge/saglik.webp',
      sekme: [['saglik', 'Sağlık'], ['ocak', 'Aile']] },
    { k: 'yurt', ad: 'YURT', git: 'kunye', simge: 'img/simge/kunye.webp',
      sekme: [['kunye', 'Künye'], ['akis?gorunum=yasam', 'Yaşam akışı'], ['seyahat', 'Seyir'], ['kasa', 'Kasa'], ['notlar', 'Notlar']] },
    { k: 'serencebey', ad: 'SERENCEBEY', git: 'spor', simge: 'img/simge/spor.webp', sekme: [] },
  ];
  const MODUL = { gorevler: 'ajanda', belgeler: 'kasa', kore: 'notlar', akis: 'akis?gorunum=yasam' };
  const SPOR = new Set(['spor', 'sporhaber', 'sporxtakibi']);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  let son = 'otag';

  function bolumOf(view, sport) {
    if (sport || SPOR.has(view)) return 'serencebey';
    const m = MODUL[view] || view;
    const b = BOLUMLER.find(x => x.sekme.some(([r]) => r === m));
    if (b) son = b.k;
    else if (!['ekle', 'bilge', 'ara', 'ayarlar', 'moduller', 'baglantilar', 'paylasim'].includes(view)) son = 'otag';
    return son;
  }

  const dugme = b => `<button type="button" data-go="${b.git}" data-bolum="${b.k}"><img src="${b.simge}" alt="" width="30" height="30" decoding="async"><span>${b.ad}</span></button>`;
  function altMenu() {
    // Beş bölüm eşit aralıkla yan yana; BÖRÜ ortada, menünün hemen üstünde yüzer.
    return BOLUMLER.map(dugme).join('') +
      '<button type="button" class="bolum-ekle" data-go="ekle" aria-label="BÖRÜ: fiş, belge, fotoğraf, Excel ve not ekle"><img src="img/simge/bilge.webp" alt="" width="40" height="40" decoding="async"><span>BÖRÜ</span></button>';
  }

  function kur() {
    const nav = root.document.getElementById('merkez-nav');
    if (nav && !nav.dataset.bolum) { nav.innerHTML = altMenu(); nav.dataset.bolum = '1'; nav.setAttribute('aria-label', 'Bölümler'); }
    const kenar = root.document.querySelector('.kabuk-kenar .kabuk-ana');
    if (kenar && !kenar.dataset.bolum) { kenar.innerHTML = BOLUMLER.map(dugme).join(''); kenar.dataset.bolum = '1'; }
    // Amblem artık menü açmaz, OTAĞ'a götürür
    for (const b of root.document.querySelectorAll('[data-merkez-menu]')) {
      b.removeAttribute('data-merkez-menu'); b.removeAttribute('aria-haspopup'); b.removeAttribute('aria-controls'); b.removeAttribute('aria-expanded');
      b.dataset.go = 'otag'; b.setAttribute('aria-label', 'OTAĞ');
    }
    // Üst çubuktaki Ekle yerine küçük arama simgesi (Ekle alt menünün ortasında)
    const ekle = root.document.querySelector('.kabuk-ust-ekle');
    if (ekle && !ekle.dataset.bolum) {
      ekle.dataset.bolum = '1'; ekle.dataset.go = 'ara'; ekle.classList.remove('kabuk-ust-ekle'); ekle.classList.add('bolum-ara');
      ekle.setAttribute('aria-label', 'Ara'); ekle.innerHTML = '<span class="kabuk-isaret kabuk-ara" aria-hidden="true"></span>';
    }
    if (!root.document.getElementById('bolum-sekme')) {
      root.document.querySelector('header.kabuk-ust')?.insertAdjacentHTML('afterend', '<nav id="bolum-sekme" class="bolum-sekme" aria-label="Bölüm sekmeleri" hidden></nav>');
    }
  }

  function isaretle(view, sport) {
    kur();
    const k = bolumOf(view, sport), b = BOLUMLER.find(x => x.k === k);
    for (const d of root.document.querySelectorAll('[data-bolum]')) {
      if (d.tagName !== 'BUTTON') continue;
      if (d.dataset.bolum === k && !['ekle', 'bilge'].includes(view)) d.setAttribute('aria-current', 'page'); else d.removeAttribute('aria-current');
    }
    const ek = root.document.querySelector('#merkez-nav .bolum-ekle');
    if (ek) { if (view === 'ekle' || view === 'bilge') ek.setAttribute('aria-current', 'page'); else ek.removeAttribute('aria-current'); }
    const sek = root.document.getElementById('bolum-sekme');
    if (!sek) return;
    const m = MODUL[view] || view;
    sek.hidden = !b || b.sekme.length < 2 || ['ekle', 'bilge', 'ara', 'ayarlar'].includes(view);
    sek.innerHTML = b ? b.sekme.map(([r, ad]) => `<button type="button" data-go="${esc(r)}"${r === m ? ' aria-current="page"' : ''}>${esc(ad)}</button>`).join('') : '';
    sek.querySelector('[aria-current]')?.scrollIntoView?.({ block: 'nearest', inline: 'center' });
  }

  root.TAMGA ||= {};
  root.TAMGA.bolum = { BOLUMLER, bolumOf, isaretle, kur };
  if (root.document?.readyState === 'loading') root.document.addEventListener('DOMContentLoaded', kur); else kur();
})(typeof window !== 'undefined' ? window : globalThis);
