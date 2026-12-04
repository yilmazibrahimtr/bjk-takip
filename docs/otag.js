/* OTAĞ ana menüsü ve spor dallarına giriş. */
(function () {
  'use strict';
  const modules = [
    ['Spor', 'spor', '⚽'],
    ['AHVAL', 'gundem', '◈'],
    ['DEFTERDAR', 'finans', '₩'],
    ['Garaj', 'arac', '🚙'],
    ['Sağlık', 'saglik', '✚'],
    ['VAKANÜVİS', 'ajanda', '▦'],
    ['Kasa', 'kasa', '▣'],
    ['OCAK', 'ocak', '⌂'],
    ['SEYİR', 'seyahat', '✈'],
    ['Notlar', 'notlar', '✎'],
    ['BİLGE', 'bilge', '✦'],
  ];
  const sports = [['Futbol', 'f-maclar', '⚽'], ['Basketbol', 'b-maclar', '🏀'], ['Haberler', 'sporhaber', '▤'], ['X Takibi', 'sporxtakibi', '𝕏']];

  function tiles(items, label) {
    return `<nav class="otag-grid" aria-label="${label}">${items.map(([name, route, icon]) => `
      <button type="button" class="otag-tile" data-go="${route}">
        <span class="otag-tile-icon" aria-hidden="true">${icon}</span>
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
