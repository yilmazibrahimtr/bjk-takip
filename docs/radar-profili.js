(function (root) {
  'use strict';

  const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const text = value => typeof value === 'string' ? value.trim() : typeof value === 'number' && Number.isFinite(value) ? String(value) : '';
  const numeric = value => text(value) && Number.isFinite(Number(value)) ? Number(value) : null;
  const format = value => typeof value === 'number' ? value.toLocaleString('tr-TR', { maximumFractionDigits: 2 }) : escape(value);
  const stamp = value => Number.isFinite(Date.parse(value)) ? new Intl.DateTimeFormat('tr-TR', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(value)) : '';
  const normalize = value => text(value).toLocaleLowerCase('tr').normalize('NFKD').replace(/\p{Diacritic}/gu, '').replace(/ı/g, 'i').replace(/[^a-z0-9]+/g, ' ').trim();
  const names = value => normalize(value).split(' ').sort().join(' ');
  const clubKey = value => {
    const name = normalize(value).replace(/^(?:fc|fk|sk|ac|sc|bc)\s+|\s+(?:fc|fk|sk|ac|sc|bc|a s)$/g, '');
    return /^besiktas(?:\s+(?:jk|as|fuzul|istanbul|fibabanka))*$/.test(name) ? 'besiktas' : name;
  };
  const sameName = (a, b) => Boolean(names(a) && names(a) === names(b));
  const profileNames = profile => {
    const first = text(profile?.firstname);
    const last = text(profile?.lastname);
    return [profile?.name, `${first} ${last}`, `${first.split(' ')[0]} ${last.split(' ')[0]}`, `${first.split(' ')[0]} ${last.split(' ').at(-1)}`];
  };
  const hasClubHistory = (record, club) => (record.scouting || []).some(season =>
    [...(season.teams || []), ...(season.statistics || [])].some(row => clubKey(row.team?.name) === club));
  const competitions = {
    f: [['sl', 'Süper Lig'], ['uel', 'UEFA Avrupa Ligi']],
    b: [['el', 'EuroLeague'], ['bsl', 'Basketbol Süper Ligi']],
  };

  const football = [
    ['Oyun süresi', [['Maç', 'games.appearences'], ['İlk 11', 'games.lineups'], ['Dakika', 'games.minutes'], ['Maç puanı', 'games.rating'], ['Oyuna giriş', 'substitutes.in'], ['Oyundan çıkış', 'substitutes.out'], ['Yedek kulübesi', 'substitutes.bench']]],
    ['Hücum', [['Gol', 'goals.total'], ['Asist', 'goals.assists'], ['Şut', 'shots.total'], ['İsabetli şut', 'shots.on'], ['Ofsayt', 'offsides'], ['Başarılı dripling', 'dribbles.success'], ['Dripling denemesi', 'dribbles.attempts']]],
    ['Pas ve savunma', [['Toplam pas', 'passes.total'], ['Kilit pas', 'passes.key'], ['Pas isabeti (kaynak değeri)', 'passes.accuracy'], ['Top kapma', 'tackles.total'], ['Blok', 'tackles.blocks'], ['Pas arası', 'tackles.interceptions'], ['İkili mücadele', 'duels.total'], ['Kazanılan mücadele', 'duels.won'], ['Geçildiği dripling', 'dribbles.past']]],
    ['Disiplin ve kaleci', [['Yaptırdığı faul', 'fouls.drawn'], ['Yaptığı faul', 'fouls.committed'], ['Sarı kart', 'cards.yellow'], ['İkinci sarı kart', 'cards.yellowred'], ['Kırmızı kart', 'cards.red'], ['Kazandırdığı penaltı', 'penalty.won'], ['Sebep olduğu penaltı', 'penalty.commited'], ['Penaltı golü', 'penalty.scored'], ['Kaçırdığı penaltı', 'penalty.missed'], ['Kurtardığı penaltı', 'penalty.saved'], ['Kurtarış', 'goals.saves'], ['Yediği gol', 'goals.conceded']]],
  ];
  const espn = [
    ['Sezon toplamları', [['Maç (kaynak)', 'm'], ['Sonradan giriş', 'sub'], ['Gol', 'g'], ['Asist', 'a'], ['Şut', 'sh'], ['İsabetli şut', 'sot'], ['Ofsayt', 'off'], ['Yapılan faul', 'fc'], ['Yaptırdığı faul', 'fs'], ['Sarı kart', 'yc'], ['Kırmızı kart', 'rc'], ['Kendi kalesine gol', 'og']]],
    ['Kaleci verileri', [['Kurtarış', 'sv'], ['Karşılaştığı şut', 'sf'], ['Yediği gol', 'ga']]],
  ];
  const basketball = [
    ['Katılım ve hücum', [['Maç', 'm'], ['İlk beş', 'gs'], ['Dakika / maç', 'min'], ['Sayı / maç', 'pts'], ['Asist / maç', 'ast'], ['Hücum ribaundu / maç', 'or'], ['Top kaybı / maç', 'to'], ['PIR / maç', 'pir']]],
    ['Savunma', [['Ribaund / maç', 'reb'], ['Savunma ribaundu / maç', 'dr'], ['Top çalma / maç', 'stl'], ['Blok / maç', 'blk'], ['Faul / maç', 'pf'], ['Faul aldırma / maç', 'fd']]],
    ['Şut / maç', [['2 sayı isabet', 'p2m'], ['2 sayı deneme', 'p2a'], ['3 sayı isabet', 'p3m'], ['3 sayı deneme', 'p3a'], ['Serbest atış isabet', 'ftm'], ['Serbest atış deneme', 'fta']]],
  ];

  function lookup(object, path) {
    return path.split('.').reduce((value, key) => value?.[key], object);
  }

  function statGroups(spec, input, fixture = false) {
    return spec.map(([group, fields]) => [group, fields.flatMap(([label, path]) => {
      const value = lookup(input, path) ?? (path === 'games.appearences' ? input.games?.appearances : null);
      if (fixture && ['games.appearences', 'games.lineups'].includes(path)) return [];
      return text(value) ? [[label, numeric(value) ?? value]] : [];
    })]).filter(([, rows]) => rows.length);
  }

  function matchLocal(record, sport, source) {
    const rows = [];
    const profile = record.scouting?.[0]?.profile;
    const candidates = profile ? profileNames(profile) : [record.title];
    const playerName = value => candidates.some(candidate => sameName(value, candidate));
    const season = source.latestSeason;
    const fresh = !source.api?.season || !season || source.api.season === season;
    for (const row of (fresh ? source.api?.players : []) || []) {
      if (playerName(row.name)) rows.push({ row, kind: 'api', competition: row.lg, season: source.api.season, modified: source.api.checked });
    }
    for (const [key, competition] of competitions[sport]) {
      const league = source.lig?.[key];
      const metadata = { competition, modified: league?.modified, season: /\b\d{4}\s*[-–/]\s*\d{2,4}\b/.exec(league?.title || '')?.[0] };
      for (const row of league?.roster || []) {
        if (!row.staff && playerName(row.name)) rows.push({ row, kind: 'roster', ...metadata });
      }
      for (const row of league?.players || []) {
        if (playerName(row.name)) rows.push({ row, kind: 'sheet', ...metadata });
      }
      for (const leader of league?.leaders || []) {
        for (const row of leader.list || []) {
          if (playerName(row.name)) rows.push({ row, kind: 'leader', label: leader.k, ...metadata });
        }
      }
    }
    const club = clubKey(record.team);
    const previouslyBesiktas = hasClubHistory(record, 'besiktas');
    if (!club || club === 'besiktas' || previouslyBesiktas) {
      for (const data of [source.club, ...(source.clubArchives || [])].filter(Boolean)) {
        const localCandidates = data.players.flatMap((player, index) => playerName(player.name) ? [{ player, index }] : []);
        if (localCandidates.length === 1) {
          rows.push({ kind: 'club', row: { team: 'Beşiktaş' }, current: data === source.club, data, ...localCandidates[0] });
        }
      }
    }

    const teams = [...new Map(rows.filter(x => clubKey(x.row.team)).map(x => [clubKey(x.row.team), x.row.team])).entries()];
    const verifiedTeams = profile ? teams.filter(([key]) => hasClubHistory(record, key)).map(([key]) => key) : [];
    const selected = club ? [club] : verifiedTeams.length ? verifiedTeams : teams.length === 1 ? [teams[0][0]] : [];
    if (!selected.length) return { ambiguous: teams.length > 1, choices: teams.map(([, label]) => label), rows: [] };
    const chosen = rows.filter(x => selected.includes(clubKey(x.row.team)) || (x.kind === 'club' && previouslyBesiktas));
    // Separate players with the same name who appear in one squad list.
    const squads = new Map();
    for (const value of chosen.filter(x => x.kind === 'roster' && text(x.row.no))) {
      const key = `${value.competition}:${clubKey(value.row.team)}`;
      if (!squads.has(key)) squads.set(key, new Set());
      squads.get(key).add(text(value.row.no));
    }
    if ([...squads.values()].some(numbers => numbers.size > 1) && !(selected.length === 1 && selected[0] === 'besiktas' && chosen.some(x => x.kind === 'club'))) return { ambiguous: true, choices: [], rows: [] };
    const official = chosen.find(x => x.kind === 'club' && x.current);
    return { ambiguous: false, choices: teams.map(([, label]) => label), rows: chosen, official };
  }

  function admit(data, record, confirmedId) {
    const profile = data?.profile;
    if (data?.format !== 'tamga-radar' || data.version !== 1 || data.source !== 'API-Football' ||
        !Number.isSafeInteger(profile?.id) || profile.id <= 0 || !text(profile.name) || !/^\d{4}$/.test(String(data.season)) ||
        !Number.isFinite(Date.parse(data.retrievedAt)) || !Array.isArray(data.statistics) || !Array.isArray(data.matches) ||
        !Array.isArray(data.teams) || !Array.isArray(data.transfers)) throw Error('Geçerli bir TAMGA oyuncu veri dosyası seç.');
    const existing = Array.isArray(record.scouting) ? record.scouting : [];
    if (existing.some(item => item.profile.id !== profile.id)) throw Error('Bu oyuncu kaydı başka bir API-Football kimliğine bağlı. Ayrı bir Radar kaydı kullan.');
    if (!existing.length && confirmedId !== profile.id && !profileNames(profile).some(name => sameName(name, record.title))) {
      throw Error(`Dosyadaki oyuncu ${profile.name}. Bu veriyi eklemek için Radar kaydındaki tam adı oyuncu dosyasıyla eşleştir.`);
    }
    const season = Number(data.season);
    if (data.statistics.some(row => !row?.team?.name || !row?.league?.name || (row.league.season != null && Number(row.league.season) !== season)) ||
        data.teams.some(row => !text(row?.team?.name)) || data.transfers.some(row => !row || typeof row !== 'object' || Array.isArray(row)) ||
        data.matches.some(row => !Number.isSafeInteger(row?.id) || row.id <= 0 || !Number.isFinite(Date.parse(row.date)) || !row.statistics || !text(row.opponent))) {
      throw Error('Oyuncu dosyasındaki sezon veya maç bilgileri tutarsız.');
    }
    const previous = existing.find(item => Number(item.season) === season);
    const matches = [...new Map([...(previous?.matches || []), ...data.matches].map(match => [`${match.id}:${match.team}`, match])).values()].sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
    const keepStats = previous?.statistics.length && !data.statistics.length;
    const updated = { ...data, matches, statistics: keepStats ? previous.statistics : data.statistics,
      statsAt: keepStats ? previous.statsAt || previous.retrievedAt : data.retrievedAt,
      teams: data.teams.length ? data.teams : previous?.teams || [], transfers: data.transfers.length ? data.transfers : previous?.transfers || [] };
    return [updated, ...existing.filter(item => Number(item.season) !== season)].sort((a, b) => Number(b.season) - Number(a.season));
  }

  const teamName = (value, sport) => root.TAMGA.sports.teamName?.(value, sport) || escape(value);
  function facts(f, sport) {
    const content = f.filter(([, value]) => text(value));
    return content.length ? `<div class="facts radar-facts">${content.map(([label, value]) => `<div><span>${escape(label)}</span><b>${['Kulüp', 'Önceki takım'].includes(label) ? teamName(value, sport) : format(value)}</b></div>`).join('')}</div>` : '';
  }

  function link(label, url) {
    const safe = root.TAMGA.sports.safeLink(url);
    return safe ? `<a href="${escape(safe)}" target="_blank" rel="noopener noreferrer">${escape(label)}</a>` : '';
  }

  function groups(spec, input, fixture = false) {
    return statGroups(spec, input, fixture).map(([title, rows]) => `<h4>${escape(title)}</h4>${facts(rows)}`).join('');
  }

  function table(head, rows, sport) {
    if (!rows.length) return '';
    return `<div class="tbl"><table><thead><tr>${head.map(key => `<th>${escape(key)}</th>`).join('')}</tr></thead><tbody>
      ${rows.map(row => `<tr>${row.map((value, index) => `<td>${text(value) ? ['Takım', 'Rakip', 'Geldiği kulüp', 'Gittiği kulüp'].includes(head[index]) ? teamName(value, sport) : format(value) : '–'}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  }

  function localStatistics(local, sport, source) {
    const stats = local.rows.filter(x => x.kind === 'sheet' || x.kind === 'api');
    const leaders = local.rows.filter(x => x.kind === 'leader');
    const rosters = local.rows.filter(x => x.kind === 'roster');
    const displays = [];
    const seen = new Set();
    const statKey = value => `${value.kind}:${value.competition}:${clubKey(value.row.team)}`;
    for (const value of stats) {
      const key = statKey(value);
      if (seen.has(key)) continue;
      if (stats.filter(row => statKey(row) === key).length !== 1) continue;
      seen.add(key);
      const provider = value.kind === 'sheet' ? 'Lig Excel’i' : source.api?.source || (sport === 'f' ? 'ESPN' : 'EuroLeague');
      displays.push(`<details class="card radar-details"><summary>${teamName(value.row.team, sport)} · ${escape([value.competition || 'Sezon', provider].join(' · '))}</summary>
        <p class="small mute">${escape([value.season, stamp(value.modified)].filter(Boolean).join(' · '))}</p>
        ${groups(sport === 'b' ? basketball : (/^G$|Goalkeeper/i.test(value.row.pos || '') ? espn : [espn[0]]), value.row)}</details>`);
    }
    const leagueRows = values => values.map(x => [x.competition, x.season, x.row.team]);
    return displays.join('') + (leaders.length ? `<details class="card radar-details"><summary>Oyuncu sıralamaları · Lig Excel’i</summary>
      ${table(['Kulvar', 'Sezon', 'Takım', 'İstatistik', 'Sıra', 'Değer'], leagueRows(leaders).map((row, i) => [...row, leaders[i].label, leaders[i].row.r, leaders[i].row.v]), sport)}</details>` : '') +
      (rosters.length ? `<details class="card radar-details"><summary>Kadro bilgileri · Lig Excel’i</summary>
      ${table(['Kulvar', 'Sezon', 'Takım', 'Mevki', 'Forma', 'Uyruk', 'Yaş', 'Boy (cm)'], leagueRows(rosters).map((row, i) => {
        const { role, no, c, age, h } = rosters[i].row;
        return [...row, role, no, c, age, h];
      }), sport)}</details>` : '');
  }

  function clubExcel(local, sport) {
    return local.rows.filter(x => x.kind === 'club').map(({ player, index, current, data }) => {
      const competitions = [['sl', 'Süper Lig'], ['uel', 'Avrupa Ligi'], ['tk', 'Türkiye Kupası'], ['all', 'Toplam']];
      const totals = competitions.flatMap(([key, label]) => {
        const row = player.comp?.[key];
        return row?.m ? [[label, row.m, row.dk, row.g, row.a, row.ort]] : [];
      });
      const detail = sport === 'f'
        ? table(['Kulvar', 'Maç', 'Dakika', 'Gol', 'Asist', 'Puan'], totals)
        : table(['Rakip', 'Kulvar', 'Dakika', 'Sayı', 'Ribaund', 'Asist', 'PIR'],
          (player.games || []).map(row => [row['RAKİP'], row['TURNUVA'], row.Dakika, row.Sayı, row.Total, row.AST, row.PIR]), sport);
      const club = teamName('Beşiktaş', sport);
      const button = current ? `<button type="button" class="btn ghost" data-go="${sport}-oyuncu-${index}">${club} oyuncu dosyasını aç</button>` : '';
      return `<details class="card radar-details"><summary>${club} Excel’i · ${escape(data.season)}</summary>
        <p class="small mute">${escape(stamp(data.updated))}</p>${detail}${button}</details>`;
    }).join('');
  }

  function uploadedSeason(season) {
    const lists = season.statistics.map(stat => `<details class="card radar-details"><summary>${teamName(stat.team.name, 'f')} · ${escape(stat.league.name)}</summary>${groups(football, stat) || '<p>Bu kulvar için istatistik yok.</p>'}</details>`).join('');
    const matches = season.matches.map(match => `<details class="card radar-details"><summary>${[escape(stamp(match.date)), teamName(match.opponent, 'f'), escape(match.score)].filter(Boolean).join(' · ')}</summary>
      <p class="small mute">${[escape(match.league), teamName(match.team, 'f'), match.home ? 'İç saha' : 'Deplasman'].filter(Boolean).join(' · ')}</p>${groups(football, match.statistics, true) || '<p>Sağlayıcı bu maç için oyuncu istatistiği yayımlamamış.</p>'}</details>`).join('');
    return `<section><h2>${escape(season.season)} sezonu · API-Football</h2><p class="note">Sezon verisi ${escape(stamp(season.statsAt || season.retrievedAt))}.</p>
      ${lists || '<p>Bu sezon için sağlanan kulvar istatistiği yok.</p>'}<h3>Maç maç performans</h3>${matches || '<p>Bu sezon için kaydedilmiş maç ayrıntısı yok.</p>'}
      ${Array.isArray(season.warnings) ? season.warnings.map(warning => `<p class="note">${escape(warning)}</p>`).join('') : ''}</section>`;
  }

  function localProfile(record, local, heading, sport) {
    const first = record.scouting?.[0]?.profile;
    const roster = local.rows.find(x => x.kind === 'roster')?.row || {};
    const api = local.rows.find(x => x.kind === 'api')?.row || {};
    const player = local.official?.player || local.rows.find(x => x.kind === 'club')?.player;
    const extras = record.profileNotes || {};
    const actualName = first?.name || player?.name || record.title;
    const fullName = first ? profileNames(first)[1].trim() : '';
    const bio = facts([
      ['Tam adı', fullName && !sameName(actualName, fullName) ? fullName : ''],
      ['Kulüp', record.team || roster.team || api.team || (player ? 'Beşiktaş' : '')],
      ['Mevki', extras.position || player?.bio?.posLong || player?.pos || roster.role || api.pos || first?.position],
      ['Uyruk', extras.country || first?.nationality || player?.country || roster.c], ['Doğum', extras.born || stamp(first?.birth?.date) || player?.born],
      ['Doğum yeri', first?.birth?.place || player?.bio?.place], ['Yaş (kaynak)', first?.age ?? roster.age],
      ['Boy', extras.height || first?.height || player?.height || player?.bio?.height || (roster.h ? `${roster.h} cm` : '')], ['Kilo', first?.weight],
      ['Ayak', extras.foot || player?.bio?.foot], ['Forma', roster.no ?? player?.no ?? api.no ?? first?.number],
      ['Önceki takım', player?.prevTeam], ['Sözleşme bitişi', stamp(extras.contract) || stamp(player?.contract)],
      ['Piyasa değeri', extras.value || (numeric(player?.value) !== null ? `${format(numeric(player.value))} €` : '')],
    ], sport);
    const photo = player?.photo || api.photo;
    const picture = root.TAMGA.sports.playerBadge?.(actualName, photo, 'radar') || '';
    return `${heading ? `<h1>${escape(actualName)}</h1>` : ''}<section class="card radar-identity">${picture}
      <div><h2>Künye</h2>${record.status ? `<p class="small mute">Transfer takibi · ${escape(record.status)}</p>` : ''}
      ${bio || '<p>Bu oyuncunun künye bilgilerini aşağıdan ekleyebilirsin.</p>'}</div></section>`;
  }

  function notes(record, sport) {
    const values = record.profileNotes || {};
    const inputs = [['position', 'Mevki'], ['country', 'Uyruk'], ['born', 'Doğum tarihi', 'date'], ['height', 'Boy'], ['foot', 'Ayak'], ['contract', 'Sözleşme bitişi', 'date'], ['value', 'Piyasa değeri ve para birimi']];
    return `<details class="card radar-details"><summary>Künye bilgisi ekle veya düzenle</summary>
      <form class="sport-form" data-radar-bio="${sport}" data-id="${escape(record.id)}">
        ${inputs.map(([id, label, type]) => `<div class="field"><label for="radar-${id}">${label}</label><input id="radar-${id}" name="${id}" type="${type || 'text'}" maxlength="100" value="${escape(values[id])}"></div>`).join('')}
        <div class="field"><label for="radar-source">Künye kaynağı</label><input id="radar-source" name="source" type="url" maxlength="2048" value="${escape(values.source)}"></div>
        <p class="small" role="status"></p><div class="inline"><button type="submit" class="btn">Künyeyi kaydet</button></div>
      </form></details>`;
  }

  function render(sport, record, source) {
    if (sport === 'b') record = { ...record, title: root.TAMGA.basketballNames.playerName(record.title) };
    const local = matchLocal(record, sport, source);
    const imported = record.scouting || [];
    const latest = imported[0];
    const history = latest ? table(['Takım', 'Sezonlar'], latest.teams.map(row => [row.team?.name, Array.isArray(row.seasons) ? row.seasons.join(', ') : '']), sport) : '';
    const transfers = latest ? table(['Tarih', 'Geldiği kulüp', 'Gittiği kulüp', 'Tür veya bedel'], latest.transfers.map(row => [stamp(row.date), row.teams?.out?.name, row.teams?.in?.name, row.type]), sport) : '';
    const archive = localStatistics(local, sport, source) + clubExcel(local, sport);
    const directories = [link('Radar kaynağı', record.url), link('Künye kaynağı', record.profileNotes?.source)].filter(Boolean);
    const lookup = root.TAMGA.radarSearch;
    const archiveContent = `${localProfile(record, local, !lookup, sport)}${notes(record, sport)}
      <h2>Sezon istatistikleri</h2>
      ${local.ambiguous ? '<p class="card">Aynı adı taşıyan birden fazla kayıt bulundu. Takımı Radar listesinden düzenle veya oyuncu kimliği içeren veri dosyası ekle.</p>' : ''}
      ${archive || (imported.length ? '' : '<p class="mute">Bu oyuncu için kayıtlı sezon istatistiği yok.</p>')}
      ${imported.map(uploadedSeason).join('')}
      ${history || transfers ? `<h2>Kariyer ve transferler</h2>${history}${transfers}<p class="note">Kaynak API-Football · ${escape(stamp(latest.retrievedAt))}</p>` : ''}`;
    return `<button type="button" class="back" data-go="${sport}-transfer">‹ Transfer radarı</button>
      ${lookup ? `<h1>${escape(record.title)}</h1>${lookup.render(sport, record)}
        <details class="card radar-details radar-saved"><summary>Kayıtlı oyuncu bilgileri</summary>${archiveContent}</details>` : archiveContent}
      ${directories.length ? `<h2>Diğer bağlantılar</h2><div class="inline radar-source-links">${directories.join('')}</div>` : ''}`;
  }

  if (root.document) {
    root.document.addEventListener('submit', event => {
      const form = event.target.closest('form[data-radar-bio]');
      if (!form) return;
      event.preventDefault();
      const status = form.querySelector('[role="status"]');
      try {
        const fields = new FormData(form);
        const values = Object.fromEntries(['position', 'country', 'born', 'height', 'foot', 'contract', 'value', 'source'].map(key => [key, text(fields.get(key))]));
        if (values.source && !root.TAMGA.sports.safeLink(values.source)) throw Error('Geçerli bir kaynak bağlantısı gir.');
        root.TAMGA.sports.updateWatched(form.dataset.radarBio, form.dataset.id, record => ({ ...record, profileNotes: values }));
        root.bjkRender();
      } catch (error) { status.textContent = error.message; }
    });

  }

  root.TAMGA ||= {};
  root.TAMGA.radarProfile = { render, admit, matchLocal, sameName, clubKey, hasClubHistory, statGroups };
})(globalThis);
