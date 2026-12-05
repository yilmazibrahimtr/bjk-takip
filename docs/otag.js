/* OTAĞ ana menüsü ve spor dallarına giriş. */
(function () {
  'use strict';
  const ICON = {"spor": ["#2fa37c", "<circle cx=\"12\" cy=\"12\" r=\"8.5\"/><path d=\"M12 7.5l3.4 2.5-1.3 4h-4.2l-1.3-4z\"/><path d=\"M12 3.5v4M20.2 9.4l-4.8.6M17 19l-2.9-5M7 19l2.9-5M3.8 9.4l4.8.6\"/>"], "gundem": ["#4f86d9", "<path d=\"M5 4.5h11.5V19a1.5 1.5 0 0 0 1.5 1.5H6.5A1.5 1.5 0 0 1 5 19z\"/><path d=\"M16.5 9H19v10a1.5 1.5 0 0 1-3 0\"/><path d=\"M8 8.5h5.5M8 12h5.5M8 15.5h3.5\"/>"], "finans": ["#c9ad72", "<path d=\"M4 7.5A2.5 2.5 0 0 1 6.5 5H18v3.5\"/><rect x=\"3.5\" y=\"8.5\" width=\"17\" height=\"11\" rx=\"2.5\"/><path d=\"M20.5 12h-3.5a2 2 0 0 0 0 4h3.5\"/>"], "arac": ["#c4834f", "<path d=\"M4 15.5V12l2-5h12l2 5v3.5\"/><path d=\"M3 15.5h18v2.5H3z\"/><circle cx=\"7.5\" cy=\"18.5\" r=\"1.6\"/><circle cx=\"16.5\" cy=\"18.5\" r=\"1.6\"/><path d=\"M6.5 11.5h11\"/>"], "saglik": ["#d9606a", "<path d=\"M12 20s-7.5-4.4-7.5-10A4.2 4.2 0 0 1 12 7.6 4.2 4.2 0 0 1 19.5 10c0 5.6-7.5 10-7.5 10z\"/><path d=\"M7.5 12h2.5l1.2-2.2 1.8 4.4 1.2-2.2h2.3\"/>"], "ajanda": ["#5b8def", "<rect x=\"3.5\" y=\"5\" width=\"17\" height=\"15.5\" rx=\"2.5\"/><path d=\"M3.5 10h17M8 3v4M16 3v4\"/><path d=\"M8 14h3v3H8z\"/>"], "kasa": ["#24a89b", "<rect x=\"4.5\" y=\"10.5\" width=\"15\" height=\"10\" rx=\"2.5\"/><path d=\"M8 10.5V8a4 4 0 0 1 8 0v2.5\"/><path d=\"M12 14.5v2.5\"/>"], "ocak": ["#d98aa8", "<path d=\"M4 11.5L12 5l8 6.5V20H4z\"/><path d=\"M12 17.5s-3-1.8-3-4a1.6 1.6 0 0 1 3-.8 1.6 1.6 0 0 1 3 .8c0 2.2-3 4-3 4z\"/>"], "seyahat": ["#3fa6d9", "<path d=\"M10.5 13.5L4 11l1.5-1.5 7 .5 4-4a2 2 0 0 1 3 3l-4 4 .5 7L16.5 21 14 14.5\"/><path d=\"M7 16.5l-2 .5 1.5 1.5 1.5 1.5.5-2\"/>"], "notlar": ["#d9a441", "<path d=\"M6 3.5h9l4 4V20a.5.5 0 0 1-.5.5h-12A.5.5 0 0 1 6 20z\"/><path d=\"M15 3.5V8h4\"/><path d=\"M9 12h6M9 15.5h4\"/>"], "bilge": ["#8f7ae0", "<path d=\"M12 3.5l1.9 4.6 4.6 1.9-4.6 1.9L12 16.5l-1.9-4.6L5.5 10l4.6-1.9z\"/><path d=\"M18.5 15l.8 1.9 1.9.8-1.9.8-.8 1.9-.8-1.9-1.9-.8 1.9-.8z\"/>"], "basket": ["#e08a3c", "<circle cx=\"12\" cy=\"12\" r=\"8.5\"/><path d=\"M3.5 12h17M12 3.5v17M6 6c2.8 2.4 2.8 9.6 0 12M18 6c-2.8 2.4-2.8 9.6 0 12\"/>"], "haber": ["#4f86d9", "<path d=\"M5 4.5h11.5V19a1.5 1.5 0 0 0 1.5 1.5H6.5A1.5 1.5 0 0 1 5 19z\"/><path d=\"M16.5 9H19v10a1.5 1.5 0 0 1-3 0\"/><path d=\"M8 8.5h5.5M8 12h5.5M8 15.5h3.5\"/>"], "x": ["#9aa3ad", "<path d=\"M5 4.5l14 15M19 4.5L5 19.5\"/>"]};
  const modules = [
    ['Spor', 'spor', 'spor'],
    ['AHVAL', 'gundem', 'gundem'],
    ['DEFTERDAR', 'finans', 'finans'],
    ['Garaj', 'arac', 'arac'],
    ['Sağlık', 'saglik', 'saglik'],
    ['VAKANÜVİS', 'ajanda', 'ajanda'],
    ['Kasa', 'kasa', 'kasa'],
    ['OCAK', 'ocak', 'ocak'],
    ['SEYİR', 'seyahat', 'seyahat'],
    ['Notlar', 'notlar', 'notlar'],
    ['BİLGE', 'bilge', 'bilge'],
  ];
  const sports = [['Futbol', 'f-maclar', 'spor'], ['Basketbol', 'b-maclar', 'basket'], ['Haberler', 'sporhaber', 'haber'], ['X Takibi', 'sporxtakibi', 'x']];

  function tiles(items, label) {
    return `<nav class="otag-grid" aria-label="${label}">${items.map(([name, route, icon]) => `
      <button type="button" class="otag-tile" data-go="${route}">
        <span class="otag-tile-icon" aria-hidden="true" style="--mod:${ICON[icon][0]}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICON[icon][1]}</svg></span>
        <span class="otag-tile-label">${name}</span>
        <span class="otag-tile-arrow" aria-hidden="true">↗</span>
      </button>`).join('')}</nav>`;
  }

  window.TAMGA = window.TAMGA || {};
  window.TAMGA.otag = function () {
    const date = new Intl.DateTimeFormat('tr-TR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date());
    return `<section class="otag-home" aria-label="OTAĞ ana ekranı">
      <div class="otag-hero"><h1>OTAĞ</h1><div class="otag-date">${date}</div></div>
      <div class="otag-section">${tiles(modules, 'TAMGA ana menüsü')}</div>
    </section>`;
  };
  window.TAMGA.spor = () => `<h1>Spor</h1>${tiles(sports, 'Spor dalları')}`;
})();
