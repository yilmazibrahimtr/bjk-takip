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

  function summary(trips) {
    const mapped = root.TAMGA.seyirMap;
    const normalize = value => String(value || '').trim().normalize('NFC').toLocaleLowerCase('tr-TR');
    const countries = groupCountries(trips);
    const countryByTrip = new Map(countries.flatMap(group => group.trips.map(trip => [trip.id, group.key])));
    const cities = new Set(trips.filter(trip => normalize(trip.city)).map(trip => {
      if (trip.scope === 'yurtici') return 'tr:' + (mapped?.find('yurtici', trip.city) || normalize(trip.city));
      return `${countryByTrip.get(trip.id) || normalize(trip.country)}:${normalize(trip.city)}`;
    }));
    const full = value => /^\d{4}-\d{2}-\d{2}$/.test(value) && dates.parse(value) ? Date.parse(value) : NaN;
    let dated = 0, days = 0;
    for (const trip of trips) {
      const duration = (full(trip.end) - full(trip.start)) / 86400000;
      if (Number.isFinite(duration) && duration >= 0) { dated++; days += duration + 1; }
    }
    return { countries: countries.length, cities: cities.size, visits: trips.length, dated, days, years: byYear(trips).map(([year, list]) => [year, list.length]) };
  }

  root.TAMGA.seyirVisits = { groupCountries, byYear, summary };
})(globalThis);
