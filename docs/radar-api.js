(function (root) {
  'use strict';

  const base = 'https://v3.football.api-sports.io/';
  const finished = new Set(['FT', 'AET', 'PEN']);
  const paths = new Set(['status', 'players', 'players/profiles', 'players/teams', 'transfers', 'fixtures', 'fixtures/players']);
  const keyPattern = /^[A-Za-z0-9_-]{16,128}$/;

  function failure(message, code) {
    return Object.assign(Error(message), { code });
  }

  function readResponse(path, { status, body }) {
    if (status === 204) return { response: [] };
    const errors = Object.entries(body?.errors || {}).map(([key, value]) => `${key} ${value}`).join(' ');
    if (status === 429 || /quota|rate limit|request limit|daily limit|too many requests|requests per/i.test(errors)) {
      throw failure('API-Football istek sınırına ulaştı. Daha sonra yeniden dene.', 'quota');
    }
    if (status === 401 || status === 403 || /invalid (?:api[ -]?)?key|api key|token|access denied/i.test(errors)) {
      throw failure('API-Football anahtarı veya erişim izni doğrulanamadı.', 'key');
    }
    if (/season|sezon|free plan|subscription|plan/i.test(errors)) {
      throw failure('API-Football bu sezonu hesabına açmıyor. Başka bir sezon seç.', 'season');
    }
    if (status < 200 || status >= 300 || errors || !(path === 'status' ? body?.response?.subscription : Array.isArray(body?.response))) {
      throw failure('API-Football bu sorguyu tamamlayamadı. Daha sonra yeniden dene.', 'provider');
    }
    return body;
  }

  function officialClient(key, fetcher = fetch) {
    if (typeof key !== 'string' || !keyPattern.test(key)) throw failure('Geçerli bir API-Football anahtarı gir.', 'key');
    return async (path, query) => {
      if (!paths.has(path)) throw Error('Desteklenmeyen API-Football uç noktası.');
      const url = new URL(path, base);
      for (const [name, value] of Object.entries(query)) url.searchParams.set(name, String(value));
      let response;
      try {
        response = await fetcher(url, { headers: { 'x-apisports-key': key }, redirect: 'error', credentials: 'omit', cache: 'no-store', signal: AbortSignal.timeout(18000) });
      } catch {
        throw failure('API-Football bağlantısı kurulamadı. İnternet bağlantını kontrol et.', 'network');
      }
      return readResponse(path, { status: response.status, body: await response.json().catch(() => null) });
    };
  }

  async function searchPlayers(request, search, page = 1) {
    const query = search.trim();
    const id = /^\d+$/.test(query) ? Number(query) : null;
    if (!Number.isSafeInteger(page) || page < 1) throw Error('Geçersiz arama sayfası.');
    if (id !== null && (!Number.isSafeInteger(id) || id < 1)) throw Error('Geçerli bir oyuncu kimliği gir.');
    if (id === null && (query.length < 4 || query.length > 80)) throw Error('Oyuncunun soyadını en az dört harfle yaz veya oyuncu kimliğini gir.');
    const result = await request('players/profiles', id === null ? { search: query, page } : { player: id });
    const players = new Map();
    for (const { player } of result.response.filter(Boolean)) {
      if (Number.isSafeInteger(player?.id) && player.id > 0 && (id === null || id === player.id) &&
        typeof player.name === 'string' && player.name.trim()) players.set(player.id, player);
    }
    return { players: [...players.values()], page, hasNext: id === null && Number(result.paging?.total) > page };
  }

  async function allPages(request, path, query) {
    const first = await request(path, query);
    const count = Number(first.paging?.total || 1);
    if (!Number.isSafeInteger(count) || count < 1 || count > 20) throw Error('Bu sorgunun sayfa bilgisi geçersiz veya kapsamı çok geniş.');
    const rows = [...first.response];
    for (let page = 2; page <= count; page++) rows.push(...(await request(path, { ...query, page })).response);
    return rows;
  }

  function schedule(groups, competitions) {
    const matches = new Map();
    groups.forEach((group, i) => {
      for (const row of group.response) {
        const fixture = row.fixture;
        if (!Number.isSafeInteger(fixture?.id) || !finished.has(fixture.status?.short) || !Number.isFinite(Date.parse(fixture.date))) continue;
        const team = competitions[i].team;
        const home = row.teams?.home?.id === team;
        const away = row.teams?.away?.id === team;
        if (!home && !away) continue;
        const opponent = home ? row.teams.away?.name : row.teams.home?.name;
        const label = home ? row.teams.home?.name : row.teams.away?.name;
        if (!opponent || !label) continue;
        const score = Number.isFinite(row.goals?.home) && Number.isFinite(row.goals?.away) ? `${row.goals.home}–${row.goals.away}` : '';
        matches.set(`${fixture.id}:${team}`, { id: fixture.id, date: fixture.date, league: row.league?.name || '', teamId: team, team: label, opponent, home, score });
      }
    });
    return [...matches.values()].sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
  }

  async function collectPlayer(request, id, season, matchLimit = 12, { profile: selected, fixtureBudget = Math.max(matchLimit, 30) } = {}) {
    if (!Number.isSafeInteger(id) || id <= 0 || !Number.isInteger(season) || !/^\d{4}$/.test(String(season))) throw Error('Geçerli oyuncu kimliği ve dört haneli sezon yılı gir.');
    if (!Number.isInteger(matchLimit) || matchLimit < 0 || matchLimit > 60) throw Error('Maç sınırı 0 ile 60 arasında olmalı.');
    const responses = await Promise.allSettled([
      selected?.id === id ? { response: [{ player: selected }] } : request('players/profiles', { player: id }),
      allPages(request, 'players', { id, season }),
      request('players/teams', { player: id }),
      request('transfers', { player: id }),
    ]);
    const [identityResult, seasonResult, clubsResult, movesResult] = responses;
    const identity = identityResult.value?.response || [];
    const seasonal = seasonResult.value || [];
    const clubs = clubsResult.value?.response || [];
    const moves = movesResult.value?.response || [];
    const profile = identity.find(row => row.player?.id === id)?.player || seasonal.find(row => row.player?.id === id)?.player;
    if (!profile?.name) {
      if (identityResult.status === 'rejected' && seasonResult.status === 'rejected') throw identityResult.reason;
      throw Error('Bu kimlik için oyuncu künyesi bulunamadı.');
    }
    const statistics = seasonal.filter(row => row.player?.id === id).flatMap(row => row.statistics || []);
    const competitions = [...new Map(statistics.filter(row => Number.isSafeInteger(row.team?.id) && Number.isSafeInteger(row.league?.id) && (row.games?.appearences ?? row.games?.appearances) !== 0)
      .map(row => [`${row.team.id}:${row.league.id}`, { team: row.team.id, league: row.league.id }])).values()];
    const matches = [];
    const warnings = [];
    if (seasonResult.status === 'rejected') warnings.push(seasonResult.reason?.code ? seasonResult.reason.message : 'Sezon istatistikleri sağlayıcıdan alınamadı.');
    if (clubsResult.status === 'rejected' || movesResult.status === 'rejected') warnings.push('Kariyer veya transfer geçmişi kısmen alındı.');
    if (matchLimit && competitions.length) {
      const calendars = await Promise.allSettled(competitions.map(choice => request('fixtures', { ...choice, season, status: 'FT-AET-PEN' })));
      const fixtures = schedule(calendars.map(result => result.value || { response: [] }), competitions);
      let partial = calendars.some(result => result.status === 'rejected');
      // A club fixture may have no box score or the player may not have been in the squad.
      for (const { teamId, ...match } of fixtures.slice(0, fixtureBudget)) {
        if (matches.length >= matchLimit) break;
        try {
          const box = await request('fixtures/players', { fixture: match.id, team: teamId });
          const stats = box.response.find(row => row.team?.id === teamId)?.players?.find(row => row.player?.id === id)?.statistics?.[0];
          if (stats) matches.push({ ...match, statistics: stats });
        } catch (error) {
          partial = true;
          if (['key', 'quota', 'network'].includes(error.code)) break;
        }
      }
      if (partial || (fixtures.length > fixtureBudget && matches.length < matchLimit)) {
        warnings.push('Maç ayrıntıları kısmen alındı. Sağlayıcının kapsama ve kota durumunu kontrol et.');
      }
    }
    return { format: 'tamga-radar', version: 1, source: 'API-Football', season, retrievedAt: new Date().toISOString(),
      profile, statistics, matches, matchLimit, warnings,
      teams: clubs.filter(row => row.team?.name), transfers: moves.find(row => row.player?.id === id)?.transfers || [] };
  }

  root.TAMGA ||= {};
  root.TAMGA.radarApi = { collectPlayer, officialClient, searchPlayers, readResponse, keyPattern };
})(globalThis);
