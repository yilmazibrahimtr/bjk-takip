(function (root) {
  'use strict';

  const sofascore = { id: 'sofascore', name: 'Sofascore', domain: 'sofascore.com', logo: 'sofascore.png', player: 'Maçlar, puanlar ve form', team: 'Fikstür, skorlar ve takım formu' };
  const sources = {
    f: [
      sofascore,
      { id: 'transfermarkt', name: 'Transfermarkt', domain: 'transfermarkt.com', logo: 'transfermarkt.png', player: 'Piyasa değeri ve transfer geçmişi', team: 'Kadro, piyasa değeri ve transferler' },
      { id: 'capology', name: 'Capology', domain: 'capology.com', logo: 'capology.jpg', player: 'Ücret tahminleri ve sözleşmeler', team: 'Maaş bütçesi ve sözleşmeler' },
      { id: 'datamb', name: 'DataMB', domain: 'datamb.football', logo: 'datamb.jpg', optional: true, player: 'Performans grafikleri ve yüzdelikler', team: 'Takım performans grafikleri' },
    ],
    b: [
      sofascore,
      { id: 'euroleague', name: 'EuroLeague', domain: 'euroleaguebasketball.net', logo: 'euroleague.png', player: 'EuroLeague oyuncu profili ve maç istatistikleri', team: 'EuroLeague takım istatistikleri ve kadro' },
      { id: 'realgm', name: 'RealGM', domain: 'basketball.realgm.com', logo: 'realgm.png', player: 'Oyuncu kariyeri ve sezon istatistikleri', team: 'Takım kadrosu ve transfer geçmişi' },
      { id: 'hoopmarkt', name: 'Hoopmarkt', domain: 'hoopmarkt.com', logo: 'hoopmarkt.svg', player: 'EuroLeague ve Liga ACB oyuncu maaşları', team: 'EuroLeague ve Liga ACB takım maaşları', directory: 'https://hoopmarkt.com/salaries/', action: 'Maaş tablosunu aç' },
    ],
  };

  // Public profile pages checked on the source sites. Other entities can be resolved by Wikidata.
  const football = {
    Q28967995: { name: 'Erling Haaland', kind: 'player', capology: 'erling-haaland-36728', datamb: 'E_Haaland_Striker_stats',
      sofascore: 'https://www.sofascore.com/player/_/839956' },
    Q21621995: { name: 'Kylian Mbappé', kind: 'player', capology: 'kylian-mbappe-36149', datamb: 'K_Mbappe_Striker_stats',
      sofascore: 'https://www.sofascore.com/player/_/826643', transfermarkt: 'https://www.transfermarkt.com/kylian-mbappe/profil/spieler/342229' },
    Q108159340: { name: 'Arda Güler', kind: 'player', capology: 'arda-guler-38408', datamb: 'A_Guler_Midfielder_stats',
      sofascore: 'https://www.sofascore.com/player/_/1091116', transfermarkt: 'https://www.transfermarkt.com/arda-guler/profil/spieler/861410' },
    Q113184832: { name: 'Kenan Yıldız', kind: 'player', capology: 'kenan-yildiz-38476' },
    Q25253293: { name: 'Victor Osimhen', kind: 'player', capology: 'victor-osimhen-36158' },
    Q17172599: { name: 'Beşiktaş JK', aliases: ['Beşiktaş', 'Besiktas Istanbul'], kind: 'team',
      capologyUrl: 'https://www.capology.com/club/besiktas/contract-extensions/',
      sofascore: 'https://www.sofascore.com/tr/football/team/besiktas/3050', transfermarkt: 'https://www.transfermarkt.com/-/startseite/verein/114' },
    Q8682: { name: 'Real Madrid', aliases: ['Real Madrid CF', 'Real Madrid Club de Fútbol'], kind: 'team', capology: 'real-madrid', datamb: 'Real_Madrid_Team_stats',
      sofascore: 'https://www.sofascore.com/football/team/real-madrid/2829', transfermarkt: 'https://www.transfermarkt.com/-/startseite/verein/418' },
    Q50602: { name: 'Manchester City', aliases: ['Manchester City FC', 'Man City'], kind: 'team', capology: 'manchester-city', datamb: 'Manchester_City_Team_stats',
      sofascore: 'https://www.sofascore.com/football/team/manchester-city/17', transfermarkt: 'https://www.transfermarkt.com/manchester-city/startseite/verein/281' },
  };
  const basketball = {
    Q99363476: { name: 'Jonah Mathews', kind: 'player',
      sofascore: 'https://www.sofascore.com/tr/basketball/player/mathews-jonah/1390179',
      euroleague: 'https://www.euroleaguebasketball.net/euroleague/players/-/011936/',
      realgm: 'https://basketball.realgm.com/player/Jonah-Mathews/Summary/85633' },
    Q16235973: { name: 'Scottie Wilbekin', kind: 'player',
      aliases: ['Scott Wilbekin'],
      sofascore: 'https://www.sofascore.com/basketball/player/wilbekin-scott/817443',
      euroleague: 'https://www.euroleaguebasketball.net/euroleague/players/-/006661/',
      realgm: 'https://basketball.realgm.com/player/Scottie-Wilbekin/Summary/23338' },
    Q16228709: { name: 'Kendrick Nunn', kind: 'player', aliases: ['Kendrick Melvin Nunn'],
      sofascore: 'https://www.sofascore.com/basketball/player/nunn-kendrick/956516',
      euroleague: 'https://www.euroleaguebasketball.net/euroleague/players/-/012774/',
      realgm: 'https://basketball.realgm.com/player/Kendrick-Nunn/Summary/24684' },
    Q7488132: { name: 'Shane Larkin', kind: 'player',
      sofascore: 'https://www.sofascore.com/tr/basketball/player/larkin-shane/817223',
      euroleague: 'https://www.euroleaguebasketball.net/euroleague/players/-/007200/',
      realgm: 'https://basketball.realgm.com/player/Shane-Larkin/Summary/28945' },
    Q19310495: { name: 'Furkan Korkmaz', kind: 'player',
      sofascore: 'https://www.sofascore.com/tr/basketball/player/korkmaz-furkan/846950',
      euroleague: 'https://www.euroleaguebasketball.net/euroleague/players/-/005763/',
      realgm: 'https://basketball.realgm.com/player/Furkan-Korkmaz/Summary/54510' },
    Q66133404: { name: 'Alperen Şengün', kind: 'player',
      sofascore: 'https://www.sofascore.com/basketball/player/sengun-alperen/1133822',
      realgm: 'https://basketball.realgm.com/player/Alperen-Sengun/Summary/137853' },
    Q854669: { name: 'Beşiktaş Basketbol', kind: 'team',
      aliases: ['Beşiktaş', 'BJK', 'Beşiktaş JK', 'Beşiktaş Fuzul İstanbul', 'Beşiktaş GAİN', 'Beşiktaş Fibabanka', 'Beşiktaş Emlakjet'],
      sofascore: 'https://www.sofascore.com/basketball/team/besiktas-emlakjet/6678',
      euroleague: 'https://www.euroleaguebasketball.net/en/euroleague/teams/besiktas-istanbul/roster/bes/',
      realgm: 'https://basketball.realgm.com/international/league/1/Euroleague/team/339/Besiktas-Icrypex' },
    Q239447: { name: 'Fenerbahçe Basketbol', kind: 'team',
      aliases: ['Fenerbahçe', 'Fenerbahçe Beko', 'Fenerbahçe Tarfin', 'Fenerbahçe Tarfin İstanbul'],
      sofascore: 'https://www.sofascore.com/tr/basketball/team/fenerbahce-beko/3514',
      euroleague: 'https://www.euroleaguebasketball.net/en/euroleague/teams/fenerbahce-tarfin-istanbul/roster/ulk/',
      realgm: 'https://basketball.realgm.com/international/league/1/Euroleague/team/10/Fenerbahce-Beko' },
    Q483738: { name: 'Anadolu Efes', kind: 'team', aliases: ['Anadolu Efes İstanbul', 'Anadolu Efes SK', 'Efes Pilsen'],
      sofascore: 'https://www.sofascore.com/tr/basketball/team/anadolu-efes/3515',
      euroleague: 'https://www.euroleaguebasketball.net/en/euroleague/teams/anadolu-efes-istanbul/roster/ist/',
      realgm: 'https://basketball.realgm.com/international/league/1/Euroleague/team/55/Anadolu-Efes' },
  };
  const additional = { f: football, b: basketball };
  const labels = {
    f: {
      team: /football (?:\(soccer\) )?(?:club|team)|soccer (?:club|team)|futbol (?:kulübü|takımı)/i,
      player: /footballer|association football player|soccer player|futbolcu/i,
      sport: /futbolcu|futbol (?:kulübü|takımı)|footballer|football (?:player|club|team)|soccer/i,
    },
    b: {
      team: /basketball (?:club|team)|basketbol (?:kulübü|takımı)/i,
      player: /basketball player|basketbolcu|basketbol oyuncusu/i,
      sport: /basketball|basketbol/i,
    },
  };

  const panels = new WeakMap();
  const history = new Map();
  const euroLeagueSeasons = new Map();
  const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const clean = value => String(value ?? '').trim().replace(/\s+/g, ' ');
  const normalize = value => clean(value).toLocaleLowerCase('tr').normalize('NFKD')
    .replace(/\p{Diacritic}/gu, '').replace(/ı/g, 'i').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
  const slug = name => normalize(name).replace(/[^a-z0-9 ]/g, '').trim().replace(/ +/g, '-') || '-';
  const entityId = /^Q[1-9]\d{0,14}$/;
  const euroPlayerId = /^(?:[A-Z]{3}|\d{6})$/;
  const values = (claims, property) => (claims?.[property] || []).filter(x => x.rank !== 'deprecated' && x.mainsnak?.snaktype === 'value')
    .map(x => x.mainsnak.datavalue?.value);
  const sourceId = (claims, property, format = /^[1-9]\d{0,11}$/) => {
    const matches = [...new Set(values(claims, property).filter(x => typeof x === 'string' && format.test(x)))];
    return matches.length === 1 ? matches[0] : '';
  };
  const hasItem = (claims, property, id) => values(claims, property).some(x => x?.id === id);
  function displayName(sport, kind, name) {
    if (kind === 'team') return root.TAMGA.sports?.clubDisplayName?.(name) || name;
    return sport === 'b' && kind === 'player' ? root.TAMGA.basketballNames.playerName(name) : name;
}

  function profileUrl(source, href, kind, sport = 'f') {
    try {
      const url = new URL(href);
      if (url.protocol !== 'https:' || url.hostname.replace(/^www\./, '') !== source.domain || url.port || url.username || url.password) return '';
      const rules = {
        sofascore: sport === 'b'
          ? { player: /^(?:\/[a-z]{2})?\/basketball\/player\/[\w.%\-]+\/\d+\/?$/, team: /^(?:\/[a-z]{2})?\/(?:basketball\/team|team\/basketball)\/[\w.%\-]+\/\d+\/?$/ }
          : { player: /^(?:\/[a-z]{2})?(?:\/football)?\/player\/[\w.%\-]+\/\d+\/?$/, team: /^(?:\/[a-z]{2})?\/(?:football\/team|team\/football)\/[\w.%\-]+\/\d+\/?$/ },
        transfermarkt: { player: /^\/[\w.%\-]+\/profil\/spieler\/\d+\/?$/, team: /^\/[\w.%\-]+\/startseite\/verein\/\d+\/?$/ },
        capology: { player: /^\/(?:player|spieler|joueur|jugador|speler)\/[\w.%\-]+-\d+\/?$/, team: /^\/(?:club|verein|clube)\/[\w.%\-]+\/(?:salaries|salarissen|salarios|salaires|gehalter|finances|contract-extensions)\/?$/ },
        datamb: { player: /^\/[\w.%\-]+_(?:Keeper|Goalkeeper|Centreback|Fullback|Midfielder|Winger|Striker)_stats\/?$/i, team: /^\/[\w.%\-]+_Team_stats\/?$/i },
        euroleague: {
          player: /^(?:\/[a-z]{2})?\/(?:euroleague|eurocup)\/players\/[\w.%\-]+\/(?:[a-z]{3}|\d{6})\/?$/i,
          team: /^(?:\/[a-z]{2})?\/(?:euroleague|eurocup)\/teams\/[\w.%\-]+\/(?:(?:roster|games|statistics)\/)?[a-z]{2,4}\/?$/i,
        },
        realgm: {
          player: /^\/player\/[\w.%\-]+\/Summary\/\d+\/?$/i,
          team: /^\/(?:international\/league\/\d+\/[\w.%\-]+\/team\/\d+\/[\w.%\-]+(?:\/rosters)?|nba\/teams\/[\w.%\-]+\/\d+)\/?$/i,
        },
      };
      if (!rules[source.id]?.[kind]?.test(url.pathname)) return '';
      url.hash = '';
      url.search = '';
      return url.href;
    } catch { return ''; }
  }

  function linksFor(candidate, claims, sport) {
    const { kind, name, id } = candidate;
    const sample = additional[sport][id];
    const team = kind === 'team';
    const sofa = sourceId(claims, team ? 'P13897' : 'P12302');
    const transfer = sourceId(claims, team ? 'P7223' : 'P2446');
    const euro = !team && sourceId(claims, 'P3536', euroPlayerId);
    const real = !team && sourceId(claims, 'P3957');
    const sofaPath = sport === 'b' ? `basketball/${team ? 'team' : 'player'}/${slug(name)}` : team ? 'football/team/' + slug(name) : 'player/_';
    const computed = {
      sofascore: sofa ? `https://www.sofascore.com/${sofaPath}/${sofa}` : '',
      transfermarkt: transfer ? `https://www.transfermarkt.com/-/${team ? 'startseite/verein' : 'profil/spieler'}/${transfer}` : '',
      capology: sample?.capology ? `https://www.capology.com/${team ? 'club/' + sample.capology + '/salaries' : 'player/' + sample.capology}/` : '',
      datamb: sample?.datamb ? `https://datamb.football/${sample.datamb}/` : '',
      euroleague: euro ? `https://www.euroleaguebasketball.net/euroleague/players/-/${euro}/` : '',
      realgm: real ? `https://basketball.realgm.com/player/wd/Summary/${real}` : '',
    };
    return Object.fromEntries(sources[sport].flatMap(source => {
      const official = [computed[source.id], ...values(claims, 'P973')].map(url => profileUrl(source, url, kind, sport)).filter(Boolean);
      const saved = profileUrl(source, sample?.[source.id + 'Url'] || sample?.[source.id], kind, sport);
      const link = saved || official[0];
      return link ? [[source.id, link]] : [];
    }));
  }

  function formatCandidate(entry, entity, query, sport) {
    const id = entry.id;
    const known = additional[sport][id];
    const claims = entity?.claims;
    const descriptions = [entry.description, entity?.descriptions?.tr?.value, entity?.descriptions?.en?.value].filter(Boolean);
    const human = hasItem(claims, 'P31', 'Q5');
    const playsBasketball = hasItem(claims, 'P641', 'Q5372');
    const listedTeam = sport === 'b' ? hasItem(claims, 'P31', 'Q13393265') : sourceId(claims, 'P7223');
    const listedPlayer = sport === 'b'
      ? sourceId(claims, 'P3957') || sourceId(claims, 'P3536', euroPlayerId) || hasItem(claims, 'P106', 'Q3665646') || (playsBasketball && human)
      : sourceId(claims, 'P2446') || hasItem(claims, 'P106', 'Q937857');
    const team = Boolean(known?.kind === 'team' || (!human && listedTeam) || descriptions.some(value => labels[sport].team.test(value)));
    const player = Boolean(known?.kind === 'player' || listedPlayer || descriptions.some(value => labels[sport].player.test(value)));
    if (team === player) return null;
    const kind = team ? 'team' : 'player';
    const sourceName = known?.name || entity?.labels?.tr?.value || entity?.labels?.en?.value || entry.label;
    if (!sourceName) return null;
    const name = displayName(sport, kind, sourceName);
    const aliases = [
      name, sourceName, entry.label, entry.match?.text, entity?.labels?.en?.value, ...(known?.aliases || []),
      ...(entity?.aliases?.tr || []).map(x => x.value), ...(entity?.aliases?.en || []).map(x => x.value),
    ];
    const label = entity?.descriptions?.tr?.value || descriptions[0] || '';
    const exact = aliases.some(alias => normalize(alias) === normalize(query));
    const birthDates = values(claims, 'P569').filter(date => date?.precision === 11 && typeof date.time === 'string')
      .map(date => date.time.slice(1, 11));
    const candidate = { id, name, kind, label, exact, birthDate: birthDates.length === 1 ? birthDates[0] : '' };
    return { ...candidate, links: linksFor(candidate, claims, sport) };
  }

  async function wikidata(parameters, signal, fetcher) {
    const url = new URL('https://www.wikidata.org/w/api.php');
    url.search = new URLSearchParams({ origin: '*', format: 'json', ...parameters });
    const response = await fetcher(url.href, { signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (!response.ok) throw Error('Oyuncu ve takım dizinine ulaşılamadı.');
    const result = await response.json();
    if (result.error) throw Error('Oyuncu ve takım dizinine ulaşılamadı.');
    return result;
  }

  function knownMatch(query, filter, sport) {
    return Object.entries(additional[sport]).flatMap(([id, sample]) => {
      if (filter !== 'all' && sample.kind !== filter) return [];
      if (![sample.name, ...(sample.aliases || [])].some(name => normalize(name) === normalize(query))) return [];
      return [formatCandidate({ id }, null, query, sport)];
    });
  }

  async function lookupWikidata(query, filter, signal, fetcher, sport) {
    const known = knownMatch(query, filter, sport);
    const entries = new Map(known.map(item => [item.id, { id: item.id, label: item.name }]));
    const find = async language => {
      const response = await wikidata({ action: 'wbsearchentities', language, uselang: 'tr', type: 'item', limit: '12', search: query }, signal, fetcher);
      for (const entry of response.search || []) {
        if (entityId.test(entry.id) && (!entries.has(entry.id) || !entries.get(entry.id).description)) entries.set(entry.id, entry);
      }
    };
    await find('tr');
    if (![...entries.values()].some(entry => labels[sport].sport.test(entry.description || '') &&
        [entry.label, entry.match?.text].some(name => normalize(name) === normalize(query)))) await find('en');
    if (!entries.size) return [];
    const response = await wikidata({ action: 'wbgetentities', props: 'labels|aliases|descriptions|claims', languages: 'tr|en',
      ids: [...entries.keys()].join('|') }, signal, fetcher);
    const hits = [...entries.values()].map(entry => formatCandidate(entry, response.entities?.[entry.id], query, sport))
      .filter(item => item && (filter === 'all' || item.kind === filter)).sort((a, b) => Number(b.exact) - Number(a.exact));
    return hits.filter((item, index) => !hits.slice(0, index).some(first =>
      sources[sport].some(source => item.links[source.id] && item.links[source.id] === first.links[source.id]))).slice(0, 8);
  }

  async function euroLeaguePlayers(competition, year, signal, fetcher) {
    const season = competition + year;
    if (euroLeagueSeasons.has(season)) return euroLeagueSeasons.get(season);
    const url = `https://api-live.euroleague.net/v2/competitions/${competition}/seasons/${season}/people?personType=J&limit=1000`;
    const response = await fetcher(url, { signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (!response.ok) throw Error('EuroLeague oyuncu dizinine ulaşılamadı.');
    const { data } = await response.json();
    const players = data.flatMap(({ person, type, club }) => {
      if (type !== 'J' || !euroPlayerId.test(person?.code || '') || typeof person?.name !== 'string') return [];
      const name = root.TAMGA.basketballNames.playerName(person.name);
      const league = competition === 'E' ? 'euroleague' : 'eurocup';
      return [{
        id: `euro:${person.code}`, name, kind: 'player', label: club?.name,
        birthDate: typeof person.birthDate === 'string' ? person.birthDate.slice(0, 10) : '',
        links: { euroleague: `https://www.euroleaguebasketball.net/${league}/players/-/${person.code}/` },
      }];
    });
    euroLeagueSeasons.set(season, players);
    return players;
  }

  async function euroLeagueMatches(query, signal, fetcher) {
    const now = new Date();
    const year = now.getUTCFullYear() - Number(now.getUTCMonth() < 6);
    const key = normalize(query);
    const matches = new Map();
    let directoryAvailable = false;
    for (const season of [year, year - 1]) {
      const leagues = await Promise.allSettled(['E', 'U'].map(league => euroLeaguePlayers(league, season, signal, fetcher)));
      for (const { status, value } of leagues) {
        if (status !== 'fulfilled') continue;
        directoryAvailable = true;
        for (const player of value) {
          const playerName = normalize(player.name);
          if (!matches.has(player.id) && ` ${playerName} `.includes(` ${key} `)) {
            matches.set(player.id, { ...player, exact: playerName === key });
          }
        }
      }
      if (signal?.aborted || [...matches.values()].some(player => player.exact)) break;
    }
    if (!directoryAvailable) throw Error('EuroLeague oyuncu dizinine ulaşılamadı.');
    return [...matches.values()];
  }

  async function lookup(query, filter, signal, fetcher = root.fetch, sport = 'f') {
    if (sport !== 'b' || filter === 'team') return lookupWikidata(query, filter, signal, fetcher, sport);
    const known = knownMatch(query, filter, sport);
    const knownDestination = known.some(item => item.kind === 'team' || item.links.euroleague);
    const [wiki, euro] = await Promise.allSettled([
      lookupWikidata(query, filter, signal, fetcher, sport),
      knownDestination ? [] : euroLeagueMatches(query, signal, fetcher),
    ]);
    const hits = wiki.status === 'fulfilled' ? wiki.value : known;
    if (euro.status === 'rejected') {
      if (hits.length || wiki.status === 'fulfilled') return hits;
      throw wiki.reason;
    }
    for (const player of euro.value) {
      const sameCode = hits.some(item => item.links.euroleague?.endsWith(`/${player.id.slice(5)}/`));
      if (sameCode) continue;
      const sameName = hits.filter(item => item.kind === 'player' && normalize(item.name) === normalize(player.name) &&
        (!item.birthDate || !player.birthDate || item.birthDate === player.birthDate));
      const matchingDate = sameName.find(item => item.birthDate && item.birthDate === player.birthDate);
      const matched = matchingDate || (sameName.length === 1 && !sameName[0].links.euroleague ? sameName[0] : null);
      if (!matched) hits.push(player);
      else matched.links.euroleague ||= player.links.euroleague;
    }
    return hits.sort((a, b) => Number(b.exact) - Number(a.exact)).slice(0, 8);
  }

  function siteUrl(source, kind, sport) {
    if (source.directory) return source.directory;
    if (source.id === 'sofascore') return sport === 'b' ? 'https://www.sofascore.com/tr/basketball' : 'https://www.sofascore.com/tr/';
    if (source.id === 'euroleague') return `https://www.euroleaguebasketball.net/euroleague/${kind === 'team' ? 'teams' : 'players'}/`;
    if (source.id === 'realgm') return 'https://basketball.realgm.com/';
    if (source.id === 'capology' && kind === 'player') return 'https://www.capology.com/search_players/';
    if (source.id === 'capology' && kind === 'team') return 'https://www.capology.com/availability/';
    return `https://www.${source.domain}/`;
  }

  // YouTube: oyuncu için arama sonuçları (özetler, goller, röportajlar)
  const YT_ICON = '<svg viewBox="0 0 48 34" aria-hidden="true"><rect width="48" height="34" rx="9" fill="#ff0033"/><path d="M19 10.5v13l11.5-6.5z" fill="#fff"/></svg>';
  function youtubeCard(name, sport) {
    const q = `${name} ${sport === 'b' ? 'basketball' : 'football'} highlights`;
    return `<a class="radar-site radar-card radar-site-youtube" href="https://www.youtube.com/results?search_query=${encodeURIComponent(q)}" target="_blank" rel="noopener noreferrer"
      aria-description="Maç özetleri, öne çıkanlar ve röportajlar">
      <span class="radar-site-brand radar-yt">${YT_ICON}<b>YouTube</b></span>
      <span class="radar-card-meta"><b>YouTube</b><small>Maç özetleri, öne çıkanlar ve röportajlar</small></span>
      <span class="radar-site-action">Videoları ara <span aria-hidden="true">↗</span></span>
    </a>`;
  }

  function cards({ kind, links = {}, name }, sport = 'f') {
    const site = source => {
      const profile = profileUrl(source, links[source.id], kind, sport);
      const href = profile || siteUrl(source, kind, sport);
      return `<a class="radar-site radar-card radar-site-${source.id}" href="${escape(href)}" target="_blank" rel="noopener noreferrer"
        aria-description="${source[kind === 'team' ? 'team' : 'player']}">
        <span class="radar-site-brand"><img src="img/radar/${source.logo}" alt="${source.name}" decoding="async"></span>
        <span class="radar-card-meta"><b>${source.name}</b><small>${escape(source[kind === 'team' ? 'team' : 'player'])}</small></span>
        <span class="radar-site-action">${profile ? 'Profili aç' : source.action || 'Siteyi aç'} <span aria-hidden="true">↗</span></span>
      </a>`;
    };
    const yt = kind !== 'team' && name ? youtubeCard(name, sport) : '';
    return `<div class="radar-sites radar-cards">${sources[sport].filter(source => !source.optional || profileUrl(source, links[source.id], kind, sport)).map(site).join('')}${yt}</div>`;
  }

  function render(sport, record) {
    const example = sport === 'b' ? 'Jonah Mathews veya Beşiktaş' : 'Arda Güler veya Beşiktaş';
    return `<section class="card radar-lookup" data-radar-lookup data-sport="${sport}" data-record="${escape(record?.id)}">
      ${record ? '<h2>Oyuncu kaynakları</h2>' : '<h1>Transfer Radarı</h1>'}
      <form class="radar-query" data-radar-lookup-form>
        <label for="radar-lookup-name">${record ? 'Oyuncu adı' : 'Oyuncu veya takım adı'}</label>
        <div class="radar-query-fields"><input id="radar-lookup-name" name="name" type="search" required minlength="2" maxlength="100"
          placeholder="Ör. ${example}" value="${escape(displayName(sport, 'player', record?.title))}" autocomplete="off" enterkeyhint="search">
          <button type="submit" class="btn">Ara</button></div>
        ${record ? '' : `<fieldset class="radar-kind"><legend class="sr-only">Arama türü</legend>
          <label><input type="radio" name="kind" value="all" checked><span>Tümü</span></label>
          <label><input type="radio" name="kind" value="player"><span>Oyuncu</span></label>
          <label><input type="radio" name="kind" value="team"><span>Takım</span></label></fieldset>`}
      </form>
      <p class="small radar-report" role="status" data-radar-report></p>
      <div data-radar-results></div>
    </section>`;
  }

  function saveNotice(panel, message) {
    panel.querySelector('[data-radar-report]').textContent = message;
  }

  function resultName(sport, kind, name) {
    const label = displayName(sport, kind, name);
    if (kind === 'team') return root.TAMGA.sports?.teamName?.(label, sport) || escape(label);
    if (kind !== 'player') return escape(label);
    const picture = root.TAMGA.sports?.playerBadge?.(label, root.TAMGA.playerPhotoUri?.(label, '', sport)) || '';
    return `<span class="tn">${picture}${escape(label)}</span>`;
  }

  function present(panel, state, item, matches = []) {
    state.matches = matches;
    const options = matches.length ? `<div class="radar-results-options"><h3>Aradığın kaydı seç</h3><ul>
      ${matches.map((value, index) => `<li><button type="button" class="radar-option" data-radar-choice="${index}">
        <strong>${resultName(state.sport, value.kind, value.name)}</strong><span>${escape([value.kind === 'team' ? 'Takım' : 'Oyuncu', value.label].filter(Boolean).join(' · '))}</span></button></li>`).join('')}</ul></div>` : '';
    panel.querySelector('[data-radar-results]').innerHTML = `${options}<div class="radar-result-head">
      <div><h3 tabindex="-1">${resultName(state.sport, item.kind, item.name)}</h3>${item.kind !== 'all' ? `<div class="small mute">${item.kind === 'team' ? 'Takım' : 'Oyuncu'}</div>` : ''}</div></div>
      ${cards(item, state.sport)}`;
  }

  function savedLinks(record, sport) {
    return Object.fromEntries(sources[sport].flatMap(source => {
      const href = profileUrl(source, record?.radarLinks?.[source.id], 'player', sport) || profileUrl(source, record?.url, 'player', sport);
      return href ? [[source.id, href]] : [];
    }));
  }

  function historyStore(sport) {
    if (!history.has(sport)) {
      history.set(sport, root.TAMGA.radarHistory.create(root.localStorage, () =>
        root.TAMGA.sports.records(sport).map(record => ({ ...record, radarLinks: savedLinks(record, sport) })), sport));
    }
    return history.get(sport);
  }

  function paintHistory(sport, focusKey) {
    const list = root.document.querySelector(`[data-radar-history="${sport}"]`);
    if (!list) return;
    try {
      const items = historyStore(sport).list();
      const archiveIds = new Set(root.TAMGA.sports.records(sport).map(record => record.id));
      list.innerHTML = items.length ? `<ul class="radar-history-list">${items.map(item => {
        const key = escape(item.key);
        const kind = item.kind || item.filter;
        const title = escape(displayName(sport, kind, item.name || item.query));
        const label = item.starred ? 'Takipten çıkar' : 'Takibe al';
        const archive = archiveIds.has(item.archiveId);
        return `<li>
          <div class="radar-history-info"><button type="button" class="radar-history-name" data-radar-repeat="${key}">
            <strong>${resultName(sport, kind, item.name || item.query)}</strong>${kind !== 'all' ? `<span class="small mute">${kind === 'team' ? 'Takım' : 'Oyuncu'}</span>` : ''}
          </button>${archive ? `<button type="button" class="radar-history-archive" data-go="${sport}-radaroyuncu-${escape(item.archiveId)}">Kayıtlı bilgiler</button>` : ''}</div>
          <button type="button" class="radar-history-star" data-radar-star="${key}" aria-pressed="${Boolean(item.starred)}"
            aria-label="${title} – ${label}" title="${label}"><span aria-hidden="true">${item.starred ? '★' : '☆'}</span></button>
        </li>`;
      }).join('')}</ul>` : '<p class="mute">Son beş araman burada görünür. Takibe almak için yıldızı işaretle.</p>';
      if (focusKey) {
        const button = [...list.querySelectorAll('[data-radar-star]')].find(value => value.dataset.radarStar === focusKey);
        (button || list).focus();
      }
    } catch {
      list.textContent = 'Takip listesi açılamadı.';
    }
  }

  function resolveHistory(state, item) {
    if (!state.historyKey) return;
    try {
      historyStore(state.sport).resolve(state.historyKey, item);
      paintHistory(state.sport);
    } catch { }
  }

  async function search(panel, query, filter, repeat) {
    const state = panels.get(panel);
    if (!state) return;
    const { sport } = state;
    state.controller?.abort();
    const controller = new AbortController();
    state.controller = controller;
    state.historyKey = null;
    let recent = repeat;
    if (!state.record) {
      try {
        recent = historyStore(sport).remember(query, filter, repeat?.key);
        state.historyKey = recent.key;
        paintHistory(sport);
      } catch { }
    }
    const namedRecord = state.record && normalize(displayName(sport, 'player', state.record.title)) === normalize(query);
    const stored = namedRecord ? savedLinks(state.record, sport) : recent?.links || {};
    const fallback = { name: recent?.name || query, kind: recent?.kind || filter, links: stored };
    const known = knownMatch(query, filter, sport);
    const isCurrent = () => panel.isConnected && state.controller === controller;
    const savedId = namedRecord ? state.record.radarEntityId : recent?.id;
    const withStored = item => ({
      ...item,
      links: sport === 'b' ? { ...(!savedId || savedId === item.id ? stored : {}), ...item.links } : { ...item.links, ...stored },
    });
    const initial = known.length === 1 && (!savedId || known[0].id === savedId) ? withStored(known[0]) : fallback;
    if (sport === 'b' && !Object.keys(initial.links).length) {
      state.matches = [];
      panel.querySelector('[data-radar-results]').replaceChildren();
    } else present(panel, state, initial);
    if (initial.id) resolveHistory(state, initial);
    saveNotice(panel, 'Profil bağlantıları aranıyor…');
    const timer = root.setTimeout(() => controller.abort(), 9000);
    try {
      const choices = sport === 'f' && entityId.test(savedId)
        ? [await wikidata({ action: 'wbgetentities', props: 'labels|aliases|descriptions|claims', languages: 'tr|en', ids: savedId },
          controller.signal, root.fetch).then(data => formatCandidate({ id: savedId, label: query, match: { text: query } }, data.entities?.[savedId], query, sport))].filter(Boolean)
        : await lookup(query, filter, controller.signal, root.fetch, sport);
      if (!isCurrent() || state.pickedDuringSearch) return;
      const exact = choices.filter(item => item.exact);
      const selected = choices.find(item => item.id === savedId) ||
        (exact.length === 1 ? exact[0] : null) ||
        (sport === 'b' && choices.length === 1 && Object.keys(choices[0].links).length &&
          ` ${normalize(choices[0].name)} `.includes(` ${normalize(query)} `) ? choices[0] : null);
      if (selected) {
        const item = withStored(selected);
        present(panel, state, item);
        resolveHistory(state, item);
        saveNotice(panel, '');
      } else if (choices.length) {
        present(panel, state, fallback, exact.length > 1 ? exact : choices);
        saveNotice(panel, '');
      } else {
        present(panel, state, initial);
        saveNotice(panel, 'Eşleşme bulunamadı. Aşağıdaki bağlantılardan ismi arayabilirsin.');
      }
    } catch {
      if (isCurrent() && !state.pickedDuringSearch) {
        if (sport === 'b') present(panel, state, initial);
        saveNotice(panel, 'Profil dizinine ulaşılamadı. Aşağıdaki bağlantıları kullanabilirsin.');
      }
    } finally {
      root.clearTimeout(timer);
    }
  }

  function after(panel) {
    const { record: id, sport } = panel.dataset;
    const record = id ? root.TAMGA.sports.watched(sport, id) : null;
    panels.set(panel, { record, sport });
    if (record) search(panel, displayName(sport, 'player', record.title), 'player');
    else paintHistory(sport);
  }

  function historyAction(button) {
    const panel = root.document.querySelector('[data-radar-lookup]');
    const state = panels.get(panel);
    if (!state || state.record) return;
    const { sport } = state;
    try {
      if (button.hasAttribute('data-radar-star')) {
        const key = button.dataset.radarStar;
        const starred = historyStore(sport).toggle(key);
        paintHistory(sport, key);
        saveNotice(panel, starred ? 'Takip listesine eklendi.' : 'Takipten çıkarıldı.');
        return;
      }
      const item = historyStore(sport).list().find(entry => entry.key === button.dataset.radarRepeat);
      if (!item) return;
      const form = panel.querySelector('[data-radar-lookup-form]');
      form.elements.namedItem('name').value = displayName(sport, item.kind || item.filter, item.query);
      form.elements.namedItem('kind').value = item.filter;
      state.pickedDuringSearch = false;
      search(panel, form.elements.namedItem('name').value, item.filter, item);
      panel.scrollIntoView({ block: 'start' });
      panel.querySelector('.radar-result-head h3')?.focus({ preventScroll: true });
    } catch {
      saveNotice(panel, 'Takip listesi güncellenemedi.');
    }
  }

  if (root.document) {
    root.document.addEventListener('submit', event => {
      const form = event.target.closest('[data-radar-lookup-form]');
      if (!form) return;
      event.preventDefault();
      const panel = form.closest('[data-radar-lookup]');
      const input = form.elements.namedItem('name');
      const query = clean(input.value);
      if (query.length < 2 || !/\p{L}/u.test(query)) {
        saveNotice(panel, 'Oyuncu veya takım adını yaz.');
        return;
      }
      const state = panels.get(panel);
      if (!state) return;
      state.pickedDuringSearch = false;
      search(panel, query, form.elements.kind?.value || 'player');
    });
    root.document.addEventListener('click', event => {
      const button = event.target.closest('[data-radar-choice],[data-radar-star],[data-radar-repeat]');
      if (!button) return;
      if (!button.hasAttribute('data-radar-choice')) {
        historyAction(button);
        return;
      }
      const panel = button.closest('[data-radar-lookup]');
      const state = panels.get(panel);
      const item = state?.matches?.[Number(button.dataset.radarChoice)];
      if (!item) return;
      state.pickedDuringSearch = true;
      present(panel, state, item, state.matches);
      resolveHistory(state, item);
      saveNotice(panel, `${displayName(state.sport, item.kind, item.name)} seçildi.`);
      panel.querySelector('.radar-site')?.focus();
    });
  }

  root.TAMGA ||= {};
  root.TAMGA.radarSearch = { render, after, lookup, cards, profileUrl };
})(globalThis);
