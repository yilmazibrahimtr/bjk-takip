/* Yerel ana ekran özeti. Widget verileri sunucuya gönderilmez. */
(function (root) {
  'use strict';

  const seoul = new Intl.DateTimeFormat('sv-SE', { dateStyle: 'short', timeZone: 'Asia/Seoul' });
  const clock = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Asia/Seoul' });
  const datePattern = /^\d{4}-\d{2}-\d{2}$/;
  const short = value => String(value || '').trim().slice(0, 80);
  const tamga = root.TAMGA ||= {};
  // 2.14: widget'lar 7 takvim kategorisini ve organizasyon logolarını tanır.
  const katApi = () => tamga.takvimKat || (typeof require === 'function' ? require('./takvim-kategori.js') : null);
  function katAnahtar(row) {
    const api = katApi(); if (!api) return 'sahsi';
    if (api.norm(row.category) === 'buyukelcilik') return 'buyukelci'; // eski genel "Büyükelçilik" kategorisi
    const ad = api.guncelle(row.category || '', { title: row.title, place: row.place, note: row.note, source: row.source });
    return api.bul(ad)?.simge || 'sahsi';
  }
  const ORG_ANAHTAR = { 'img/lig/superlig.png': 'superlig', 'img/lig/uel.png': 'uel', 'img/lig/tbf.png': 'tbf', 'img/lig/euroleague.png': 'euroleague' };
  const orgAnahtar = (org, sport) => ORG_ANAHTAR[katApi()?.orgBul(org, sport)?.logo] || '';

  function nextAppointment(list, now) {
    const today = seoul.format(now), time = clock.format(now);
    const row = list.find(item => datePattern.test(item.due) && item.title &&
      (item.due > today || (item.due === today && (!item.time || item.time >= time))));
    if (!row) return null;
    return {
      baslik: short(row.title), rota: row.route, date: row.due, time: row.time || '',
      epoch: row.time ? Date.parse(row.due + 'T' + row.time + ':59+09:00') : 0,
    };
  }

  function nextGames(fixtures, now) {
    const today = seoul.format(now);
    const rows = fixtures.flatMap(match => {
      const kickoff = Date.parse(match.date);
      if (!Number.isFinite(kickoff) || !match.opp || !['upcoming', 'live'].includes(match.state)) return [];
      const date = match.timed ? seoul.format(kickoff) : String(match.date).slice(0, 10);
      const expiry = match.timed ? kickoff + (match.state === 'live' ? 3 * 3600e3 : 0) : 0;
      if (date < today || (expiry && expiry < +now)) return [];
      return [{
        sport: match.sport, title: short(tamga.sports?.clubDisplayName(match.opp) || match.opp),
        date, epoch: expiry, kickoff: match.timed ? kickoff : 0, route: match.route, org: orgAnahtar(match.org, match.sport),
      }];
    }).sort((a, b) => a.date.localeCompare(b.date) || (a.kickoff || Infinity) - (b.kickoff || Infinity));
    return { futbol: rows.find(row => row.sport === 'f') || null, basketbol: rows.find(row => row.sport === 'b') || null };
  }

  function monthAppointments(rows, today) {
    const month = today?.slice(0, 7);
    return rows.filter(row => row.title && datePattern.test(row.due) && (!month || row.due.startsWith(month + '-'))).map(row => {
      const kat = katAnahtar(row);
      return { title: short(row.title), date: row.due, time: row.time || '', end: row.end || '', place: short(row.place).slice(0, 50),
        route: row.route, kat, kind: ['buyukelci', 'birlikte', 'elcilik', 'atase'].includes(kat) ? 'embassy' : 'appointment' };
    }).slice(0, 400);
  }

  function monthGames(fixtures, today) {
    const month = today?.slice(0, 7);
    return fixtures.flatMap(match => {
      if (!match.opp || !['f', 'b'].includes(match.sport)) return [];
      const kickoff = Date.parse(match.date);
      if (!Number.isFinite(kickoff)) return [];
      const date = match.timed ? seoul.format(kickoff) : String(match.date).slice(0, 10);
      if (!datePattern.test(date) || (month && !date.startsWith(month + '-'))) return [];
      return [{ title: short(tamga.sports?.clubDisplayName(match.opp) || match.opp),
        date, time: match.timed ? clock.format(kickoff) : '', route: match.route || match.sport + '-fikstur',
        kind: match.sport === 'f' ? 'football' : 'basketball', org: orgAnahtar(match.org, match.sport) }];
    }).slice(0, 500);
  }

  async function medicationCount(today) {
    const archive = tamga.localArchive;
    if (!archive?.unlocked()) return { ilacAdet: 0, ilacKilitli: Boolean(await archive?.hasProfile()) };
    const records = await archive.list(true);
    const count = records.filter(({ scope, values }) => scope === 'saglik/ilaclar' &&
      ((values.repeat && !/tek sefer/i.test(values.repeat)) || values.due === today)).length;
    return { ilacAdet: count, ilacKilitli: false };
  }

  function health(today) {
    let saved;
    try { saved = JSON.parse(root.localStorage.getItem('tamga:hc:son') || 'null'); } catch { return null; }
    if (!saved) return null;
    const day = (saved.gun || []).find(item => item.tarih === today);
    const sleep = (saved.uyku || []).slice().sort((a, b) => b.bit - a.bit)[0];
    const minutes = sleep ? Math.round((sleep.bit - sleep.bas) / 6e4) - (sleep.evre?.uyanik || 0) : 0;
    return {
      date: today, adim: day?.adim,
      uyku: minutes > 0 ? Math.floor(minutes / 60) + ' sa ' + String(minutes % 60).padStart(2, '0') + ' dk uyku' : '',
    };
  }

  let updated = 0;
  let running = false;
  let queued = false;

  async function gonder(force) {
    const android = root.Android;
    if (!android?.setWidgetData) return;
    if (running) { if (force) queued = true; return; }
    if (!force && Date.now() - updated < 5 * 60e3) return;
    running = true;
    try {
      const now = new Date(), today = seoul.format(now);
      const publish = async (read, project) => {
        try {
          const data = await read;
          const fields = project(data);
          if (fields) android.setWidgetData(JSON.stringify(fields));
        } catch { /* Other sources update independently. */ }
      };
      const summaryRead = Promise.resolve(root.BJKP?.otagOzet(false, true));
      android.setWidgetData(JSON.stringify({ gun: today, saglik: health(today) }));
      await Promise.all([
        publish(summaryRead, result => result && {
          onay: result.pending ?? null, onayTur: result.turler || {},
          ...(result.calendarLoaded ? { ajanda: nextAppointment(result.appointments || [], now),
            ayRandevu: monthAppointments(result.monthAppointments || []) } : {}),
        }),
        publish(medicationCount(today), data => tamga.localArchive?.unlocked() ? data : { ilacAdet: 0, ilacKilitli: data.ilacKilitli }),
        publish(summaryRead.catch(() => null).then(() => root.BJKP?.widgetArac(true)), car => car && { arac: car }),
        publish(tamga.bankStatement?.widgetNext(), item => ({ abonelik: tamga.localArchive?.unlocked() ? item ?? null : null })),
        publish(tamga.matchFeed?.(), fixtures => fixtures && {
          ...nextGames(fixtures, now), aySpor: monthGames(fixtures),
        }),
      ]);
      updated = Date.now();
    } catch { /* Existing widget data remains available if reading fails. */ }
    finally {
      running = false;
      if (queued) { queued = false; gonder(true); }
    }
  }

  root.bjkEylem = action => String(action).startsWith('boru-') && tamga.boruMotor ? tamga.boruMotor.eylem(action) : root.BJKP?.eylem(action);
  tamga.widget = { gonder };
  if (typeof module === 'object') module.exports = { nextAppointment, nextGames, monthAppointments, monthGames, katAnahtar };
  if (!root.document) return;
  setTimeout(() => gonder(true), 6000);
  root.addEventListener('hashchange', () => setTimeout(() => gonder(false), 3000));
  root.addEventListener('tamga:google-ready', () => gonder(true));
  root.addEventListener('tamga:archive-locked', () => {
    root.Android?.setWidgetData?.(JSON.stringify({ abonelik: null, ilacAdet: 0, ilacKilitli: true }));
  });
  if (root.Android?.setWidgetData) setInterval(() => {
    if (root.document.visibilityState === 'visible') gonder(false);
  }, 5 * 60e3);
})(typeof window !== 'undefined' ? window : globalThis);
