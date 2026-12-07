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
  const zone = { timeZone: 'Europe/Istanbul' };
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
    return { time: timed ? time : Date.parse(day + 'T00:00:00+03:00'), day, timed };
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

  async function matchDay(now = Date.now()) {
    const source = await Promise.resolve().then(() => root.TAMGA.matchFeed?.()).catch(() => []);
    const today = calendarDay.format(now);
    const rank = match => {
      if (match.state === 'live') return 0;
      if (match.day === today) return match.state === 'upcoming' ? 1 : 2;
      return match.state === 'upcoming' ? 3 : 4;
    };
    const fixtures = (Array.isArray(source) ? source : []).filter(match => match && Object.hasOwn(brans, match.sport) && match.opp && ['live', 'upcoming', 'final'].includes(match.state)).map(match => {
      const time = Date.parse(match.date);
      return { ...match, time, day: Number.isFinite(time) ? (match.timed ? calendarDay.format(time) : String(match.date).slice(0, 10)) : '' };
    }).filter(match => /^\d{4}-\d{2}-\d{2}$/.test(match.day) && (match.state !== 'upcoming' || match.day >= today) && (match.state !== 'live' || Math.abs(now - match.time) < 8 * 3600000)).sort((a, b) => rank(a) - rank(b) || (a.state === 'final' ? b.time - a.time : a.time - b.time));
    const first = fixtures[0];
    if (!first) return '';
    const safeRoute = x => /^[fb]-mac-[\w.-]+$/.test(x.route || '') ? x.route : `${x.sport}-fikstur`;
    const labels = { live: 'Canlı', upcoming: first.day === today ? 'Bugün' : 'Sıradaki maç', final: first.day === today ? 'Maç sonucu' : 'Son maç' };
    const dateTime = x => {
      if (!x.timed) return `${new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(x.day))} · Saat açıklanmadı`;
      return new Intl.DateTimeFormat('tr-TR', { ...zone, day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).format(x.time) + ' TSİ';
    };
    const score = (x, board = false) => {
      const parts = /^(\d{1,3})\s*[-–:]\s*(\d{1,3})$/.exec(x.score || '');
      if (!parts) return '';
      return board ? (x.home ? `${parts[1]}–${parts[2]}` : `${parts[2]}–${parts[1]}`) : `Beşiktaş ${parts[1]}–${parts[2]}`;
    };
    const next = fixtures.filter(x => x !== first && (x.day === today || x.state === 'upcoming')).slice(0, 3);
    return `<section class="mod20-spor" aria-labelledby="mod20-spor-title"><h2 id="mod20-spor-title">Maç günü</h2>
      <article class="mod20-match"><div class="mod20-match-meta"><span>${labels[first.state]}</span><small>${escape([brans[first.sport], first.org].filter(Boolean).join(' · '))}</small></div>
      <div class="mod20-match-board"><strong>${first.home ? 'Beşiktaş' : escape(first.opp)}</strong><b>${score(first, true) || '–'}</b><strong>${first.home ? escape(first.opp) : 'Beşiktaş'}</strong></div>
      <div class="mod20-match-meta"><small>${escape(dateTime(first))}</small><button type="button" class="btn ghost" data-go="${escape(safeRoute(first))}">${safeRoute(first).includes('-mac-') ? 'Maçı aç' : 'Fikstürü aç'} <span aria-hidden="true">›</span></button></div></article>
      ${next.length ? `<div class="mod20-match-list list">${next.map(x => `<button type="button" class="card" data-go="${escape(safeRoute(x))}"><strong>${escape(x.opp)}</strong><small>${escape([brans[x.sport], dateTime(x), score(x)].filter(Boolean).join(' · '))}</small><span aria-hidden="true">›</span></button>`).join('')}</div>` : ''}</section>`;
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
        ${record.team || record.status ? `<p class="small mute">${escape([record.team, record.status].filter(Boolean).join(' · '))}</p>` : ''}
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
    return `<ul class="sport-sources">${sources[sport].map(([name, url]) => `<li>${link(name, url)}</li>`).join('')}</ul>`;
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
  root.TAMGA.sports = {
    nextFixture, remaining, matchDay, safeLink, watched, updateWatched, records: sport => entries(read(), sport),
    news: (profiles = '') => `<h1>Haberler</h1>${newsCards()}${profiles}
      <h2>Kaydedilen haberler</h2>${archive('haberler')}`,
    radar: sport => root.TAMGA.radarSearch
      ? `${root.TAMGA.radarSearch.render(sport)}<h2 id="radar-history-heading">Takip listesi</h2>
        <section class="card radar-history" aria-labelledby="radar-history-heading" data-radar-history="${sport}" tabindex="-1"></section>`
      : `<h1>Transfer radarı</h1><h2>${brans[sport]} takip listesi</h2>${archive(sport)}<h2>Resmî kaynaklar</h2>${officialLinks(sport)}`,
  };
})(window);
