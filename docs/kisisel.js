/* Kafkas Kartalı — kişisel bölümler: Ajanda (Takvim tablosu) ve Finans (Harcamalar tablosu).
   Veriler kullanıcının kendi Google E-Tablolar dosyalarından, Android uygulamasındaki Google girişiyle okunur.
   Bu dosyada kişisel veri yoktur; veriler yalnızca telefonda, oturum sırasında belleğe alınır. */
(function () {
  'use strict';
  const IDS = { cal: '1u4M0qiASTFB_afdVXsytu-o7HYd8qFPLLytovFVnpgk', fin: '1-5ZN1srsB0tw9wJZkHkHMfavgtHYq43Dl6dq97MwRc0' };
  const SHEETS = 'https://sheets.googleapis.com/v4/spreadsheets/';
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const GUN = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
  const AY = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
  const fmt = (v, d = 0) => v == null || v === '' || isNaN(v) ? '–' : (+v).toLocaleString('tr-TR', { minimumFractionDigits: d, maximumFractionDigits: d });
  const money = (v, cur) => v == null || v === '' || isNaN(v) ? '–' : (cur === 'TRY' ? fmt(v, Math.abs(v) < 1000 && v % 1 ? 2 : 0) + ' ₺' : fmt(v) + ' ₩');
  const serialDate = s => { if (typeof s !== 'number') return null; const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(s) * 864e5); return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()); };
  const serialTime = s => { if (typeof s !== 'number') return ''; const m = Math.round((s % 1) * 1440); return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
  const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const trDate = iso => { const [y, m, d] = iso.split('-'); return `${d}.${m}.${y}`; };
  const today0 = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
  const colL = i => { let s = ''; i++; while (i) { const r = (i - 1) % 26; s = String.fromCharCode(65 + r) + s; i = Math.floor((i - 1) / 26); } return s; };
  const toast = m => { const t = document.createElement('div'); t.className = 'toast'; t.textContent = m; document.body.appendChild(t); setTimeout(() => t.remove(), 3200); };

  // ---------- Google erişimi (Android köprüsü) ----------
  let TOKEN = null; const waiters = [];
  window.bjkOnToken = t => { TOKEN = t; waiters.splice(0).forEach(w => w.res(t)); };
  window.bjkOnTokenError = m => { waiters.splice(0).forEach(w => w.rej(new Error(m))); };
  const inApp = () => !!(window.Android && window.Android.requestToken);
  function getToken(force) {
    if (TOKEN && !force) return Promise.resolve(TOKEN);
    if (!inApp()) return Promise.reject(new Error('Bu bölüm Kafkas Kartalı Android uygulamasında, Google girişiyle çalışır.'));
    return new Promise((res, rej) => { waiters.push({ res, rej }); window.Android.requestToken(); setTimeout(() => rej(new Error('Google girişi zaman aşımına uğradı.')), 120000); });
  }
  async function gapi(url, opt = {}, retry = true) {
    const t = await getToken();
    const r = await fetch(url, { ...opt, headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' } });
    if ((r.status === 401 || r.status === 403) && retry) { TOKEN = null; await getToken(true); return gapi(url, opt, false); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error((j.error && j.error.message) || 'Google E-Tablolar hatası ' + r.status);
    return j;
  }
  async function read(id, ranges, render = 'UNFORMATTED_VALUE') {
    const q = ranges.map(r => 'ranges=' + encodeURIComponent(r)).join('&');
    const j = await gapi(`${SHEETS}${id}/values:batchGet?${q}&valueRenderOption=${render}&dateTimeRenderOption=SERIAL_NUMBER`);
    return j.valueRanges.map(v => v.values || []);
  }
  const write = (id, data) => gapi(`${SHEETS}${id}/values:batchUpdate`, { method: 'POST', body: JSON.stringify({ valueInputOption: 'USER_ENTERED', data }) });
  const objs = rows => { const h = (rows[0] || []).map(x => String(x).trim()); return { h, list: rows.slice(1).map((r, i) => { const o = { _row: i + 2 }; h.forEach((k, j) => o[k] = r[j] === undefined ? '' : r[j]); return o; }) }; };
  const firstEmpty = (list, key) => { const i = list.findIndex(o => o[key] === '' || o[key] == null); return i >= 0 ? list[i]._row : list.length + 2; };
  // yalnızca giriş sütunlarına yaz (formül sütunlarına dokunma)
  function cellsFor(sheet, h, row, values) {
    return Object.entries(values).filter(([k]) => h.includes(k)).map(([k, v]) => ({ range: `'${sheet}'!${colL(h.indexOf(k))}${row}`, values: [[v]] }));
  }

  // ---------- ortak ----------
  const STATE = { cal: null, fin: null, calTab: 'yaklasan', form: null, busy: false };
  function errCard(e) {
    const notApp = !inApp();
    return `<div class="card warn"><b>${notApp ? 'Yalnızca uygulamada' : 'Google E-Tablolar’a ulaşılamadı'}</b><p class="small">${esc(e.message || e)}</p>${notApp ? '' : '<button class="btn" data-p="retry">Yeniden dene</button>'}</div>`;
  }
  const field = (lab, inner) => `<div class="field"><label>${esc(lab)}</label>${inner}</div>`;

  // ---------- AJANDA ----------
  async function loadCal(force) {
    if (STATE.cal && !force) return STATE.cal;
    const [r, y, l] = await read(IDS.cal, ['Randevular!A1:O400', 'Yerler!A1:C200', 'Listeler!A1:C30']);
    const R = objs(r), Y = objs(y);
    const cats = l.slice(1).map(x => x[0]).filter(Boolean);
    const places = {}; Y.list.forEach(p => { if (p['Yer']) places[p['Yer']] = p['Harita arama metni'] || p['Yer']; });
    const ev = R.list.filter(o => typeof o['Tarih'] === 'number').map(o => ({
      row: o._row, d: serialDate(o['Tarih']), start: serialTime(o['Başlangıç']), end: serialTime(o['Bitiş']), title: o['Başlık'], place: o['Yer'],
      cat: o['Kategori'], who: o['Kişi / kurum'], status: o['Durum'], note: o['Not'], clash: o['Çakışma'] === 'Çakışma'
    })).sort((a, b) => a.d - b.d || (a.start < b.start ? -1 : 1));
    STATE.cal = { h: R.h, list: R.list, ev, cats, places };
    return STATE.cal;
  }
  const mapUrl = (C, place) => 'https://map.naver.com/p/search/' + encodeURIComponent(C.places[place] || place);
  async function viewAjanda() {
    let C;
    try { C = await loadCal(); } catch (e) { return `<h1>Ajanda</h1>${errCard(e)}`; }
    const t0 = today0(), tab = STATE.calTab;
    let list;
    if (tab === 'gecmis') list = C.ev.filter(e => e.d < t0).reverse().slice(0, 60);
    else list = C.ev.filter(e => e.d >= t0).slice(0, 80);
    const todayN = C.ev.filter(e => +e.d === +t0 && e.status !== 'İptal').length;
    const next = C.ev.find(e => e.d >= t0 && e.status !== 'İptal');
    let html = `<h1>Ajanda</h1>
    <div class="kpis" style="grid-template-columns:repeat(2,minmax(0,1fr))"><div class="kpi"><b>${todayN}</b><span>Bugünkü randevu</span></div>
    <div class="kpi"><b style="font-size:20px;white-space:normal;line-height:1.15">${next ? esc(next.start + ' ' + next.title) : '–'}</b><span>${next ? esc(GUN[next.d.getDay()] + ', ' + next.d.getDate() + ' ' + AY[next.d.getMonth()]) : 'Sıradaki randevu yok'}</span></div></div>
    <div class="inline" style="margin:12px 0"><button class="btn" data-p="form-cal">+ Randevu ekle</button><button class="btn ghost" data-p="refresh-cal">Yenile</button></div>
    ${STATE.form === 'cal' ? calForm(C) : ''}
    <div class="chips"><button class="chip" data-p="caltab" data-v="yaklasan" aria-pressed="${tab !== 'gecmis'}">Yaklaşan</button><button class="chip" data-p="caltab" data-v="gecmis" aria-pressed="${tab === 'gecmis'}">Geçmiş</button></div>`;
    if (!list.length) return html + '<div class="empty">Gösterilecek randevu yok.</div>';
    let day = '';
    for (const e of list) {
      const k = ymd(e.d);
      if (k !== day) { day = k; const isT = +e.d === +t0; html += `<h3 style="${isT ? 'color:var(--ink)' : ''}">${isT ? 'Bugün · ' : ''}${GUN[e.d.getDay()]}, ${e.d.getDate()} ${AY[e.d.getMonth()]} ${e.d.getFullYear()}</h3>`; }
      const cancelled = e.status === 'İptal';
      html += `<div class="ev ${e.clash ? 'clash' : ''} ${cancelled ? 'cancel' : ''}"><div class="tm">${esc(e.start)}${e.end ? '<small>' + esc(e.end) + '</small>' : ''}</div>
      <div class="bd"><b>${esc(e.title)}</b>${e.place ? `<a class="pl-link" href="${esc(mapUrl(C, e.place))}">📍 ${esc(e.place)}</a>` : ''}
      <small>${[e.cat, e.who, e.status && e.status !== 'Planlandı' ? e.status : '', e.clash ? '⚠ çakışma' : ''].filter(Boolean).map(esc).join(' · ')}</small>${e.note ? `<small>${esc(e.note)}</small>` : ''}</div></div>`;
    }
    return html + '<p class="note">Kaynak: Google Drive’daki Takvim tablosu. Yer adına dokununca Naver Map açılır.</p>';
  }
  function calForm(C) {
    return `<form class="card pform" data-form="cal">
      ${field('Tarih', `<input type="date" name="date" required value="${ymd(new Date())}">`)}
      <div class="sel2">${field('Başlangıç', '<input type="time" name="start" required>')}${field('Bitiş', '<input type="time" name="end">')}</div>
      ${field('Başlık', '<input name="title" required placeholder="ör. Diş hekimi">')}
      ${field('Yer', `<input name="place" list="yerler" placeholder="ör. BE, Residence"><datalist id="yerler">${Object.keys(C.places).map(p => `<option value="${esc(p)}">`).join('')}</datalist>`)}
      ${field('Kategori', `<select name="cat">${C.cats.map(c => `<option>${esc(c)}</option>`).join('')}</select>`)}
      ${field('Not', '<input name="note">')}
      <div class="inline"><button class="btn" type="submit">Kaydet</button><button class="btn ghost" type="button" data-p="form-close">Vazgeç</button></div></form>`;
  }
  async function saveCal(f) {
    const C = await loadCal(true);
    const row = firstEmpty(C.list, 'Tarih');
    const v = { 'Tarih': trDate(f.date.value), 'Başlangıç': f.start.value, 'Bitiş': f.end.value || '', 'Başlık': f.title.value.trim(), 'Yer': f.place.value.trim(), 'Kategori': f.cat.value, 'Kaynak': 'Telefon', 'Durum': 'Planlandı', 'Hatırlatma (dk önce)': 30, 'Not': f.note.value.trim() };
    await write(IDS.cal, cellsFor('Randevular', C.h, row, v));
    STATE.cal = null; STATE.form = null;
    toast('Randevu takvime eklendi');
  }

  // ---------- FİNANS ----------
  async function loadFin(force) {
    if (STATE.fin && !force) return STATE.fin;
    const [k, h, g, kur, l] = await read(IDS.fin, ['Kartlar!A1:Z40', 'Harcamalar!A1:O1501', "'Beklenen gelirler'!A1:I100", 'Kurlar!A1:B10', 'Listeler!A1:A40']);
    const [kf] = await read(IDS.fin, ['Kartlar!A1:A40'], 'FORMULA');
    const K = objs(k), H = objs(h), G = objs(g);
    const logo = i => { const m = /IMAGE\("([^"]+)"/i.exec((kf[i + 1] || [])[0] || ''); return m ? m[1] : ''; };
    const cards = K.list.filter(c => c['Kart / hesap']).map((c, i) => ({ ...c, _logo: logo(i) }));
    const kv = {}; kur.forEach(r => { if (r[0]) kv[r[0]] = r[1]; });
    const tryKrw = +kv['Kullanılan kur'] || +kv['1 TL = ? won (canlı)'] || null, usdKrw = +kv['1 USD = ? won (canlı)'] || null;
    const exp = H.list.filter(o => typeof o['Tarih'] === 'number' && o['Tutar (kart para birimi)'] !== '').map(o => ({ ...o, d: serialDate(o['Tarih']) })).sort((a, b) => b.d - a.d);
    STATE.fin = { cards, H, exp, inc: G.list.filter(x => x['Açıklama']), tryKrw, usdKrw, cats: l.slice(1).map(x => x[0]).filter(Boolean) };
    return STATE.fin;
  }
  function cardRow(c) {
    const credit = c['Tür'] === 'Kredi kartı', cur = c['Para birimi'];
    const cur0 = c['Güncel bakiye / borç (tahmini)'];
    const limit = +c['Limit'] || 0, used = credit ? (cur0 !== '' ? +cur0 : +c['Bu dönem harcama'] || 0) : 0;
    const pct = limit ? Math.min(1, used / limit) : 0;
    const img = c['Kart görseli (bağlantı)'] || c._logo;
    const wide = !!c['Kart görseli (bağlantı)'];
    const waiting = c['Durum'] === 'Bekleniyor';
    return `<div class="fcard ${waiting ? 'wait' : ''}">
      ${img ? `<img class="${wide ? 'cimg' : 'limg'}" src="${esc(img)}" alt="" loading="lazy" onerror="this.style.visibility='hidden'">` : '<span class="limg"></span>'}
      <div class="fb"><b>${esc(c['Kart / hesap'])}</b><small>${esc([c['Tür'], waiting ? 'bekleniyor' : '', credit && c['Son ödeme günü'] ? 'son ödeme ayın ' + c['Son ödeme günü'] + '’i' : ''].filter(Boolean).join(' · '))}</small>
      ${credit && limit ? `<div class="lbar"><i style="width:${pct * 100}%;background:${pct >= .8 ? 'var(--loss)' : 'var(--ink)'}"></i></div><small>Kalan limit ${money(c['Kalan limit'], cur)} / ${money(limit, cur)}</small>` : ''}</div>
      <div class="fv">${cur0 === '' ? '<span class="mute">–</span>' : `<b class="${credit && +cur0 > 0 ? 'neg' : ''}">${credit && +cur0 > 0 ? '−' : ''}${money(Math.abs(+cur0), cur)}</b>`}<small>${credit ? 'borç' : 'bakiye'}</small></div></div>`;
  }
  async function viewFinans() {
    let F;
    try { F = await loadFin(); } catch (e) { return `<h1>Finans</h1>${errCard(e)}`; }
    const net = cur => F.cards.filter(c => c['Para birimi'] === cur && c['Güncel bakiye / borç (tahmini)'] !== '').reduce((t, c) => t + (c['Tür'] === 'Kredi kartı' ? -1 : 1) * (+c['Güncel bakiye / borç (tahmini)'] || 0), 0);
    const tr = net('TRY'), kr = net('KRW');
    const total = F.tryKrw ? kr + tr * F.tryKrw : null;
    const pend = F.inc.filter(x => x['Durum'] === 'Bekleniyor');
    const pendSure = pend.filter(x => x['Kesinlik'] === 'Kesin').reduce((t, x) => t + (+x['₩ karşılığı'] || 0), 0);
    const grp = ['Türkiye', 'Kore'].map(u => `<h2>${u}</h2><div class="list">${F.cards.filter(c => c['Ülke'] === u).map(cardRow).join('')}</div>`).join('');
    const recent = F.exp.slice(0, 15);
    return `<h1>Finans</h1>
    <div class="kpis two"><div class="kpi"><b>${money(tr, 'TRY')}</b><span>Türkiye net</span></div><div class="kpi"><b>${money(kr, 'KRW')}</b><span>Kore net</span></div>
    <div class="kpi"><b>${total == null ? '–' : money(total, 'KRW')}</b><span>Toplam (₩)</span></div><div class="kpi"><b>${money(pendSure, 'KRW')}</b><span>Kesin beklenen gelir</span></div></div>
    <div class="inline" style="margin:12px 0"><button class="btn" data-p="form-exp">+ Harcama</button><button class="btn ghost" data-p="form-bal">+ Bakiye</button><button class="btn ghost" data-p="refresh-fin">Yenile</button></div>
    ${STATE.form === 'exp' ? expForm(F) : STATE.form === 'bal' ? balForm(F) : ''}
    ${grp}
    ${pend.length ? `<h2>Beklenen gelirler</h2><div class="list">${pend.map(x => `<div class="fcard noimg"><div class="fb"><b>${esc(x['Açıklama'])}</b><small>${esc([typeof x['Beklenen tarih'] === 'number' ? serialDate(x['Beklenen tarih']).toLocaleDateString('tr-TR') : 'tarih belli değil', x['Kesinlik']].filter(Boolean).join(' · '))}</small></div><div class="fv"><b class="pos">+${x['Para birimi'] === 'USD' ? fmt(x['Tutar']) + ' $' : money(x['Tutar'], x['Para birimi'])}</b>${x['Para birimi'] !== 'KRW' ? `<small>≈ ${money(x['₩ karşılığı'], 'KRW')}</small>` : ''}</div></div>`).join('')}</div>` : ''}
    <h2>Son harcamalar</h2>${recent.length ? `<div class="list">${recent.map(x => `<div class="fcard noimg"><div class="fb"><b>${esc(x['Açıklama / işyeri'] || x['Kategori'])}</b><small>${esc([x.d.toLocaleDateString('tr-TR'), x['Kategori'], x['Kart / hesap']].filter(Boolean).join(' · '))}</small>${x['Kontrol'] ? `<small class="neg">⚠ ${esc(x['Kontrol'])}</small>` : ''}</div><div class="fv"><b>${money(x['Tutar (kart para birimi)'], x['Para birimi'])}</b></div></div>`).join('')}</div>` : '<div class="empty">Henüz harcama yok.</div>'}
    <p class="note">Kaynak: Google Drive’daki Harcamalar tablosu. Kur: 1 ₺ = ${F.tryKrw ? fmt(F.tryKrw, 2) : '–'} ₩${F.usdKrw ? ' · 1 $ = ' + fmt(F.usdKrw, 0) + ' ₩' : ''}.</p>`;
  }
  const activeCards = F => F.cards.filter(c => c['Durum'] !== 'Kapalı');
  function expForm(F) {
    return `<form class="card pform" data-form="exp">
      <div class="sel2">${field('Tarih', `<input type="date" name="date" required value="${ymd(new Date())}">`)}${field('Tutar', '<input name="amount" inputmode="decimal" required placeholder="ör. 45200">')}</div>
      ${field('Kart / hesap', `<select name="card">${activeCards(F).map(c => `<option>${esc(c['Kart / hesap'])}</option>`).join('')}</select>`)}
      ${field('Kategori', `<select name="cat">${F.cats.map(c => `<option>${esc(c)}</option>`).join('')}</select>`)}
      ${field('Açıklama / işyeri', '<input name="desc" placeholder="ör. Emart">')}
      ${field('Not', '<input name="note">')}
      <p class="note">Tutarı kartın para biriminde yazın (Kore kartları ₩, Türkiye kartları ₺).</p>
      <div class="inline"><button class="btn" type="submit">Kaydet</button><button class="btn ghost" type="button" data-p="form-close">Vazgeç</button></div></form>`;
  }
  function balForm(F) {
    return `<form class="card pform" data-form="bal">
      ${field('Kart / hesap', `<select name="card">${F.cards.map(c => `<option>${esc(c['Kart / hesap'])}</option>`).join('')}</select>`)}
      <div class="sel2">${field('Tutar (bakiye ya da kart borcu)', '<input name="amount" inputmode="decimal" required>')}${field('Tarih', `<input type="date" name="date" required value="${ymd(new Date())}">`)}</div>
      ${field('Not', '<input name="note">')}
      <div class="inline"><button class="btn" type="submit">Kaydet</button><button class="btn ghost" type="button" data-p="form-close">Vazgeç</button></div></form>`;
  }
  const num = s => { s = String(s).trim().replace(/\s/g, ''); if (/,\d{1,2}$/.test(s)) s = s.replace(/\./g, '').replace(',', '.'); else s = s.replace(/[.,](?=\d{3}(\D|$))/g, ''); return +s; };
  async function saveExp(f) {
    const amount = num(f.amount.value); if (!amount) throw new Error('Tutar okunamadı');
    const [h] = await read(IDS.fin, ['Harcamalar!A1:O1501']); const H = objs(h);
    const row = firstEmpty(H.list, 'Tarih');
    await write(IDS.fin, cellsFor('Harcamalar', H.h, row, { 'Tarih': trDate(f.date.value), 'Açıklama / işyeri': f.desc.value.trim(), 'Kategori': f.cat.value, 'Kart / hesap': f.card.value, 'Tutar (kart para birimi)': amount, 'Kaynak': 'Elle', 'Not': f.note.value.trim() }));
    STATE.fin = null; STATE.form = null; toast('Harcama kaydedildi');
  }
  async function saveBal(f) {
    const amount = num(f.amount.value); if (isNaN(amount)) throw new Error('Tutar okunamadı');
    const [b] = await read(IDS.fin, ["'Bakiye kayıtları'!A1:F500"]); const B = objs(b);
    const row = firstEmpty(B.list, 'Tarih');
    await write(IDS.fin, cellsFor('Bakiye kayıtları', B.h, row, { 'Tarih': trDate(f.date.value), 'Kart / hesap': f.card.value, 'Tutar': amount, 'Not': f.note.value.trim() || 'Telefondan' }));
    STATE.fin = null; STATE.form = null; toast('Bakiye kaydedildi');
  }

  // ---------- olaylar ----------
  const rerender = () => window.bjkRender && window.bjkRender();
  document.addEventListener('click', e => {
    const t = e.target.closest('[data-p]'); if (!t) return;
    const a = t.dataset.p;
    if (a === 'refresh-cal') { STATE.cal = null; rerender(); }
    else if (a === 'refresh-fin') { STATE.fin = null; rerender(); }
    else if (a === 'retry') { TOKEN = null; STATE.cal = STATE.fin = null; rerender(); }
    else if (a === 'caltab') { STATE.calTab = t.dataset.v; rerender(); }
    else if (a === 'form-cal') { STATE.form = 'cal'; rerender(); }
    else if (a === 'form-exp') { STATE.form = 'exp'; rerender(); }
    else if (a === 'form-bal') { STATE.form = 'bal'; rerender(); }
    else if (a === 'form-close') { STATE.form = null; rerender(); }
  });
  document.addEventListener('submit', async e => {
    const f = e.target.closest('form[data-form]'); if (!f) return;
    e.preventDefault();
    if (STATE.busy) return; STATE.busy = true;
    const btn = f.querySelector('[type=submit]'); if (btn) { btn.disabled = true; btn.textContent = 'Kaydediliyor…'; }
    try {
      if (f.dataset.form === 'cal') await saveCal(f);
      else if (f.dataset.form === 'exp') await saveExp(f);
      else if (f.dataset.form === 'bal') await saveBal(f);
      rerender();
    } catch (err) { toast('Kaydedilemedi: ' + (err.message || err)); if (btn) { btn.disabled = false; btn.textContent = 'Kaydet'; } }
    finally { STATE.busy = false; }
  });

  window.BJKP = { ajanda: viewAjanda, finans: viewFinans };
})();
