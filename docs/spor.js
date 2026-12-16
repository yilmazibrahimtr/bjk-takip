(function (root) {
  'use strict';

  const sources = {
    f: [
      ['Beşiktaş JK · Futbol', 'https://www.bjk.com.tr/TR/brans/1/futbol.html'],
      ['TFF · Süper Lig haberleri', 'https://www.tff.org/default.aspx?pageid=182'],
      ['KAP · Beşiktaş Futbol bildirimleri', 'https://www.kap.org.tr/tr/sirket-bilgileri/ozet/881-besiktas-futbol-yatirimlari-sanayi-ve-ticaret-a-s'],
    ],
    b: [
      ['Beşiktaş JK · Basketbol', 'https://www.bjk.com.tr/tr/haber_listesi/4/2/12'],
      ['TBF · Basketbol Süper Ligi haberleri', 'https://www.tbf.org.tr/ligler/bsl/haberler'],
    ],
  };
  const newsSources = [
    ['Futbol ve genel spor', [
      ['bjk', 'Beşiktaş JK', 'https://www.bjk.com.tr/tr/mobil/haberler', 'img/0d7efc1766c9d8-96.png'],
      ['uefa', 'UEFA', 'https://www.uefa.com/', 'img/haber/uefa.svg'],
      ['tff', 'Türkiye Futbol Federasyonu', 'https://www.tff.org/default.aspx?pageID=237', 'img/haber/tff.png'],
      ['transfermarkt', 'Transfermarkt Türkiye', 'https://www.transfermarkt.com.tr/', 'img/radar/transfermarkt.png'],
      ['capology', 'Capology', 'https://www.capology.com/', 'img/radar/capology.jpg'],
      ['ortacizgi', 'Orta Çizgi', 'https://ortacizgi.com/', 'img/haber/ortacizgi.png'],
      ['kartalrecord', 'Kartal Record', 'https://kartalrecord.com/', 'img/haber/kartalrecord.png'],
      ['bein', 'beIN Sports', 'https://beinsports.com.tr/', 'img/haber/bein.svg'],
    ]],
    ['Basketbol', [
      ['euroleague', 'EuroLeague', 'https://www.euroleaguebasketball.net/en/euroleague/news/', 'img/radar/euroleague.png'],
      ['hoopmarkt', 'Hoopmarkt', 'https://hoopmarkt.com/transfers/', 'img/radar/hoopmarkt.svg'],
      ['tblstat', 'TBLStat.net', 'https://www.tblstat.net/'],
      ['nba', 'NBA.com', 'https://www.nba.com/news', 'img/haber/nba.svg'],
      ['cbssports', 'CBS Sports NBA', 'https://www.cbssports.com/nba/', 'img/haber/cbssports.svg'],
    ]],
  ];
  const statuses = ['Takipte', 'İddia', 'Resmî açıklama', 'Kapandı'];
  const storeKey = 'tamga:spor:kayitlar:v1';
  const escape = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const brans = { f: 'Futbol', b: 'Basketbol' };
  const zone = { timeZone: 'Asia/Seoul' };
  const calendarDay = new Intl.DateTimeFormat('sv-SE', { ...zone, dateStyle: 'short' });
  let editing = null;

  function matchTime(fixture) {
    const date = fixture.date;
    const time = typeof date === 'string' ? Date.parse(date) : NaN;
    if (!Number.isFinite(time)) return null;
    const day = date.slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day)) return null;
    const utcDay = Date.parse(day);
    if (!Number.isFinite(utcDay) || new Date(utcDay).toISOString().slice(0, 10) !== day) return null;
    const timed = fixture.status === 'NS' && /T\d{2}:\d{2}.*(?:Z|[+-]\d{2}:\d{2})$/.test(date);
    return { time: timed ? time : Date.parse(day + 'T00:00:00+09:00'), day: timed ? calendarDay.format(time) : day, timed };
  }

  function nextFixture(fixtures, now) {
    const today = calendarDay.format(now);
    let next = null;
    for (const fixture of fixtures) {
      if (!['NS', 'TBD'].includes(fixture.status) || !fixture.home?.name || !fixture.away?.name) continue;
      const when = matchTime(fixture);
      if (!when || (when.timed ? when.time <= now : when.day < today)) continue;
      if (!next || when.time < next.time) next = { fixture, ...when };
    }
    return next;
  }

  function remaining(time, now) {
    const seconds = Math.max(0, Math.ceil((time - now) / 1000));
    return [Math.floor(seconds / 86400), Math.floor(seconds / 3600) % 24, Math.floor(seconds / 60) % 60, seconds % 60];
  }

  const countdownLabels = ['gün', 'saat', 'dk', 'sn'];
  const countdownParts = parts => parts.map((part, index) => `<span><b>${String(part).padStart(2, '0')}</b><small>${countdownLabels[index]}</small></span>`).join('');
  function countdown(time, now) {
    if (!Number.isFinite(time) || time <= now) return '';
    return `<div class="sport-countdown" role="timer" aria-label="Maçın başlamasına kalan süre" aria-live="off" data-next-kickoff="${time}">${countdownParts(remaining(time, now))}</div>`;
  }

  const clubAffixes = /^(?:ac|bc|bk|cf|fc|fk|jk|ofk|sc|sk|kulubu|gmbh)$/;
  const clubAliases = new Map([
    ['besiktas', 'bjk', 'besiktasjk', 'jkbesiktas', 'besiktasfuzulistanbul', 'besiktasfuzul',
      'besiktasistanbul', 'besiktasjimnastikkulubu', 'besiktasbasketbol', 'besiktasfibabankistanbul',
      'besiktasfibabanka', 'besiktasgain', 'besiktascolaturka', 'besiktasboa', 'besiktasemlakjet',
      'besiktasicrypex', 'besiktasvodafone', 'besiktasmilangaz', 'besiktassompojapan', 'besiktasintegralforex'],
    ['bayerleverkusen', 'leverkusen', 'bayer04leverkusen', 'bayer04leverkusenfussball'],
    ['bordobandirma', 'bandirma', 'bandirmabordo', 'pizzabullsbordobandirma', 'parmosbordo', 'parmosotelbandirmabordobasketbol'],
    ['dubaibasketball', 'dubai', 'dubaibasketbol', 'dubaibc', 'bcdubai', 'dubaibasketballclub'],
    ['yukateldenizli', 'yukateldenizlibasket', 'denizlibasket', 'merkezefendibelediyesi', 'yukatelmerkezefendi'],
    ['bioteknokentkorfez', 'bioteknokorfezbasket', 'bioteknokentkorfezbasket', 'bioteknokentkorfezbasketbol'],
    ['aliagapetkim', 'aliagapetkimspor', 'petkimspor'],
    ['fenerbahce', 'fenerbahcetarfin', 'fenerbahcetarfinistanbul', 'fenerbahcebeko', 'fenerbahcebekoistanbul'],
    ['galatasaray', 'galatasaraymcttechnic', 'galatasaraymcttechique', 'galatasaraymcttechnique', 'galatasaraynef'],
    ['asvel', 'ldlcasvel', 'ldlcasvelvilleurbanne', 'asvelvilleurbanne'],
    ['bursaspor', 'bursasporbasketbol', 'bursasporbasketball'],
    ['olimpiamilano', 'olimpiamilan', 'armaniolimpiamilan', 'armaniolimpiamilano', 'ea7emporioarmanimilan', 'ea7emporioarmanimilano'],
    ['bayernmunih', 'fcbayernmunich', 'bayernmunich'],
    ['crvenazvezda', 'crvenazvezdameridianbetbelgrade', 'crvenazvezdameridianbet'],
    ['panathinaikos', 'panathinaikosaktorathens', 'panathinaikosaktor'],
    ['olympiacos', 'olympiacospiraeus', 'olympiacospireaus', 'olympiakos'],
    ['partizan', 'partizanmozzartbetbelgrade', 'partizanmozzartbet'],
    ['baskonia', 'kosnerbaskoniavitoriagasteiz', 'baskoniavitoriagasteiz'],
    ['anadoluefes', 'anadoluefesistanbul'],
    ['amedspor', 'amedsfk', 'amedsk', 'amedsporfaaliyetler'],
    ['basaksehir', 'basaksehirfk', 'istanbulbasaksehir', 'ramsbasaksehir'],
    ['erzurumsporfk', 'erzurumbb', 'bberzurumspor', 'erzurumspor'],
    ['unionstgilloise', 'unionsaintgilloise', 'royaleunionsaintgilloise'],
    ['omonia', 'omonianicosia', 'omonialefkosa'],
    ['bahcesehirkoleji', 'bahcesehircollegeistanbul', 'bahcesehirkolejiistanbul'],
    ['esenlererokspor', 'safiporterokspor', 'safiportesenlererokspor'],
    ['lausannesports', 'lausannesport', 'fclausannesport'],
    ['marseille', 'marsilya', 'olympiquemarseille', 'olympiquedemarseille'],
    ['rbsalzburg', 'salzburg', 'redbullsalzburg', 'fcredbullsalzburg'],
  ].flatMap(([key, ...aliases]) => [key, ...aliases].map(alias => [alias, key])));
  const clubNames = new Map([
    ["besiktas","Beşiktaş"],
    ["bayerleverkusen","Bayer Leverkusen"],
    ["bordobandirma","Pizzabulls Bordo Bandırma"],
    ["dubaibasketball","Dubai Basketball"],
    ["yukateldenizli","Yukatel Denizli Basket"],
    ["bioteknokentkorfez","Bioteknokent Körfez"],
    ["aliagapetkim","Aliağa Petkimspor"],
    ["fenerbahce","Fenerbahçe"],
    ["galatasaray","Galatasaray"],
    ["asvel","ASVEL Villeurbanne"],
    ["olimpiamilano","Olimpia Milano"],
    ["bayernmunih","Bayern Münih"],
    ["crvenazvezda","Kızılyıldız"],
    ["panathinaikos","Panathinaikos"],
    ["olympiacos","Olimpiakos"],
    ["partizan","Partizan"],
    ["baskonia","Baskonia"],
    ["anadoluefes","Anadolu Efes"],
    ["amedspor","Amedspor"],
    ["basaksehir","Başakşehir"],
    ["erzurumsporfk","Erzurumspor FK"],
    ["unionstgilloise","Union Saint-Gilloise"],
    ["omonia","Omonia Lefkoşa"],
    ["bahcesehirkoleji","Bahçeşehir Koleji"],
    ["esenlererokspor","Esenler Erokspor"],
    ["marseille","Marsilya"],
    ["rbsalzburg","RB Salzburg"],
    ["gaziantep","Gaziantep FK"],
    ["caykurrizespor","Çaykur Rizespor"],
    ["goztepe","Göztepe"],
    ["eyupspor","Eyüpspor"],
    ["corum","Çorum FK"],
    ["kasimpasa","Kasımpaşa"],
    ["genclerbirligi","Gençlerbirliği"],
    ["barcelona","Barcelona"],
    ['dynamomalzenice', 'Dynamo Malženice'],
    ['kaunozalgiris', 'Kauno Žalgiris'],
    ['hradeckralove', 'Hradec Králové'],
    ['hapoelbeer', 'Hapoel Beer Şeva'],
    ["zalgiriskaunas","Žalgiris Kaunas"],
    ["hapoelibitelaviv","Hapoel Tel Aviv"],
    ["maccabirapydtelaviv","Maccabi Tel Aviv"],
  ]);
  const bundledClubLogos = new Map([
    ["olimpiamilano","img/f6b6a2a0aca5a9-96.png"],
    ["barcelona","img/kulup/barcelona.png"],
    ["bayerleverkusen","img/kulup/bayerleverkusen.png"],
    ["caykurrizespor","img/kulup/caykurrizespor.png"],
    ["celtic","img/kulup/celtic.png"],
    ["corum","img/kulup/corum.png"],
    ["crystalpalace","img/kulup/crystalpalace.png"],
    ["dynamomalzenice","img/kulup/dynamomalzenice.jpeg"],
    ["fcsb","img/kulup/fcsb.png"],
    ["galatasaray","img/kulup/galatasaray.png"],
    ["gaziantep","img/kulup/gaziantep.png"],
    ["goztepe","img/kulup/goztepe.png"],
    ["hapoelbeer","img/kulup/hapoelbeer.png"],
    ["hradeckralove","img/kulup/hradeckralove.png"],
    ["kaunozalgiris","img/kulup/kaunozalgiris.png"],
    ["marseille","img/kulup/marseille.png"],
    ["midtjylland","img/kulup/midtjylland.png"],
    ["omonia","img/kulup/omonia.png"],
    ["samsunspor","img/kulup/samsunspor.png"],
    ["spartaktrnava","img/kulup/spartaktrnava.png"],
    ["tsghoffenheim","img/kulup/tsghoffenheim.png"],
    ["unionstgilloise","img/kulup/unionstgilloise.png"],
  ]);
  const clubLogoAlternatives = new Map([
    ['bordobandirma', ['img/425315fe487cf1-96.png']],
    ['dubaibasketball', ['img/85a81708974ce7-96.png']],
    ['bayerleverkusen', ['https://a.espncdn.com/i/teamlogos/soccer/500/131.png',
      'https://img.uefa.com/imgml/TP/teams/logos/140x140/50109.png']],
    ['hradeckralove', ['https://fchk.esports.cz/foto/2026_TOP-FOTKY-SEZONA-2026-27/Logo-FCHK.png']],
    ['dynamomalzenice', ['https://api.sportnet.online/data/ppo/issf_club_12850/1fa6a97b-aec9-4b11-b7f6-34c9c42970d9.jpeg']],
  ]);
  const localClubLogo = value => /^(?:\.\/)?img\/[\w/-]+\.(?:avif|jpe?g|png|svg|webp)$/i.test(value);
  const allowedClubLogo = value => typeof value === 'string' && (
    localClubLogo(value) || (value.startsWith('https://') && safeLink(value)));

  function clubWords(name) {
    return String(name ?? '').toLocaleLowerCase('tr').normalize('NFD').replace(/\p{M}/gu, '')
      .replace(/ı/g, 'i').match(/[a-z0-9]+/g) || [];
  }

  function clubKey(name) {
    const words = clubWords(name);
    const compact = words.join('');
    const stripped = words.filter(word => !clubAffixes.test(word)).join('');
    return clubAliases.get(compact) || clubAliases.get(stripped) || stripped || compact;
  }

  function clubDisplayName(name) {
    const value = String(name ?? '').trim();
    const key = clubKey(value);
    if (key === 'besiktas' && clubWords(value).includes('fuzul')) return 'Beşiktaş Fuzul İstanbul';
    return clubNames.get(key) || value;
  }

  const clubCatalogs = new WeakMap();
  function catalogByClub(source) {
    if (!clubCatalogs.has(source)) {
      const catalogs = new Map();
      for (const [name, src] of Object.entries(source)) {
        if (!allowedClubLogo(src)) continue;
        const key = clubKey(name);
        if (!catalogs.has(key)) catalogs.set(key, []);
        const urls = catalogs.get(key);
        if (!urls.includes(src)) urls.push(src);
      }
      clubCatalogs.set(source, catalogs);
    }
    return clubCatalogs.get(source);
  }

  function teamLogoCandidates(name, catalogs = [], fixtureLogo) {
    const key = clubKey(name);
    if (key === 'besiktas') return ['img/0d7efc1766c9d8-96.png'];
    if (!key) return [];
    const matches = catalogs.filter(source => source && typeof source === 'object').map(catalogByClub);
    const known = matches.flatMap(source => source.get(key) || []);
    const supplied = allowedClubLogo(fixtureLogo) ? [fixtureLogo] : [];
    const alternatives = clubLogoAlternatives.get(key) || [];
    const reliable = [bundledClubLogos.get(key), ...alternatives, ...known].filter(Boolean);
    const result = [...new Set([...reliable.filter(localClubLogo), ...supplied, ...reliable])]
      .filter(src => key !== 'olimpiamilano' || !src.endsWith('/96fe0cfb0af34f-96.png'));
    if (result.length) return result;
    // Yalnızca tek bir kulübün tam adı eklenmiş sözcüklerle birlikte tanınabiliyorsa armayı kullan.
    const words = clubWords(name);
    const segments = new Set();
    for (let start = 0; start < words.length; start++) {
      for (let end = start + 1; end <= words.length; end++) {
        const segment = clubKey(words.slice(start, end).join(' '));
        if (segment.length >= 5 && segment !== key) segments.add(segment);
      }
    }
    const extended = [...segments].map(segment => matches.flatMap(source => source.get(segment) || [])).filter(urls => urls.length);
    if (extended.length !== 1) return [];
    const comparable = [...new Set(extended[0])];
    return [...comparable.filter(localClubLogo), ...comparable.filter(src => !localClubLogo(src))];
  }

  // Arma hata olaylarını bu bileşen yönetir. Genel dosya yedeği yalnızca diğer yerel resimlere uygulanır.
  const teamImageUrl = src => src.split('#')[0] + '#kulup-armasi';
  function teamBadge(team, sport, cls = 'sport-team-icon') {
    const name = typeof team === 'string' ? team : team?.name;
    if (!name) return '';
    const supplied = typeof team === 'object' && team.logo;
    // 2.8: kullanıcının bu takıma atadığı logo (logo-secim.js) her şeyin önünde
    const ozel = root.TAMGA.logoSecim?.al(name, sport);
    const urls = ozel ? [ozel] : root.TAMGA.teamLogos?.(name, sport, supplied) ?? teamLogoCandidates(name, [], supplied);
    const [src, ...fallback] = urls;
    const initials = name.match(/[\p{L}\p{N}]+/gu)?.slice(0, 2)
      .map(word => Array.from(word)[0]).join('').toLocaleUpperCase('tr-TR') || '?';
    const classes = escape(cls);
    const image = src ? `<img src="${escape(teamImageUrl(src))}" alt="" decoding="async" data-team-logo="${escape(JSON.stringify(fallback))}">` : '';
    return `<i class="${classes} sport-team-mark${src ? '' : ' ini'}" aria-hidden="true" data-initials="${escape(initials)}">${image}</i>`;
  }

  function retryTeamImage(image) {
    if (image?.tagName !== 'IMG' || image.dataset.teamLogo == null) return;
    const [src, ...rest] = JSON.parse(image.dataset.teamLogo).filter(allowedClubLogo);
    if (!src) { image.remove(); return; }
    image.dataset.teamLogo = JSON.stringify(rest);
    image.src = teamImageUrl(src);
  }

  function teamName(team, sport) {
    const name = typeof team === 'string' ? team : team?.name;
    return name ? `<span class="sport-team-name">${teamBadge(team, sport)}<span>${escape(clubDisplayName(name))}</span></span>` : '';
  }

  function playerBadge(name, photo, size = '') {
    const words = String(name ?? '').trim().match(/[\p{L}\p{N}]+/gu);
    if (!words?.length) return '';
    const initials = [words[0], ...(words.length > 1 ? [words.at(-1)] : [])]
      .map(word => Array.from(word)[0]).join('').toLocaleUpperCase('tr');
    const ozel = root.TAMGA.logoSecim?.al(name, 'p');
    const portrait = /^(?:img\/oyuncu\/[a-f0-9]{24}\.webp|img\/[a-f0-9]{14}-160\.png)$/i.test(photo || '')
      ? `<img src="${escape(photo)}?paket=1" alt="" loading="lazy" decoding="async" data-image-error="remove">`
      : ozel ? `<img src="${escape(ozel)}" alt="" loading="lazy" decoding="async">` : '';
    const layout = ['roster', 'profile', 'radar'].includes(size) ? ` sport-portrait-${size}` : '';
    return `<span class="sport-portrait${layout}" aria-hidden="true"><span>${escape(initials)}</span>${portrait}</span>`;
  }

  async function matchDay(now = Date.now()) {
    const source = await Promise.resolve().then(() => root.TAMGA.matchFeed?.()).catch(() => []);
    const today = calendarDay.format(now);
    const fixtures = (Array.isArray(source) ? source : []).flatMap(match => {
      if (!match || match.state !== 'upcoming' || !match.opp || !Object.hasOwn(brans, match.sport)) return [];
      const time = Date.parse(match.date);
      if (!Number.isFinite(time) || (match.timed && time < now)) return [];
      const day = match.timed ? calendarDay.format(time) : String(match.date).slice(0, 10);
      if (day < today) return [];
      const sides = match.teams?.length === 2 ? match.teams : (match.home ? ['Beşiktaş', match.opp] : [match.opp, 'Beşiktaş']);
      return [{ ...match, time, day, sides }];
    }).sort((a, b) => a.day.localeCompare(b.day) || Number(b.timed === true) - Number(a.timed === true) || a.time - b.time).slice(0, 5);

    const monthDay = new Intl.DateTimeFormat('tr-TR', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
    const hour = new Intl.DateTimeFormat('tr-TR', { ...zone, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
    return `<section class="mod20-spor" aria-labelledby="mod20-spor-title"><h2 id="mod20-spor-title">Sıradaki maçlar</h2>
      ${fixtures.length ? `<div class="spor-fikstur-kartlar">${fixtures.map((match, index) => {
        const route = /^[fb]-mac-[\w.-]+$/.test(match.route || '') ? match.route : `${match.sport}-fikstur`;
        const orgLogo = root.TAMGA.takvimKat?.orgLogo?.(match.org, match.sport) || '';
        return `<article class="spor-fikstur-kart" data-brans="${match.sport}">
          ${orgLogo ? `<img class="spor-org-iz" src="${escape(orgLogo)}" alt="" aria-hidden="true" decoding="async">` : ''}
          <div class="spor-fikstur-ust">
            <span class="spor-org">${orgLogo ? `<img src="${escape(orgLogo)}" alt="" width="38" height="38" decoding="async">` : ''}<span><b>${escape(match.org || brans[match.sport])}</b><small>${brans[match.sport]}</small></span></span>
            <span class="spor-tarih"><b>${escape(monthDay.format(new Date(match.day + 'T12:00:00Z')))}</b><small>${match.timed ? escape(hour.format(match.time)) + ' KST' : 'Saat açıklanmadı'}</small></span>
          </div>
          <button type="button" data-go="${escape(route)}" class="spor-fikstur-takimlar">
            ${teamName(match.sides[0], match.sport)}<span aria-hidden="true">–</span>${teamName(match.sides[1], match.sport)}
          </button>
          ${index === 0 && match.timed ? countdown(match.time, now) : ''}</article>`;
      }).join('')}</div>` : '<p class="card">Planlanmış maç bulunamadı.</p>'}</section>`;
  }

  function basketballMatchStats(match) {
    const t = match.team || {};
    const stat = value => (typeof value === 'number' || typeof value === 'string' && value.trim() !== '') &&
      Number.isFinite(Number(value)) ? Number(value) : null;
    const counts = (k, key, rivalKey, low = false) => ({ k, a: stat(t[key]), b: stat(t[rivalKey]), low });
    const shooting = (k, key) => {
      const shot = prefix => {
        const hits = stat(t[prefix + key + ' isabet']);
        const attempts = stat(t[prefix + key + ' deneme']);
        return {
          value: hits != null && attempts > 0 && hits >= 0 && hits <= attempts ? hits / attempts : null,
          label: hits == null && attempts == null ? '' : (hits ?? '–') + '/' + (attempts ?? '–'),
        };
      };
      const a = shot(''), b = shot('Rak. ');
      return { k, a: a.value, b: b.value, noteA: a.label, noteB: b.label, rate: true };
    };
    return [
      ['Skor', [{ k: 'Sayı', a: stat(match.pts ?? t['Atılan sayı']), b: stat(match.opp ?? t['Yenilen sayı']) }]],
      ['Şut isabeti', [shooting('İki sayı', '2S'), shooting('Üç sayı', '3S'), shooting('Serbest atış', 'SA')]],
      ['Ribaundlar', [
        counts('Toplam ribaund', 'Ribaund', 'Rak. ribaund'),
        counts('Hücum ribaundu', 'Hücum rib.', 'Rak. H.rib.'),
        counts('Savunma ribaundu', 'Savunma rib.', 'Rak. S.rib.'),
      ]],
      ['Oyun istatistikleri', [
        counts('Asist', 'Asist', 'Rak. asist'), counts('Top çalma', 'Top çalma', 'Rak. top çalma'),
        counts('Top kaybı', 'Top kaybı', 'Rak. top kaybı', true), counts('Blok', 'Blok', 'Rak. blok'),
        counts('Faul', 'Faul', 'Rak. faul', true), counts('Verimlilik (PIR)', 'PIR', 'Rak. PIR'),
      ]],
    ].map(([title, rows]) => [title, rows.filter(row => row.a != null || row.b != null || row.noteA || row.noteB)])
      .filter(([, rows]) => rows.length);
  }

  function safeLink(value) {
    try {
      const url = new URL(value);
      if (['https:', 'http:'].includes(url.protocol) && !url.username && !url.password) return url.href;
    } catch { }
    return '';
  }

  function link(text, url) {
    const safe = safeLink(url);
    return safe ? `<a href="${escape(safe)}" target="_blank" rel="noopener noreferrer">${escape(text)}</a>` : '';
  }

  function read() {
    const saved = JSON.parse(root.localStorage.getItem(storeKey) ?? '{}');
    if (!saved || Array.isArray(saved) || typeof saved !== 'object') throw Error('Spor kayıtları okunamadı.');
    return saved;
  }

  function entries(saved, scope) {
    return saved[scope] ?? [];
  }

  function watched(scope, id) {
    return scope === 'f' || scope === 'b' ? entries(read(), scope).find(record => record.id === id) : null;
  }

  function updateWatched(scope, id, update) {
    if (!['f', 'b'].includes(scope)) throw Error('Geçersiz spor dalı.');
    const saved = read();
    const list = entries(saved, scope);
    if (!list.some(record => record.id === id)) throw Error('Oyuncu artık takip listesinde yok.');
    saved[scope] = list.map(record => record.id === id ? update(record) : record);
    root.localStorage.setItem(storeKey, JSON.stringify(saved));
  }

  function archive(scope) {
    const radar = scope !== 'haberler';
    const saved = entries(read(), scope);
    const current = editing?.scope === scope ? saved.find(record => record.id === editing.id) : null;
    const state = current?.status ?? statuses[0];
    return `<section class="card sport-archive">
      ${saved.length ? `<ul>${saved.map(record => `<li><div><b>${escape(record.title)}</b>
        ${record.team || record.status ? `<p class="small mute">${teamName(record.team, scope)}${record.team && record.status ? ' · ' : ''}${escape(record.status)}</p>` : ''}
        ${record.url ? link('Kaynağı aç', record.url) : ''}</div>
        <div class="sport-record-actions">${radar ? `<button type="button" class="btn" data-go="${scope}-radaroyuncu-${escape(record.id)}" aria-label="${escape(record.title)} profili">Oyuncu profili</button>` : ''}<button type="button" class="btn ghost" data-sport-edit="${escape(record.id)}" data-scope="${scope}">Düzenle</button>
        <button type="button" class="btn ghost" data-sport-remove="${escape(record.id)}" data-scope="${scope}">Sil</button></div></li>`).join('')}</ul>` : `<p class="mute">${radar ? 'Takip listesi boş.' : 'Kaydedilmiş haber bağlantısı yok.'}</p>`}
      <form class="sport-form" data-sport-form="${scope}" data-id="${escape(current?.id)}">
        <div class="field"><label for="sport-title">${radar ? 'Oyuncu' : 'Haber başlığı'}</label><input id="sport-title" name="title" required maxlength="120" value="${escape(current?.title)}"></div>
        ${radar ? `<div class="field"><label for="sport-team">Takım</label><input id="sport-team" name="team" maxlength="100" value="${escape(current?.team)}"></div>
          <div class="field"><label for="sport-status">Durum</label><select id="sport-status" name="status">${statuses.map(status => `<option${status === state ? ' selected' : ''}>${status}</option>`).join('')}</select></div>` : ''}
        <div class="field"><label for="sport-url">Kaynak bağlantısı</label><input id="sport-url" name="url" type="url" maxlength="2048" ${radar ? '' : 'required'} value="${escape(current?.url)}"></div>
        <p class="small" role="status"></p><div class="inline"><button type="submit" class="btn">${current ? 'Güncelle' : 'Ekle'}</button>
        ${current ? '<button type="button" class="btn ghost" data-sport-cancel>Vazgeç</button>' : ''}</div>
      </form></section>`;
  }

  function officialLinks(sport) {
    return `<ul class="sport-sources">${sources[sport].map(([name, url]) => `<li>${name.includes('Beşiktaş') ? teamBadge('Beşiktaş', sport) + ' ' : ''}${link(name, url)}</li>`).join('')}</ul>`;
  }


  // 2.58: Haberler üstte manşetler (yayıncıların herkese açık RSS akışları), site linkleri altta.
  const headlineFeeds = [
    { id: 'google', name: '', url: 'https://news.google.com/rss/search?q=Be%C5%9Fikta%C5%9F&hl=tr&gl=TR&ceid=TR:tr', filtered: true },
    { id: 'sabah', name: 'Sabah', url: 'https://www.sabah.com.tr/rss/spor.xml' },
    { id: 'fotomac', name: 'Fotomaç', url: 'https://www.fotomac.com.tr/rss/spor.xml' },
    { id: 'hurriyet', name: 'Hürriyet', url: 'https://www.hurriyet.com.tr/rss/spor' },
  ];
  const headlineCacheKey = 'tamga:spor:haberler:v1';
  const headlinePending = new Map();
  let headlineSeq = 0;

  function xmlText(value) {
    return String(value ?? '')
      .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
      .replace(/<[^>]+>/g, ' ')
      .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
      .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
      .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n))
      .replace(/\s+/g, ' ').trim();
  }
  function xmlTag(block, tag) {
    const match = block.match(new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, 'i'));
    return match ? xmlText(match[1]) : '';
  }
  function xmlImage(block) {
    const match = block.match(/<(?:media:content|media:thumbnail|enclosure)\b[^>]*\burl="([^"]+)"/i)
      || block.match(/<img\b[^>]*\bsrc="([^"]+)"/i);
    const url = match ? xmlText(match[1]) : '';
    return /^https:\/\//i.test(url) ? url : '';
  }
  function parseHeadlines(xml, feed) {
    const items = [];
    for (const match of String(xml ?? '').matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)) {
      const block = match[1];
      const source = xmlTag(block, 'source') || feed.name;
      let title = xmlTag(block, 'title');
      if (source && title.toLocaleLowerCase('tr').endsWith(' - ' + source.toLocaleLowerCase('tr'))) {
        title = title.slice(0, title.length - source.length - 3).trim();
      }
      const url = safeLink(xmlTag(block, 'link'));
      const description = xmlTag(block, 'description');
      if (!title || !url) continue;
      if (!feed.filtered && !/beşiktaş|besiktas|kartal/i.test(title + ' ' + description)) continue;
      const time = Date.parse(xmlTag(block, 'pubDate'));
      items.push({ title, url, source, image: xmlImage(block), time: Number.isFinite(time) ? time : 0 });
    }
    return items;
  }
  function mergeHeadlines(lists) {
    const byTitle = new Map();
    for (const item of lists.flat()) {
      const key = item.title.toLocaleLowerCase('tr').replace(/[^a-zçğıöşü0-9]+/gi, ' ').trim();
      const existing = byTitle.get(key);
      if (!existing || (!existing.image && item.image)) byTitle.set(key, item);
    }
    return [...byTitle.values()].sort((a, b) => b.time - a.time).slice(0, 20);
  }
  function headlineAge(time, now = Date.now()) {
    if (!time) return '';
    const minutes = Math.max(0, Math.round((now - time) / 60000));
    if (minutes < 60) return minutes <= 1 ? 'şimdi' : minutes + ' dk önce';
    const hours = Math.round(minutes / 60);
    if (hours < 24) return hours + ' sa önce';
    return Math.round(hours / 24) + ' gün önce';
  }
  function headlineCards(items) {
    if (!items.length) return '<p class="mute">Haberler şu an alınamadı. Bağlantıyı kontrol edip sayfayı yenile.</p>';
    return `<div class="haber-listesi">${items.map(item => `<a class="haber-kart" href="${escape(item.url)}" target="_blank" rel="noopener noreferrer">
      ${item.image ? `<span class="haber-gorsel"><img src="${escape(item.image)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" onerror="this.remove()"></span>` : ''}
      <span class="haber-metin"><b>${escape(item.title)}</b>
      <small>${escape(item.source)}${item.source && item.time ? ' · ' : ''}${escape(headlineAge(item.time))}</small></span>
      <span class="radar-site-action" aria-hidden="true">↗</span></a>`).join('')}</div>`;
  }
  function cachedHeadlines() {
    try {
      const cached = JSON.parse(root.localStorage.getItem(headlineCacheKey) || 'null');
      return cached && Array.isArray(cached.items) ? cached : null;
    } catch { return null; }
  }
  function fetchFeed(feed) {
    if (root.Android?.haberAkisi) {
      return new Promise(resolve => {
        const id = 'h' + (++headlineSeq);
        headlinePending.set(id, resolve);
        setTimeout(() => { if (headlinePending.delete(id)) resolve(''); }, 10000);
        try { root.Android.haberAkisi(id, feed.url); } catch { headlinePending.delete(id); resolve(''); }
      });
    }
    return fetch(feed.url).then(r => r.ok ? r.text() : '').catch(() => '');
  }
  async function loadHeadlines() {
    const box = root.document?.querySelector('#spor-mansetler-ic');
    if (!box) return;
    const lists = await Promise.all(headlineFeeds.map(async feed => parseHeadlines(await fetchFeed(feed), feed)));
    const items = mergeHeadlines(lists);
    if (!items.length) {
      if (!cachedHeadlines()?.items?.length) box.innerHTML = headlineCards([]);
      return;
    }
    try { root.localStorage.setItem(headlineCacheKey, JSON.stringify({ t: Date.now(), items })); } catch { /* önbellek isteğe bağlı */ }
    const current = root.document?.querySelector('#spor-mansetler-ic');
    if (current) current.innerHTML = headlineCards(items);
  }
  root.bjkHaberAkisi = json => {
    try {
      const { id, xml } = JSON.parse(json);
      headlinePending.get(id)?.(xml || '');
      headlinePending.delete(id);
    } catch { /* bozuk köprü yanıtı yok sayılır */ }
  };
  function headlinesSection() {
    const cached = cachedHeadlines();
    const fresh = cached && Date.now() - cached.t < 30 * 60000;
    if (!fresh && root.document?.querySelector) setTimeout(loadHeadlines, 0);
    return `<section class="sport-news-group" id="spor-mansetler"><h2>Beşiktaş haberleri</h2>
      <div id="spor-mansetler-ic">${cached?.items?.length ? headlineCards(cached.items) : '<p class="mute">Haberler yükleniyor…</p>'}</div></section>`;
  }

  function newsCards() {
    return newsSources.map(([section, outlets]) => `<section class="sport-news-group">
      <h2>${escape(section)}</h2><div class="radar-sites sport-news-sites">
        ${outlets.map(([id, name, url, logo]) => `<a class="radar-site radar-site-${id} sport-news-site" href="${escape(url)}"
          target="_blank" rel="noopener noreferrer">
          <span class="radar-site-brand">${logo ? `<img src="${logo}" alt="" decoding="async">` : `<b>${escape(name.slice(0, 2))}</b>`}</span>
          <span class="haber-ad"><b>${escape(name)}</b><small>${escape(new URL(url).hostname.replace(/^www\./, ''))}</small></span>
          <span class="radar-site-action" aria-hidden="true">↗</span>
        </a>`).join('')}
      </div></section>`).join('');
  }

  const scopes = new Set(['f', 'b', 'haberler']);
  if (root.document) {
    root.document.addEventListener('submit', event => {
      const form = event.target.closest('[data-sport-form]');
      const scope = form?.dataset.sportForm;
      if (!scopes.has(scope)) return;
      event.preventDefault();
      const status = form.querySelector('[role="status"]');
      const fields = new FormData(form);
      const title = String(fields.get('title') ?? '').trim();
      const inputUrl = String(fields.get('url') ?? '').trim();
      const url = safeLink(inputUrl);
      if (!title || ((inputUrl || scope === 'haberler') && !url)) {
        status.textContent = title ? 'Geçerli bir web bağlantısı gir.' : 'Bir ad gir.';
        return;
      }
      try {
        const saved = read();
        const list = entries(saved, scope);
        const recordId = form.dataset.id;
        if (recordId && !list.some(record => record.id === recordId)) {
          status.textContent = 'Kayıt başka bir pencerede silinmiş. Listeyi yenileyip yeniden dene.';
          return;
        }
        const selection = fields.get('status');
        const previous = list.find(item => item.id === recordId);
        const samePlayer = previous && (previous.title === title || root.TAMGA.radarProfile?.sameName(previous.title, title));
        const record = { ...(samePlayer ? previous : {}), id: recordId || root.crypto.randomUUID(), title, url,
          team: String(fields.get('team') ?? '').trim(), status: statuses.includes(selection) ? selection : '' };
        saved[scope] = recordId ? list.map(item => item.id === recordId ? record : item) : [record, ...list];
        root.localStorage.setItem(storeKey, JSON.stringify(saved));
        editing = null;
        root.bjkRender();
      } catch {
        status.textContent = 'Kayıt kaydedilemedi. Cihaz depolamasını kontrol et.';
      }
    });

    root.document.addEventListener('click', event => {
      const button = event.target.closest('[data-sport-edit],[data-sport-remove],[data-sport-cancel]');
      if (!button) return;
      const { scope, sportEdit, sportRemove } = button.dataset;
      if (sportEdit && scopes.has(scope)) editing = { scope, id: sportEdit };
      else if (sportRemove && scopes.has(scope)) {
        if (!root.confirm('Bu kayıt silinsin mi?')) return;
        try {
          const saved = read();
          saved[scope] = entries(saved, scope).filter(record => record.id !== sportRemove);
          root.localStorage.setItem(storeKey, JSON.stringify(saved));
        } catch {
          button.closest('.sport-archive').querySelector('[role="status"]').textContent = 'Kayıt silinemedi.';
          return;
        }
        editing = null;
      } else if (button.hasAttribute('data-sport-cancel')) editing = null;
      else return;
      root.bjkRender().then(() => { if (sportEdit) root.document.querySelector('#sport-title')?.focus(); });
    });
  }

  root.TAMGA = root.TAMGA || {};
  root.document?.addEventListener('error', event => retryTeamImage(event.target), true);
  root.TAMGA.sports = {
    nextFixture, remaining, countdown, countdownParts, matchDay, parseHeadlines, mergeHeadlines, headlineAge, basketballMatchStats, safeLink, clubKey, clubDisplayName, teamLogoCandidates, teamBadge, teamName, playerBadge, watched, updateWatched, records: sport => entries(read(), sport),
    news: (profiles = '') => `<h1>Haberler</h1>${headlinesSection()}${profiles}
      <h2>Kaydedilen haberler</h2>${archive('haberler')}
      <h2>Haber siteleri</h2>${newsCards()}`,
    radar: sport => root.TAMGA.radarSearch
      ? `${root.TAMGA.radarSearch.render(sport)}<h2 id="radar-history-heading">Takip listesi</h2>
        <section class="card radar-history" aria-labelledby="radar-history-heading" data-radar-history="${sport}" tabindex="-1"></section>`
      : `<h1>Transfer radarı</h1><h2>${brans[sport]} takip listesi</h2>${archive(sport)}<h2>Resmî kaynaklar</h2>${officialLinks(sport)}`,
  };
})(window);
