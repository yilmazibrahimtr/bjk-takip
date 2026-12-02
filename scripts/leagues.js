/* Lig istatistik dosyaları (Süper Lig, Avrupa Ligi, EuroLeague, Basketbol Süper Ligi) → JSON.
   Futbol dosyası: "MAÇ VERİSİ" (takım bazında her maç) + "OYUNCU LİDERLERİ" (ilk 10 listeleri).
   Basketbol dosyası: "Oyuncu Maç Verisi" (her oyuncunun her maçı) + "Takım İstatistikleri" + "Puan Durumu". */
'use strict';
const X = require('./excel.js');

const S = v => (v == null ? '' : String(v)).replace(/\s+/g, ' ').trim();
const N = v => (typeof v === 'number' && isFinite(v) ? v : null);
const findHeader = (g, need, max = 15) => { for (let r = 0; r < Math.min(g.length, max); r++) { const row = (g[r] || []).map(S); if (need.every(k => row.includes(k))) return r; } return -1; };
const nameKey = n => S(n).toLocaleLowerCase('tr').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i').split(/[\s.,-]+/).filter(Boolean).sort().join(' ');
const isoOf = v => (typeof v === 'number' ? X.serialToISO(v) : S(v).slice(0, 10)) || null;

async function football(wb) {
  const out = { kind: 'futbol' };
  const home = await wb.sheet('ANASAYFA');
  if (home) { out.title = S(home[0] && home[0][1]); out.note = S(home[1] && home[1][1]); }
  const g = await wb.sheet('MAÇ VERİSİ');
  const hr = findHeader(g, ['Takım', 'Rakip', 'Atılan']);
  if (hr < 0) throw new Error('MAÇ VERİSİ başlığı bulunamadı');
  const H = g[hr].map(S);
  const skip = new Set(['Maç ID', 'Tarih (KST)', 'Takım', 'Rakip', 'Saha', 'Sonuç', 'Anahtar', 'Gol atanlar', 'Takım maç no', 'Hafta', 'Maç günü']);
  const pctCols = H.filter(h => /%/.test(h));
  const teams = {}, matches = [];
  for (let r = hr + 1; r < g.length; r++) {
    const row = g[r]; if (!row) continue;
    const team = S(row[H.indexOf('Takım')]); if (!team) continue;
    const o = {}; H.forEach((h, i) => { if (h) o[h] = row[i]; });
    const t = teams[team] || (teams[team] = { team, m: 0, w: 0, d: 0, l: 0, sum: {}, form: [] });
    t.m++;
    const res = S(o['Sonuç']); if (res === 'G') t.w++; else if (res === 'B') t.d++; else if (res === 'M') t.l++;
    t.form.push(res);
    H.forEach(h => { if (!h || skip.has(h)) return; const v = N(o[h]); if (v != null) t.sum[h] = (t.sum[h] || 0) + v; });
    matches.push({ wk: N(o['Hafta'] != null ? o['Hafta'] : o['Maç günü']), date: isoOf(o['Tarih (KST)']), team, opp: S(o['Rakip']), venue: S(o['Saha']), gf: N(o['Atılan']), ga: N(o['Yenilen']), xg: N(o['xG']), xga: N(o['xGA']) });
  }
  Object.values(teams).forEach(t => { t.form = t.form.slice(-5).join(''); });
  out.cols = H.filter(h => h && !skip.has(h));
  out.pct = pctCols;
  out.teams = Object.values(teams);
  out.matches = matches.length;
  // Oyuncu liderleri: başlık satırı + "#, Oyuncu, Takım, Değer" blokları
  const L = await wb.sheet('OYUNCU LİDERLERİ');
  out.leaders = [];
  if (L) for (let r = 0; r < L.length - 1; r++) {
    const row = L[r], nx = L[r + 1]; if (!row || !nx) continue;
    for (let c = 0; c < row.length; c++) {
      if (typeof row[c] !== 'string' || S(nx[c]) !== '#' || S(nx[c + 1]) !== 'Oyuncu') continue;
      const list = [];
      for (let k = r + 2; k < L.length; k++) {
        const x = L[k]; if (!x || x[c + 1] == null) break;
        list.push({ r: N(x[c]), name: S(x[c + 1]), team: S(x[c + 2]), v: x[c + 3] });
      }
      if (list.length) out.leaders.push({ k: S(row[c]), list });
    }
  }
  return out;
}

async function basketball(wb) {
  const out = { kind: 'basketbol' };
  const home = await wb.sheet('Ana Sayfa');
  if (home) { out.title = S(home[0] && home[0][0]); out.note = S(home[1] && home[1][0]); }
  const g = await wb.sheet('Oyuncu Maç Verisi');
  const hr = findHeader(g, ['Takım', 'Oyuncu', 'Dakika', 'PIR']);
  if (hr < 0) throw new Error('Oyuncu Maç Verisi başlığı bulunamadı');
  const H = g[hr].map(S), ix = k => H.indexOf(k);
  const K = { min: 'Dakika', pts: 'Sayı', p2m: '2S is.', p2a: '2S den.', p3m: '3S is.', p3a: '3S den.', ftm: 'SA is.', fta: 'SA den.', reb: 'Ribaund', ast: 'Asist', stl: 'Top çalma', to: 'Top kaybı', blk: 'Blok', pir: 'PIR' };
  const P = {};
  let games = new Set();
  for (let r = hr + 1; r < g.length; r++) {
    const row = g[r]; if (!row) continue;
    const team = S(row[ix('Takım')]), name = S(row[ix('Oyuncu')]); if (!team || !name) continue;
    const min = N(row[ix('Dakika')]); if (!min) continue; // oynamadı
    games.add(row[ix('Maç no')]);
    const key = team + '|' + nameKey(name);
    const p = P[key] || (P[key] = { team, names: {}, m: 0, gs: 0, t: {} });
    p.names[name] = (p.names[name] || 0) + 1;
    p.m++; if (N(row[ix('İlk 5')]) === 1) p.gs++;
    for (const [k, h] of Object.entries(K)) p.t[k] = (p.t[k] || 0) + (N(row[ix(h)]) || 0);
  }
  out.players = Object.values(P).map(p => { const name = Object.entries(p.names).sort((a, b) => b[1] - a[1])[0][0]; const o = { team: p.team, name, m: p.m, gs: p.gs }; for (const k of Object.keys(K)) o[k] = +(p.t[k] / p.m).toFixed(3); return o; });
  out.games = games.size;
  const T = await wb.sheet('Takım İstatistikleri');
  const th = T ? findHeader(T, ['Takım', 'Maç', 'Attığı / maç']) : -1;
  out.teamStats = [];
  if (th >= 0) {
    const h = T[th].map(S);
    for (let r = th + 1; r < T.length; r++) { const row = T[r]; if (!row || !S(row[0])) continue; const o = {}; h.forEach((k, i) => { if (k && k !== 'Logo') o[k] = typeof row[i] === 'number' ? +row[i].toFixed(4) : S(row[i]); }); out.teamStats.push(o); }
  }
  const PD = await wb.sheet('Puan Durumu');
  const ph = PD ? findHeader(PD, ['Sıra', 'Takım', 'Maç']) : -1;
  out.standings = [];
  if (ph >= 0) { const h = PD[ph].map(S); for (let r = ph + 1; r < PD.length; r++) { const row = PD[r]; if (!row || row[0] == null) continue; const o = {}; h.forEach((k, i) => { if (k && k !== 'Logo') o[k] = row[i]; }); out.standings.push(o); } }
  return out;
}

async function parseLeague(buf, JSZip) {
  const wb = await X.openWorkbook(buf, JSZip);
  if (wb.names.includes('MAÇ VERİSİ')) return football(wb);
  if (wb.names.includes('Oyuncu Maç Verisi')) return basketball(wb);
  throw new Error('Tanınmayan lig dosyası: ' + wb.names.slice(0, 5).join(', '));
}
module.exports = { parseLeague };
