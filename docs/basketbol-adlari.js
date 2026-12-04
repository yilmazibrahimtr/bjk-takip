(function (root) {
  'use strict';

  const suffix = /^(?:jr|sr|ii|iii|iv|v|vi)\.?$/i;
  const initials = /^(?:AJ|BJ|CJ|DJ|JD|JJ|JP|JT|PJ|RJ|TJ)$/;
  const clean = value => String(value ?? '').trim().replace(/\s+/g, ' ');

  function playerName(value, fromLeagueSheet = false) {
    const name = clean(value);
    const [last, first, ...rest] = name.split(/\s*,\s*/);
    const parts = name.split(' ');
    let display = name;
    if (first && !suffix.test(first)) {
      display = [`${first} ${last}`, ...rest].join(', ');
    } else if (first === undefined && fromLeagueSheet && parts.length > 1) {
      display = `${parts.pop()} ${parts.join(' ')}`;
    }
    if (/\p{Lu}/u.test(display) && !/\p{Ll}/u.test(display)) {
      display = display.replace(/\p{L}+/gu, word => initials.test(word) || suffix.test(word)
        ? word : word[0] + word.slice(1).toLowerCase());
    }
    return display.replace(/\b(?:ii|iii|iv|vi)\.?$/i, value => value.toUpperCase());
  }

  const nameKey = name => clean(name).toLowerCase().normalize('NFD').replace(/\p{Diacritic}/gu, '')
    .replace(/ı/g, 'i').replace(/[.'’]/g, '').split(/[\s,-]+/).filter(Boolean).sort().join(' ');

  function leaguePlayerNames(leagueData, apiPlayers = []) {
    // These rows in the league workbooks already use given-name order.
    const mixedOrderNames = ['Abdrahamane Kone', "O'Shae Brissett"];
    const referenceNames = ['el', 'bsl'].flatMap(league => (leagueData?.[league]?.roster || [])
      .filter(row => !row.staff).map(row => row.name));
    const names = new Map();
    for (const reference of [...mixedOrderNames, ...referenceNames, ...apiPlayers.map(row => row.name)]) {
      const name = playerName(reference);
      const key = nameKey(name);
      if (key && !names.has(key)) names.set(key, name);
    }
    return (name, fromLeagueSheet = false) => names.get(nameKey(name)) || playerName(name, fromLeagueSheet);
  }

  root.TAMGA ||= {};
  root.TAMGA.basketballNames = { playerName, leaguePlayerNames };
})(globalThis);
