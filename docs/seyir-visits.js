/* Country and year views are derived from the saved visits. */
(function (root) {
  'use strict';

  const dates = root.TAMGA.seyirDates;
  const dateOf = trip => trip.start || trip.end;
  const latestFirst = (a, b) => dates.sortKey(dateOf(b)) - dates.sortKey(dateOf(a));

  function groupCountries(trips) {
    const map = root.TAMGA.seyirMap;
    const names = new Map((map?.layer('yurtdisi').regions || []).map(([id, name]) => [id, name]));
    const groups = new Map();
    for (const trip of trips.filter(row => row.scope === 'yurtdisi').sort(latestFirst)) {
      const country = String(trip.country ?? '').trim().replace(/\s+/g, ' ');
      if (!country) continue;
      const region = names.has(trip.mapRegion) ? trip.mapRegion : map?.find('yurtdisi', country);
      const key = region ? 'region:' + region : 'name:' + country.normalize('NFC').toLocaleLowerCase('tr-TR');
      if (!groups.has(key)) groups.set(key, { key, country: names.get(region) || country, region, trips: [] });
      groups.get(key).trips.push(trip);
    }
    return [...groups.values()];
  }

  function byYear(trips) {
    const years = new Map();
    for (const trip of trips.slice().sort(latestFirst)) {
      const parsed = dates.parse(dateOf(trip));
      const year = parsed ? String(Number(parsed.year)) : '';
      if (!years.has(year)) years.set(year, []);
      years.get(year).push(trip);
    }
    return [...years.entries()];
  }

  root.TAMGA.seyirVisits = { groupCountries, byYear };
})(globalThis);
