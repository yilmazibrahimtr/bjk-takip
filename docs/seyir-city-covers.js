/* Representative city covers, bundled for offline use. */
(function (root) {
  'use strict';

  const entries = [
    ['atina', 'Atina', 'GRC', ['Athens', 'Athina', 'Αθήνα'], ['Yunanistan', 'Greece', 'Hellas']],
    ['budapeste', 'Budapeşte', 'HUN', ['Budapest'], ['Macaristan', 'Hungary']],
    ['ljubljana', 'Ljubljana', 'SVN', ['Ljublijana', 'Lübliyana'], ['Slovenya', 'Slovenia', 'Slovenija']],
    ['viyana', 'Viyana', 'AUT', ['Vienna', 'Wien'], ['Avusturya', 'Austria', 'Österreich']],
    ['seul', 'Seul', 'KOR', ['Seoul', '서울'], ['Güney Kore', 'Kore Cumhuriyeti', 'South Korea', 'Republic of Korea']],
    ['graz', 'Graz', 'AUT', [], ['Avusturya', 'Austria', 'Österreich']],
    ['almaty', 'Almaty', 'KAZ', ['Almatı', 'Alma Ata', 'Alma-Ata', 'Алматы'], ['Kazakistan', 'Kazakhstan']],
    ['tunis', 'Tunis', 'TUN', ['Tunus', 'Tūnis', 'تونس'], ['Tunus', 'Tunisia', 'Tunisie']],
    ['buhara', 'Buhara', 'UZB', ['Bukhara', 'Buxoro', 'Бухара'], ['Özbekistan', 'Uzbekistan', 'Oʻzbekiston']],
    ['zagreb', 'Zagreb', 'HRV', [], ['Hırvatistan', 'Croatia', 'Hrvatska']],
    ['madrid', 'Madrid', 'ESP', [], ['İspanya', 'Spain', 'España']],
    ['bruksel', 'Brüksel', 'BEL', ['Brussels', 'Bruxelles', 'Brussel'], ['Belçika', 'Belgium', 'Belgique', 'België']],
    ['rotterdam', 'Rotterdam', 'NLD', [], ['Hollanda', 'Netherlands', 'Nederland']]
  ];

  const normalize = value => String(value ?? '').trim().toLocaleLowerCase('tr-TR').normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i').replace(/\s+/g, ' ');
  const lookup = new Map();
  for (const [id, name, region, aliases, countries] of entries) {
    const entry = { id, region, countries: countries.map(normalize) };
    for (const alias of [name, ...aliases]) lookup.set(normalize(alias), entry);
  }

  function find(trip) {
    const entry = lookup.get(normalize(trip.city));
    if (!entry) return '';
    const region = trip.scope === 'yurtdisi' && /^[A-Z]{3}$/.test(trip.mapRegion) ? trip.mapRegion :
      root.TAMGA.seyirMap?.find('yurtdisi', trip.country);
    return (region ? region === entry.region : entry.countries.includes(normalize(trip.country))) ? entry.id : '';
  }

  const cache = new Map();
  function blob(id) {
    if (cache.has(id)) return cache.get(id);
    const encoded = root.TAMGA.seyirCityMedia?.[id];
    if (typeof encoded !== 'string') return null;
    const data = Uint8Array.from(atob(encoded), char => char.charCodeAt(0));
    const image = new Blob([data], { type: 'image/webp' });
    cache.set(id, image);
    return image;
  }

  root.TAMGA.seyirCityCovers = { find, blob };
})(globalThis);
