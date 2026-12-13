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

  // ---------- 2.17 · Sezonun enleri widget'ı: turnuvaya göre, ortalamalı liderler ----------
  // Futbol: details[tarih].players[].s (FotMob maç istatistiği) + matches[].Organizasyon.
  // Basketbol: players[].games[] (maç maç kutu skor; S.N. = maç no) + matches[].org.
  // mod: 'ort' maç başı ortalama · 'top' toplam · 'yuzde' oran. Ortalamalarda en az maç şartı aranır.
  const isimKey = v => String(v || '').toLocaleLowerCase('tr-TR').normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/ı/g, 'i').replace(/[^a-z0-9 ]/g, ' ').trim().split(/\s+/).filter(Boolean);
  function isimBul(players, ad) {
    const t = isimKey(ad), j = t.join(' ');
    return players.find(p => isimKey(p.name).join(' ') === j) ||
      players.find(p => { const q = isimKey(p.name); const [a, b] = q.length <= t.length ? [q, t] : [t, q]; return a.length > 1 && a.every(x => b.includes(x)); });
  }
  const sayi = v => (typeof v === 'number' && Number.isFinite(v) ? v : Number(String(v ?? '').replace(',', '.')) || 0);
  const ondalik = (v, n = 1) => v.toLocaleString('tr-TR', { minimumFractionDigits: n, maximumFractionDigits: n });
  const dakikaOku = v => { const m = /^(\d+):(\d{2})$/.exec(String(v || '')); return m ? +m[1] + +m[2] / 60 : sayi(v); };

  const F_KAT = [
    { k: 'gol', ad: 'Gol', mod: 'top', al: s => s['Gol'] },
    { k: 'asist', ad: 'Asist', mod: 'top', al: s => s['Asist'] },
    { k: 'golasist', ad: 'Gol + asist', mod: 'top', al: s => sayi(s['Gol']) + sayi(s['Asist']) },
    { k: 'puan', ad: 'Maç puanı ort.', mod: 'ort', al: s => s['Maç puanı (kaynağa göre)'], ondalik: 2 },
    { k: 'sut', ad: 'Şut · maç başı', mod: 'ort', al: s => s['Toplam Şut'] },
    { k: 'xg', ad: 'Gol beklentisi (xG)', mod: 'top', al: s => s['Gol Beklentisi (xG)'], ondalik: 2 },
    { k: 'pas', ad: 'Pas isabeti', mod: 'yuzde', pay: s => s['İsabetli Pas'], payda: s => s['Toplam pas'], enAz: 150 },
    { k: 'topkazanma', ad: 'Top kazanma · maç başı', mod: 'ort', al: s => s['Top kazanma'] },
    { k: 'kosu', ad: 'Koşu (km) · maç başı', mod: 'ort', al: s => s['Koşu Mesafesi (km)'] },
    { k: 'kurtaris', ad: 'Kurtarış · maç başı', mod: 'ort', al: s => s['Kurtarış sayısı'] },
    { k: 'dakika', ad: 'Süre (dk)', mod: 'top', al: s => s['Dakika'] },
  ];
  const B_KAT = [
    { k: 'sayi', ad: 'Sayı · maç başı', mod: 'ort', al: g => g['Sayı'] },
    { k: 'ribaund', ad: 'Ribaund · maç başı', mod: 'ort', al: g => g['Total'] },
    { k: 'asist', ad: 'Asist · maç başı', mod: 'ort', al: g => g['AST'] },
    { k: 'pir', ad: 'PIR · maç başı', mod: 'ort', al: g => g['PIR'] },
    { k: 'ucluk', ad: 'Üçlük isabeti', mod: 'yuzde', pay: g => g['3P İsabet'], payda: g => g['3P Deneme'], enAz: 15 },
    { k: 'topcalma', ad: 'Top çalma · maç başı', mod: 'ort', al: g => g['STL'] },
    { k: 'blok', ad: 'Blok · maç başı', mod: 'ort', al: g => g['Blocks F'] },
    { k: 'dakika', ad: 'Süre (dk) · maç başı', mod: 'ort', al: g => dakikaOku(g['Dakika']) },
  ];

  // kayitlar: [{ ad, foto, turnuva, s }] (oyuncunun oynadığı her maç bir kayıt)
  function liderTablo(kayitlar, katlar, macSayisi) {
    const turnuvalar = [...new Set(kayitlar.map(r => r.turnuva).filter(Boolean))];
    const kapsamlar = [['tum', 'Tüm kulvarlar', () => true], ...turnuvalar.map(t => [t, t, r => r.turnuva === t])];
    const tablo = {};
    for (const [kk, , uy] of kapsamlar) {
      const secili = kayitlar.filter(uy);
      const oyuncular = new Map();
      for (const r of secili) { if (!oyuncular.has(r.ad)) oyuncular.set(r.ad, { foto: r.foto, maclar: [] }); oyuncular.get(r.ad).maclar.push(r.s); }
      const takimMac = macSayisi(kk);
      const enAzMac = Math.max(2, Math.ceil(takimMac * 0.3));
      tablo[kk] = {};
      for (const kat of katlar) {
        const satirlar = [];
        for (const [ad, o] of oyuncular) {
          const n = o.maclar.length;
          if (kat.mod === 'yuzde') {
            const pay = o.maclar.reduce((t, s) => t + sayi(kat.pay(s)), 0), payda = o.maclar.reduce((t, s) => t + sayi(kat.payda(s)), 0);
            if (payda < kat.enAz || payda <= 0) continue;
            satirlar.push({ ad, foto: o.foto, d: pay / payda, v: '%' + Math.round(pay / payda * 100), alt: `${Math.round(pay)}/${Math.round(payda)} · ${n} maç` });
            continue;
          }
          const degerler = o.maclar.map(s => kat.al(s)).filter(v => v !== undefined && v !== null && v !== '');
          if (!degerler.length) continue;
          const top = degerler.reduce((t, v) => t + sayi(v), 0);
          if (kat.mod === 'ort') {
            if (degerler.length < enAzMac) continue;
            const ort = top / degerler.length;
            if (ort <= 0) continue;
            satirlar.push({ ad, foto: o.foto, d: ort, v: ondalik(ort, kat.ondalik || 1), alt: kat.k === 'puan' ? `${degerler.length} maç` : `toplam ${ondalik(top, top % 1 ? 1 : 0)} · ${degerler.length} maç` });
          } else {
            if (top <= 0) continue;
            const dk = o.maclar.reduce((t, s) => t + sayi(s['Dakika']), 0);
            const per90 = dk >= 90 && kat.k !== 'dakika' ? ` · 90 dk'da ${ondalik(top / dk * 90, 2)}` : '';
            satirlar.push({ ad, foto: o.foto, d: top, v: ondalik(top, kat.ondalik && top % 1 ? kat.ondalik : 0), alt: `${n} maç${per90}` });
          }
        }
        satirlar.sort((a, b) => b.d - a.d);
        tablo[kk][kat.k] = satirlar.slice(0, 8).map(({ ad, foto, v, alt }) => ({ ad, foto: foto || '', v, alt }));
      }
    }
    return { kapsam: kapsamlar.map(([k, ad]) => [k, ad]), kat: katlar.map(k => [k.k, k.ad]), tablo };
  }

  function futbolLiderler(data) {
    if (!data?.details || !data?.matches) return null;
    const org = new Map(data.matches.map(m => [m.date, m['Organizasyon'] || '']));
    const players = data.players || [];
    const kayitlar = [];
    for (const [tarih, mac] of Object.entries(data.details)) {
      for (const pl of mac.players || []) {
        if (!(sayi(pl.s?.['Dakika']) > 0)) continue;
        const p = isimBul(players, pl.name);
        kayitlar.push({ ad: p?.name || pl.name, foto: p?.photo || '', turnuva: org.get(tarih) || '', s: pl.s });
      }
    }
    const say = k => k === 'tum' ? Object.keys(data.details).length : Object.keys(data.details).filter(t => org.get(t) === k).length;
    return kayitlar.length ? liderTablo(kayitlar, F_KAT, say) : null;
  }

  function basketbolLiderler(data) {
    if (!data?.players || !data?.matches) return null;
    const org = new Map(data.matches.map(m => [+m.no, m.org === 'BSL' ? 'BSL' : m.org || '']));
    const tahmin = t => /week/i.test(t) ? 'BSL' : /round/i.test(t) ? 'EuroLeague' : '';
    const kayitlar = [];
    for (const p of data.players) {
      for (const g of p.games || []) {
        if (!(dakikaOku(g['Dakika']) > 0)) continue;
        kayitlar.push({ ad: p.name, foto: p.photo || '', turnuva: org.get(+g['S.N.']) || tahmin(g['TURNUVA']), s: g });
      }
    }
    const say = k => k === 'tum' ? data.matches.length : data.matches.filter(m => (m.org || '') === k).length;
    return kayitlar.length ? liderTablo(kayitlar, B_KAT, say) : null;
  }

  function liderler(futbol, basketbol) {
    const out = {};
    const f = futbolLiderler(futbol), b = basketbolLiderler(basketbol);
    if (f) out.futbol = { ...f, sezon: futbol.season || '' };
    if (b) out.basketbol = { ...b, sezon: basketbol.season || '' };
    return Object.keys(out).length ? out : null;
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
        publish(Promise.resolve(tamga.sporVeri?.()), data => {
          const sonuc = data && liderler(data.f, data.b);
          return sonuc && { liderler: sonuc };
        }),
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
  if (typeof module === 'object') module.exports = { nextAppointment, nextGames, monthAppointments, monthGames, katAnahtar, liderler };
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
