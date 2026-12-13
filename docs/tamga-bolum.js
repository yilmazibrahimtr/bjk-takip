/* TAMGA · Bölüm kabuğu (2.7)
   Alt menü yok: sol üstteki TAMGA amblemine basınca (ya da ekranın sol kenarından kaydırınca)
   soldan çekmece açılır. Her bölüm başlık, alt başlıkları içeriden girintili sıralanır.
   BÖRÜ menüde değil, sürüklenebilir baloncukta (docs/boru-baloncuk.js). */
(function (root) {
  'use strict';
  const BOLUMLER = [
    { k: 'otag', ad: 'OTAĞ', git: 'otag', simge: 'img/otag-v30/otag-diorama.webp',
      sekme: [['otag', 'Bugün'], ['ajanda', 'Vakanüvis'], ['gundem', 'Ahval'], ['ulak', 'Ulak'], ['spor', 'Serencebey']] },
    { k: 'defterdar', ad: 'DEFTERDAR', git: 'finans', simge: 'img/simge/finans.webp',
      sekme: [['finans', 'Hazine'], ['arac', 'Garaj']] },
    { k: 'ocak', ad: 'OCAK', git: 'saglik', simge: 'img/simge/saglik.webp',
      sekme: [['saglik', 'Sağlık'], ['ocak', 'Aile']] },
    { k: 'yurt', ad: 'YURT', git: 'kunye/meslek', simge: 'img/simge/kunye.webp',
      sekme: [['kunye/ogrenim', 'Öğrenim'], ['kunye/rutbe', 'Rütbeler'], ['kunye/meslek', 'Görev ve atamalar'], ['kunye/yerler', 'Görev yerleri'],
        ['kunye/gorevler', 'Yurt dışı ve özel görevler'], ['kunye/egitimler', 'Aldığım eğitimler'], ['kunye/verdigim', 'Verdiğim eğitimler'],
        ['kunye/koordinator', 'Koordinatörlükler'], ['kunye/toplantilar', 'Katıldığım toplantılar'], ['akis?gorunum=yasam', 'Yaşam akışı'], ['kunye/devlet', 'Devlet kapısı'], ['seyahat', 'Seyir'], ['kasa', 'Kasa'], ['notlar', 'Notlar']] },
  ];
  // Alt başlık simgeleri (TAMGA 3B simge seti, hub.art)
  const SIMGE = { otag: 'otag', ajanda: 'ajanda', gundem: 'gundem', ulak: 'ulak', spor: 'spor', finans: 'finans', arac: 'arac', saglik: 'saglik', ocak: 'ocak',
    'akis?gorunum=yasam': 'kunye', seyahat: 'seyahat', kasa: 'kasa', notlar: 'notlar' };
  const RUTBE_SIMGE = { 'kunye/rutbe': 'img/rutbe/baskomiser.png' };
  // YURT alt başlıklarının 3B simgeleri (img/yurt, scripts/simge3d ile işlendi)
  const YURT_SIMGE = { 'kunye/ogrenim': 'ogrenim', 'kunye/meslek': 'atama', 'kunye/yerler': 'yerler', 'kunye/gorevler': 'yurtdisi', 'kunye/egitimler': 'aldigim',
    'kunye/verdigim': 'verdigim', 'kunye/koordinator': 'koordinator', 'kunye/toplantilar': 'toplanti', 'akis?gorunum=yasam': 'akis', 'kunye/devlet': 'devlet' };
  const MODUL = { gorevler: 'ajanda', belgeler: 'kasa', kore: 'notlar', akis: 'akis?gorunum=yasam', kunye: 'kunye/meslek' };
  const SPOR = new Set(['spor', 'sporhaber', 'sporxtakibi']);
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  let son = 'otag', aktifRota = 'otag';

  // Etkin rota: kunye/rutbe gibi alt bölümler hash'ten okunur
  function rotaOf(view, sport) {
    if (sport || SPOR.has(view)) return 'spor';
    const h = String(root.location?.hash || '').slice(1).split('?')[0];
    if (view === 'kunye' && /^kunye\/[a-z-]+$/.test(h)) {
      const r = BOLUMLER[3].sekme.find(([x]) => x === h);
      return r ? h : 'kunye/meslek';
    }
    return MODUL[view] || view;
  }
  function bolumOf(view, sport) {
    const m = rotaOf(view, sport);
    const b = BOLUMLER.find(x => x.sekme.some(([r]) => r === m));
    if (b) son = b.k;
    else if (!['ekle', 'bilge', 'ara', 'ayarlar', 'moduller', 'baglantilar', 'paylasim'].includes(view)) son = 'otag';
    return son;
  }

  const simgeHtml = rota => {
    if (RUTBE_SIMGE[rota]) return `<img src="${RUTBE_SIMGE[rota]}" alt="" width="14" height="26" decoding="async" class="cekmece-rutbe">`;
    if (YURT_SIMGE[rota]) return `<img src="img/yurt/${YURT_SIMGE[rota]}.webp" alt="" width="26" height="26" decoding="async">`;
    const k = SIMGE[rota] || (rota.startsWith('kunye/') ? 'kunye' : rota.split(/[/?]/)[0]);
    return root.TAMGA.hub?.art?.(k) || root.TAMGA.hub?.routeArt?.(rota) || '';
  };
  function agac() {
    return BOLUMLER.map(b => `<section class="cekmece-bolum" data-cekmece-bolum="${b.k}">
      <button type="button" class="cekmece-ana" data-go="${esc(b.git)}"><img src="${b.simge}" alt="" width="34" height="34" decoding="async"><span>${esc(b.ad)}</span></button>
      <div class="cekmece-alt" role="list">${b.sekme.map(([r, ad]) => `<button type="button" role="listitem" data-go="${esc(r)}" data-cekmece-rota="${esc(r)}"><span class="cekmece-simge" aria-hidden="true">${simgeHtml(r)}</span><span>${esc(ad)}</span></button>`).join('')}</div></section>`).join('')
      + `<section class="cekmece-bolum cekmece-boru"><button type="button" class="cekmece-ana" data-go="ekle"><img src="img/simge/bilge.webp" alt="" width="34" height="34" decoding="async"><span>BÖRÜ</span></button>
      <div class="cekmece-alt"><button type="button" data-go="ekle"><span class="cekmece-simge" aria-hidden="true">${root.TAMGA.hub?.art?.('bilge') || ''}</span><span>Belge ver</span></button><button type="button" data-go="bilge/arama"><span class="cekmece-simge" aria-hidden="true">${root.TAMGA.hub?.art?.('bilge') || ''}</span><span>BÖRÜ’ye sor</span></button></div></section>`;
  }

  // ── Çekmece ──
  const doc = () => root.document;
  const cekmece = () => doc().getElementById('tamga-cekmece');
  function olustur() {
    if (cekmece()) return cekmece();
    doc().body.insertAdjacentHTML('beforeend', `<div id="tamga-cekmece" class="cekmece" hidden>
      <div class="cekmece-perde" data-cekmece-kapat></div>
      <nav class="cekmece-panel" aria-label="TAMGA menüsü" tabindex="-1">
        <div class="cekmece-ust"><button type="button" class="cekmece-marka" data-go="otag"><img src="icon-192.png?v=2" alt="" width="36" height="36"><b>TAMGA</b></button>
          <button type="button" class="cekmece-x" data-cekmece-kapat aria-label="Menüyü kapat">×</button></div>
        <div class="cekmece-agac"></div>
        <div class="cekmece-dip"><button type="button" data-go="ara"><span class="kabuk-isaret kabuk-ara" aria-hidden="true"></span>Ara</button><button type="button" data-cekmece-ayar><span class="kabuk-isaret kabuk-ayar" aria-hidden="true"></span>Ayarlar</button></div>
      </nav></div>`);
    const c = cekmece();
    c.addEventListener('click', e => {
      if (e.target.closest('[data-cekmece-kapat]')) { kapat(); return; }
      if (e.target.closest('[data-cekmece-ayar]')) { kapat(); doc().getElementById('gear')?.click(); return; }
      if (e.target.closest('[data-go]')) kapat();
    });
    // Panelde sola kaydır → kapat
    let x0 = null;
    c.addEventListener('touchstart', e => { x0 = e.touches[0].clientX; }, { passive: true });
    c.addEventListener('touchend', e => { if (x0 != null && x0 - e.changedTouches[0].clientX > 70) kapat(); x0 = null; }, { passive: true });
    return c;
  }
  function isaretleCekmece() {
    const c = cekmece(); if (!c) return;
    for (const b of c.querySelectorAll('[data-cekmece-rota]')) { if (b.dataset.cekmeceRota === aktifRota) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); }
    for (const s of c.querySelectorAll('[data-cekmece-bolum]')) s.classList.toggle('cekmece-etkin', s.dataset.cekmeceBolum === son);
  }
  function ac() {
    const c = olustur();
    c.querySelector('.cekmece-agac').innerHTML = agac();
    isaretleCekmece();
    c.hidden = false;
    root.requestAnimationFrame?.(() => { c.classList.add('acik'); c.querySelector('[aria-current]')?.scrollIntoView?.({ block: 'center' }); });
    doc().body.classList.add('cekmece-acik');
    for (const b of doc().querySelectorAll('[data-cekmece-ac]')) b.setAttribute('aria-expanded', 'true');
  }
  function kapat() {
    const c = cekmece();
    if (!c || c.hidden) return false;
    c.classList.remove('acik');
    doc().body.classList.remove('cekmece-acik');
    for (const b of doc().querySelectorAll('[data-cekmece-ac]')) b.setAttribute('aria-expanded', 'false');
    setTimeout(() => { if (!c.classList.contains('acik')) c.hidden = true; }, 220);
    return true;
  }
  const acikMi = () => !!cekmece() && !cekmece().hidden;

  function kur() {
    // Alt menü kalktı: eski dok gizlenir
    const nav = doc().getElementById('merkez-nav');
    if (nav) { nav.hidden = true; nav.innerHTML = ''; nav.dataset.bolum = '1'; }
    doc().body.classList.add('cekmeceli');
    const kenar = doc().querySelector('.kabuk-kenar .kabuk-ana');
    if (kenar && !kenar.dataset.bolum) { kenar.dataset.bolum = '1'; kenar.innerHTML = ''; kenar.classList.add('cekmece-agac'); }
    // Amblem çekmeceyi açar
    for (const b of doc().querySelectorAll('[data-merkez-menu], .kabuk-mobil-menu, .kabuk-amblem-dugme')) {
      b.removeAttribute('data-merkez-menu'); b.removeAttribute('aria-haspopup'); delete b.dataset.go;
      b.setAttribute('aria-controls', 'tamga-cekmece'); b.setAttribute('aria-expanded', 'false'); b.setAttribute('aria-label', 'TAMGA menüsünü aç');
      b.dataset.cekmeceAc = '1';
    }
    if (!doc().documentElement.dataset.cekmeceDinle) {
      doc().documentElement.dataset.cekmeceDinle = '1';
      doc().addEventListener('click', e => {
        const b = e.target.closest('[data-cekmece-ac]');
        if (!b) return;
        e.preventDefault(); e.stopImmediatePropagation();
        acikMi() ? kapat() : ac();
      }, true);
      doc().addEventListener('keydown', e => { if (e.key === 'Escape' && kapat()) e.preventDefault(); });
      // Sol kenardan sağa kaydır → aç
      let bas = null;
      doc().addEventListener('touchstart', e => { const t = e.touches[0]; bas = !acikMi() && t.clientX < 22 ? { x: t.clientX, y: t.clientY } : null; }, { passive: true });
      doc().addEventListener('touchend', e => { if (!bas) return; const t = e.changedTouches[0]; if (t.clientX - bas.x > 60 && Math.abs(t.clientY - bas.y) < 60) ac(); bas = null; }, { passive: true });
    }
    // Eski "Ekle" düğmesi arama simgesine dönüşür
    const ekle = doc().querySelector('.kabuk-ust-ekle');
    if (ekle && !ekle.dataset.bolum) {
      ekle.dataset.bolum = '1'; ekle.dataset.go = 'ara'; ekle.classList.remove('kabuk-ust-ekle'); ekle.classList.add('bolum-ara');
      ekle.setAttribute('aria-label', 'Ara'); ekle.innerHTML = '<span class="kabuk-isaret kabuk-ara" aria-hidden="true"></span>';
    }
    doc().getElementById('bolum-sekme')?.remove();
  }

  // Kullanım istatistiği (yalnız bu cihazda; OTAĞ › Sık kullanılanlar için). 30 günlük yarı ömürle zayıflar.
  const KUL = 'tamga:kullanim:v1', YOK = new Set(['otag', 'ekle', 'bilge', 'ara', 'ayarlar', 'moduller', 'baglantilar', 'paylasim']);
  function kullanimYaz(rota) {
    if (!rota || YOK.has(rota.split(/[/?]/)[0])) return;
    try {
      const o = JSON.parse(root.localStorage.getItem(KUL) || '{}'), now = Date.now(), x = o[rota] || { p: 0, t: now };
      if (now - x.t < 4000) return;
      x.p = x.p * Math.pow(0.5, (now - x.t) / (30 * 864e5)) + 1; x.t = now; o[rota] = x;
      root.localStorage.setItem(KUL, JSON.stringify(o));
    } catch (e) { /* depolama yok */ }
  }
  function enCok(n = 6) {
    let o = {}; try { o = JSON.parse(root.localStorage.getItem(KUL) || '{}'); } catch (e) { o = {}; }
    const now = Date.now();
    return Object.entries(o).map(([r, x]) => [r, x.p * Math.pow(0.5, (now - x.t) / (30 * 864e5))]).filter(([, p]) => p >= 1.5).sort((a, b) => b[1] - a[1]).slice(0, n).map(([r]) => r);
  }
  const ETIKET = new Map(BOLUMLER.flatMap(b => b.sekme));
  // Etiket: menü adı; alt bölümde "Bölüm · alt başlık"; spor sayfalarında Futbol/Basketbol
  function etiket(rota) {
    if (ETIKET.has(rota)) return ETIKET.get(rota);
    const [m, alt] = String(rota).split(/[/?]/);
    if (/^f-/.test(m)) return 'Futbol';
    if (/^b-/.test(m)) return 'Basketbol';
    const bas = ETIKET.get(m) || ETIKET.get(MODUL[m]) || m;
    const altAd = alt && root.TAMGA.contentPlan?.modules?.[m]?.sections?.[alt]?.[0];
    return altAd ? `${bas} · ${altAd}` : bas;
  }
  function isaretle(view, sport) {
    kur();
    son = bolumOf(view, sport);
    aktifRota = rotaOf(view, sport);
    kullanimYaz(SPOR.has(view) ? 'spor' : String(root.location?.hash || '').slice(1).split('?')[0] || aktifRota);
    // Geniş ekranda kenar çubuğu aynı ağacı gösterir
    const kenar = doc().querySelector('.kabuk-kenar .kabuk-ana');
    if (kenar && !kenar.children.length) kenar.innerHTML = agac();
    if (kenar) for (const b of kenar.querySelectorAll('[data-cekmece-rota]')) { if (b.dataset.cekmeceRota === aktifRota) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current'); }
    isaretleCekmece();
    root.TAMGA.boruBaloncuk?.rota(view);
  }

  root.TAMGA ||= {};
  root.TAMGA.bolum = { BOLUMLER, bolumOf, isaretle, kur, rotaOf, enCok, etiket, simgeHtml };
  root.TAMGA.cekmece = { ac, kapat, acikMi };
  if (root.document?.readyState === 'loading') root.document.addEventListener('DOMContentLoaded', kur); else if (root.document) kur();
})(typeof window !== 'undefined' ? window : globalThis);
