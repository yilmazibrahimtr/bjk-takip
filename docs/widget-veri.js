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
    const KAT_ANAHTAR = { 'Büyükelçi / Dış Program': 'buyukelci', 'Yakın Koruma Görevi': 'birlikte', 'Elçilik Ziyareti': 'elcilik', 'Ataşe Unvanıyla Katılım': 'atase', 'Kişisel Plan': 'sahsi', 'Doktor Randevusu': 'doktor', 'Gebelik Kontrolü': 'gebelik', 'Sosyal Aktivite': 'sosyal', 'Milli Gün': 'milligun', 'Resepsiyon': 'resepsiyon' };
    return KAT_ANAHTAR[ad] || api.bul(ad)?.simge || 'sahsi';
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
        venue: short(match.venue).slice(0, 90), home: match.home,
      }];
    }).sort((a, b) => a.date.localeCompare(b.date) || (a.kickoff || Infinity) - (b.kickoff || Infinity));
    return { futbol: rows.find(row => row.sport === 'f') || null, basketbol: rows.find(row => row.sport === 'b') || null };
  }

  function monthAppointments(rows, today) {
    const month = today?.slice(0, 7);
    return rows.filter(row => row.title && datePattern.test(row.due) && (!month || row.due.startsWith(month + '-'))).map(row => {
      const kat = katAnahtar(row);
      return { title: short(row.title), date: row.due, time: row.time || '', end: row.end || '', place: short(row.place).slice(0, 50),
        route: row.route, kat, ...(['Tamamlandı', 'Yapıldı'].includes(row.status) ? { done: true } : {}), kind: ['buyukelci', 'birlikte', 'elcilik', 'atase', 'milligun', 'resepsiyon'].includes(kat) ? 'embassy' : 'appointment' };
    }).slice(0, 400);
  }

  // 2.32: takvim widget'ında "Ev sahibi - Konuk" (ör. Gaziantep FK - Beşiktaş, Beşiktaş Fuzul İstanbul - Armani Olimpia Milano)
  function eslesme(match) {
    const ad = n => tamga.sports?.clubDisplayName(n) || n;
    const bjk = match.sport === 'b' ? 'Beşiktaş Fuzul İstanbul' : 'Beşiktaş';
    const taraf = Array.isArray(match.teams) && match.teams.length === 2 && match.teams.every(t => t?.name)
      ? match.teams.map(t => ad(t.name)) : (match.home ? [bjk, ad(match.opp)] : [ad(match.opp), bjk]);
    return taraf.join(' - ');
  }

  function monthGames(fixtures, today) {
    const month = today?.slice(0, 7);
    return fixtures.flatMap(match => {
      if (!match.opp || !['f', 'b'].includes(match.sport)) return [];
      const kickoff = Date.parse(match.date);
      if (!Number.isFinite(kickoff)) return [];
      const date = match.timed ? seoul.format(kickoff) : String(match.date).slice(0, 10);
      if (!datePattern.test(date) || (month && !date.startsWith(month + '-'))) return [];
      return [{ title: short(eslesme(match)), venue: short(match.venue).slice(0, 60),
        date, time: match.timed ? clock.format(kickoff) : '', route: match.route || match.sport + '-fikstur',
        kind: match.sport === 'f' ? 'football' : 'basketball', org: orgAnahtar(match.org, match.sport) }];
    }).slice(0, 500);
  }

  const deadlineScopes = {
    'ajanda/bugun': 'ajanda/uyarilar', 'ajanda/uyarilar': 'ajanda/uyarilar',
    'kasa/belgeler': 'kasa/belgeler', 'kasa/sureler': 'kasa/belgeler',
    'kasa/teknoloji': 'kasa/teknoloji', 'arac/bakim': 'arac/bakim', 'seyahat/planlar': 'seyahat/planlar',
  };
  function deadlines(items, today) {
    const limit = new Date(Date.parse(today) + 30 * 86400000).toISOString().slice(0, 10);
    const rows = items.flatMap(item => {
      const route = Object.hasOwn(deadlineScopes, item.route) ? deadlineScopes[item.route] : '';
      if (!route || !item.title || !datePattern.test(item.due) || item.due > limit ||
          new Date(item.due + 'T12:00Z').toJSON()?.slice(0, 10) !== item.due) return [];
      const id = /^[\w-]{1,80}$/.test(item.id || '') ? item.id : '';
      return [{ title: short(item.title), date: item.due, route: id ? route + '?kayit=' + id : route }];
    });
    const byDate = (a, b) => a.date.localeCompare(b.date);
    const late = rows.filter(row => row.date < today).sort((a, b) => byDate(b, a));
    const coming = rows.filter(row => row.date >= today).sort(byDate);
    return { rows: [...late.slice(0, 1), ...coming.slice(0, 12), ...late.slice(1, 6)] };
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

  // ---------- 2.18 · Lig merkezi widget'ı: lig ve kupadaki bütün takımlar ve oyuncular ----------
  // Kaynak: data/lig-futbol.json (sl, uel: leaders + teams.sum) ve data/lig-basketbol.json (el, bsl: players + teamStats + standings).
  // Beşiktaş ilk 8'de yoksa 8. satır olarak gerçek sırasıyla eklenir.
  const bjkMi = v => /besiktas/.test(isimKey(v).join(''));
  // Kaynaktaki büyük harfli başlıklar (ASIST, KALECI…) Türkçe küçük harfe çevrilince bozulur; adlar elle verilir.
  const F_ADLAR = {
    'gol': 'Gol', 'asist': 'Asist', 'gol-asist': 'Gol + asist', 'reyting': 'Maç puanı (reyting)', 'xg-beklenen-gol': 'Gol beklentisi (xG)',
    'xa-beklenen-asist': 'Asist beklentisi (xA)', 'sut': 'Şut', 'isabetli-sut': 'İsabetli şut', 'yaratilan-net-firsat': 'Yaratılan net fırsat',
    'kilit-pas': 'Kilit pas', 'isabetli-pas': 'İsabetli pas', 'basarili-calim': 'Başarılı çalım', 'top-kapma': 'Top kapma', 'pas-arasi': 'Pas arası',
    'uzaklastirma': 'Uzaklaştırma', 'kurtaris-kaleci': 'Kurtarış (kaleci)', 'gol-yemeden-kaleci': 'Gol yemeden (kaleci)',
    'kurtarilan-gol-kaleci-xgot-farki': 'Kurtarılan gol (kaleci, xGOT)', 'gol-sikligi-dakika-gol': 'Gol sıklığı (dk/gol)',
    'kacirilan-net-firsat': 'Kaçırılan net fırsat', 'sari-kart': 'Sarı kart', 'kosu-km-90-dk': 'Koşu (km / 90 dk)',
    'sprint-90-dk-basina': 'Sprint (90 dk başına)', 'en-yuksek-hiz-km-s': 'En yüksek hız (km/sa)',
  };
  const buyukHarfDuzelt = v => F_ADLAR[isimKey(v).join('-')] || String(v || '').toLocaleLowerCase('en').replace(/^\p{L}/u, c => c.toLocaleUpperCase('tr-TR'));
  function sirala(list, deger, { artan = false, bicim = v => ondalik(v, v % 1 ? 1 : 0), alt = () => '', ad = r => r.name, takim = r => r.team, tumu = false } = {}) {
    const rows = list.map(r => ({ r, d: deger(r) })).filter(x => Number.isFinite(x.d))
      .sort((a, b) => artan ? a.d - b.d : b.d - a.d)
      .map((x, i) => ({ s: i + 1, ad: ad(x.r), takim: takim(x.r), v: bicim(x.d), alt: alt(x.r), bjk: bjkMi(takim(x.r)) }));
    if (tumu) return rows;
    const ilk = rows.slice(0, 8);
    if (!ilk.some(x => x.bjk)) { const b = rows.find(x => x.bjk); if (b) ilk.splice(7, 1, b); }
    return ilk;
  }
  function futbolLig(c) {
    if (!c?.teams?.length) return null;
    const kat = [], tablo = {};
    for (const L of c.leaders || []) {
      const k = 'o:' + isimKey(L.k).join('-');
      kat.push([k, buyukHarfDuzelt(L.k)]);
      const rows = (L.list || []).map((x, i) => ({ s: x.r || i + 1, ad: x.name, takim: x.team, v: ondalik(sayi(x.v), sayi(x.v) % 1 ? (sayi(x.v) >= 10 ? 1 : 2) : 0), alt: x.team, bjk: bjkMi(x.team) }));
      const ilk = rows.slice(0, 8);
      if (!ilk.some(x => x.bjk)) { const b = rows.find(x => x.bjk); if (b) ilk.splice(7, 1, b); }
      tablo[k] = ilk;
    }
    const T = c.teams, m = t => Math.max(1, t.m || 0), sum = (t, k) => sayi(t.sum?.[k]);
    const takimKat = [
      ['t:puan', 'Takım · Puan', t => sum(t, 'Puan'), { tumu: true }, t => `${t.m} maç · ${t.w}G ${t.d}B ${t.l}M`],
      ['t:atilan', 'Takım · Atılan gol / maç', t => sum(t, 'Atılan') / m(t), {}, t => `toplam ${sum(t, 'Atılan')}`],
      ['t:yenilen', 'Takım · En az yenilen gol / maç', t => sum(t, 'Yenilen') / m(t), { artan: true }, t => `toplam ${sum(t, 'Yenilen')}`],
      ['t:xg', 'Takım · xG / maç', t => sum(t, 'xG') / m(t), { bicim: v => ondalik(v, 2) }, t => `toplam ${ondalik(sum(t, 'xG'), 1)}`],
      ['t:topa', 'Takım · Topa sahip olma', t => sum(t, 'Topa sahip %') / m(t), { bicim: v => '%' + Math.round(v) }, t => `${t.m} maç`],
      ['t:sut', 'Takım · Şut / maç', t => sum(t, 'Şut') / m(t), {}, t => `isabetli ${ondalik(sum(t, 'İsabetli şut') / m(t), 1)} / maç`],
      ['t:golyemedi', 'Takım · Gol yemeden biten maç', t => sum(t, 'Gol yemedi'), {}, t => `${t.m} maç`],
      ['t:ikili', 'Takım · İkili mücadele', t => sum(t, 'İkili mücadele %') / m(t), { bicim: v => '%' + Math.round(v) }, t => `${t.m} maç`],
    ];
    for (const [k, ad, d, o, alt] of takimKat) {
      kat.push([k, ad]);
      tablo[k] = sirala(T, d, { ...o, alt, ad: t => t.team, takim: t => t.team });
    }
    return { kat, tablo, not: c.note || '' };
  }
  function basketbolLig(c) {
    if (!c?.players?.length) return null;
    const P = c.players, enCok = Math.max(...(c.teamStats || []).map(t => sayi(t['Maç'])), ...P.map(p => sayi(p.m)), 1);
    const enAz = Math.max(2, Math.ceil(enCok * 0.3));
    const oynayan = P.filter(p => sayi(p.m) >= enAz);
    const alt = p => `${p.team} · ${sayi(p.m)} maç`;
    const oyuncuKat = [
      ['o:sayi', 'Sayı · maç başı', p => sayi(p.pts)], ['o:ribaund', 'Ribaund · maç başı', p => sayi(p.reb)],
      ['o:asist', 'Asist · maç başı', p => sayi(p.ast)], ['o:pir', 'PIR · maç başı', p => sayi(p.pir)],
      ['o:topcalma', 'Top çalma · maç başı', p => sayi(p.stl)], ['o:blok', 'Blok · maç başı', p => sayi(p.blk)],
      ['o:dakika', 'Süre (dk) · maç başı', p => sayi(p.min)],
    ];
    const kat = [], tablo = {};
    for (const [k, ad, d] of oyuncuKat) { kat.push([k, ad]); tablo[k] = sirala(oynayan, d, { bicim: v => ondalik(v, 1), alt }); }
    kat.push(['o:ucluk', 'Üçlük isabeti']);
    tablo['o:ucluk'] = sirala(oynayan.filter(p => sayi(p.p3a) * sayi(p.m) >= 20), p => sayi(p.p3m) / sayi(p.p3a),
      { bicim: v => '%' + Math.round(v * 100), alt: p => `${p.team} · ${ondalik(sayi(p.p3m), 1)}/${ondalik(sayi(p.p3a), 1)} maç başı` });
    const S = c.standings || [], TS = c.teamStats || [];
    const takimKat = [
      ['t:sira', 'Takım · Puan durumu', t => -sayi(t['Sıra']), { bicim: () => '', tumu: true }, t => `${t['G']}G ${t['M']}M · averaj ${sayi(t['Averaj']) > 0 ? '+' : ''}${sayi(t['Averaj'])}`, S, x => ({ v: `${x['G']}-${x['M']}` })],
      ['t:atilan', 'Takım · Attığı sayı / maç', t => sayi(t['Attığı / maç']), {}, t => `${t['Maç']} maç`, TS],
      ['t:yenilen', 'Takım · En az yediği / maç', t => sayi(t['Yediği / maç']), { artan: true }, t => `${t['Maç']} maç`, TS],
      ['t:fark', 'Takım · Sayı farkı / maç', t => sayi(t['Fark / maç']), { bicim: v => (v > 0 ? '+' : '') + ondalik(v, 1) }, t => `${t['G']}G ${t['M']}M`, TS],
      ['t:ribaund', 'Takım · Ribaund / maç', t => sayi(t['Ribaund']), {}, t => `${t['Maç']} maç`, TS],
      ['t:asist', 'Takım · Asist / maç', t => sayi(t['Asist']), {}, t => `${t['Maç']} maç`, TS],
      ['t:ucluk', 'Takım · Üçlük isabeti', t => sayi(t['3S %']), { bicim: v => '%' + Math.round(v * 100) }, t => `${t['Maç']} maç`, TS],
    ];
    for (const [k, ad, d, o, altT, list, ozel] of takimKat) {
      if (!list.length) continue;
      kat.push([k, ad]);
      tablo[k] = sirala(list, d, { bicim: v => ondalik(v, 1), ...o, alt: altT, ad: t => t['Takım'], takim: t => t['Takım'] })
        .map(row => ozel ? { ...row, ...ozel(list.find(t => t['Takım'] === row.ad)) } : row);
    }
    return { kat, tablo, not: c.note || '' };
  }
  function ligMerkezi(ligF, ligB) {
    const out = {};
    const paket = (lig, adlar, fn) => {
      const kapsam = [], kat = {}, tablo = {}, not = {};
      for (const [k, ad] of adlar) { const r = fn(lig?.[k]); if (!r) continue; kapsam.push([k, ad]); kat[k] = r.kat; tablo[k] = r.tablo; not[k] = r.not; }
      return kapsam.length ? { kapsam, kat, tablo, not } : null;
    };
    const f = paket(ligF, [['sl', 'Süper Lig'], ['uel', 'Avrupa Ligi']], futbolLig);
    const b = paket(ligB, [['el', 'EuroLeague'], ['bsl', 'BSL']], basketbolLig);
    if (f) out.futbol = f;
    if (b) out.basketbol = b;
    return Object.keys(out).length ? out : null;
  }


  // Beşiktaş odak widget'ları: mevcut sezon dosyalarından yalın, kişisel veri içermeyen özet.
  function besiktasWidget(f, b) {
    const say = x => {
      if (typeof x !== 'number' && (typeof x !== 'string' || !x.trim())) return undefined;
      const n = Number(typeof x === 'string' ? x.trim().replace(/%$/, '').replace(',', '.') : x);
      return Number.isFinite(n) ? n : undefined;
    };
    const dakika = x => {
      const m = /^(\d+):(\d{2})$/.exec(String(x ?? ''));
      return m ? Number(m[1]) + Number(m[2]) / 60 : say(x);
    };
    const dar = (o, keys) => Object.fromEntries(Object.entries(keys)
      .map(([k,v]) => [k, v === 'Dakika' ? dakika(o?.[v]) : say(o?.[v])])
      .filter(([,v]) => v !== undefined));
    const fTakim = {
      g: 'Atılan', y: 'Yenilen', su: 'Toplam Şut', si: 'İsabetli Şut',
      pas: 'Toplam pas', pi: 'İsabetli Pas', kor: 'Korner', top: 'Top kazanma',
      xg: 'Gol beklentisi (xG)', net: 'Net fırsat', ku: 'Kaleci kurtarışı', pos: 'Topa sahip olma (%)'
    };
    const fTakimSatirlari = rows => {
      if (!Array.isArray(rows)) return { bjk: dar(rows, fTakim), rival: {} };
      const alan = {
        'toplam şut':'su', 'isabetli şut':'si', 'toplam pas':'pas',
        'pas':'pas', 'isabetli pas':'pi', 'korner':'kor',
        'top kazanma':'top', 'top kapma':'top', 'ikili mücadele kazanma':'duelPct',
        'kazanılan ikili mücadele':'duelWin', 'toplam ikili mücadele':'duel'
      };
      const out = {}, rival = {};
      const extra={'topa sahip olma':'pos','topa sahip olma (%)':'pos','gol beklentisi (xg)':'xg','kaleci kurtarışı':'ku','net gol fırsatı':'net','net fırsat':'net'};
      for(const row of rows) {
        const key=alan[String(row.k||'').toLocaleLowerCase('tr-TR')]||extra[String(row.k||'').toLocaleLowerCase('tr-TR')];
        if(!key)continue;
        const home = say(row.b), away = say(row.r);
        if (home !== undefined) out[key] = key === 'pos' && home > 0 && home < 1 ? home * 100 : home;
        if (away !== undefined) rival[key] = key === 'pos' && away > 0 && away < 1 ? away * 100 : away;
      }
      return {bjk:out,rival};
    };
    // Tamga 2.51: pozisyonun kullandığı gerçek kaynak alanları. Veri bulunmayan alanlar gönderilmez.
    const fOyuncu = {
          "dk": "Dakika",
          "pu": "Maç puanı (kaynağa göre)",
          "km": "Koşu Mesafesi (km)",
          "pip": "Pas isabeti (%)",
          "airPct": "Hava topu kazanma (%)",
          "longOk": "İsabetli uzun pas",
          "longPct": "Uzun pas isabeti (%)",
          "save": "Kurtarış sayısı",
          "saveBox": "Ceza sahası içinden şut kurtarışı",
          "prevent": "Engellenen Gol",
          "xgot": "Karşılaşılan x GOT",
          "g": "Gol",
          "a": "Asist",
          "penSave": "Penaltı kurtarışı",
          "penGoal": "Penaltı golü",
          "concede": "Yenilen gol (kaleci)",
          "clean": "Gol yemeden bitirilen maç",
          "chance": "Yaratılan net fırsat",
          "dribble": "Başarılı dripling",
          "keypass": "Kilit pas",
          "boxTouch": "Ceza sahasında topla buluşma",
          "top": "Top kazanma",
          "tackle": "Top çalma müdahalesi",
          "intercept": "Pas Arası",
          "blocked": "Savunmada engellenen şut",
          "groundPct": "Zemin mücadelesi kazanma (%)",
          "airWin": "Kazanılan hava topu",
          "speed": "Maksimum Hız (km/sa)",
          "xa": "Asist Beklentisi (xA)",
          "sup": "Şut isabeti (%)",
          "crossOk": "İsabetli orta",
          "crossPct": "Orta isabeti (%)",
          "xg": "Gol Beklentisi (xG)",
          "si": "İsabetli Şut",
          "touch": "Topla Buluşma",
          "foul": "Yapılan faul",
          "foulDrawn": "Maruz kalınan faul",
          "pas": "Toplam pas",
          "pi": "İsabetli Pas",
          "su": "Toplam Şut",
          "long": "Uzun pas sayısı",
          "cross": "Orta sayısı",
          "air": "Toplam hava mücadelesi",
          "ground": "Toplam zemin mücadelesi",
          "groundWin": "Kazanılan zemin mücadelesi",
          "duel": "Toplam ikili mücadele",
          "duelWin": "Kazanılan ikili mücadele"
    };
    const fEk = s => {
      const o = dar(s, fOyuncu);
      // Yüzdeler kaynakta yoksa aynı maçın isabet / deneme çiftinden türetilir.
      for (const [target,good,all] of [['pip','pi','pas'],['sup','si','su'],['longPct','longOk','long'],['crossPct','crossOk','cross'],
        ['airPct','airWin','air'],['groundPct','groundWin','ground'],['duelPct','duelWin','duel']]) {
        if(o[target]===undefined && Number.isFinite(o[good]) && Number.isFinite(o[all]) && o[all]>0)
          o[target] = Math.round(1000 * o[good] / o[all]) / 10;
      }
      const yellow = s?.['Sarı kart (dk)'];
      if (yellow !== undefined && yellow !== null && String(yellow).trim() !== '') o.yellow = 1;
      const red = s?.['Kırmızı kart (dk)'];
      if (red !== undefined && red !== null && String(red).trim() !== '') o.red = 1;
      return o;
    };
    const bTakim = {
      g: 'Atılan sayı', y: 'Yenilen sayı', reb: 'Ribaund',
      ast: 'Asist', u: '3S isabet', ud: '3S deneme',
      stl: 'Top çalma', kay: 'Top kaybı', blok: 'Blok', foul: 'Faul',
      oreb: 'Hücum rib.', dreb: 'Savunma rib.',
      two: '2S isabet', twoTry: '2S deneme', ft: 'SA isabet', ftTry: 'SA deneme'
    };
    const bOyuncu = {
      g: 'Sayı', reb: 'Total', oreb: 'O.R.', dreb: 'D.R.', ast: 'AST',
      u: '3P İsabet', ud: '3P Deneme', stl: 'STL',
      kay: 'TO', pir: 'PIR', dk: 'Dakika', blok: 'Blocks F',
      two: '2P İsabet', twoTry: '2P Deneme', ft: 'FT İsabet', ftTry: 'FT Deneme'
    };
    const futbol = { maclar: [], oyuncular: [], sezon: f?.season || '' };
    if (f?.matches?.length) {
      const maclar = f.matches.filter(m => m.date).slice().sort((a,b) => b.date.localeCompare(a.date));
      futbol.maclar = maclar.map(m => {
        const t=fTakimSatirlari(f.details?.[m.date]?.team);
        const skor = /^(\d+)\s*[-–:]\s*(\d+)$/.exec(m.Skor || '');
        const g = say(m['Atılan']) ?? (skor ? +skor[1] : undefined);
        const y = say(m['Yenilen']) ?? (skor ? +skor[2] : undefined);
        return {d:m.date,r:m.Rakip||'',o:m.Organizasyon||'',sc:m.Skor||(g !== undefined && y !== undefined ? g+'-'+y : ''),h:/iç/i.test(m.Saha||''),
          s:{...t.bjk,g,y,xga:t.rival.xg}, vs:{...t.rival,g:y,y:g,xga:t.bjk.xg}};
      });
      const ids = new Map(futbol.maclar.map((m,i) => [m.d,i]));
      const adAnahtar = n => String(n || '').toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i').replace(/[^a-z0-9]/g, '');
      const foto = new Map((f.players || []).map(p => [adAnahtar(p.name),{n:p.name,ph:p.photo || '',pos:p.pos || '',no:p.no ?? ''}]));
      const oyuncular = new Map();
      for (const [date, detail] of Object.entries(f.details || {})) {
        const i = ids.get(date); if (i === undefined) continue;
        for (const p of detail.players || []) {
          if (!(dakika(p.s?.Dakika) > 0)) continue;
          const anahtar = adAnahtar(p.name), kimlik = foto.get(anahtar);
          if (!oyuncular.has(anahtar)) oyuncular.set(anahtar, {n:kimlik?.n || p.name, ph:kimlik?.ph || '', pos:kimlik?.pos || '', no:kimlik?.no ?? '', ms:[]});
          const s = fEk(p.s);
          s.ilk11 = /ilk 11/i.test(String(p.status || '').toLocaleLowerCase('tr')) ? 1 : 0;
          const sourceMatch = maclar[i];
          if (sourceMatch['Maçın oyuncusu']) s.motm = Number(sourceMatch['Maçın oyuncusu'] === p.name);
          const conceded = futbol.maclar[i].s.y;
          if (/^(GK|G|KALEC[İI])$/iu.test(oyuncular.get(anahtar).pos || '') && s.dk >= 90 && Number.isFinite(conceded)) {
            s.concede ??= conceded;
            s.clean ??= Number(conceded === 0);
            if (Number.isFinite(s.save)) s.saveConcede = s.save + conceded;
          }
          oyuncular.get(anahtar).ms.push({i, s});
        }
      }
      futbol.oyuncular = [...oyuncular.values()].sort((a,b) => a.n.localeCompare(b.n, 'tr'));
    }
    const basketbol = {maclar:[],oyuncular:[],sezon:b?.season || ''};
    if (b?.matches?.length) {
      const maclar = b.matches.filter(m => m.date).slice().sort((a,c) => c.date.localeCompare(a.date));
      basketbol.maclar = maclar.map(m => ({
        d:m.date, r:m.rival || '', o:m.org || '',
        sc:m.pts != null && m.opp != null ? String(m.pts)+'-'+String(m.opp) : '',
        h:!!m.bjkHome,
        s:{...dar(m.team,bTakim),g:say(m.pts) ?? say(m.team?.['Atılan sayı']),y:say(m.opp) ?? say(m.team?.['Yenilen sayı'])},
        vs:{g:say(m.opp) ?? say(m.team?.['Yenilen sayı']),y:say(m.pts) ?? say(m.team?.['Atılan sayı'])},
        leaders:Object.fromEntries((m.leadersAway||[]).map(q=>{
          const key={'Sayı':'g','Ribaund':'reb','Asist':'ast','PIR':'pir'}[q.k];
          const value = say(q.v);
          return key && value !== undefined ? [key,{v:value,n:q.n||''}] : [];
        }).filter(x=>x.length))
      }));
      const ids = new Map(maclar.map((m,i) => [Number(m.no),i]));
      basketbol.oyuncular = (b.players || []).map(p => ({
        n:p.name || '', ph:p.photo || '', pos:p.pos || '', no:p.no ?? '',
        ms:(p.games || []).map(g => ({i:ids.get(Number(g['S.N.'])),s:{...dar(g,bOyuncu), ilk5:g['İLK 5'] === 'Y' ? 1 : 0}}))
          .filter(g => g.i !== undefined && g.s.dk > 0)
      })).filter(p => p.n && p.ms.length).sort((a,c) => a.n.localeCompare(c.n,'tr'));
    }
    // 2.75: mevki bazlı istatistik sıralaması (cihazda saklanır) widget'a da gider.
    try {
      const sira = JSON.parse(root.localStorage?.getItem('tamga:skart-sira:v1') || '{}') || {};
      futbol.sira = sira.f || {}; basketbol.sira = sira.b || {};
    } catch { futbol.sira = {}; basketbol.sira = {}; }
    return {f:futbol,b:basketbol, at:new Date().toISOString()};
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
        publish(tamga.localArchive?.unlocked() ? tamga.content?.homeReminders() : null,
          rows => ({ tarihler: tamga.localArchive?.unlocked() && rows ? deadlines(rows, today) : null })),
        publish(medicationCount(today), data => tamga.localArchive?.unlocked() ? data : { ilacAdet: 0, ilacKilitli: data.ilacKilitli }),
        publish(summaryRead.catch(() => null).then(() => root.BJKP?.widgetArac(true)), car => car && { arac: car }),
        publish(tamga.bankStatement?.widgetNext(), item => ({ abonelik: tamga.localArchive?.unlocked() ? item ?? null : null })),
        publish(Promise.resolve(tamga.sporVeri?.()), data => {
          const sonuc = data && liderler(data.f, data.b);
          const besiktas = data && besiktasWidget(data.f, data.b);
          if (besiktas) {
            if (data.f) android.setWidgetData(JSON.stringify({ bjk: { at: besiktas.at, f: besiktas.f } }));
            if (data.b) android.setWidgetData(JSON.stringify({ bjk: { at: besiktas.at, b: besiktas.b } }));
          }
          return sonuc ? { liderler: sonuc } : null;
        }),
        publish(Promise.resolve(tamga.duzenliListe?.widgetVeri?.()), items => items && { duzenli: items }),
        publish(Promise.resolve(tamga.ligVeri?.()), data => {
          const sonuc = data && ligMerkezi(data.f, data.b);
          return sonuc && { lig: sonuc };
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
  if (typeof module === 'object') module.exports = { nextAppointment, nextGames, monthAppointments, monthGames, katAnahtar, liderler, ligMerkezi, besiktasWidget, deadlines };
  if (!root.document) return;
  setTimeout(() => gonder(true), 6000);
  root.addEventListener('hashchange', () => setTimeout(() => gonder(false), 3000));
  root.addEventListener('tamga:google-ready', () => gonder(true));
  root.addEventListener('tamga:archive-unlocked', () => gonder(true));
  root.addEventListener('tamga:archive-locked', () => {
    root.Android?.setWidgetData?.(JSON.stringify({ abonelik: null, tarihler: null, ilacAdet: 0, ilacKilitli: true }));
  });
  if (root.Android?.setWidgetData) setInterval(() => {
    if (root.document.visibilityState === 'visible') gonder(false);
  }, 5 * 60e3);
})(typeof window !== 'undefined' ? window : globalThis);
