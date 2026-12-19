/* Kafkas Kartalı — kişisel bölümler: Ajanda (Takvim tablosu) ve Finans (Harcamalar tablosu).
   Veriler kullanıcının kendi Google E-Tablolar dosyalarından, Android uygulamasındaki Google girişiyle okunur.
   Bu dosyada kişisel veri yoktur; veriler yalnızca telefonda, oturum sırasında belleğe alınır. */
(function () {
  'use strict';
  const IDS = { tahlil: '1JvGCZQQvnL_wq1AJlyvSm5aHosAkwEud', tahlilTablo: '18ZhUYGGewnn8E7XYKcmMOQr_omtbBj6AcogS2noQ758', cal: '1u4M0qiASTFB_afdVXsytu-o7HYd8qFPLLytovFVnpgk', fin: '1-5ZN1srsB0tw9wJZkHkHMfavgtHYq43Dl6dq97MwRc0', car: '1V7R9ae1BHmm2qgRidZtZkWQGNeMl-M3B9IG6_1I2nmc', docs: '14HCSX9u8RIN0okacUCXEsy5BC4nN5Lqz', notes: '1eBqzWBgcHh5CU8FIRzMrEiQHUyFrbRo4x5mjT8JpdM0', vat: '1JISw7JmyJPSOuh6cSnmybBDJSDMw5utgwtXn0R2NNDY', fisGelen: '1ErtYhXHsaYraDDF8y9Lx1Jmlu_HAelAJ', fisIslendi: '1eCPrXtqhJO4SkAJM_S3s3g6JoPEw7gmB', rapGelen: '1CFxEj0yzvulfx8Q6l1LypiGxg1khfiec', rapHazir: '1BEvihTzWAvP9gTaBusyEFuubrIzBu0fp', rapIslenen: '1EVi5p6uI1OPvaCRuBV1zwMMheFNc7CL3', rapLog: '1q0wNlmQE0FIMT8VkKY4j-L1nxPXVsFYHmxz59UzfbPE', oneri: '1SqWJ_vWX84Dxo0Jkaqt2R8Rcz2vWkoCNaN1wp1kLZ_k', oneriEk: '1fViATrC5LqDhN-uQBhMG3HyvGAcVpxtx' };
  const SHEETS = 'https://sheets.googleapis.com/v4/spreadsheets/';
  const esc = v => String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const GUN = ['Pazar', 'Pazartesi', 'Salı', 'Çarşamba', 'Perşembe', 'Cuma', 'Cumartesi'];
  const AY = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
  const fmt = (v, d = 0) => v == null || v === '' || isNaN(v) ? '–' : (+v).toLocaleString('tr-TR', { minimumFractionDigits: d, maximumFractionDigits: d });
  const money = (v, cur) => v == null || v === '' || isNaN(v) ? '–' : (cur === 'TRY' ? fmt(v, Math.abs(v) < 1000 && v % 1 ? 2 : 0) + ' ₺' : cur === 'USD' ? '$' + fmt(v, v % 1 ? 2 : 0) : cur === 'EUR' ? '€' + fmt(v, v % 1 ? 2 : 0) : fmt(v) + ' ₩');
  function unitMoney(amount, unit) {
    return new Intl.NumberFormat('tr-TR', { style: 'currency', currency: unit, currencyDisplay: 'narrowSymbol',
      minimumFractionDigits: 0, maximumFractionDigits: unit === 'KRW' ? 0 : 2 }).format(amount);
  }
  const serialDate = s => { if (typeof s !== 'number') return null; const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(s) * 864e5); return new Date(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()); };
  const serialTime = s => { if (typeof s !== 'number') return ''; const m = Math.round((s % 1) * 1440); return String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(m % 60).padStart(2, '0'); };
  const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const trDate = iso => { const [y, m, d] = iso.split('-'); return `${d}.${m}.${y}`; };
  const today0 = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
  const colL = i => { let s = ''; i++; while (i) { const r = (i - 1) % 26; s = String.fromCharCode(65 + r) + s; i = Math.floor((i - 1) / 26); } return s; };
  const toast = m => { const t = document.createElement('div'); t.className = 'toast'; t.textContent = m; document.body.appendChild(t); setTimeout(() => t.remove(), 3200); };

  // ---------- Google erişimi (Android köprüsü) ----------
  let TOKEN = null, sheetsReadToken = null; const waiters = [];
  let silentTokenRequest, finishSilentToken, silentRequestNumber = 0;
  window.bjkOnToken = t => { TOKEN = t; waiters.splice(0).forEach(w => w.res(t)); if (TOKEN) window.dispatchEvent?.(new Event('tamga:google-ready')); };
  window.bjkOnTokenError = m => { waiters.splice(0).forEach(w => w.rej(new Error(m))); };
  const inApp = () => !!(window.Android && window.Android.requestToken);
  function getToken(force) {
    if (TOKEN && !force) return Promise.resolve(TOKEN);
    if (!inApp()) return Promise.reject(new Error('Google E-Tablolar bağlantısı TAMGA’nın Android uygulamasında kullanılabilir.'));
    return new Promise((res, rej) => { waiters.push({ res, rej }); window.Android.requestToken(); setTimeout(() => rej(new Error('Google girişi zaman aşımına uğradı.')), 120000); });
  }
  window.bjkOnSilentToken = (id, token) => finishSilentToken?.(id, token);
  function silentToken() {
    if (!window.Android?.requestTokenSilently || window.navigator?.onLine === false) return Promise.resolve('');
    if (silentTokenRequest) return silentTokenRequest;
    const id = String(++silentRequestNumber);
    const request = new Promise(resolve => {
      const timer = setTimeout(() => finishSilentToken?.(id, ''), 12000);
      finishSilentToken = (reply, token) => {
        if (reply !== id) return;
        clearTimeout(timer);
        finishSilentToken = null;
        resolve(token);
      };
    });
    silentTokenRequest = request.finally(() => { silentTokenRequest = null; });
    try { window.Android.requestTokenSilently(id); } catch (_) { finishSilentToken?.(id, ''); }
    return silentTokenRequest;
  }
  async function gapi(url, opt = {}, retry = true, readToken = null) {
    const t = readToken ?? await getToken();
    const r = await fetch(url, { ...opt, headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' } });
    if ((r.status === 401 || r.status === 403) && retry && readToken === null) { TOKEN = null; await getToken(true); return gapi(url, opt, false); }
    const j = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error((j.error && j.error.message) || 'Google E-Tablolar hatası ' + r.status);
    return j;
  }
  async function read(id, ranges, render = 'UNFORMATTED_VALUE', readToken = null, signal) {
    const q = ranges.map(r => 'ranges=' + encodeURIComponent(r)).join('&');
    const j = await gapi(`${SHEETS}${id}/values:batchGet?${q}&valueRenderOption=${render}&dateTimeRenderOption=SERIAL_NUMBER`, { signal }, true, readToken);
    return j.valueRanges.map(v => v.values || []);
  }
  const write = (id, data, valueInputOption = 'USER_ENTERED') => gapi(`${SHEETS}${id}/values:batchUpdate`, { method: 'POST', body: JSON.stringify({ valueInputOption, data }) });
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
  async function loadCal(force, readToken = null) {
    if (STATE.cal && !force) return STATE.cal;
    const [r, y, l] = await read(IDS.cal, ['Randevular!A1:O400', 'Yerler!A1:C200', 'Listeler!A1:C30'], 'UNFORMATTED_VALUE', readToken);
    const R = objs(r), Y = objs(y);
    const cats = l.slice(1).map(x => x[0]).filter(Boolean);
    const places = {}; Y.list.forEach(p => { if (p['Yer']) places[p['Yer']] = p['Harita arama metni'] || p['Yer']; });
    const ev = R.list.filter(o => typeof o['Tarih'] === 'number').map(o => ({
      row: o._row, d: serialDate(o['Tarih']), start: serialTime(o['Başlangıç']), end: serialTime(o['Bitiş']), title: o['Başlık'], place: o['Yer'],
      cat: TK() ? TK().guncelle(o['Kategori'], { title: o['Başlık'], place: o['Yer'], who: o['Kişi / kurum'], note: o['Not'], source: o['Kaynak'] }) : o['Kategori'],
      who: o['Kişi / kurum'], status: o['Durum'], note: o['Not'], clash: o['Çakışma'] === 'Çakışma', source: o['Kaynak']
    })).sort((a, b) => a.d - b.d || (a.start < b.start ? -1 : 1));
    STATE.cal = { h: R.h, list: R.list, ev, cats, places };
    return STATE.cal;
  }
  const mapUrl = (C, place) => 'https://map.naver.com/p/search/' + encodeURIComponent(C.places[place] || place);
  async function viewAjanda() {
    const params = new URLSearchParams(location.hash.split('?')[1]);
    const draft = params.get('taslak');
    const documentDrafts = await window.TAMGA.boruBelge?.agendaPanel(draft) || '';
    if (draft) return '<h1>VAKANÜVİS</h1>' + documentDrafts + '<button class="btn ghost" type="button" data-go="ajanda/takvim">Takvimi aç</button>';
    const selectedDay = params.get('gun');
    const month = params.get('ay');
    const selectedMonth = /^\d{4}-(?:0[1-9]|1[0-2])$/.test(month || '') ? month : '';
    if (params.has('yeni') && window.TAMGA?.boruMotor) { window.TAMGA.boruMotor.bos('randevu'); return '<p class="small mute">BÖRÜ’de randevu formu açılıyor…</p>'; }
    const openingForm = params.has('yeni');
    const date = /^\d{4}-\d{2}-\d{2}$/.test(selectedDay || '') ? new Date(selectedDay + 'T00:00:00') : null;
    const dayHeading = date && Number.isFinite(+date) ? '<h2>' + esc(date.toLocaleDateString('tr-TR', { dateStyle: 'full' })) + ' programı</h2>' : '';
    const monthHeading = selectedMonth ? '<h2>' + esc(new Date(selectedMonth + '-01T12:00:00').toLocaleDateString('tr-TR', { month: 'long', year: 'numeric' })) + ' programı</h2>' : '';
    const subscriptions = !dayHeading && !monthHeading && !openingForm && await window.TAMGA.bankStatement?.agendaPanel();
    const subscriptionPanel = subscriptions ? `<section class="card fin-abonelik-agenda" data-subscription-agenda>${subscriptions}</section>` : '';
    let C;
    try { C = await loadCal(); } catch (e) { return `<h1>VAKANÜVİS</h1>${dayHeading || monthHeading || documentDrafts}${subscriptionPanel}${errCard(e)}`; }
    const t0 = today0(), tab = STATE.calTab;
    const selectedRow = Number(params.get('randevu'));
    const selectedEvent = selectedRow && C.ev.find(event => event.row === selectedRow && ymd(event.d) === selectedDay);
    if (openingForm) return `<h1>VAKANÜVİS</h1>${calForm(C)}`;
    let list;
    const izgara = !selectedDay ? ayIzgara(C, selectedMonth || ymd(new Date()).slice(0, 7)) : '';
    if (/^\d{4}-\d{2}-\d{2}$/.test(selectedDay || '')) list = C.ev.filter(e => ymd(e.d) === selectedDay).slice(0, 80);
    else if (selectedMonth) list = C.ev.filter(e => ymd(e.d).startsWith(selectedMonth + '-'));
    else if (tab === 'gecmis') list = C.ev.filter(e => e.d < t0).reverse().slice(0, 60);
    else list = C.ev.filter(e => e.d >= t0).slice(0, 80);
    if (selectedEvent) list = [selectedEvent];
    const filtre = !selectedEvent ? kategoriFiltre(C, list) : '';
    if (STATE.calCat && !selectedEvent) list = list.filter(e => e.cat === STATE.calCat);
    const todayN = C.ev.filter(e => +e.d === +t0 && e.status !== 'İptal').length;
    const next = C.ev.find(e => e.d >= t0 && e.status !== 'İptal');
    let html = `<h1>VAKANÜVİS</h1>
    <div class="kpis" style="grid-template-columns:repeat(2,minmax(0,1fr))"><div class="kpi"><b>${todayN}</b><span>Bugünkü randevu</span></div>
    <div class="kpi"><b style="font-size:20px;white-space:normal;line-height:1.15">${next ? esc(next.start + ' ' + next.title) : '–'}</b><span>${next ? esc(GUN[next.d.getDay()] + ', ' + next.d.getDate() + ' ' + AY[next.d.getMonth()]) : 'Sıradaki randevu yok'}</span></div></div>
    <div class="inline" style="margin:12px 0"><button class="btn" data-p="form-cal">+ Randevu (BÖRÜ)</button><button class="btn ghost" data-p="refresh-cal">Yenile</button>${gorevBtn('takvim', true)}</div>
    ${STATE.form === 'cal' ? calForm(C) : ''}
    ${subscriptionPanel}
    ${documentDrafts}
    ${izgara}
    <div class="chips"><button class="chip" data-p="caltab" data-v="yaklasan" aria-pressed="${tab !== 'gecmis'}">Yaklaşan</button><button class="chip" data-p="caltab" data-v="gecmis" aria-pressed="${tab === 'gecmis'}">Geçmiş</button></div>${filtre}`;
    if (dayHeading || monthHeading) {
      html = '<h1>VAKANÜVİS</h1>' + (selectedMonth ? izgara : dayHeading) + filtre +
        '<div class="inline"><button type="button" class="btn ghost" data-go="ajanda/takvim">Tüm takvim</button>' +
        (selectedEvent ? '<button type="button" class="btn ghost" data-go="ajanda/takvim?gun=' + selectedDay + '">Günün tamamı</button>' : '') +
        '</div><h3>Randevular</h3>';
    }
    if (!list.length) return html + '<div class="empty">Gösterilecek randevu yok.</div>' + (dayHeading || monthHeading ? '' : kategoriYonetimi(C));
    let day = '';
    for (const e of list) {
      const k = ymd(e.d);
      if (!dayHeading && k !== day) { day = k; const isT = +e.d === +t0; html += `<h3 style="${isT ? 'color:var(--ink)' : ''}">${isT ? 'Bugün · ' : ''}${GUN[e.d.getDay()]}, ${e.d.getDate()} ${AY[e.d.getMonth()]} ${e.d.getFullYear()}</h3>`; }
      const cancelled = e.status === 'İptal';
      html += `<div class="ev ${e.clash ? 'clash' : ''} ${cancelled ? 'cancel' : ''}" style="--kat:${kategoriRenk(e.cat)}"><div class="tm">${calendarIcon(e.cat)}${esc(e.start)}${e.end ? '<small>' + esc(e.end) + '</small>' : ''}</div>
      <div class="bd"><b>${esc(e.title)}</b>${e.place ? `<a class="pl-link" href="${esc(mapUrl(C, e.place))}">📍 ${esc(e.place)}</a>` : ''}
      <small>${[e.cat, e.who, e.status && e.status !== 'Planlandı' ? e.status : '', e.clash ? '⚠ çakışma' : ''].filter(Boolean).map(esc).join(' · ')}</small>${e.note ? `<small>${esc(e.note)}</small>` : ''}
      <div class="inline takvim-ev-eylem">${katilimDugmesi(e)}${selectedEvent ? '' : `<button type="button" class="chip" data-go="ajanda/takvim?gun=${k}&amp;randevu=${e.row}">Aç / düzenle</button>`}</div>
      ${selectedEvent ? calendarEditForm(C, e) : ''}</div></div>`;
    }
    return html + (dayHeading || monthHeading ? '' : kategoriYonetimi(C)) + '<p class="note">Kaynak: Google Drive’daki Takvim tablosu. Yer adına dokununca Naver Map açılır.</p>';
  }
  // 2.8: büyükelçi programı mantığıyla yedi kategori (docs/takvim-kategori.js); kullanıcının eklediği kategoriler korunur
  const TK = () => window.TAMGA?.takvimKat;
  const calCategories = TK()?.ADLAR || ['Şahsi plan'];
  const categoryName = value => String(value || '').toLocaleLowerCase('tr-TR').normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/ı/g, 'i');
  const kategoriRenk = value => TK() ? TK().renk(value) : '#8d99a6';
  const calendarIcon = (value, logo) => TK() ? TK().simge(value, { logo }) : `<span class="takvim-kat-nokta" style="--kat:${kategoriRenk(value)}" aria-hidden="true"></span>`;
  const kategoriListesi = C => [...new Set([...calCategories, ...C.cats.map(c => TK() ? TK().guncelle(c) : c)])];
  // Aylık takvim ızgarası: her günde kategori renginde noktalar; güne dokununca o günün programı
  function ayIzgara(C, ay) {
    const [y, m] = ay.split('-').map(Number), ilk = new Date(y, m - 1, 1), gunSayisi = new Date(y, m, 0).getDate();
    const bas = (ilk.getDay() + 6) % 7, bugun = ymd(new Date());
    const onceki = ymd(new Date(y, m - 2, 1)).slice(0, 7), sonraki = ymd(new Date(y, m, 1)).slice(0, 7);
    const olay = {};
    C.ev.filter(e => e.status !== 'İptal' && ymd(e.d).startsWith(ay)).forEach(e => (olay[ymd(e.d)] ||= []).push(e));
    let hucre = '';
    for (let i = 0; i < bas; i++) hucre += '<span class="takvim-ay-bos"></span>';
    for (let g = 1; g <= gunSayisi; g++) {
      const k = `${ay}-${String(g).padStart(2, '0')}`, l = olay[k] || [];
      hucre += `<button type="button" class="takvim-ay-gun${k === bugun ? ' bugun' : ''}${l.length ? ' dolu' : ''}" data-go="ajanda/takvim?gun=${k}" aria-label="${g} ${AY[m - 1]}${l.length ? ', ' + l.length + ' randevu' : ''}"><b>${g}</b><i>${l.slice(0, 4).map(e => `<em style="--kat:${kategoriRenk(e.cat)}"></em>`).join('')}</i></button>`;
    }
    return `<section class="takvim-ay" aria-label="${AY[m - 1]} ${y}"><div class="takvim-ay-ust"><button type="button" class="btn ghost" data-go="ajanda/takvim?ay=${onceki}" aria-label="Önceki ay">‹</button>
      <h2>${AY[m - 1]} ${y}</h2><button type="button" class="btn ghost" data-go="ajanda/takvim?ay=${sonraki}" aria-label="Sonraki ay">›</button></div>
      <div class="takvim-ay-gunler">${['Pzt', 'Sal', 'Çar', 'Per', 'Cum', 'Cmt', 'Paz'].map(d => `<span>${d}</span>`).join('')}${hucre}</div></section>`;
  }
  function kategoriFiltre(C, list) {
    const var_ = [...new Set(list.map(e => e.cat).filter(Boolean))];
    if (var_.length < 2) return '';
    const secili = STATE.calCat || '';
    return `<div class="chips takvim-kat-filtre"><button class="chip" data-p="calcat" data-v="" aria-pressed="${!secili}">Tümü</button>${var_.map(k => `<button class="chip" data-p="calcat" data-v="${esc(k)}" aria-pressed="${secili === k}">${TK() ? TK().simge(k, { boyut: 20, sinif: 'takvim-simge-k' }) : ''}${esc(k)}</button>`).join('')}</div>`;
  }
  function kategoriYonetimi(C) {
    return `<details class="card takvim-kategoriler"><summary>Kategoriler (${kategoriListesi(C).length})</summary>
      <div class="chips">${kategoriListesi(C).map(k => `<span class="chip">${TK() ? TK().simge(k, { boyut: 20, sinif: 'takvim-simge-k' }) : ''}${esc(k)}</span>`).join('')}</div>
      ${TK() && window.TAMGA.logoSecim ? `<details class="takvim-simge-ayar"><summary>Simgeleri değiştir</summary><p class="small mute">Kendi 3B / şeffaf PNG simgeni ata; takvimde, OTAĞ’da ve süzgeçlerde o görünür. Simgeler şifreli arşivde saklanır.</p>
        ${kategoriListesi(C).map(k => window.TAMGA.logoSecim.satir(k, 'k', TK().bul(k) ? 'img/takvim/' + TK().bul(k).simge + '.png' : '')).join('')}
        <h4>Maç organizasyonları</h4>${TK().ORGLAR.map(o => window.TAMGA.logoSecim.satir(o.ad, 'o', o.logo)).join('')}</details>` : ''}
      <form class="pform inline" data-form="cal-kategori"><input name="ad" required maxlength="40" placeholder="Yeni kategori, ör. Konsolosluk"><button class="btn" type="submit">Ekle</button></form>
      <p class="small mute">Yeni kategori takvim tablosunun Listeler sayfasına yazılır; randevu formlarında ve BÖRÜ’de hemen seçilebilir.</p></details>`;
  }
  async function kategoriEkle(f) {
    const ad = String(f.elements.ad.value || '').trim().replace(/\s+/g, ' ');
    if (!ad || ad.length > 40) throw Error('Kategori adı 1–40 karakter olmalı.');
    const [l] = await read(IDS.cal, ['Listeler!A1:A200']);
    const varolan = l.slice(1).map(x => String(x[0] || '').trim());
    if ([...varolan, ...calCategories].some(x => categoryName(x) === categoryName(ad))) throw Error('Bu kategori zaten var.');
    let satir = varolan.findIndex(x => !x) + 2;
    if (satir < 2) satir = varolan.length + 2;
    await write(IDS.cal, [{ range: `Listeler!A${satir}`, values: [[ad]] }], 'RAW');
    STATE.cal = null;
    toast('Kategori eklendi: ' + ad);
  }

  function categorySelect(C, selected = 'Şahsi plan') {
    const categories = [...new Set([...kategoriListesi(C), selected].filter(Boolean))];
    return '<select name="cat">' + categories.map(cat =>
      `<option value="${esc(cat)}"${cat === selected ? ' selected' : ''}>${esc(cat)}</option>`).join('') + '</select>';
  }

  // Büyükelçinin dış programına "Ben de katılıyorum" → Büyükelçiyle birlikte (ve geri)
  function katilimDugmesi(e) {
    if (e.cat === 'Büyükelçi · dış program') return `<button type="button" class="chip takvim-katil" data-p="cal-katil" data-row="${e.row}" data-date="${ymd(e.d)}" data-v="Büyükelçiyle birlikte">＋ Ben de katılıyorum</button>`;
    if (e.cat === 'Büyükelçiyle birlikte') return `<button type="button" class="chip takvim-katil" data-p="cal-katil" data-row="${e.row}" data-date="${ymd(e.d)}" data-v="Büyükelçi · dış program" aria-pressed="true">✓ Katılıyorum</button>`;
    return '';
  }
  async function katilimKaydet(t) {
    const calendar = await loadCal(true);
    const target = calendar.ev.find(event => event.row === Number(t.dataset.row) && ymd(event.d) === t.dataset.date);
    if (!target || !calendar.h.includes('Kategori')) throw Error('Randevu değişmiş. Takvimi yenile.');
    await write(IDS.cal, cellsFor('Randevular', calendar.h, target.row, { 'Kategori': t.dataset.v }), 'RAW');
    STATE.cal = null;
    window.TAMGA.widget?.gonder(true);
    toast(t.dataset.v === 'Büyükelçiyle birlikte' ? 'Büyükelçiyle birlikte katılacağın programlara eklendi' : 'Büyükelçinin dış programına geri alındı');
    rerender();
  }
  // 2.31: açılan randevuda tam düzenleme (tarih, saat, başlık, yer, kategori, durum, not). Yalnız değişen hücreler yazılır.
  const CAL_DURUM = ['Planlandı', 'Tamamlandı', 'Ertelendi', 'İptal'];
  function calendarEditForm(C, event) {
    const durumlar = [...new Set([...CAL_DURUM, event.status].filter(Boolean))];
    return `<details class="takvim-duzenle"${STATE.calEditOpen ? ' open' : ''}><summary>Düzenle: saat, tarih, kategori…</summary>
      <form class="pform" data-form="cal-edit" data-row="${event.row}" data-date="${ymd(event.d)}" data-title="${esc(event.title)}">
      <div class="sel2">${field('Tarih', `<input type="date" name="date" required value="${ymd(event.d)}">`)}${field('Durum', `<select name="status">${durumlar.map(d => `<option${d === (event.status || 'Planlandı') ? ' selected' : ''}>${esc(d)}</option>`).join('')}</select>`)}</div>
      <div class="sel2">${field('Başlangıç', `<input type="time" name="start" required value="${esc(event.start)}">`)}${field('Bitiş', `<input type="time" name="end" value="${esc(event.end)}">`)}</div>
      <div class="inline takvim-saat-kaydir">${[-60, -30, 30, 60].map(dk => `<button type="button" class="chip" data-p="cal-kaydir" data-v="${dk}">${dk > 0 ? '+' : '−'}${Math.abs(dk) === 60 ? '1 sa' : '30 dk'}</button>`).join('')}</div>
      ${field('Başlık', `<input name="title" required maxlength="140" value="${esc(event.title)}">`)}
      ${field('Yer', `<input name="place" list="yerler-duzenle" value="${esc(event.place || '')}"><datalist id="yerler-duzenle">${Object.keys(C.places).map(p => `<option value="${esc(p)}">`).join('')}</datalist>`)}
      ${field('Kategori', categorySelect(C, event.cat || 'Şahsi plan'))}
      ${field('Not', `<input name="note" maxlength="300" value="${esc(event.note || '')}">`)}
      <button class="btn" type="submit">Değişiklikleri kaydet</button></form></details>`;
  }
  const saatSeri = t => { if (!/^\d{1,2}:\d{2}$/.test(t || '')) return ''; const [h, m] = t.split(':').map(Number); return (h * 60 + m) / 1440; };
  const tarihSeri = iso => Date.parse(iso + 'T00:00:00Z') / 864e5 + 25569;
  // Başlangıç ve bitişi birlikte kaydırır (bitiş varsa süre korunur)
  function saatKaydir(form, dk) {
    const kay = t => { if (!/^\d{1,2}:\d{2}$/.test(t)) return t; const [h, m] = t.split(':').map(Number); const x = Math.min(1439, Math.max(0, h * 60 + m + dk)); return String(Math.floor(x / 60)).padStart(2, '0') + ':' + String(x % 60).padStart(2, '0'); };
    form.elements.start.value = kay(form.elements.start.value);
    if (form.elements.end.value) form.elements.end.value = kay(form.elements.end.value);
  }
  /** Değişen alanları tablo sütunlarına çevirir (saf işlev, test edilir). */
  function calDegisiklik(event, v) {
    const out = {};
    if (v.date !== ymd(event.d)) out['Tarih'] = tarihSeri(v.date);
    if (v.start !== event.start) out['Başlangıç'] = saatSeri(v.start);
    if ((v.end || '') !== (event.end || '')) out['Bitiş'] = saatSeri(v.end);
    if (v.title !== event.title) out['Başlık'] = v.title;
    if ((v.place || '') !== (event.place || '')) out['Yer'] = v.place;
    if (v.cat !== event.cat) out['Kategori'] = v.cat;
    if ((v.status || '') !== (event.status || '')) out['Durum'] = v.status;
    if ((v.note || '') !== (event.note || '')) out['Not'] = v.note;
    return out;
  }
  async function saveCalendarEdit(form) {
    const calendar = await loadCal(true);
    const target = calendar.ev.find(event => event.row === Number(form.dataset.row) && ymd(event.d) === form.dataset.date && event.title === form.dataset.title);
    if (!target) throw Error('Randevu bu arada değişmiş. Takvimi yeniden açıp tekrar dene.');
    const el = form.elements;
    const v = { date: el.date.value, start: el.start.value, end: el.end.value, title: el.title.value.trim().replace(/\s+/g, ' '), place: el.place.value.trim(),
      cat: el.cat.value, status: el.status.value, note: el.note.value.trim() };
    if (!/^\d{4}-\d{2}-\d{2}$/.test(v.date) || !saatSeri(v.start) && v.start !== '00:00') throw Error('Tarih ve başlangıç saati gerekli.');
    if (!v.title) throw Error('Başlık boş olamaz.');
    if (v.end && saatSeri(v.end) <= saatSeri(v.start)) throw Error('Bitiş, başlangıçtan sonra olmalı.');
    if (![...kategoriListesi(calendar), target.cat].includes(v.cat)) throw Error('Kategori listede yok.');
    if (![...CAL_DURUM, target.status].includes(v.status)) throw Error('Durum geçersiz.');
    const degisen = calDegisiklik(target, v);
    if (!Object.keys(degisen).length) return toast('Değişiklik yok');
    const eksik = Object.keys(degisen).filter(k => !calendar.h.includes(k));
    if (eksik.length) throw Error('Takvim tablosunda sütun yok: ' + eksik.join(', '));
    await write(IDS.cal, cellsFor('Randevular', calendar.h, target.row, degisen), 'RAW');
    STATE.cal = null; STATE.calEditOpen = false;
    window.TAMGA.widget?.gonder(true);
    toast('Randevu güncellendi: ' + Object.keys(degisen).join(', ').toLocaleLowerCase('tr'));
    window.bjkNavigate('ajanda/takvim?gun=' + v.date + '&randevu=' + target.row);
  }

  function calForm(C) {
    return `<form class="card pform" data-form="cal">
      ${field('Tarih', `<input type="date" name="date" required value="${ymd(new Date())}">`)}
      <div class="sel2">${field('Başlangıç', '<input type="time" name="start" required>')}${field('Bitiş', '<input type="time" name="end">')}</div>
      ${field('Başlık', '<input name="title" required placeholder="ör. Diş hekimi">')}
      ${field('Yer', `<input name="place" list="yerler" placeholder="ör. BE, Residence"><datalist id="yerler">${Object.keys(C.places).map(p => `<option value="${esc(p)}">`).join('')}</datalist>`)}
      ${field('Kategori', categorySelect(C))}
      ${field('Not', '<input name="note">')}
      <label class="small" style="display:flex;gap:8px;align-items:center;margin:6px 0"><input type="checkbox" name="toexp" checked> DEFTERDAR Harcamalar'a da yansıt (çift kayıt denetimi yapılır)</label>
      <div class="inline"><button class="btn" type="submit">Kaydet</button><button class="btn ghost" type="button" data-p="form-close">Vazgeç</button></div></form>`;
  }
  async function saveCal(f) {
    const C = await loadCal(true);
    const row = firstEmpty(C.list, 'Tarih');
    const v = { 'Tarih': trDate(f.date.value), 'Başlangıç': f.start.value, 'Bitiş': f.end.value || '', 'Başlık': f.title.value.trim(), 'Yer': f.place.value.trim(), 'Kategori': f.cat.value, 'Kaynak': 'Telefon', 'Durum': 'Planlandı', 'Hatırlatma (dk önce)': 30, 'Not': f.note.value.trim() };
    await write(IDS.cal, cellsFor('Randevular', C.h, row, v));
    STATE.cal = null; STATE.form = null;
    toast('Randevu takvime eklendi');
    window.TAMGA.widget?.gonder(true);
    if (new URLSearchParams(location.hash.split('?')[1]).has('yeni')) window.bjkNavigate('ajanda/takvim?gun=' + f.date.value);
  }

  const boruDateSerial = iso => Date.parse(iso + 'T00:00:00Z') / 864e5 + 25569;
  const boruTimeSerial = time => {
    if (!time) return '';
    const [hour, minute] = time.split(':').map(Number);
    return (hour * 60 + minute) / 1440;
  };
  async function approveBoruAppointment(id, record) {
    const C = await loadCal(true);
    const source = 'BÖRÜ ' + id;
    if (!['Tarih', 'Başlangıç', 'Başlık', 'Kaynak', 'Durum'].every(key => C.h.includes(key))) {
      throw Error('Takvim tablosunda zorunlu sütunlar bulunamadı.');
    }
    if (!C.list.some(line => line['Kaynak'] === source)) {
      const row = firstEmpty(C.list, 'Tarih');
      if (row > 400) throw Error('Takvimde yeni kayıt için boş satır yok.');
      await write(IDS.cal, cellsFor('Randevular', C.h, row, {
        'Tarih': boruDateSerial(record.date), 'Başlangıç': boruTimeSerial(record.start),
        'Bitiş': boruTimeSerial(record.end), 'Başlık': record.title, 'Yer': record.place,
        'Kategori': kategoriListesi(C).includes(record.category) ? record.category
          : TK() ? TK().guncelle(record.category, { title: record.title, place: record.place, note: record.note, source: record.kagit ? 'Program fotoğrafı' : 'Elle' }) : 'Şahsi plan',
        ...(record.note ? { 'Not': record.note } : {}),
        'Kaynak': source, 'Durum': 'Planlandı', 'Hatırlatma (dk önce)': 30,
      }), 'RAW');
    }
    STATE.cal = null;
    // 2.61: BÖRÜ programı widget'lara hemen yansısın; yazma sonrası yeniden okuma+yayın beklenir.
    await window.TAMGA.widget?.gonder(true);
  }

  // ---------- FİNANS ----------
  async function loadFin(force) {
    if (STATE.fin && !force) return STATE.fin;
    const [k, h, g, kur, l, tk, od] = await read(IDS.fin, ['Kartlar!A1:Z40', 'Harcamalar!A1:O1501', "'Beklenen gelirler'!A1:I100", 'Kurlar!A1:B10', 'Listeler!A1:A40', 'Taksitler!A1:N50', "'Ödemeler'!A1:E200"]).catch(async e => { const r = await read(IDS.fin, ['Kartlar!A1:Z40', 'Harcamalar!A1:O1501', "'Beklenen gelirler'!A1:I100", 'Kurlar!A1:B10', 'Listeler!A1:A40']); return [...r, [], []]; });
    const [kf] = await read(IDS.fin, ['Kartlar!A1:A40'], 'FORMULA');
    const [hd, bt] = await read(IDS.fin, ['Hedefler!A1:C20', "'Aylık özet'!A4:G30"]).catch(() => [[], []]);
    const goals = {}; hd.slice(1).forEach(r => { if (r[0]) goals[r[0]] = { v: +r[1] || 0, u: r[2] || '' }; });
    const budget = {}; bt.slice(1).forEach((r, i) => { if (r[0] && r[0] !== 'Toplam') budget[r[0]] = { v: +r[6] || 0, row: i + 5 }; });
    const K = objs(k), H = objs(h), G = objs(g);
    const logo = i => { const m = /IMAGE\("([^"]+)"/i.exec((kf[i + 1] || [])[0] || ''); return m ? m[1] : ''; };
    const cards = K.list.filter(c => c['Kart / hesap']).map((c, i) => ({ ...c, _logo: logo(i) }));
    const kv = {}; kur.forEach(r => { if (r[0]) kv[r[0]] = r[1]; });
    const tryKrw = +kv['Kullanılan kur'] || +kv['1 TL = ? won (canlı)'] || null, usdKrw = +kv['1 USD = ? won (canlı)'] || null;
    const ids = new Map();
    const exp = H.list.filter(o => typeof o['Tarih'] === 'number' && o['Tutar (kart para birimi)'] !== '').map(o => {
      const d = serialDate(o['Tarih']);
      const linkable = o['Kategori'] !== 'Para transferi' && !['Onay bekliyor', 'Reddedildi'].includes(o['Durum']);
      const key = [ymd(d), o['Açıklama / işyeri'], o['Tutar (kart para birimi)'], o['Para birimi']].join('\u001f');
      const count = (ids.get(key) || 0) + 1;
      if (linkable) ids.set(key, count);
      const id = linkable ? `h-${expenseKey(key)}-${count}` : '';
      return { ...o, d, id };
    }).sort((a, b) => b.d - a.d);
    const inst = objs(tk || []).list.filter(x => x['Kart'] && x['Kalan taksit'] !== '');
    const dues = objs(od || []).list.filter(x => x['Kart'] && !['Ödendi', 'Ara ödeme'].includes(x['Durum']) && typeof x['Son ödeme tarihi'] === 'number').map(x => ({ ...x, d: serialDate(x['Son ödeme tarihi']) })).sort((a, b) => a.d - b.d);
    STATE.fin = { cards, H, exp, inst, dues, inc: G.list.filter(x => x['Açıklama']), tryKrw, usdKrw, usdTry: +kv['1 USD = ? TL (canlı)'] || (usdKrw && tryKrw ? usdKrw / tryKrw : null), goals, budget, cats: l.slice(1).map(x => x[0]).filter(Boolean) };
    return STATE.fin;
  }
  function expenseKey(value) {
    let a = 0x811c9dc5, b = 0x9e3779b9;
    for (let i = 0; i < value.length; i++) {
      a = Math.imul(a ^ value.charCodeAt(i), 0x01000193);
      b = Math.imul(b ^ value.charCodeAt(i), 0x85ebca6b);
    }
    return `${(a >>> 0).toString(36)}-${(b >>> 0).toString(36)}`;
  }
  async function approvedExpenses({ start = '', end = '' } = {}) {
    const F = await loadFin();
    return F.exp.flatMap(x => {
      const date = ymd(x.d);
      const amount = typeof x['Tutar (kart para birimi)'] === 'number' ? x['Tutar (kart para birimi)'] : num(x['Tutar (kart para birimi)']);
      const currency = String(x['Para birimi'] || '').toUpperCase();
      if (!x.id || !Number.isFinite(amount) || !/^[A-Z]{3}$/.test(currency) || (start && date < start) || (end && date.slice(0, end.length) > end)) return [];
      return [{ id: x.id, title: String(x['Açıklama / işyeri'] || x['Kategori'] || 'Harcama'), date, amount, currency, route: 'finans/harcamalar' }];
    });
  }
  function openExpense(id) {
    const expense = STATE.fin?.exp.find(x => x.id && x.id === id);
    if (!expense) return false;
    (window.bjkNavigate || (route => { location.hash = route; }))(`finans/harcamalar?harcama=${encodeURIComponent(id)}`);
    return true;
  }
  const AYK = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
  const shortD = n => { const d = serialDate(n); return `${d.getDate()} ${AYK[d.getMonth()]} ${d.getFullYear()}`; };
  async function loadVat() {
    if (STATE.vat) return STATE.vat;
    const [q, y] = await read(IDS.vat, ['Özet!A4:J12', 'Özet!A14:H16']);
    STATE.vat = { q: objs(q).list, y: objs(y).list }; return STATE.vat;
  }
  async function vatBlock() {
    let V; try { V = await loadVat(); } catch (e) { return ''; }
    const coll = V.q.find(x => x['Durum'] === 'TOPLANIYOR') || V.q.find(x => x['Durum'] === 'BAŞLAMADI');
    const yr = coll ? String(coll['Yıl']) : String(new Date().getFullYear());
    const Y = V.y.find(x => String(x['Yıl']) === yr) || {};
    const bar = (v, max) => `<div class="lbar"><i style="width:${Math.min(100, (+v || 0) / max * 100)}%;background:var(--ink)"></i></div>`;
    const pend = V.q.filter(x => ['BEKLİYOR', 'YAPILDI?'].includes(x['Durum']));
    return `<h2>Vergi iadesi</h2><div class="card vat">
      <div class="crow"><span><b>${esc(yr)}</b> harcama</span><b>${money(Y['Toplam harcama'] || 0, 'KRW')} / 20.000.000 ₩</b></div>${bar(Y['Toplam harcama'], 20000000)}
      <div class="crow"><span>Beklenen iade</span><b>${money(Y['Beklenen iade (limitli)'] || 0, 'KRW')} / 2.000.000 ₩</b></div>${bar(Y['Beklenen iade (limitli)'], 2000000)}
      ${coll ? `<div class="crow" style="margin-top:8px"><span>${esc(coll['Yıl'] + ' ' + coll['Çeyrek'])} (${esc(coll['Dönem'])}) · ${coll['Fiş sayısı'] || 0} fiş</span><b>KDV ${money(coll['KDV'] || 0, 'KRW')}</b></div><small class="mute">Başvuru: ${esc(coll['Başvuru tarihi'])}</small>` : ''}
      ${pend.map(x => `<div class="crow sub"><span>${esc(x['Yıl'] + ' ' + x['Çeyrek'])} · ${esc(String(x['Durum']).replace('?', ''))}</span><b>KDV ${money(x['KDV'] || 0, 'KRW')}</b></div>`).join('')}
    </div>`;
  }
  function cardExtra(c) {
    const F = STATE.fin || {}, cur = c['Para birimi'], name = c['Kart / hesap'];
    const dl = (F.dues || []).filter(x => x['Kart'] === name).slice(0, 2), due = dl[0];
    const ins = (F.inst || []).filter(x => x['Kart'] === name && +x['Kalan taksit'] > 0);
    if (!due && !ins.length) return '';
    const inPr = ins.reduce((t, x) => t + (+x['Kalan anapara'] || 0), 0);
    const debt = +c['Güncel bakiye / borç (tahmini)'] || 0;
    let h = '<div class="cx">';
    dl.forEach((d, i) => { h += `<div class="crow${i ? ' sub' : ''}"><span>${i ? 'Sonraki ödeme' : 'Bu ay ödenecek'} · ${shortD(d['Son ödeme tarihi'])}</span><b class="${i ? '' : 'neg'}">${money(d['Tutar'], cur)}</b></div>`; });
    h += `<div class="crow"><span>Genel borç (limitte duran)</span><b>${money(debt, cur)}</b></div>`;
    if (inPr) h += `<div class="crow sub"><span>· taksitlerin kalan anaparası</span><b>${money(inPr, cur)}</b></div><div class="crow sub"><span>· taksit dışı borç</span><b>${money(Math.max(0, debt - inPr), cur)}</b></div>`;
    for (const x of ins) {
      const n = +x['Taksit sayısı'], p = +x['Ödenen taksit'];
      h += `<div class="inst"><div class="crow"><span>📅 ${esc(x['Açıklama'])}</span><b>${p}/${n}</b></div><div class="lbar"><i style="width:${p / n * 100}%;background:var(--ink)"></i></div>
        <small>Aylık ${money(x['Aylık ödeme (faiz dahil)'] || x['Aylık anapara'], cur)} · kalan ${x['Kalan taksit']} taksit, anapara ${money(x['Kalan anapara'], cur)} · son taksit ${typeof x['Son taksit'] === 'number' ? shortD(x['Son taksit']) : '–'}${+x['Toplam faiz'] ? ` · toplam faiz ≈ ${money(x['Toplam faiz'], cur)}` : ''}</small></div>`;
    }
    return h + '</div>';
  }
  function cardRow(c) {
    const credit = c['Tür'] === 'Kredi kartı', cur = c['Para birimi'];
    const cur0 = c['Güncel bakiye / borç (tahmini)'];
    const limit = +c['Limit'] || 0, used = credit ? (cur0 !== '' ? +cur0 : +c['Bu dönem harcama'] || 0) : 0;
    const pct = limit ? Math.min(1, used / limit) : 0;
    const img = c['Kart görseli (bağlantı)'] || c._logo;
    const wide = !!c['Kart görseli (bağlantı)'];
    const waiting = c['Durum'] === 'Bekleniyor';
    return `<div class="fcard kart-tik ${waiting ? 'wait' : ''}" data-p="kart-ac" data-v="${esc(c['Kart / hesap'])}" role="button" tabindex="0" aria-label="${esc(c['Kart / hesap'])} hareketleri">
      ${img ? `<img class="${wide ? 'cimg' : 'limg'}" src="${esc(img)}" alt="" loading="lazy" data-image-error="hide">` : '<span class="limg"></span>'}
      <div class="fb"><b>${esc(c['Kart / hesap'])}</b><small>${esc([c['Tür'], waiting ? 'bekleniyor' : '', credit && c['Son ödeme günü'] ? 'son ödeme ayın ' + c['Son ödeme günü'] + '’i' : ''].filter(Boolean).join(' · '))}</small>
      ${credit && limit ? `<div class="lbar"><i style="width:${pct * 100}%;background:${pct >= .8 ? 'var(--loss)' : 'var(--ink)'}"></i></div><small>Kalan limit ${money(c['Kalan limit'], cur)} / ${money(limit, cur)}</small>` : ''}</div>
      <div class="fv">${cur0 === '' ? '<span class="mute">–</span>' : `<b class="${credit && +cur0 > 0 ? 'neg' : ''}">${credit && +cur0 > 0 ? '−' : ''}${money(Math.abs(+cur0), cur)}</b>`}<small>${credit ? 'borç' : 'bakiye'}</small></div>${credit ? cardExtra(c) : ''}</div>`;
  }
  // ---------- DEFTERDAR ----------
  // Bölümler: odemeler = "Bu ay", harcamalar, hesaplar = "Hesaplar ve borçlar", iade = "Geri ödemeler"
  const krwOf = (x, F) => { const k = +x['₩ karşılığı']; if (k) return k; const v = +x['Tutar (kart para birimi)'] || 0; return x['Para birimi'] === 'TRY' ? v * (F.tryKrw || 0) : x['Para birimi'] === 'USD' ? v * (F.usdKrw || 0) : v; };
  const fmtUsd = v => v == null || isNaN(v) ? '–' : (v < 0 ? '−$' : '$') + fmt(Math.abs(v));
  function tri(krw, F) { // ₩ tutarını üç para biriminde göster
    const parts = [money(krw, 'KRW')];
    if (F.usdKrw) parts.push(fmtUsd(krw / F.usdKrw));
    if (F.tryKrw) parts.push(money(krw / F.tryKrw, 'TRY'));
    return parts.join(' · ');
  }
  const monthStart = k => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth() - k, 1); };
  const spendIn = (F, m0) => { const m1 = new Date(m0.getFullYear(), m0.getMonth() + 1, 1); return F.exp.filter(x => x.d >= m0 && x.d < m1 && x['Kategori'] !== 'Para transferi'); };
  const sumK = (rows, F) => rows.reduce((t, x) => t + krwOf(x, F), 0);
  const monthsShown = [0, 1, 2, 3, 4, 5];
  const monthLabel = date => `${AY[date.getMonth()]} ${date.getFullYear()}`;
  function monthChips(sel) {
    const choices = monthsShown.includes(sel) ? monthsShown : [sel, ...monthsShown];
    return `<div class="chips mod20-months" role="group" aria-label="Harcama ayı">${choices.map(i => `<button type="button" class="chip" data-p="spendm" data-v="${i}" aria-pressed="${i === sel}">${monthLabel(monthStart(i))}</button>`).join('')}</div>`;
  }
  function monthPicker(sel) {
    const selected = monthStart(sel), current = monthStart(0);
    const year = selected.getFullYear(), month = selected.getMonth();
    const lastYear = current.getFullYear(), lastMonth = current.getMonth();
    const years = Array.from({ length: lastYear - 1899 }, (_, i) => lastYear - i);
    return `${monthChips(sel)}<details class="mod20-period">
      <summary><span>Başka ay</span><strong>${monthLabel(selected)}</strong></summary>
      <form data-mod20-month>
        <label>Yıl <select name="year">${years.map(y => `<option value="${y}"${y === year ? ' selected' : ''}>${y}</option>`).join('')}</select></label>
        <label>Ay <select name="month">${AY.map((label, i) => `<option value="${i}"${i === month ? ' selected' : ''}${year === lastYear && i > lastMonth ? ' disabled' : ''}>${label}</option>`).join('')}</select></label>
        <button type="submit">Uygula</button>
      </form>
    </details>`;
  }
  const BALANCE_KEYS = ['Aylık net gelir', 'Aylık birikim hedefi'];
  const BALANCE_UNITS = ['USD', 'KRW', 'TRY'];
  const BALANCE_RANGE = "'Ayarlar'!A1:C3";
  const BALANCE_HEADER = ['Ayar', 'Tutar', 'Para birimi'];
  let balanceSettings;

  async function hasBalanceSheet() {
    const book = await gapi(SHEETS + IDS.fin + '?fields=sheets(properties(title))');
    return (book.sheets || []).some(sheet => sheet.properties.title === 'Ayarlar');
  }

  async function balanceRows() {
    const [rows] = await read(IDS.fin, [BALANCE_RANGE]);
    const headersMatch = BALANCE_HEADER.every((value, column) => rows[0]?.[column] === value);
    const keysMatch = BALANCE_KEYS.every((key, index) => !rows[index + 1]?.length || rows[index + 1][0] === key);
    if (rows.length && (!headersMatch || !keysMatch)) throw Error('Harcamalar tablosundaki Ayarlar sayfası farklı bir düzen kullanıyor.');
    return rows;
  }

  async function loadBalanceSettings() {
    if (balanceSettings) return balanceSettings;
    const rows = await hasBalanceSheet() ? await balanceRows() : [];
    const settings = {};
    BALANCE_KEYS.forEach((key, index) => {
      const row = rows[index + 1];
      if (row?.[0] === key && Number.isFinite(row[1]) && row[1] >= 0 && BALANCE_UNITS.includes(row[2])) {
        settings[key] = { v: row[1], u: row[2] };
      }
    });
    return (balanceSettings = settings);
  }

  function financeSettings() {
    return `<details class="card merkez-ayar" data-fin-settings><summary>Gelir ve birikim hedefi</summary>
      <div data-fin-settings-body></div></details>`;
  }

  function financeSettingsForm(goals) {
    const fields = BALANCE_KEYS.map((key, i) => {
      const record = goals[key];
      const options = BALANCE_UNITS.map(unit => `<option${unit === (record?.u || 'USD') ? ' selected' : ''}>${unit}</option>`).join('');
      return `<div class="field"><label for="fin-goal-${i}">${key}</label>
        <div class="inline"><input id="fin-goal-${i}" name="amount${i}" inputmode="decimal" required maxlength="20" value="${esc(record?.v ?? '')}">
        <select name="unit${i}" aria-label="${key} para birimi">${options}</select></div></div>`;
    });
    return `<form class="pform" data-form="finance-settings">${fields.join('')}
      <button type="submit" class="btn">Kaydet</button><p role="status"></p></form>`;
  }

  document.addEventListener('toggle', async event => {
    const card = event.target;
    if (!card.open || !card.matches?.('[data-fin-settings]')) return;
    const body = card.querySelector('[data-fin-settings-body]');
    if (body.childElementCount) return;
    if (!inApp()) { body.textContent = 'Bu ayar Google bağlantısı olan Android uygulamasında kullanılabilir.'; return; }
    body.textContent = 'Ayarlar okunuyor…';
    try {
      const [F, settings] = await Promise.all([loadFin(), loadBalanceSettings()]);
      body.innerHTML = financeSettingsForm({ ...F.goals, ...settings });
    } catch (error) {
      body.textContent = error.message;
    }
  }, true);

  async function saveFinanceSettings(form) {
    const values = BALANCE_KEYS.map((key, i) => {
      const input = form.elements['amount' + i].value.trim();
      const unit = form.elements['unit' + i].value;
      const amount = /^[0-9]+(?:[.,][0-9]{1,2})?$|^[0-9]{1,3}(?:[. ][0-9]{3})+(?:,[0-9]{1,2})?$/.test(input) ? num(input) : NaN;
      if (!input || !Number.isFinite(amount) || amount < 0 || !BALANCE_UNITS.includes(unit)) throw Error(key + ' için geçerli bir tutar ve para birimi gir.');
      return [key, amount, unit];
    });
    if (!await hasBalanceSheet()) {
      try {
        await gapi(SHEETS + IDS.fin + ':batchUpdate', { method: 'POST', body: JSON.stringify({ requests: [{ addSheet: { properties: { title: 'Ayarlar' } } }] }) });
      } catch (error) {
        if (!await hasBalanceSheet()) throw error;
      }
    }
    await balanceRows();
    await gapi(SHEETS + IDS.fin + '/values:batchUpdate', {
      method: 'POST', body: JSON.stringify({ valueInputOption: 'RAW', data: [{ range: BALANCE_RANGE, values: [BALANCE_HEADER, ...values] }] }),
    });
    balanceSettings = null;
    form.querySelector('[role="status"]').textContent = 'Gelir ve hedef kaydedildi.';
  }

  function amountInKrw(record, F) {
    if (!record || record.v == null) return null;
    const rate = { KRW: 1, TRY: F.tryKrw, USD: F.usdKrw }[record.u];
    return rate > 0 ? record.v * rate : null;
  }

  function incomeKrw(F) { return amountInKrw(F.goals[BALANCE_KEYS[0]], F); }
  function goalKrw(F) { return amountInKrw(F.goals[BALANCE_KEYS[1]], F); }
  function budgetRows(F, rows) {
    const by = {}; rows.forEach(x => { const k = x['Kategori'] || 'Diğer'; by[k] = (by[k] || 0) + krwOf(x, F); });
    return Object.entries(F.budget).filter(([k, b]) => b.v > 0 || by[k]).map(([k, b]) => ({ k, spent: by[k] || 0, limit: b.v })).sort((p, q) => (q.limit ? q.spent / q.limit : 0) - (p.limit ? p.spent / p.limit : 0) || q.spent - p.spent);
  }
  function budgetBlock(F, rows, compact) {
    const list = budgetRows(F, rows), any = list.some(r => r.limit);
    if (!any && compact) return '';
    const bar = r => { const pct = r.limit ? r.spent / r.limit : 0, cls = pct >= 1 ? 'neg' : pct >= 0.8 ? 'warn' : 'pos';
      return `<div class="sp-bar"><span>${esc(r.k)}</span><div><i style="width:${Math.min(100, pct * 100)}%;background:${pct >= 1 ? '#c0392b' : pct >= 0.8 ? '#d4a017' : '#178a4c'}"></i></div><b class="${r.limit ? cls : ''}">${r.limit ? Math.round(pct * 100) + '%' : money(r.spent, 'KRW')}</b></div>`; };
    const over = list.filter(r => r.limit && r.spent > r.limit);
    if (compact) return `<h2>Bütçe durumu</h2>${over.length ? `<div class="card warn"><b>Bütçesi aşılan: ${over.map(r => esc(r.k)).join(', ')}</b></div>` : '<p class="small mute">Bütçesi aşılan kategori yok.</p>'}<div class="sp-bars">${list.filter(r => r.limit).slice(0, 6).map(bar).join('')}</div>`;
    return `<h2>Kategori bütçeleri</h2>${any ? `<div class="sp-bars">${list.map(bar).join('')}</div>` : '<p class="small mute">Henüz bütçe tanımlanmadı.</p>'}
      <div class="inline" style="margin:10px 0"><button class="btn ghost" data-p="form-bud">${any ? 'Bütçeleri düzenle' : 'Bütçe tanımla'}</button></div>${STATE.form === 'bud' ? budForm(F) : ''}
      <p class="note">Bütçeler aylık ve ₩ karşılığıdır; Türkiye harcamaları güncel kurla çevrilir.</p>`;
  }
  function budForm(F) {
    return `<form class="card pform" data-form="bud"><p class="small mute">Her kategori için aylık sınırı ₩ olarak yazın. Boş bırakılan kategoride bütçe olmaz.</p>
      ${Object.entries(F.budget).filter(([k]) => k !== 'Para transferi').map(([k, b], i) => field(k, `<input name="b${i}" data-cat="${esc(k)}" inputmode="numeric" value="${b.v || ''}" placeholder="ör. 600000">`)).join('')}
      <div class="inline"><button class="btn" type="submit">Kaydet</button><button class="btn ghost" type="button" data-p="form-close">Vazgeç</button></div></form>`;
  }
  async function saveBud(f) {
    const data = [];
    for (const el of f.querySelectorAll('input[data-cat]')) {
      const b = STATE.fin.budget[el.dataset.cat]; if (!b) continue;
      const v = el.value.trim() === '' ? '' : num(el.value); if (v !== '' && isNaN(v)) throw new Error(el.dataset.cat + ' tutarı okunamadı');
      data.push({ range: `'Aylık özet'!G${b.row}`, values: [[v]] });
    }
    await write(IDS.fin, data); STATE.fin = null; STATE.form = null; toast('Bütçeler kaydedildi');
  }
  function trend(F) { // son 6 ay: harcama ve tasarruf oranı
    const inc = incomeKrw(F), first = F.exp.length ? F.exp[F.exp.length - 1].d : null;
    const rows = monthsShown.slice().reverse().map(k => { const m = monthStart(k); const has = first && m >= new Date(first.getFullYear(), first.getMonth(), 1); const sp = has ? sumK(spendIn(F, m), F) : null; return { k, m, sp, rate: inc && sp != null ? (inc - sp) / inc : null }; });
    const max = Math.max(1, ...rows.map(r => r.sp || 0));
    return `<h2>Tasarruf oranı eğilimi</h2><div class="sp-bars mod20-trend">${rows.map(r => `<button type="button" class="sp-bar" data-p="spend-open" data-v="${r.k}" aria-label="${monthLabel(r.m)} harcamalarını aç"><span>${AYK[r.m.getMonth()]} ${String(r.m.getFullYear()).slice(2)}</span><span class="mod20-bar" aria-hidden="true"><i style="width:${Math.max(0, (r.sp || 0) / max * 100)}%"></i></span><b class="${r.rate == null ? '' : r.rate >= 0 ? 'pos' : 'neg'}">${r.rate == null ? (r.sp == null ? 'Kayıt yok' : money(r.sp, 'KRW')) : Math.round(r.rate * 100) + '%'}</b></button>`).join('')}</div>
      <p class="note">Ayın harcamalarını açmak için çubuğa dokun. Para transferleri toplam dışındadır.</p>`;
  }
  const pendingRefunds = F => F.inc.filter(x => x['Durum'] === 'Bekleniyor' && /iade|geri|merkez/i.test(x['Açıklama'] + ' ' + (x['Not'] || '')));
  function closingBlock(F, queue) {
    const actions = [[queue?.bekleyen.length, 'Onay bekleyen fiş ve hareket', 'finans/onay', 'İncele'], [detayBekleyen(F).length, 'Fiş detayı bekleyen harcama', 'finans/fisler', 'Fiş ekle'], [pendingRefunds(F).length, 'Beklenen geri ödeme', 'finans/iade', 'Görüntüle']].filter(([count]) => count > 0);
    return `<section class="mod20-overview" aria-labelledby="fin-kapanis"><h2 id="fin-kapanis">Ay Kapanışı</h2>${actions.length ? `<div class="mod20-actions">${actions.map(([count, title, route, cta]) => `<button type="button" class="card" data-go="${route}"><strong>${count}</strong><span>${title}</span><small>${cta} <span aria-hidden="true">›</span></small></button>`).join('')}</div>` : `<p class="small mute">${queue ? 'Şu anda inceleme bekleyen işlem yok.' : 'Onay kuyruğunun durumu alınamadı.'}</p>`}</section>`;
  }
  function monthBalance(F) {
    const date = monthStart(STATE.spendMonth || 0);
    const income = F.goals[BALANCE_KEYS[0]];
    const target = F.goals[BALANCE_KEYS[1]];
    const incomeWon = incomeKrw(F);
    const targetWon = goalKrw(F);
    const spent = sumK(spendIn(F, date), F);
    const saved = incomeWon == null ? null : incomeWon - spent;
    const units = { KRW: 1, TRY: F.tryKrw, USD: F.usdKrw };
    const cevir = (value, original, unit) => original?.u === unit ? original.v : value != null && units[unit] > 0 ? value / units[unit] : null;
    const para = (value, original, unit) => { const v = cevir(value, original, unit); return v == null ? '–' : esc(unitMoney(v, unit)); };
    const unit = BALANCE_UNITS.includes(target?.u) ? target.u : 'USD';
    const fark = saved == null || !(targetWon > 0) ? null : saved - targetWon;
    const ratio = fark == null ? null : saved / targetWon * 100;
    const percent = ratio == null ? '–' : '%' + fmt(ratio, 1);
    const message = !(target?.v > 0) ? 'Aylık birikim hedefini Ayarlar’dan belirle.'
      : fark == null ? 'İlerleme için aylık gelir ve ilgili kur bilgisi gerekli.'
      : Math.abs(fark) < 0.005 * units[unit] ? 'Hedefe ulaştın.'
      : fark < 0 ? `Hedefe ${para(-fark, null, unit)} kaldı.`
      : `Hedefi ${para(fark, null, unit)} (%${fmt(ratio - 100, 1)}) aştın.`;
    const kutular = [['Gelir', 'gelir', incomeWon, income], ['Harcanan', 'harcama', spent]].map(([label, kind, value, record]) =>
      `<div class="fd-kutu" data-balance-kind="${kind}"><span>${label}</span><b>${para(value, record, 'KRW')}</b>
        <small>${para(value, record, 'USD')} · ${para(value, record, 'TRY')}</small></div>`).join('');
    return `<section class="card fin-dengesi" aria-label="Aylık birikim hedefi">
      <div class="fd-ust"><div><span class="fd-etiket">${monthLabel(date)} · birikim</span>
        <strong class="fd-buyuk${saved < 0 ? ' neg' : ''}">${para(saved, null, unit)}</strong>
        <small class="fd-alt">Hedef · ${para(targetWon, target, unit)}</small></div>
        <b class="fd-hedef-yuzde${ratio >= 100 ? ' pos' : ''}">${percent}</b></div>
      ${ratio == null ? '' : `<div class="fd-cubuk" role="img" aria-label="Hedef ilerlemesi ${percent}"><i style="width:${Math.max(0, Math.min(100, ratio))}%"></i></div>`}
      <p class="fd-hedef-durum">${message}</p>
      <details class="fd-ayrinti"><summary>Gelir ve harcama ayrıntıları</summary><div class="fd-kutular">${kutular}</div></details>
    </section>`;
  }
  function viewBuAy(F) {
    const sel = STATE.spendMonth || 0, m0 = monthStart(sel), rows = spendIn(F, m0);
    const pend = F.inc.filter(x => x['Durum'] === 'Bekleniyor');
    const soon = F.dues.filter(x => (x.d - new Date()) / 864e5 <= 31);
    return `${monthPicker(sel)}
      ${budgetBlock(F, rows, true)}
      <h2>Yaklaşan kart ödemeleri</h2>${soon.length ? `<div class="list">${soon.map(dueRow(F)).join('')}</div>` : '<div class="empty">31 gün içinde kart ödemesi yok.</div>'}
      <h2>Beklenen gelirler</h2>${pend.length ? `<div class="list">${pend.map(incRow).join('')}</div>` : '<div class="empty">Beklenen gelir kaydı yok.</div>'}
      ${trend(F)}
      <p class="note">Gelir ve birikim hedefi Harcamalar tablosundaki “Ayarlar” sayfasından, kurlar “Kurlar” sayfasından gelir. Para transferleri harcamaya sayılmaz.</p>`;
  }
  const incRow = x => `<div class="fcard noimg"><div class="fb"><b>${esc(x['Açıklama'])}</b><small>${esc([typeof x['Beklenen tarih'] === 'number' ? serialDate(x['Beklenen tarih']).toLocaleDateString('tr-TR') : 'tarih belli değil', x['Kesinlik']].filter(Boolean).join(' · '))}</small></div><div class="fv"><b class="pos">+${x['Para birimi'] === 'USD' ? fmtUsd(x['Tutar']) : money(x['Tutar'], x['Para birimi'])}</b>${x['Para birimi'] !== 'KRW' && x['₩ karşılığı'] ? `<small>≈ ${money(x['₩ karşılığı'], 'KRW')}</small>` : ''}</div></div>`;
  const dueRow = F => x => {
    const unit = x['Para birimi'] || F.cards.find(c => c['Kart / hesap'] === x['Kart'])?.['Para birimi'];
    const amount = ['TRY', 'KRW'].includes(unit) ? money(x['Tutar'], unit) : [fmt(x['Tutar'], 2), unit].filter(Boolean).join(' ');
    const days = Math.ceil((x.d - new Date()) / 864e5);
    return `<div class="fcard noimg"><div class="fb"><b>${esc(x['Kart'])}</b><small>${esc(x.d.toLocaleDateString('tr-TR'))} · ${days < 0 ? 'gecikti' : days === 0 ? 'bugün' : days + ' gün kaldı'}</small></div><div class="fv">${esc(amount)}</div></div>`;
  };
  // ---------- VAKANÜVİS · Bugün ve uyarı akışı ----------
  // Google E-Tablolar'daki takvim, kart ödemeleri ve araç bakımlarından tarihli öğeler (Uyarı merkezi ve Bugün için).
  let HOL = null;
  async function holidays() {
    if (HOL) return HOL;
    try { const r = await fetch('data/tatiller.json', { cache: 'no-cache' }); HOL = await r.json(); } catch (e) { HOL = { TR: [], KR: [] }; }
    return HOL;
  }
  async function feed(days = 30, cachedOnly = false) {
    const out = [], t0 = today0(), lim = new Date(+t0 + days * 864e5), inR = d => d && d >= t0 && d <= lim;
    const data = (cached, load) => cachedOnly ? Promise.resolve(cached) : load();
    const jobs = [
      data(STATE.cal, loadCal).then(C => C?.ev.filter(e => inR(e.d) && e.status !== 'İptal').forEach(e => out.push({
        title: e.title, due: ymd(e.d), time: e.start, end: e.end, source: 'VAKANÜVİS · Randevu' + (e.place ? ' · ' + e.place : ''),
        route: 'ajanda/takvim', kind: 'randevu', category: e.cat,
      }))),
      data(STATE.fin, loadFin).then(F => F?.dues.filter(x => x.d >= new Date(+t0 - 7 * 864e5) && x.d <= lim).forEach(x => out.push({ title: x['Kart'] + ' ödemesi', due: ymd(x.d), source: 'DEFTERDAR · ' + (x['Tutar'] ? fmt(x['Tutar']) + ' ' + (x['Para birimi'] || '') : 'kart ödemesi'), route: 'finans/odemeler', kind: 'odeme' }))),
      data(STATE.car, loadCar).then(C => C?.exp.filter(x => inR(x.next)).forEach(x => out.push({ title: (x['Tür'] || x['Gider türü'] || 'Araç') + ' · sonraki tarih', due: ymd(x.next), source: 'Garaj', route: 'arac/giderler', kind: 'arac' }))),
      holidays().then(H => [['TR', 'Türkiye'], ['KR', 'Kore']].forEach(([k, n]) => (H[k] || []).forEach(([d, name]) => { const dd = new Date(d + 'T00:00:00'); if (inR(dd)) out.push({ title: name, due: d, source: 'Resmî tatil · ' + n, route: 'ajanda/bugun', kind: 'tatil' }); }))),
    ];
    await Promise.all(jobs.map(j => j.catch(() => { })));
    return out;
  }

  let otagCalendarRead;
  async function otagOzet(refresh, includeReview = false) {
    let failed = false;
    let pending = approvalPreview?.pending ?? null;
    let approvalAwaitingSignIn = false, approvalUnavailable = false;
    if (refresh) {
      if (navigator.onLine === false) throw Error('Çevrimdışı');
      await getToken();
      const results = await Promise.allSettled([loadCal(true), loadFin(true), loadCar(true), loadOnay(true)]);
      if (results.some(result => result.status === 'fulfilled')) STATE.otagUpdated = Date.now();
      else throw results[3].reason;
      pending = approvalPreview?.pending ?? null;
      approvalUnavailable = results[3].status === 'rejected';
      failed = results.some(result => result.status === 'rejected');
    } else if (inApp() && window.navigator?.onLine !== false && (!approvalPreview || Date.now() - approvalPreview.checkedAt > 60e3)) {
      const { count, attempted } = await checkApprovalQueue();
      pending = count ?? approvalPreview?.pending ?? null;
      approvalAwaitingSignIn = !attempted;
      approvalUnavailable = attempted && count == null;
    }
    const calendarToken = TOKEN || sheetsReadToken;
    if (!refresh && calendarToken && !STATE.cal && window.navigator?.onLine !== false) {
      otagCalendarRead ||= loadCal(false, calendarToken).catch(() => null).finally(() => { otagCalendarRead = null; });
      await otagCalendarRead;
    }
    const tasks = lifeTasks().map(task => ({ title: task.title, due: ymd(today0()), route: 'ajanda/gorevler', source: 'VAKANÜVİS', kind: 'gorev' }));
    const result = { items: [...await feed(7, true), ...tasks], pending, updated: STATE.otagUpdated, failed, approvalAwaitingSignIn, approvalUnavailable };
    if (includeReview) {
      result.review = approvalPreview?.review || [];
      result.turler = approvalPreview?.turler || {};
      const appointments = (STATE.cal?.ev || []).filter(e => e.status !== 'İptal').map(e => ({
        title: e.title, due: ymd(e.d), time: e.start, end: e.end, status: e.status, category: e.cat, place: e.place || '', note: e.note || '',
        route: 'ajanda/takvim?gun=' + ymd(e.d) + '&randevu=' + e.row,
      }));
      result.calendarLoaded = Boolean(STATE.cal);
      result.monthAppointments = appointments;
      result.appointments = appointments.filter(e => e.due >= ymd(today0()) && !['Tamamlandı', 'Yapıldı'].includes(e.status));
    }
    return result;
  }
  function lifeTasks() { try { const v = JSON.parse(localStorage.getItem('tamga:life:v1') || '{}'); return (v.gorevler || []).filter(x => !x.done && !x.starter); } catch (e) { return []; } }

  // ---------- OCAK · Kontrol ödemelerini DEFTERDAR'a işleme ----------
  function ocakPay(rows) {
    const paid = rows.filter(r => +r.values.amount > 0).sort((a, b) => String(b.values.date).localeCompare(String(a.values.date)));
    if (!paid.length) return '';
    const sum = {}; paid.forEach(r => { const c = r.values.currency || 'KRW'; sum[c] = (sum[c] || 0) + +r.values.amount; });
    const wait = paid.filter(r => r.values.refund === 'Bekleniyor');
    return `<h3>Kontrol ödemeleri</h3><div class="card"><div class="crow tot"><span>Toplam ödenen</span><b>${Object.entries(sum).map(([c, v]) => c === 'TRY' ? money(v, 'TRY') : c === 'USD' ? '$' + fmt(v) : money(v, 'KRW')).join(' · ')}</b></div>
      ${wait.length ? `<div class="crow"><span>İadesi beklenen</span><b>${wait.length} ödeme</b></div>` : ''}</div>
      <form class="card pform" data-form="ocakpay"><p class="small mute">Seçtiğin kontrol ödemesini Harcamalar tablosuna “Sağlık” olarak yazar; iade bekleniyorsa “Beklenen gelirler”e de ekler.</p>
      ${field('Ödeme', `<select name="rec">${paid.map(r => `<option value="${esc(r.id)}">${esc([r.values.date, r.values.title, fmt(r.values.amount) + ' ' + (r.values.currency || 'KRW')].filter(Boolean).join(' · '))}</option>`).join('')}</select>`)}
      ${field('Kart / hesap', '<select name="card" data-ocak-cards><option>Woori Bank hesabı</option></select>')}
      <div class="inline"><button class="btn" type="submit">DEFTERDAR’a işle</button></div></form>`;
  }
  async function saveOcakPay(f) {
    const recs = await window.TAMGA.localArchive.list(true);
    const r = recs.find(x => x.id === f.rec.value); if (!r) throw new Error('Kayıt bulunamadı');
    const v = r.values, iso = v.date || ymd(new Date());
    const [h, g] = await read(IDS.fin, ['Harcamalar!A1:O1501', "'Beklenen gelirler'!A1:I200"]); const H = objs(h), G = objs(g);
    const row = firstEmpty(H.list, 'Tarih');
    const data = cellsFor('Harcamalar', H.h, row, { 'Tarih': trDate(iso), 'Açıklama / işyeri': 'Gebelik kontrolü · ' + v.title + (v.place ? ' (' + v.place + ')' : ''), 'Kategori': 'Sağlık', 'Kart / hesap': f.card.value, 'Tutar (kart para birimi)': +v.amount, 'Kaynak': 'Elle', 'Not': 'OCAK › Gebelik ve kontroller' + (v.refund === 'Bekleniyor' ? '; kurumdan iade bekleniyor' : '') });
    if (v.refund === 'Bekleniyor') {
      const gr = firstEmpty(G.list, 'Açıklama');
      data.push(...cellsFor('Beklenen gelirler', G.h, gr, { 'Açıklama': 'Gebelik kontrolü iadesi · ' + v.title + ' (' + trDate(iso) + ')', 'Tutar': +v.amount, 'Para birimi': v.currency || 'KRW', 'Kesinlik': 'Belirsiz', 'Durum': 'Bekleniyor', 'Not': 'OCAK kaydından' }));
    }
    await write(IDS.fin, data); STATE.fin = null; toast('DEFTERDAR’a işlendi');
  }
  document.addEventListener('focusin', async e => {
    const sel = e.target.closest('select[data-ocak-cards]'); if (!sel || sel.dataset.loaded) return; sel.dataset.loaded = '1';
    try { const F = await loadFin(); const cur = sel.value; sel.innerHTML = activeCards(F).map(c => `<option ${c['Kart / hesap'] === cur ? 'selected' : ''}>${esc(c['Kart / hesap'])}</option>`).join(''); } catch (err) { }
  });

  // ---------- BÖRÜ · Öneriler (uygulamayı geliştirme istekleri) ----------
  // "TAMGA Öneriler" tablosuna yazılır; haftalık zamanlanmış görev Claude ile işler ve durumunu günceller.
  const BOLUMLER = ['Genel / arayüz', 'OTAĞ', 'SPOR', 'AHVAL', 'DEFTERDAR', 'GARAJ', 'SAĞLIK', 'VAKANÜVİS', 'KASA', 'OCAK', 'SEYİR', 'NOTLAR', 'BÖRÜ'];
  async function addOneri(o) {
    const [r] = await read(IDS.oneri, ['Öneriler!A1:J1000']); const O = objs(r);
    const row = firstEmpty(O.list, 'ID');
    const id = 'Ö' + Date.now().toString(36).toUpperCase();
    await write(IDS.oneri, cellsFor('Öneriler', O.h, row, { 'ID': id, 'Tarih': nowTr(), 'Bölüm': o.bolum, 'Başlık': o.baslik, 'Açıklama': o.aciklama, 'Öncelik': o.oncelik || 2, 'Durum': 'Yeni', 'Ek': o.ek || '' }));
    return id;
  }
  async function viewOneriler() {
    let L = []; try { const [r] = await read(IDS.oneri, ['Öneriler!A1:J1000']); L = objs(r).list.filter(x => x['ID']).reverse(); } catch (e) { return errCard(e); }
    const tone = s => s === 'Yapıldı' ? 'pos' : s === 'Görüşülecek' ? 'neg' : 'mute';
    const counts = ['Yeni', 'İnceleniyor', 'Görüşülecek', 'Yapıldı', 'Yapılmayacak'].map(s => [s, L.filter(x => x['Durum'] === s).length]).filter(([, n]) => n);
    return `<form class="card pform" data-form="oneri"><h3>Yeni öneri</h3>
      <p class="small mute">Uygulamada eklenmesini ya da değişmesini istediğin her şeyi yaz. Öneriler her pazar akşamı Claude’a aktarılır; yapılabilenler uygulanır, soru olursa burada “Görüşülecek” olarak döner.</p>
      ${field('Bölüm', `<select name="bolum">${BOLUMLER.map(b => `<option>${esc(b)}</option>`).join('')}</select>`)}
      ${field('Başlık', '<input name="baslik" required maxlength="120" placeholder="ör. Harcamalar listesinde arama olsun">')}
      ${field('Açıklama', '<textarea name="aciklama" rows="4" maxlength="4000" placeholder="Ne istiyorsun, nerede, nasıl görünmeli?"></textarea>')}
      ${field('Öncelik', '<select name="oncelik"><option value="1">1 · Hemen</option><option value="2" selected>2 · Normal</option><option value="3">3 · Sonra</option></select>')}
      <label class="btn ghost">📷 Ekran görüntüsü ekle<input type="file" name="ek" accept="image/*,application/pdf" hidden></label>
      <div class="inline" style="margin-top:8px"><button class="btn" type="submit">Kaydet</button></div></form>
      ${counts.length ? `<div class="chips">${counts.map(([s, n]) => `<span class="chip">${esc(s)} · ${n}</span>`).join('')}</div>` : ''}
      ${L.length ? `<div class="list">${L.map(x => `<div class="fcard noimg"><div class="fb"><b>${esc(x['Başlık'])}</b><small>${esc([x['Tarih'], x['Bölüm'], 'öncelik ' + (x['Öncelik'] || 2)].filter(Boolean).join(' · '))}</small>${x['Açıklama'] ? `<small>${esc(String(x['Açıklama']).slice(0, 200))}</small>` : ''}${x['Claude notu'] ? `<small class="${tone(x['Durum'])}">Claude: ${esc(x['Claude notu'])}</small>` : ''}</div><div class="fv"><b class="${tone(x['Durum'])}">${esc(x['Durum'] || 'Yeni')}</b>${x['Sürüm'] ? `<small>${esc(x['Sürüm'])}</small>` : ''}</div></div>`).join('')}</div>` : '<div class="empty">Henüz öneri yok.</div>'}
      <p class="note">Öneriler Drive’ındaki “TAMGA Öneriler” tablosunda tutulur.</p>`;
  }
  async function saveOneri(f) {
    const baslik = f.baslik.value.trim(); if (!baslik) throw new Error('Başlık gerekli');
    let ek = '';
    const file = f.ek.files[0];
    if (file) { const id = await driveUpload({ name: 'öneri ' + ymd(new Date()) + ' ' + (file.name || 'ek'), parents: [IDS.oneriEk] }, file); ek = 'https://drive.google.com/file/d/' + id + '/view'; }
    await addOneri({ bolum: f.bolum.value, baslik, aciklama: f.aciklama.value.trim(), oncelik: +f.oncelik.value, ek });
    toast('Öneri kaydedildi');
  }
  // ---------- BÖRÜ · Claude'a soru (kullanıcı onayıyla) ----------
  async function askClaude(soru, baglam) {
    const [r] = await read(IDS.oneri, ['Sorular!A1:H1000']); const Q = objs(r);
    const row = firstEmpty(Q.list, 'ID'), id = 'S' + Date.now().toString(36).toUpperCase();
    await write(IDS.oneri, cellsFor('Sorular', Q.h, row, { 'ID': id, 'Tarih': nowTr(), 'Soru': soru, 'Gönderilen bağlam': String(baglam || '').slice(0, 40000), 'Durum': 'Bekliyor' }));
    return id;
  }
  async function claudeAnswers() {
    const [r] = await read(IDS.oneri, ['Sorular!A1:H1000']); return objs(r).list.filter(x => x['ID']).reverse();
  }

  // ---------- BÖRÜ · Raporlar ----------
  // Talep (bilgiler + transkript + sunum fotoğrafları/PDF) Drive'da "TAMGA Raporlar/Gelen" altına klasör olarak yüklenir;
  // saatlik zamanlanmış görev Word raporu hazırlayıp "Hazır" klasörüne koyar ve "TAMGA Rapor kayıtları"na yazar.
  const RAP_TUR = ['Ziyaret raporu', 'Toplantı tutanağı', 'Güvenlik değerlendirmesi', 'Faaliyet raporu', 'Bilgi notu'];
  const SABLON = {
    'Ziyaret raporu': ['KONU', 'TARİH VE YER', 'KATILIMCILAR', '1. ZİYARETİN AMACI', '2. SUNUM VE GÖRÜŞMELER', '3. SORU VE CEVAPLAR (konu başlıklarına göre)', '4. DEĞERLENDİRME', '5. ÖNERİLER VE SONRAKİ ADIMLAR'],
    'Toplantı tutanağı': ['KONU', 'TARİH, SAAT VE YER', 'KATILIMCILAR', 'GÜNDEM', 'GÖRÜŞÜLEN KONULAR', 'ALINAN KARARLAR', 'SORUMLU VE SÜRE'],
    'Güvenlik değerlendirmesi': ['KONU', 'TARİH', 'OLAYIN / DURUMUN ÖZETİ', 'BİLGİ AKIŞI VE ZAMAN ÇİZELGESİ', 'RİSK DEĞERLENDİRMESİ', 'ALINAN ÖNLEMLER', 'ÖNERİLER'],
    'Faaliyet raporu': ['KONU', 'DÖNEM', '1. GENEL DEĞERLENDİRME', '2. GERÇEKLEŞTİRİLEN FAALİYETLER', '3. KURUMLARLA TEMASLAR', '4. SORUNLAR VE ÇÖZÜM ÖNERİLERİ', '5. GELECEK DÖNEM PLANI'],
    'Bilgi notu': ['KONU', 'TARİH', 'ÖZET', 'AYRINTILAR', 'DEĞERLENDİRME', 'ÖNERİ'],
  };
  async function driveList(q, fields = 'files(id,name,createdTime,mimeType)') {
    const t = await getToken();
    const r = await fetch(`https://www.googleapis.com/drive/v3/files?q=${encodeURIComponent(q)}&fields=${encodeURIComponent(fields)}&orderBy=createdTime desc&pageSize=100`, { headers: { Authorization: 'Bearer ' + t } });
    const j = await r.json(); if (!r.ok) throw new Error((j.error && j.error.message) || 'Drive hatası ' + r.status); return j.files || [];
  }
  async function driveUpload(meta, blob) {
    const t = await getToken(), body = new FormData();
    body.append('metadata', new Blob([JSON.stringify(meta)], { type: 'application/json' })); body.append('file', blob);
    const r = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id', { method: 'POST', headers: { Authorization: 'Bearer ' + t }, body });
    const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error((j.error && j.error.message) || 'Yükleme hatası ' + r.status); return j.id;
  }
  async function driveFolder(name, parent) {
    const t = await getToken();
    const r = await fetch('https://www.googleapis.com/drive/v3/files?fields=id', { method: 'POST', headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' }, body: JSON.stringify({ name, parents: [parent], mimeType: 'application/vnd.google-apps.folder' }) });
    const j = await r.json(); if (!r.ok) throw new Error((j.error && j.error.message) || 'Klasör açılamadı'); return j.id;
  }
  async function loadRap() {
    const t = await getToken();
    const [pend, ready, [lg]] = await Promise.all([
      driveList(`'${IDS.rapGelen}' in parents and mimeType='application/vnd.google-apps.folder' and trashed=false`),
      driveList(`'${IDS.rapHazir}' in parents and trashed=false`, 'files(id,name,createdTime,webViewLink)'),
      read(IDS.rapLog, ['Kayıtlar!A1:H500']).catch(() => [[]])]);
    const log = objs(lg).list.filter(x => x['Talep klasörü ID']);
    const done = new Set(log.map(x => x['Talep klasörü ID']));
    for (const f of pend) if (done.has(f.id)) await fetch(`https://www.googleapis.com/drive/v3/files/${f.id}?addParents=${IDS.rapIslenen}&removeParents=${IDS.rapGelen}&fields=id`, { method: 'PATCH', headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' }, body: '{}' }).catch(() => { });
    return { pending: pend.filter(f => !done.has(f.id)), ready, log: log.reverse() };
  }
  async function viewRaporlar() {
    let D = null, err = null; try { D = await loadRap(); } catch (e) { err = e; }
    const sel = STATE.rapTur || RAP_TUR[0];
    const form = `<form class="card pform" data-form="rap"><h3>Rapor hazırlat</h3>
      <p class="small mute">Bilgileri, konuşma metnini ve sunum fotoğraflarını yükle; sonra “Rapor ve soruları şimdi işlet”e bas; rapor birkaç dakika içinde Word belgesi olarak “Hazır raporlar”a düşer.</p>
      ${field('Rapor türü', `<select name="tur">${RAP_TUR.map(t => `<option ${t === sel ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>`)}
      ${field('Başlık / konu', '<input name="baslik" required maxlength="140" placeholder="ör. KNPA dolandırıcılıkla mücadele ziyareti">')}
      <div class="sel2">${field('Tarih', `<input type="date" name="tarih" value="${ymd(new Date())}">`)}${field('Yer', '<input name="yer" maxlength="140">')}</div>
      ${field('Katılımcılar', '<textarea name="katilimci" rows="2" maxlength="2000" placeholder="Ad, unvan, kurum — her satıra bir kişi"></textarea>')}
      ${field('Konuşma metni (transkript)', '<textarea name="metin" rows="6" maxlength="200000" placeholder="Samsung Ses Kaydedici’nin “Yazıya dök” metnini buraya yapıştır"></textarea>')}
      ${field('Özel istekler', '<textarea name="istek" rows="3" maxlength="4000" placeholder="ör. Visible 112 bölümünde yurt dışı aramalarındaki sınırlamayı mutlaka belirt; Türkçeye çevir"></textarea>')}
      <div class="inline"><label class="btn ghost">📷 Fotoğraf / PDF ekle<input type="file" name="gorsel" accept="image/*,application/pdf" multiple hidden></label>
      <label class="btn ghost">Metin dosyası<input type="file" name="dosya" accept="text/plain,.txt,.docx,application/vnd.openxmlformats-officedocument.wordprocessingml.document" hidden></label></div>
      <p class="small mute" data-rap-files></p>
      <div class="inline"><button class="btn" type="submit">Gönder</button></div></form>`;
    const tmpl = `<details class="card" ${STATE.rapSablon ? "open" : ""}><summary><b>Şablondan hızlı taslak</b></summary>
      <div class="chips">${RAP_TUR.map(t => `<button type="button" class="chip" data-p="rap-sablon" data-v="${esc(t)}" aria-pressed="${t === STATE.rapSablon}">${esc(t)}</button>`).join('')}</div>
      ${STATE.rapSablon ? `<textarea rows="16" aria-label="Düzenlenebilir taslak">${esc([STATE.rapSablon.toUpperCase(), '', ...SABLON[STATE.rapSablon].flatMap(h => [h, '…', ''])].join('\n'))}</textarea>` : '<p class="small mute">Bir şablon seç; başlıklar düzenlenebilir metin olarak gelir.</p>'}</details>`;
    const st = s => s === 'Hazır' ? 'pos' : 'neg';
    const lists = err ? errCard(err) : `<h3>Hazırlanan ${D.pending.length ? `(${D.pending.length})` : ''}</h3>${D.pending.length ? `<div class="list">${D.pending.map(f => `<div class="fcard noimg"><div class="fb"><b>${esc(f.name)}</b><small>en geç bir saat içinde hazır olur</small></div></div>`).join('')}</div>` : '<div class="empty">Bekleyen talep yok.</div>'}
      <h3>Hazır raporlar</h3>${D.ready.length ? `<div class="list">${D.ready.slice(0, 20).map(f => `<a class="fcard noimg" href="${esc(f.webViewLink || 'https://drive.google.com/file/d/' + f.id + '/view')}" target="_blank" rel="noopener"><div class="fb"><b>📄 ${esc(f.name)}</b><small>${esc(new Date(f.createdTime).toLocaleString('tr-TR', { dateStyle: 'short', timeStyle: 'short' }))}</small></div></a>`).join('')}</div>` : '<div class="empty">Henüz hazır rapor yok.</div>'}
      ${D.log.filter(x => x['Durum'] !== 'Hazır').slice(0, 5).map(x => `<div class="card warn"><b>${esc(x['Talep adı'])}</b><p class="small"><span class="${st(x['Durum'])}">${esc(x['Durum'])}</span> · ${esc(x['Not'])}</p></div>`).join('')}`;
    const kut = `<div class="card kutuphane"><div class="kut-ust"><span aria-hidden="true">📚</span><div><b>Mesleki kütüphane</b><small>TADOC · Zagreb · Iğdır · Seul — BÖRÜ’nün öğrendikleri</small></div></div>
      <div class="inline"><a class="btn ghost" href="https://docs.google.com/document/d/1OltC0QHGQFWQvuzrFYB6nOefqI09_l6tT4gRaw4A-k8/edit" target="_blank" rel="noopener">Bilgi özeti</a><a class="btn ghost" href="https://drive.google.com/drive/folders/1QdpZT4tI3qRdPuJBhxLLDZuaYWiYWzWE" target="_blank" rel="noopener">Klasörü aç</a>${gorevBtn('kutuphane')}</div>
      <p class="small mute">Yalnızca “Açık evrak” ve “Deneyim notları” okunur; “İşleme alma” klasörüne hiç dokunulmaz.</p></div>`;
    return kut + `<h3>Raporlar</h3>${form}<div class="inline" style="margin:0 0 12px">${gorevBtn('rapor')}</div>${lists}${tmpl}<p class="note">Talepler ve raporlar Drive’ındaki “TAMGA Raporlar” klasöründe tutulur.</p>`;
  }
  async function saveRap(f) {
    const baslik = f.baslik.value.trim(); if (!baslik) throw new Error('Başlık gerekli');
    const d = new Date(), stamp = ymd(d).replace(/-/g, '') + '-' + String(d.getHours()).padStart(2, '0') + String(d.getMinutes()).padStart(2, '0');
    const folder = await driveFolder(`${stamp} ${baslik}`.slice(0, 150), IDS.rapGelen);
    const meta = { tur: f.tur.value, baslik, tarih: f.tarih.value, yer: f.yer.value.trim(), katilimcilar: f.katilimci.value.trim(), istekler: f.istek.value.trim(), olusturma: d.toISOString() };
    await driveUpload({ name: 'talep.json', parents: [folder] }, new Blob([JSON.stringify(meta, null, 2)], { type: 'application/json' }));
    if (f.metin.value.trim()) await driveUpload({ name: 'transkript.txt', parents: [folder] }, new Blob([f.metin.value], { type: 'text/plain' }));
    for (const file of [...f.gorsel.files, ...f.dosya.files]) {
      if (file.size > 30 * 1024 * 1024) { toast(file.name + ': 30 MB sınırını aşıyor'); continue; }
      await driveUpload({ name: file.name || 'ek', parents: [folder] }, file);
    }
    toast('Talep gönderildi; “Rapor ve soruları şimdi işlet” ile hazırlatabilirsin');
  }
  document.addEventListener('change', e => {
    const f = e.target.closest('form[data-form="rap"]'); if (!f || e.target.type !== 'file') return;
    const n = [...f.gorsel.files, ...f.dosya.files].map(x => x.name); const p = f.querySelector('[data-rap-files]'); if (p) p.textContent = n.length ? 'Eklenen: ' + n.join(', ') : '';
  });

  // ---------- Fiş ve ekstre yükleme ----------
  // Dosyalar Drive'da "TAMGA Fişler/Gelen" klasörüne yüklenir; saatlik zamanlanmış görev okuyup Harcamalar'a işler
  // ve sonucu "Fiş kayıtları" sayfasına yazar. İşlenen dosyalar burada "İşlendi" klasörüne taşınır.
  async function loadFis() {
    const t = await getToken();
    const q = encodeURIComponent(`'${IDS.fisGelen}' in parents and trashed=false`);
    const r = await fetch(`https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name,createdTime,mimeType)&orderBy=createdTime desc&pageSize=100`, { headers: { Authorization: 'Bearer ' + t } });
    const j = await r.json(); if (!r.ok) throw new Error((j.error && j.error.message) || 'Drive hatası ' + r.status);
    const [k] = await read(IDS.fin, ["'Fiş kayıtları'!A1:I1000"]).catch(() => [[]]);
    const log = objs(k).list.filter(x => x['Dosya ID']);
    const done = new Set(log.map(x => x['Dosya ID']));
    const moved = [];
    for (const f of j.files || []) if (done.has(f.id)) {
      const m = await fetch(`https://www.googleapis.com/drive/v3/files/${f.id}?addParents=${IDS.fisIslendi}&removeParents=${IDS.fisGelen}&fields=id`, { method: 'PATCH', headers: { Authorization: 'Bearer ' + t, 'Content-Type': 'application/json' }, body: '{}' });
      if (m.ok) moved.push(f.id);
    }
    return { pending: (j.files || []).filter(f => !done.has(f.id)), log: log.reverse() };
  }
  async function uploadFis(files, satir) {
    const t = await getToken(); let n = 0;
    for (const file of files) {
      if (file.size > 20 * 1024 * 1024) { toast(file.name + ': 20 MB sınırını aşıyor'); continue; }
      const d = new Date(), stamp = ymd(d).replace(/-/g, '') + '-' + String(d.getHours()).padStart(2, '0') + String(d.getMinutes()).padStart(2, '0');
      const tahlil = /^TAHLIL:/.test(String(satir || '')), kisi = tahlil ? String(satir).slice(7) : '';
      const ad = tahlil ? `${kisi.toLocaleUpperCase('tr')} ${stamp} ${file.name || 'tahlil.pdf'}` : `${satir ? 'DETAY-H' + satir + ' ' : ''}${stamp} ${file.name || 'fis.jpg'}`;
      const type = /^[a-z0-9.+-]+\/[a-z0-9.+-]+$/i.test(file.type) ? file.type : 'application/octet-stream';
      const boundary = 'tamga_' + window.crypto.randomUUID().replace(/-/g, '');
      const metadata = JSON.stringify({ name: ad, parents: [tahlil ? IDS.tahlil : IDS.fisGelen], mimeType: type });
      const body = new Blob([`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n--${boundary}\r\nContent-Type: ${type}\r\n\r\n`, file, `\r\n--${boundary}--\r\n`]);
      const r = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id', { method: 'POST', headers: { Authorization: 'Bearer ' + t, 'Content-Type': `multipart/related; boundary=${boundary}` }, body });
      if (!r.ok) { const j = await r.json().catch(() => ({})); throw new Error((j.error && j.error.message) || 'Yükleme hatası ' + r.status); }
      n++;
    }
    return n;
  }
  function uploadReceiptFile(file) {
    if (!file || !Number.isFinite(file.size) || file.size <= 0 || file.size > 20 * 1024 * 1024) throw Error('Fiş dosyası 20 MB veya daha küçük olmalı.');
    if (!/^(application\/pdf|image\/(jpeg|png|webp|gif|heic|heif))$/i.test(file.type)) throw Error('Fiş için bir fotoğraf ya da PDF seç.');
    return uploadFis([file], '');
  }
  async function viewFisler() {
    let D; try { D = await loadFis(); } catch (e) { return '<h1>DEFTERDAR</h1><h2>Fiş ve ekstre</h2>' + errCard(e); }
    let F = null; try { F = await loadFin(); } catch (e) { }
    const ic = m => /pdf/.test(m) ? '📄' : '🧾';
    const det = F ? detayBekleyen(F) : [];
    const yuklu = r => D.pending.some(f => f.name.startsWith('DETAY-H' + r + ' '));
    const detHtml = `<h2 id="detay">Detay bekleyen harcamalar ${det.length ? `<span class="sayi">${det.length}</span>` : ''}</h2>
      <p class="small mute">Fişi henüz işlenmemiş bütün harcamalar (elle girdiklerin dahil). Fişini ekle, sonra “Fişleri işlet”e bas: Claude fişi okuyup kalemleri kategorilere dağıtır ve onay için önüne koyar. Tutar tekrar eklenmez, yalnızca bu satırın detayı işlenir.</p>
      ${det.length ? `<div class="list">${det.map(x => `<div class="fcard noimg detay-k"><div class="fb"><b>${esc(x['Açıklama / işyeri'] || x['Kategori'])}</b><small>${esc([x.d.toLocaleDateString('tr-TR'), x['Kategori'], x['Kart / hesap'], x['Kaynak']].filter(Boolean).join(' · '))}</small>${x['Not'] ? `<small class="mute">${esc(x['Not'])}</small>` : ''}
        <div class="inline" style="margin-top:8px">${yuklu(x._row) ? '<span class="chip pos">Fiş yüklendi · işletmeyi bekliyor</span>' : `<button class="btn" type="button" data-p="fis-al" data-m="camera" data-satir="${x._row}">📷 Fotoğraf</button><button class="btn ghost" type="button" data-p="fis-al" data-m="file" data-satir="${x._row}">📄 Dosya</button>`}<button class="chip" type="button" data-p="detay-yok" data-v="${x._row}">Detay gerekmiyor</button></div></div>
        <div class="fv"><b>${money(x['Tutar (kart para birimi)'], x['Para birimi'])}</b></div></div>`).join('')}</div>` : '<div class="empty">Detayı eksik harcama yok.</div>'}`;
    const st = s => s === 'İşlendi' || s === 'Onaya gönderildi' ? 'pos' : s === 'Mükerrer' ? 'mute' : 'neg';
    return `<h1>DEFTERDAR</h1><h2>Fiş ve ekstre</h2>
      <p class="small mute">Fiş fotoğrafı, banka ekstresi (PDF) ya da ekran görüntüsü yükle. Yükledikten sonra “Yüklenenleri şimdi işlet”e bas; okunan kalemler <b>Hesaplar ve hareketler</b>’in en üstüne düşer, sen onaylayınca hesaplara girer.</p>
      <div class="inline" style="margin:10px 0">
        <button class="btn" type="button" data-p="fis-al" data-m="camera">📷 Fotoğraf çek</button>
        <button class="btn ghost" type="button" data-p="fis-al" data-m="file">📄 Dosya seç</button>
        <button class="btn ghost" data-p="fis-refresh">Yenile</button></div>
      <div class="inline" style="margin:0 0 10px">${gorevBtn('fis')}<button class="btn ghost" type="button" data-go="finans/hesaplar">Onay bekleyenler</button></div>
      ${detHtml}
      <h3>İşlenmeyi bekleyen ${D.pending.length ? `(${D.pending.length})` : ''}</h3>
      ${D.pending.length ? `<div class="list">${D.pending.map(f => `<div class="fcard noimg"><div class="fb"><b>${ic(f.mimeType)} ${esc(f.name)}</b><small>${esc(new Date(f.createdTime).toLocaleString('tr-TR', { dateStyle: 'short', timeStyle: 'short' }))} · işletmeyi bekliyor</small></div></div>`).join('')}</div>` : '<div class="empty">Bekleyen belge yok.</div>'}
      <h3>Son işlenenler</h3>
      ${D.log.length ? `<div class="list">${D.log.slice(0, 15).map(x => `<div class="fcard noimg"><div class="fb"><b>${esc(x['Dosya adı'])}</b><small>${esc([x['İşlenme'], x['Tür'], x['Not']].filter(Boolean).join(' · '))}</small></div><div class="fv"><b class="${st(x['Durum'])}">${esc(x['Durum'])}</b>${+x['Eklenen satır'] ? `<small>${x['Eklenen satır']} satır · ${money(x['Toplam (₩ karşılığı)'], 'KRW')}</small>` : ''}</div></div>`).join('')}</div>` : '<div class="empty">Henüz işlenen belge yok.</div>'}
      <p class="note">Belgeler Drive’ındaki “TAMGA Fişler” klasöründe kalır. Kart ve hesap numaraları tabloya yazılmaz.</p>`;
  }
  // Fiş alma: uygulamada yerel kamera/dosya seçici (FisAlici), tarayıcıda gizli dosya alanı
  function fisDurum(t, kal) {
    let el = document.getElementById('fis-durum');
    if (!t) { if (el) el.remove(); return; }
    if (!el) { el = document.createElement('div'); el.id = 'fis-durum'; el.setAttribute('role', 'status'); document.body.appendChild(el); }
    el.innerHTML = `<span class="fd-spin" aria-hidden="true"></span><span>${esc(t)}</span>`;
    clearTimeout(fisDurum._t); if (!kal) fisDurum._t = setTimeout(() => fisDurum(''), 4000);
  }
  function fisAl(mode, satir) {
    if (window.Android && window.Android.pickReceipt) { fisDurum(mode === 'camera' ? 'Kamera açılıyor…' : 'Dosya seçici açılıyor…'); window.Android.pickReceipt(mode, String(satir || '')); return; }
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*,application/pdf'; inp.multiple = mode !== 'camera'; if (mode === 'camera') inp.setAttribute('capture', 'environment');
    inp.dataset.fis = '1'; if (satir) inp.dataset.satir = satir; inp.hidden = true; document.body.appendChild(inp);
    inp.addEventListener('change', () => { fisYukle([...inp.files].map(f => ({ file: f, tag: satir || '' }))); inp.remove(); }, { once: true });
    inp.click();
  }
  async function fisYukle(list) {
    if (!list.length) { fisDurum(''); return; }
    let ok = 0;
    for (let i = 0; i < list.length; i++) {
      fisDurum(`Fiş yükleniyor ${i + 1}/${list.length}…`, true);
      try { ok += await uploadFis([list[i].file], list[i].tag); } catch (err) { fisDurum(''); toast('Yüklenemedi: ' + (err.message || err)); return; }
    }
    const th = list.some(x => /^TAHLIL:/.test(x.tag));
    fisDurum(''); toast(th ? `${ok} tahlil yüklendi. “Tahlilleri şimdi işlet” ile tabloya çevir.` : `${ok} belge yüklendi${list.some(x => x.tag) ? ' ve harcamaya bağlandı' : ''}. “Yüklenenleri şimdi işlet” ile işletebilirsin.`);
    if (th) STATE.tahlil = null;
    if (/^#finans|^#saglik/.test(location.hash)) rerender();
  }
  window.bjkFisHazirlaniyor = () => fisDurum('Fiş hazırlanıyor…', true);
  window.bjkFisIptal = () => fisDurum('');
  window.bjkFisHata = m => { fisDurum(''); toast(m); };
  window.bjkFisHazir = () => {
    let arr = []; try { arr = JSON.parse(window.Android.takeReceipts() || '[]'); } catch (e) { }
    const list = arr.map(o => { const bin = atob(o.b64), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return { file: new File([u], o.name || 'fis.jpg', { type: o.mime || 'image/jpeg' }), tag: o.tag || '' }; });
    fisYukle(list);
  };
  // Uygulama arka planda kapanıp yeniden açıldıysa bekleyen fişleri yükle
  setTimeout(() => { try { if (window.Android && window.Android.receiptCount && window.Android.receiptCount() > 0) window.bjkFisHazir(); } catch (e) { } }, 2500);
  document.addEventListener('change', async e => {
    const inp = e.target.closest('input[data-fis]'); if (!inp || inp.dataset.fis === '1' || !inp.files.length) return;
    const files = [...inp.files]; inp.value = '';
    toast(files.length + ' belge yükleniyor…');
    try { const n = await uploadFis(files, inp.dataset.satir); toast(n + ' belge yüklendi; “Fişleri işlet” ile Claude detayı dağıtır'); rerender(); }
    catch (err) { toast('Yüklenemedi: ' + (err.message || err)); }
  });
  // ---------- Elle başlatılan görevler ----------
  // Takvim eşitleme, fiş işleme ve rapor/soru görevleri artık zamanlanmış değil; düğmeye basınca Claude'da bir kez çalıştırılır.
  // Düğme Claude'u hazır bir mesajla açar (mesaj panoya da kopyalanır); gönderince Claude ilgili görevi bir kez başlatır.
  const GOREV = {
    takvim: ['VAKANÜVİS Google Takvim eşitleme (düğmeyle)', 'Google Takvim ile şimdi eşitle'],
    fis: ['DEFTERDAR fiş ve ekstre işleme (düğmeyle)', 'Yüklenenleri şimdi işlet'],
    rapor: ['BÖRÜ rapor hazırlama ve Claude soruları (düğmeyle)', 'Rapor ve soruları şimdi işlet'],
    tahlil: ['SAĞLIK tahlil işleme (düğmeyle)', 'Tahlilleri şimdi işlet'],
    kutuphane: ['BÖRÜ kütüphane işleme (düğmeyle)', 'Kütüphaneyi işle'],
  };
  const gorevBtn = (k, ghost) => `<button type="button" class="btn${ghost ? ' ghost' : ''} gorev-btn" data-p="gorev" data-v="${k}"><span aria-hidden="true">▶</span> ${GOREV[k][1]}</button>`;
  async function gorevCalistir(k) {
    const msg = `TAMGA: "${GOREV[k][0]}" adlı zamanlanmış görevimi şimdi bir kez çalıştır.`;
    try { await navigator.clipboard.writeText(msg); } catch (e) { }
    toast('Claude açılıyor; hazır mesajı gönder. Mesaj panoya da kopyalandı.');
    setTimeout(() => { window.open('https://claude.ai/new?q=' + encodeURIComponent(msg), '_blank'); }, 400);
  }

  // ---------- DEFTERDAR · Onay ve hareketler ----------
  // Fiş/ekstre işleyicisi kayıtları önce "Onay kuyruğu"na yazar; kullanıcı düzeltip onaylayınca Harcamalar'a ya da Hareketler'e geçer.
  // Hareketler (gelen para, kart ödemesi, transfer, nakit çekim) Kartlar sayfasında güncel bakiye/borca ve kalan limite yansır.
  const TURLER = ['Harcama', 'Gelen para', 'Kart ödemesi', 'Transfer', 'Nakit çekim', 'İade'];
  const ONAY_RANGE = "'Onay kuyruğu'!A1:S500";
  // Taksit (할부): Harcamalar ve Onay kuyruğunda "Taksit" sütunu; boş ya da 1 = tek çekim (일시불). Çözücü boru-belge.js'te.
  const taksitN = v => (window.TAMGA?.taksit?.sayi || (x => { const n = parseInt(x, 10); return n >= 2 && n <= 60 ? n : 1; }))(typeof v === 'number' ? v : String(v ?? '').trim());
  const taksitRozet = v => taksitN(v) > 1 ? ` <span class="taksit-rozet">${taksitN(v)} Taksit</span>` : '';
  const onayBekliyor = x => x['ID'] && String(x['Durum']).trim().toLocaleLowerCase('tr-TR') === 'onay bekliyor';
  let approvalVersion = 0;
  let approvalPreview;
  let approvalRead;

  function rememberApprovalCount(records, version) {
    if (version !== approvalVersion) return;
    const review = records.filter(row => (row['Tür'] || 'Harcama') === 'Harcama').map(row => ({
      title: String(row['Açıklama'] || 'Harcama kaydı'),
      route: 'finans/onay?fis=' + encodeURIComponent(String(row['ID'])),
    }));
    const turler = {};
    records.forEach(row => { const t = row['Tür'] || 'Harcama'; turler[t] = (turler[t] || 0) + 1; });
    approvalPreview = { pending: records.length, review, turler, checkedAt: Date.now() };
    try { window.dispatchEvent(new CustomEvent('tamga:onay-sayisi', { detail: records.length })); } catch (e) { }
  }

  function expireApprovalQueue() {
    STATE.onay = approvalPreview = approvalRead = null;
    approvalVersion++;
    window.TAMGA.widget?.gonder(true);
  }

  async function getApprovalCount(token) {
    const request = typeof AbortController === 'function' ? new AbortController() : null;
    const timeout = request && setTimeout(() => request.abort(), 12000);
    try {
      const [rows] = await read(IDS.fin, [ONAY_RANGE], 'UNFORMATTED_VALUE', token, request?.signal);
      return objs(rows || []).list.filter(onayBekliyor);
    } catch {
      return null;
    } finally {
      if (request) clearTimeout(timeout);
    }
  }

  function checkApprovalQueue() {
    if (approvalRead) return approvalRead;
    const version = approvalVersion;
    const check = async () => {
      const original = TOKEN;
      let attempted = Boolean(original);
      let count = original ? await getApprovalCount(original) : null;
      if (count == null) {
        const silent = await silentToken();
        const token = silent || TOKEN;

        if (token && token !== original) {
          attempted = true;
          count = await getApprovalCount(token);
          if (count != null && silent) sheetsReadToken = silent;
        }
      }
      if (version !== approvalVersion) return { count: approvalPreview?.pending ?? null, attempted };
      if (count != null) rememberApprovalCount(count, version);
      return { count: count?.length ?? null, attempted };
    };
    const request = check().finally(() => { if (approvalRead === request) approvalRead = null; });
    approvalRead = request;
    return request;
  }

  async function loadOnay(force) {
    if (STATE.onay && !force) return STATE.onay;
    const version = ++approvalVersion;
    const [q, h] = await read(IDS.fin, [ONAY_RANGE, 'Hareketler!A1:M1000']);
    const Q = objs(q || []), H = objs(h || []);
    const dt = v => typeof v === 'number' ? serialDate(v) : null;
    const result = { Q, H, bekleyen: Q.list.filter(onayBekliyor).map(x => ({ ...x, d: dt(x['Tarih']) })),
      hareket: H.list.filter(x => typeof x['Tarih'] === 'number').map(x => ({ ...x, d: dt(x['Tarih']) })).sort((a, b) => b.d - a.d) };
    if (version === approvalVersion) STATE.onay = result;
    rememberApprovalCount(result.bekleyen, version);
    return result;
  }
  async function queueBoruReceipt(id, record) {
    const [rows] = await read(IDS.fin, [ONAY_RANGE]);
    const queue = objs(rows);
    const existing = queue.list.find(line => line['ID'] === id);
    if (existing) {
      if (existing['Durum'] === 'Reddedildi') throw Error('Bu fiş daha önce kuyrukta reddedildi.');
      expireApprovalQueue();
      return onayBekliyor(existing);
    }
    const values = {
      'ID': id, 'Tarih': boruDateSerial(record.date), 'Tür': 'Harcama',
      'Açıklama': record.title, 'Tutar': record.amount, 'Para birimi': record.currency,
      'Durum': 'Onay bekliyor', 'Kaynak': record.source || 'BÖRÜ · Fiş',
    };
    if (!Object.keys(values).every(key => queue.h.includes(key))) throw Error('Onay kuyruğunda zorunlu sütunlar bulunamadı.');
    // BÖRÜ motorunun ek alanları (yoksa eski davranış aynen sürer)
    Object.entries({ 'Saat': record.time, 'Kategori': record.category, 'Kaynak hesap': record.card, 'Not': record.note, 'Taksit': taksitN(record.installments) > 1 ? taksitN(record.installments) : '' })
      .forEach(([key, value]) => { if (value && queue.h.includes(key)) values[key] = value; });
    const row = firstEmpty(queue.list, 'ID');
    if (row > 500) throw Error('Onay kuyruğunda yeni kayıt için boş satır yok.');
    await write(IDS.fin, cellsFor('Onay kuyruğu', queue.h, row, values), 'RAW');
    expireApprovalQueue();
    return true;
  }
  // ---------- BÖRÜ işleme motoru: onaylanan taslakları ilgili tablolara yazar ----------
  // Tarih sütunları TR yerel ayarıyla (USER_ENTERED), diğer her şey olduğu gibi (RAW) yazılır: "13.5" tarihe dönüşmez.
  async function writeMixed(id, sheet, h, row, rawValues, userValues) {
    const raw = cellsFor(sheet, h, row, rawValues), user = cellsFor(sheet, h, row, userValues);
    if (raw.length) await write(id, raw, 'RAW');
    if (user.length) await write(id, user);
  }
  const boruKey = v => String(v ?? '').toLocaleLowerCase('tr').replace(/[^\p{L}\p{N}]+/gu, '');
  const boruIso = v => typeof v === 'number' ? ymd(serialDate(v)) : (/^(\d{2})\.(\d{2})\.(\d{4})$/.exec(String(v).trim()) || []).slice(1).reverse().join('-') || String(v || '').slice(0, 10);
  function rowsAfter(list, key, count) {
    const empty = list.filter(o => o[key] === '' || o[key] == null).map(o => o._row);
    let next = list.length + 2;
    while (empty.length < count) empty.push(next++);
    return empty.slice(0, count);
  }
  async function boruSecenekler() {
    const F = await loadFin();
    // Satıcıdan öğrenme: her işyerinin en son kullanılan kategori ve kartı (BÖRÜ fiş önizlemesinde önerilir)
    const ogren = new Map();
    F.exp.filter(e => e['Açıklama / işyeri'] && e['Kategori'] && e['Kategori'] !== 'Para transferi' && e.d)
      .sort((a, b) => a.d - b.d).forEach(e => ogren.set(String(e['Açıklama / işyeri']), { kategori: e['Kategori'], kart: e['Kart / hesap'] || '' }));
    return { kartlar: F.cards.filter(c => c['Durum'] !== 'Kapalı').map(c => c['Kart / hesap']).filter(Boolean), kategoriler: (F.cats || []).filter(Boolean), ogren: [...ogren].slice(-600) };
  }
  // Tablodan gelen harcamalar: aynı kart, aynı tutar, ±1 gün içinde Harcamalar'da ya da kuyrukta zaten varsa eklenmez.
  // Fişle kalemlere bölünmüş kayıtlar (aynı gün, aynı kart, aynı işyeri) toplamıyla da karşılaştırılır.
  async function boruOnayToplu(items) {
    const [rows, hr] = await read(IDS.fin, [ONAY_RANGE, 'Harcamalar!A1:O1501']);
    const queue = objs(rows), ids = new Set(queue.list.map(o => String(o['ID']))), H = objs(hr);
    const gun = v => { const d = boruIso(v); return d ? Date.parse(d + 'T00:00:00Z') / 864e5 : NaN; };
    const tut = v => typeof v === 'number' ? v : +String(v || '').replace(/\./g, '').replace(',', '.') || 0;
    const kartAyni = (a, b) => !a || !b || boruKey(a) === boruKey(b);
    const mevcut = [
      ...H.list.map(o => ({ g: gun(o['Tarih']), t: tut(o['Tutar (kart para birimi)'] || o['Tutar']), k: o['Kart / hesap'], a: o['Açıklama / işyeri'] })),
      ...queue.list.filter(o => !/reddedildi|iptal/i.test(o['Durum'] || '')).map(o => ({ g: gun(o['Tarih']), t: tut(o['Tutar']), k: o['Kaynak hesap'], a: o['Açıklama'] })),
    ].filter(x => Number.isFinite(x.g) && x.t > 0);
    const gruplar = new Map();
    mevcut.forEach(x => { const k = [x.g, boruKey(x.k), boruKey(x.a)].join('|'); gruplar.set(k, { ...x, t: (gruplar.get(k)?.t || 0) + x.t }); });
    const adaylar = [...mevcut, ...gruplar.values()];
    const kullanildi = new Set();
    const mukerrer = x => {
      const g = gun(x.date), i = adaylar.findIndex((m, n) => !kullanildi.has(n) && Math.abs(m.g - g) <= 1 && Math.abs(m.t - x.amount) < 1 && kartAyni(m.k, x.card));
      if (i < 0) return false;
      kullanildi.add(i); return true;
    };
    const yeni = items.filter(x => !ids.has(x.id) && !mukerrer(x));
    if (!['ID', 'Tarih', 'Tür', 'Açıklama', 'Tutar', 'Para birimi', 'Durum', 'Kaynak'].every(k => queue.h.includes(k))) throw Error('Onay kuyruğunda zorunlu sütunlar bulunamadı.');
    const targets = rowsAfter(queue.list, 'ID', yeni.length);
    if (targets.some(r => r > 500)) throw Error('Onay kuyruğunda bu kadar satır için yer yok; önce bekleyenleri onayla.');
    const raw = [], user = [];
    yeni.forEach((x, i) => {
      raw.push(...cellsFor('Onay kuyruğu', queue.h, targets[i], { 'ID': x.id, 'Tür': 'Harcama', 'Açıklama': x.title, 'Tutar': x.amount, 'Para birimi': x.currency || 'KRW',
        'Durum': 'Onay bekliyor', 'Kaynak': x.source || 'BÖRÜ · Tablo', 'Kaynak hesap': x.card || '', 'Kategori': x.category || '', 'Not': x.note || '', 'Saat': x.time || '', 'Taksit': taksitN(x.installments) > 1 ? taksitN(x.installments) : '' }));
      user.push(...cellsFor('Onay kuyruğu', queue.h, targets[i], { 'Tarih': trDate(x.date) }));
    });
    if (raw.length) await write(IDS.fin, raw, 'RAW');
    if (user.length) await write(IDS.fin, user);
    expireApprovalQueue();
    return { eklenen: yeni.length, zaten: items.length - yeni.length };
  }
  async function boruVergi(r) {
    // Yakıt fişi: diplomatik indirim ekstrede düşülüyor; KDV iadesine de girerse çifte fayda olur
    if (/yakıt|yakit|akaryakıt|benzin|motorin|주유|fuel|gas station/i.test([r.desc, r.seller, r.category].filter(Boolean).join(' '))) return false;
    const [rows] = await read(IDS.fin, ["'Vergi iadesi'!A1:M2000"]);
    const V = objs(rows);
    if (!['Dönem', 'Tarih', 'Satıcı Adı', 'Fiyat (KDV Dahil)', 'KDV', 'Durum'].every(k => V.h.includes(k))) throw Error('Vergi iadesi sayfasında zorunlu sütunlar bulunamadı.');
    const ayni = V.list.find(o => boruIso(o['Tarih']) === r.date && Math.abs((+String(o['Fiyat (KDV Dahil)']).replace(',', '.') || 0) - r.total) < 1 &&
      (!r.regNo || !o['Kayıt No.'] || boruKey(o['Kayıt No.']) === boruKey(r.regNo)));
    if (ayni) return false;
    const row = firstEmpty(V.list, 'Tarih');
    await writeMixed(IDS.fin, 'Vergi iadesi', V.h, row, { 'Dönem': r.period, 'Satıcı Adı': r.seller, 'Kayıt No.': r.regNo || '', 'Açıklama': r.desc || '',
      'Fiyat (KDV Dahil)': r.total, 'KDV': r.vat, 'Uygun': 'Evet', 'Neden': '', 'Durum': r.status, 'Not': 'BÖRÜ' }, { 'Tarih': trDate(r.date) });
    return true;
  }
  async function boruTahlilKisiler() {
    try { const T = await loadTahlil(); return [...new Set(T.list.map(x => String(x['Kişi'] || '').trim()).filter(Boolean))]; } catch (e) { return []; }
  }
  async function boruTahlil(d) {
    const [rows] = await read(IDS.tahlilTablo, ['Sonuçlar!A1:N3000']);
    const T = objs(rows);
    if (!['Kişi', 'Tarih', 'Test', 'Değer'].every(k => T.h.includes(k))) throw Error('Tahlil tablosunda zorunlu sütunlar bulunamadı.');
    const var_ = new Set(T.list.filter(x => x['Test']).map(x => boruKey(x['Kişi']) + '|' + boruIso(x['Tarih']) + '|' + boruKey(x['Test'])));
    const yeni = d.rows.filter(x => !var_.has(boruKey(d.kisi) + '|' + d.tarih + '|' + boruKey(x.test)));
    const targets = rowsAfter(T.list, 'Test', yeni.length);
    const raw = [], user = [];
    yeni.forEach((x, i) => {
      raw.push(...cellsFor('Sonuçlar', T.h, targets[i], { 'Kişi': d.kisi, 'Kurum': d.kurum || '', 'Grup': x.grup || '', 'Test': x.test, 'Orijinal ad': x.orijinal || x.test,
        'Değer': x.deger, 'Birim': x.birim || '', 'Referans alt': x.alt ?? '', 'Referans üst': x.ust ?? '', 'Referans metni': x.metin || '', 'Durum': x.durum || '', 'Dosya': d.dosya || '', 'Not': 'BÖRÜ' }));
      user.push(...cellsFor('Sonuçlar', T.h, targets[i], { 'Tarih': trDate(d.tarih) }));
    });
    if (raw.length) await write(IDS.tahlilTablo, raw, 'RAW');
    if (user.length) await write(IDS.tahlilTablo, user);
    STATE.tahlil = null;
    return { eklenen: yeni.length, zaten: d.rows.length - yeni.length };
  }
  async function boruYakit(d) {
    const C = await loadCar(true);
    const existing = C.fuel.find(f => ymd(f.d) === d.date && fuelParts(f).g === Math.round(Number(d.amount))
      && (!d.station || !f['İstasyon'] || categoryName(d.station) === categoryName(f['İstasyon'])));
    if (existing) {
      if (existing['Kaynak'] !== 'BÖRÜ') return false;
      const [h] = await read(IDS.fin, ['Harcamalar!A1:O1501']);
      return await addFuelExpense(objs(h), existing);
    }
    const v = value => ({ value: value == null ? '' : String(value) });
    await saveFuel({ amount: v(d.amount), date: v(d.date), full: v(d.full === 'Evet' ? 'Evet' : 'Hayır'), station: v(d.station),
      km: v(d.km || ''), lit: v(d.litre || ''), ekstre: v(''), dip: { checked: d.dip !== false }, toexp: { checked: true } }, C);
    return true;
  }
  async function boruNot(d) {
    const N = await loadNotes(true), row = firstEmpty(N.list, 'ID'), now = nowTr();
    await write(IDS.notes, cellsFor('Notlar', N.h, row, { 'ID': txt(String(Date.now())), 'Başlık': txt(d.title), 'İçerik': txt(d.body), 'Etiket': txt(d.tag || 'BÖRÜ'), 'Sabit': 'Hayır', 'Renk': 'Yok', 'Oluşturma': txt(now), 'Güncelleme': txt(now) }));
    STATE.notes = null;
    return true;
  }
  // Fiş dağılımı: "Market / gıda: 52000 (et, süt); Giyim: 38000 (mont)"
  function dagParse(str, cat, amount) {
    const out = String(str || '').split(';').map(t => t.trim()).filter(Boolean).map(t => { const m = /^(.+?):\s*([\d.,]+)\s*(?:\((.*)\))?$/.exec(t); return m ? { cat: m[1].trim(), amt: num(m[2]), note: (m[3] || '').trim() } : null; }).filter(x => x && x.amt);
    return out.length ? out : [{ cat: cat || '', amt: amount === '' || amount == null ? '' : +String(amount).replace(',', '.') || '', note: '' }];
  }
  const dagStr = parts => parts.map(p => `${p.cat}: ${p.amt}${p.note ? ` (${p.note})` : ''}`).join('; ');
  const DETAY_RE = /Fiş detayı|Fiş dağılımı|Fişten|detay gerekmiyor/i;
  // Geriye dönük fiş: aynı kart, aynı tutar (±1), ±3 gün içindeki kayıtlı harcama ya da hareketle eşleşir; eşleşen kayıt yeniden eklenmez, yalnızca detay/dağılım işlenir.
  function eslesme(F, O, x) {
    const amt = +String(x['Tutar']).replace(',', '.') || 0, gun = 4 * 864e5, tol = Math.max(1.5, Math.abs(amt) * 0.01);
    const ref = /^H(\d+)$/.exec(String(x['Eşleşen satır'] || '').trim());
    if ((x['Tür'] || 'Harcama') === 'Harcama') {
      if (ref) { const r = F.exp.find(e => e._row === +ref[1]); if (r) return { tip: 'harcama', row: r._row, r }; }
      if (!x.d) return null;
      const r = F.exp.filter(e => e['Kart / hesap'] === x['Kaynak hesap'] && Math.abs((+e['Tutar (kart para birimi)'] || 0) - amt) <= tol && Math.abs(e.d - x.d) <= gun && !DETAY_RE.test(e['Not'] || ''))
        .sort((a, b) => Math.abs(a.d - x.d) - Math.abs(b.d - x.d))[0];
      return r ? { tip: 'harcama', row: r._row, r } : null;
    }
    if (!x.d || !O) return null;
    const h = O.hareket.find(e => e['Durum'] === 'Onaylandı' && e['Tür'] === x['Tür'] && Math.abs((+String(e['Tutar']).replace(',', '.') || 0) - amt) <= tol && Math.abs(e.d - x.d) <= gun && (e['Kaynak hesap'] || '') === (x['Kaynak hesap'] || '') && (e['Hedef hesap'] || '') === (x['Hedef hesap'] || ''));
    return h ? { tip: 'hareket', row: h._row, r: h } : null;
  }
  function detayBekleyen(F) {
    // fişi işlenmemiş her harcama (elle girilenler dahil); fiş detayı işlenen ya da "detay gerekmiyor" denenler çıkar
    return F.exp.filter(x => x['Kategori'] !== 'Para transferi' && !DETAY_RE.test(x['Not'] || '') && !/^Fiş/.test(x['Kaynak'] || '')).sort((a, b) => b.d - a.d);
  }
  const isoOf = d => d ? `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` : '';
  function onayForm(F, x, mode) {
    const acc = (name, sel, bos) => `<select name="${name}">${bos ? '<option value="">—</option>' : ''}${F.cards.map(c => `<option ${c['Kart / hesap'] === sel ? 'selected' : ''}>${esc(c['Kart / hesap'])}</option>`).join('')}</select>`;
    const tur = x['Tür'] || 'Gelen para';
    return `<form class="card pform onay-kart" data-form="${mode}" ${x._row ? `data-row="${x._row}"` : ''}>
      ${mode === 'onay' ? `<div class="onay-ust"><b>${esc(x['Açıklama'] || '')}</b><small>${esc([x['Kaynak'], x['Not']].filter(Boolean).join(' · '))}</small></div>` : ''}
      <div class="sel2">${field('Tür', `<select name="tur">${TURLER.map(t => `<option ${t === tur ? 'selected' : ''}>${t}</option>`).join('')}</select>`)}${field('Tarih', `<input type="date" name="date" required value="${isoOf(x.d) || ymd(new Date())}">`)}</div>
      ${field('Açıklama', `<input name="desc" value="${esc(x['Açıklama'] || '')}" required>`)}
      <div class="sel2">${field('Kaynak hesap / kart', acc('src', x['Kaynak hesap'], true))}${field('Hedef hesap / kart', acc('dst', x['Hedef hesap'], true))}</div>
      <div class="sel2">${field('Tutar', `<input name="amount" inputmode="decimal" required value="${x['Tutar'] !== undefined && x['Tutar'] !== '' ? esc(String(x['Tutar'])) : ''}">`)}${field('Para birimi', `<select name="cur">${['KRW', 'TRY', 'USD', 'EUR'].map(c => `<option ${c === (x['Para birimi'] || 'KRW') ? 'selected' : ''}>${c}</option>`).join('')}</select>`)}</div>
      ${field('Hedefe geçen tutar (farklı para birimiyse)', `<input name="amount2" inputmode="decimal" value="${x['Hedef tutar'] !== undefined && x['Hedef tutar'] !== '' && x['Hedef tutar'] !== x['Tutar'] ? esc(String(x['Hedef tutar'])) : ''}" placeholder="boşsa aynı tutar">`)}
      ${field('Ödeme (일시불 / 할부)', `<select name="taksit">${[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 18, 24, 36].map(k => `<option value="${k}" ${k === taksitN(x['Taksit']) ? 'selected' : ''}>${k === 1 ? 'Tek çekim (일시불)' : k + ' taksit (' + k + '개월 할부)'}</option>`).join('')}</select>`)}
      ${dagEditor(F, x)}${x._es ? `<input type="hidden" name="match" value="${x._es.tip === 'harcama' ? x._es.row : ''}"><input type="hidden" name="matchH" value="${x._es.tip === 'hareket' ? x._es.row : ''}">` : ''}
      ${field('Not', `<input name="note" value="${esc(mode === 'onay' ? '' : x['Not'] || '')}">`)}
      <div class="inline"><button class="btn" type="submit">${mode === 'onay' ? 'Onayla' : 'Kaydet'}</button>${mode === 'onay' ? `<button class="btn ghost" type="button" data-p="onay-red" data-v="${x._row}">Reddet</button>` : '<button class="btn ghost" type="button" data-p="form-close">Vazgeç</button>'}</div></form>`;
  }
  function dagEditor(F, x) {
    const parts = dagParse(x['Dağılım'], x['Kategori'], x['Tutar']);
    const sat = p => `<div class="dag-s"><select name="dcat"><option value="">—</option>${F.cats.filter(c => c !== 'Para transferi').map(c => `<option ${c === p.cat ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select><input name="damt" inputmode="decimal" placeholder="tutar" value="${esc(String(p.amt))}"><input name="dnote" placeholder="ne alındı" value="${esc(p.note || '')}"></div>`;
    return `<fieldset class="dag"><legend>Kategori dağılımı <small>(yalnız harcamada; fişte farklı türden ürün varsa satırlara böl)</small></legend><div class="dag-list">${parts.map(sat).join('')}</div>
      <div class="dag-alt"><button class="chip" type="button" data-p="dag-ekle">+ Kalem</button><span class="dag-top small"></span></div><template class="dag-tpl">${sat({ cat: '', amt: '', note: '' })}</template></fieldset>`;
  }
  function dagTopla(fs) {
    const f = fs.closest('form'), top = num(f.amount.value || '') || 0;
    const t = [...fs.querySelectorAll('[name=damt]')].reduce((a, i) => a + (num(i.value || '') || 0), 0), el = fs.querySelector('.dag-top');
    if (el) { const fark = top - t; el.className = 'dag-top small ' + (Math.abs(fark) <= 1 ? 'pos' : 'neg'); el.textContent = Math.abs(fark) <= 1 ? 'Dağılım fiş toplamına eşit' : `Dağılım ${fmt(t)} · kalan ${fmt(fark)}`; }
  }
  document.addEventListener('input', e => { const fs = e.target.closest('fieldset.dag') || (e.target.name === 'amount' && e.target.form && e.target.form.querySelector('fieldset.dag')); if (fs) dagTopla(fs); });
  function onayKalem(F, x, expanded = STATE.onayAcik === x._row) {
    const yon = [x['Kaynak hesap'], x['Hedef hesap']].filter(Boolean).join(' → ');
    const uyar = /⚠/.test(x['Not'] || '');
    const es = x._es, parts = dagParse(x['Dağılım'], x['Kategori'], x['Tutar']);
    const esHtml = es ? `<small class="eslesti">↺ Zaten kayıtlı: ${esc(es.tip === 'harcama' ? (es.r['Açıklama / işyeri'] || '') + ' · ' + es.r.d.toLocaleDateString('tr-TR') + ' · ' + money(+es.r['Tutar (kart para birimi)'] || 0, es.r['Para birimi']) : (es.r['Açıklama'] || '') + ' · ' + (es.r.d ? es.r.d.toLocaleDateString('tr-TR') : ''))}. Tekrar eklenmez; ${es.tip === 'harcama' ? 'yalnızca fiş detayı ve kategori dağılımı o kayda işlenir' : 'onaylarsan yalnızca kuyruktan düşer'}.</small>` : '';
    const dagHtml = parts.length > 1 ? `<div class="dag-ozet">${parts.map(p => `<span>${esc(p.cat)} <b>${fmt(p.amt)}</b>${p.note ? ` <small>${esc(p.note)}</small>` : ''}</span>`).join('')}</div>` : '';
    return `<div class="card onay-ozet${uyar ? ' uyar' : ''}"><div class="onay-satir"><div><span class="onay-tur">${esc(x['Tür'])}</span><b>${esc(x['Açıklama'])}${taksitRozet(x['Taksit'])}</b>
      <small>${esc([x.d && x.d.toLocaleDateString('tr-TR'), x['Saat'], yon, x['Kategori']].filter(Boolean).join(' · '))}</small>${x['Not'] ? `<small class="${uyar ? 'neg' : 'mute'}">${esc(x['Not'])}</small>` : ''}${esHtml}${dagHtml}</div>
      <b class="onay-tutar">${money(+x['Tutar'] || 0, x['Para birimi'])}</b></div>
      <div class="inline"><button class="btn" type="button" data-p="onay-hizli" data-v="${x._row}">${es ? 'Detayı işle' : 'Onayla'}</button><button class="btn ghost" type="button" data-p="onay-duzenle" data-v="${x._row}">Düzenle</button><button class="btn ghost" type="button" data-p="onay-red" data-v="${x._row}">Reddet</button></div>
      <div class="onay-form" data-onay-form="${x._row}" ${expanded ? '' : 'hidden'}>${onayForm(F, x, 'onay')}</div></div>`;
  }
  async function viewOnay(F, heading, refresh) {
    let O; try { O = await loadOnay(); } catch (e) { return heading + '<h2>Onay ve hareketler</h2>' + errCard(e); }
    const kart = c => {
      const n = v => typeof v === 'number' ? v : 0, cur = c['Para birimi'], kk = c['Tür'] === 'Kredi kartı';
      if (c['Son bakiye kaydı'] === '' || c['Son bakiye kaydı'] == null) return '';
      return `<details class="ulke mutabakat"><summary><span class="ulke-ad">${esc(c['Kart / hesap'])}</span><span class="ulke-net ${kk ? (n(c['Güncel bakiye / borç (tahmini)']) > 0 ? 'neg' : 'pos') : (n(c['Güncel bakiye / borç (tahmini)']) < 0 ? 'neg' : 'pos')}">${money(n(c['Güncel bakiye / borç (tahmini)']), cur)}</span><small>${kk ? 'Güncel borç' : 'Güncel bakiye'}${c['Kalan limit'] !== '' && c['Kalan limit'] != null ? ' · kalan limit ' + money(n(c['Kalan limit']), cur) : ''}</small><i aria-hidden="true"></i></summary>
        <div class="ulke-ic"><div class="crow"><span>Kayıtlı ${kk ? 'borç' : 'bakiye'} (${typeof c['Son bakiye kaydı'] === 'number' ? shortD(c['Son bakiye kaydı']) : esc(c['Son bakiye kaydı'])})</span><b>${money(n(c['Kayıtlı bakiye / borç']), cur)}</b></div>
        <div class="crow"><span>Sonraki harcamalar</span><b>${kk ? '+' : '−'}${money(n(c['Kayıttan sonraki harcama']), cur)}</b></div>
        <div class="crow"><span>${kk ? 'Kart ödemeleri' : 'Gelen para'}</span><b class="pos">${kk ? '−' : '+'}${money(n(c['Gelen (onaylı hareket)']), cur)}</b></div>
        <div class="crow"><span>${kk ? 'Karttan çıkış (nakit avans vb.)' : 'Giden (ödeme, transfer)'}</span><b class="neg">${kk ? '+' : '−'}${money(n(c['Giden (onaylı hareket)']), cur)}</b></div>
        <div class="crow tot"><span>Güncel</span><b>${money(n(c['Güncel bakiye / borç (tahmini)']), cur)}</b></div>
        <p class="small mute">Gerçek tutar farklıysa bugünkü bakiyeyi kaydet; hesaplama o tarihten başlar.</p>
        <div class="inline"><button class="btn ghost" type="button" data-p="form-bal">Bakiyeyi düzelt</button></div></div></details>`;
    };
    const receipt = new URLSearchParams(location.hash.split('?')[1]).get('fis');
    if (receipt) {
      const selected = O.bekleyen.find(row => String(row['ID']) === receipt);
      return heading + '<h2>Bekleyen kayıt</h2>' + (selected
        ? onayKalem(F, { ...selected, _es: eslesme(F, O, selected) }, true)
        : '<p class="small mute">Bu kayıt artık onay beklemiyor.</p>') +
        '<button type="button" class="btn ghost" data-go="finans/onay">Tüm onay kuyruğu</button>';
    }
    const son = O.hareket.filter(x => x['Durum'] === 'Onaylandı').slice(0, 25);
    return heading + `<h2>Onay ve hareketler</h2>
      <div class="kpis"><div class="kpi"><b>${O.bekleyen.length}</b><span>Onay bekleyen</span></div><div class="kpi"><b>${son.length}</b><span>Son onaylı hareket</span></div></div>
      <h3>Onay bekleyenler</h3>${topluKart(F, O)}${O.bekleyen.length ? O.bekleyen.map(x => onayKalem(F, { ...x, _es: eslesme(F, O, x) })).join('') : '<div class="empty">Onay bekleyen kayıt yok. Yüklediğin fiş ve ekstreler işlenince burada düzenleyip onaylarsın.</div>'}
      <div class="inline" style="margin:14px 0">${gorevBtn('fis', true)}<button class="btn" data-p="form-hareket">+ Hareket ekle</button><button class="btn ghost" data-p="form-bal">+ Bakiye</button><button class="btn ghost" data-p="onay-yenile">Yenile</button></div>
      ${STATE.form === 'hareket' ? onayForm(F, { 'Tür': 'Kart ödemesi', d: new Date(), 'Para birimi': 'KRW' }, 'hareket') : ''}${STATE.form === 'bal' ? balForm(F) : ''}
      <h3>Hesap mutabakatı</h3><p class="small mute">Her hesap ve kart için: son kayıtlı bakiye, sonraki harcamalar, onaylı gelen ve giden hareketler, güncel durum.</p>
      ${F.cards.filter(c => c['Durum'] !== 'Kapalı').map(kart).join('')}
      <h3>Son hareketler</h3>${son.length ? `<div class="list">${son.map(x => `<div class="fcard noimg"><div class="fb"><b>${esc(x['Açıklama'])}</b><small>${esc([x.d && x.d.toLocaleDateString('tr-TR'), x['Tür'], [x['Kaynak hesap'], x['Hedef hesap']].filter(Boolean).join(' → ')].filter(Boolean).join(' · '))}</small></div><div class="fv"><b>${money(+x['Tutar'] || 0, x['Para birimi'])}</b><button class="chip" data-p="hareket-iptal" data-v="${x._row}">Geri al</button></div></div>`).join('')}</div>` : '<div class="empty">Henüz hareket yok.</div>'}
      <p class="note">Kart ödemeleri Woori gibi hesaplardan düşer ve kartın borcunu azaltır, kalan limit artar. Harcamalar sayfasındaki eski “Para transferi” satırları artık bakiyeyi etkilemez; yerlerine buradaki hareketler sayılır.</p>${refresh}`;
  }
  async function saveHareket(f, kuyrukRow, sessiz = false) {
    const F = await loadFin(); const tur = f.tur.value, amount = num(f.amount.value); if (!amount) throw new Error('Tutar okunamadı');
    const amount2 = f.amount2.value.trim() ? num(f.amount2.value) : amount;
    const src = f.src.value, dst = f.dst.value, desc = f.desc.value.trim(), note = f.note.value.trim();
    const all = n => [...f.querySelectorAll(`[name="${n}"]`)].map(i => i.value.trim());
    let parts = all('dcat').map((c, i) => ({ cat: c, amt: num(all('damt')[i] || ''), note: all('dnote')[i] || '' })).filter(p => p.amt);
    const taksit = taksitN(f.taksit?.value), taksitHucre = taksit > 1 ? taksit : '';
    const match = f.match && +f.match.value, matchH = f.matchH && +f.matchH.value;
    let durum = 'Onaylandı';
    if (tur === 'Harcama') {
      if (!src) throw new Error('Harcamanın yapıldığı kartı seç');
      if (!parts.length) parts = [{ cat: all('dcat')[0] || 'Diğer', amt: amount, note: '' }];
      if (parts.length === 1 && !all('damt')[0]) parts[0].amt = amount;
      const top = parts.reduce((t, p) => t + p.amt, 0);
      if (Math.abs(top - amount) > 1) throw new Error(`Dağılım toplamı ${fmt(top)}, fiş toplamı ${fmt(amount)}; eşitle`);
      parts.forEach(p => { if (!p.cat) p.cat = 'Diğer'; });
      const [h] = await read(IDS.fin, ['Harcamalar!A1:O1501']); const H = objs(h);
      let yeni = firstEmpty(H.list, 'Tarih'); const cells = [];
      const ozet = parts.length > 1 ? dagStr(parts) : (parts[0].note || '');
      if (match) { // mevcut kayıt: tutar toplamı değişmez, ilk parça mevcut satıra, kalanlar yeni satırlara
        const eski = H.list.find(r => r._row === match); if (!eski) throw new Error('Eşleşen satır bulunamadı; Yenile');
        cells.push(...cellsFor('Harcamalar', H.h, match, { 'Kategori': parts[0].cat, 'Tutar (kart para birimi)': parts[0].amt, ...(taksit > 1 ? { 'Taksit': taksit } : {}), 'Not': [eski['Not'], `Fiş detayı${parts.length > 1 ? ' (' + parts.length + ' kaleme bölündü, toplam ' + fmt(amount) + ')' : ''}: ${ozet || desc}`].filter(Boolean).join(' · ') }));
        parts.slice(1).forEach(p => { cells.push(...cellsFor('Harcamalar', H.h, yeni++, { 'Tarih': typeof eski['Tarih'] === 'number' ? trDate(isoOf(serialDate(eski['Tarih']))) : eski['Tarih'], 'Açıklama / işyeri': eski['Açıklama / işyeri'], 'Kategori': p.cat, 'Kart / hesap': eski['Kart / hesap'], 'Tutar (kart para birimi)': p.amt, 'Taksit': taksitHucre, 'Kaynak': 'Fiş (dağılım)', 'Not': `Fiş dağılımı (satır ${match} ile aynı işlem): ${p.note || p.cat}` })); });
        durum = 'Eşleşti (detay işlendi)';
      } else {
        parts.forEach((p, i) => { cells.push(...cellsFor('Harcamalar', H.h, yeni++, { 'Tarih': trDate(f.date.value), 'Açıklama / işyeri': desc, 'Kategori': p.cat, 'Kart / hesap': src, 'Tutar (kart para birimi)': p.amt, 'Taksit': taksitHucre, 'Kaynak': kuyrukRow ? (parts.length > 1 ? 'Fiş (dağılım)' : 'Fiş (onaylı)') : 'Elle', 'Not': [parts.length > 1 ? `Fiş dağılımı ${i + 1}/${parts.length} (toplam ${fmt(amount)}): ${p.note || p.cat}` : 'Fiş detayı: ' + (p.note || desc), note].filter(Boolean).join(' · ') })); });
      }
      await write(IDS.fin, cells);
    } else if (matchH) {
      durum = 'Eşleşti (zaten kayıtlı)';
    } else {
      if (!src && !dst) throw new Error('Kaynak ya da hedef hesabı seç');
      if (tur === 'Kart ödemesi' && !F.cards.some(c => c['Kart / hesap'] === dst && c['Tür'] === 'Kredi kartı')) throw new Error('Kart ödemesinde hedef bir kredi kartı olmalı');
      const [hh] = await read(IDS.fin, ['Hareketler!A1:M1000']); const HH = objs(hh);
      await write(IDS.fin, cellsFor('Hareketler', HH.h, firstEmpty(HH.list, 'Tarih'), { 'Tarih': trDate(f.date.value), 'Tür': tur, 'Kaynak hesap': src, 'Hedef hesap': dst, 'Tutar': amount, 'Hedef tutar': amount2, 'Para birimi': f.cur.value, 'Açıklama': desc, 'Durum': 'Onaylandı', 'Kaynak': kuyrukRow ? 'Fiş (onaylı)' : 'Elle', 'Not': note, 'ID': 'H' + Date.now().toString(36) }));
      if (tur === 'Kart ödemesi') { // Ödemeler sayfasında eşleşen bekleyen ekstreyi ödendi yap
        const [od] = await read(IDS.fin, ["'Ödemeler'!A1:E200"]); const OD = objs(od);
        const m = OD.list.find(x => x['Kart'] === dst && x['Durum'] !== 'Ödendi' && Math.abs((+x['Tutar'] || 0) - amount) < 1);
        if (m) await write(IDS.fin, cellsFor('Ödemeler', OD.h, m._row, { 'Durum': 'Ödendi' }));
      }
    }
    if (kuyrukRow) {
      const O = await loadOnay(true);
      await write(IDS.fin, cellsFor('Onay kuyruğu', O.Q.h, kuyrukRow, { 'Tarih': trDate(f.date.value), 'Tür': tur, 'Açıklama': desc, 'Kategori': tur === 'Harcama' ? parts[0].cat : '', 'Kaynak hesap': src, 'Hedef hesap': dst, 'Tutar': amount, 'Hedef tutar': amount2, 'Para birimi': f.cur.value, 'Durum': durum, 'Dağılım': tur === 'Harcama' && parts.length > 1 ? dagStr(parts) : '', 'Eşleşen satır': match ? 'H' + match : matchH ? 'R' + matchH : '', 'Taksit': tur === 'Harcama' ? taksitHucre : '' }));
    }
    STATE.fin = null; expireApprovalQueue(); STATE.form = null;
    if (sessiz) return durum;
    toast(durum !== 'Onaylandı' ? 'Mevcut kayda detay işlendi; tutar tekrar eklenmedi' : kuyrukRow ? 'Onaylandı ve hesaplara işlendi' : 'Hareket kaydedildi');
    if (kuyrukRow) window.TAMGA?.muhur?.();
    return durum;
  }
  // Düşük riskli, eksiksiz kayıtlar toplu onaylanabilir. Sağlık, yüksek tutar, dağılımlı ve uyarılı kayıtlar her zaman tek tek incelenir.
  const TOPLU_SINIR = 150000;
  function topluUygun(F, x) {
    const parts = dagParse(x['Dağılım'], x['Kategori'], x['Tutar']), amt = +String(x['Tutar']).replace(',', '.') || 0;
    return (x['Tür'] || 'Harcama') === 'Harcama' && x.d && String(x['Açıklama'] || '').trim() && (x['Para birimi'] || 'KRW') === 'KRW'
      && amt > 0 && amt <= TOPLU_SINIR && F.cards.some(c => c['Kart / hesap'] === x['Kaynak hesap'])
      && x['Kategori'] && F.cats.includes(x['Kategori']) && x['Kategori'] !== 'Sağlık' && parts.length === 1
      && !/⚠/.test(x['Not'] || '') && !/OCAK|gebelik/i.test([x['Kaynak'], x['Not'], x['Açıklama']].join(' '));
  }
  function topluKart(F, O) {
    const hazir = O.bekleyen.filter(x => topluUygun(F, x));
    return hazir.length > 1 ? `<div class="card onay-toplu"><b>${hazir.length} kayıt hazır</b><p class="small mute">Kartı ve kategorisi belli, ${fmt(TOPLU_SINIR)} ₩ altındaki sağlık dışı harcamalar. Eşleşenlere yalnızca detay işlenir, tutar tekrar eklenmez.</p>
      <details><summary>Hangileri?</summary><ul class="small">${hazir.map(x => `<li>${esc(x['Açıklama'])} · ${money(+x['Tutar'] || 0, 'KRW')} · ${esc(x['Kategori'])}</li>`).join('')}</ul></details>
      <button class="btn" type="button" data-p="onay-toplu" data-v="${hazir.map(x => x._row).join(',')}">Hazır olanları onayla</button></div>` : '';
  }
  async function onaylaToplu(rows) {
    let n = 0, hata = '';
    for (const row of rows) {
      const f = document.querySelector(`[data-onay-form="${row}"] form`);
      if (!f) continue;
      try { await saveHareket(f, row, true); n++; } catch (e) { hata = e.message || String(e); break; }
    }
    STATE.fin = null; expireApprovalQueue();
    if (n) window.TAMGA?.muhur?.();
    toast(hata ? `${n} kayıt onaylandı; durdu: ${hata}` : `${n} kayıt onaylandı ve hesaplara işlendi`);
  }

  // ---------- DEFTERDAR · Kart / hesap hareketleri ----------
  async function kartDetay(F, name) {
    const c = F.cards.find(x => x['Kart / hesap'] === name); if (!c) { STATE.kartAc = null; return ''; }
    const kk = c['Tür'] === 'Kredi kartı', cur = c['Para birimi'], n = v => typeof v === 'number' ? v : (+String(v).replace(/\./g, '').replace(',', '.') || 0);
    let O = { hareket: [] }, B = [];
    try { O = await loadOnay(); } catch (e) { }
    try { const [b] = await read(IDS.fin, ["'Bakiye kayıtları'!A1:F500"]); B = objs(b).list.filter(x => x['Kart / hesap'] === name && typeof x['Tarih'] === 'number').map(x => ({ ...x, d: serialDate(x['Tarih']) })); } catch (e) { }
    const kayit = typeof c['Son bakiye kaydı'] === 'number' ? serialDate(c['Son bakiye kaydı']) : null;
    const satir = [];
    F.exp.filter(x => x['Kart / hesap'] === name).forEach(x => satir.push({ d: x.d, t: x['Açıklama / işyeri'] || x['Kategori'], alt: [x['Kategori'], x['Kaynak']].filter(Boolean).join(' · '), v: +x['Tutar (kart para birimi)'] || 0, yon: kk ? '+' : '−', tur: x['Kategori'] === 'Para transferi' ? 'eski' : 'harcama' }));
    O.hareket.filter(x => x['Durum'] === 'Onaylandı' && (x['Hedef hesap'] === name || x['Kaynak hesap'] === name)).forEach(x => {
      const gelen = x['Hedef hesap'] === name;
      satir.push({ d: x.d, t: x['Açıklama'], alt: [x['Tür'], gelen ? (x['Kaynak hesap'] ? x['Kaynak hesap'] + ' → buraya' : 'gelen') : '→ ' + (x['Hedef hesap'] || 'dışarı')].filter(Boolean).join(' · '), v: n(gelen ? x['Hedef tutar'] || x['Tutar'] : x['Tutar']), yon: gelen ? (kk ? '−' : '+') : (kk ? '+' : '−'), tur: 'hareket', row: x._row });
    });
    B.forEach(x => satir.push({ d: x.d, t: 'Bakiye kaydı', alt: [x['Tür'], x['Not']].filter(Boolean).join(' · '), v: n(x['Tutar']), yon: '=', tur: 'kayit' }));
    satir.sort((a, b) => b.d - a.d || (a.tur === 'kayit') - (b.tur === 'kayit'));
    let ay = '';
    const liste = satir.slice(0, 120).map(x => {
      const once = kayit && x.tur !== 'kayit' && x.d <= kayit;
      const m = AY[x.d.getMonth()] + ' ' + x.d.getFullYear(), h = m !== ay ? `<h3 class="kd-ay">${m}</h3>` : ''; ay = m;
      const cls = x.tur === 'kayit' ? 'kd-kayit' : x.tur === 'eski' ? 'kd-eski' : (x.yon === '+' && !kk) || (x.yon === '−' && kk) ? 'kd-art' : 'kd-azal';
      return h + `<div class="kd-satir ${cls}${once ? ' kd-once' : ''}"><span class="kd-gun"><b>${x.d.getDate()}</b>${AYK[x.d.getMonth()]}</span><span class="kd-ad"><b>${esc(x.t)}</b><small>${esc(x.alt)}${once ? ' · kayıtlı bakiyeye dahil' : ''}${x.tur === 'eski' ? ' · eski transfer satırı, hesaba katılmaz' : ''}</small></span><span class="kd-tutar">${x.yon === '=' ? '' : x.yon}${money(x.v, cur)}</span>${x.tur === 'hareket' ? `<button class="chip" data-p="hareket-iptal" data-v="${x.row}" aria-label="Geri al">↶</button>` : ''}</div>`;
    }).join('');
    const guncel = n(c['Güncel bakiye / borç (tahmini)']);
    return `<div class="inline" style="margin:0 0 10px"><button class="btn ghost" data-p="kart-kapat">‹ Hesaplar</button></div>
      <div class="card kd-ust">${cardRow(c).replace('data-p="kart-ac"', '')}</div>
      <div class="card kd-mut"><div class="crow"><span>Kayıtlı ${kk ? 'borç' : 'bakiye'}${kayit ? ' (' + kayit.toLocaleDateString('tr-TR') + ')' : ''}</span><b>${money(n(c['Kayıtlı bakiye / borç']), cur)}</b></div>
        <div class="crow"><span>Sonraki harcamalar</span><b>${kk ? '+' : '−'}${money(n(c['Kayıttan sonraki harcama']), cur)}</b></div>
        <div class="crow"><span>${kk ? 'Kart ödemeleri' : 'Gelen para'}</span><b class="pos">${kk ? '−' : '+'}${money(n(c['Gelen (onaylı hareket)']), cur)}</b></div>
        <div class="crow"><span>${kk ? 'Karttan çıkış' : 'Giden (ödeme, transfer)'}</span><b class="neg">${kk ? '+' : '−'}${money(n(c['Giden (onaylı hareket)']), cur)}</b></div>
        <div class="crow tot"><span>Güncel ${kk ? 'borç' : 'bakiye'}</span><b>${money(guncel, cur)}</b></div>
        ${kk && +c['Limit'] ? `<div class="crow"><span>Kalan limit</span><b>${money(n(c['Kalan limit']), cur)} / ${money(+c['Limit'], cur)}</b></div>` : ''}
        <p class="small mute">Bankanın gösterdiği ${kk ? 'kullanılan limit' : 'bakiye'} farklıysa bugünkü tutarı kaydet; hesaplama o günden başlar.${kk ? ' Kore kartlarında taksitli alımların kalan anaparası da limitte bloke kalır.' : ''}</p>
        <div class="inline"><button class="btn" data-p="form-bal">Bakiyeyi düzelt</button><button class="btn ghost" data-p="form-hareket-kart" data-v="${esc(name)}">+ Hareket</button></div></div>
      ${STATE.form === 'bal' ? balForm(F).replace(`<option>${esc(name)}</option>`, `<option selected>${esc(name)}</option>`) : ''}
      ${STATE.form === 'hareket' ? onayForm(F, { 'Tür': kk ? 'Kart ödemesi' : 'Gelen para', d: new Date(), 'Para birimi': cur, [kk ? 'Hedef hesap' : 'Hedef hesap']: name }, 'hareket') : ''}
      <h2>Hareketler</h2>${liste || '<div class="empty">Bu hesapta kayıtlı hareket yok.</div>'}`;
  }

  // ---------- SAĞLIK · Tahlil karşılaştırma ----------
  async function loadTahlil(force) {
    if (STATE.tahlil && !force) return STATE.tahlil;
    const [a] = await read(IDS.tahlilTablo, ['Sonuçlar!A1:N3000']); const T = objs(a || []);
    const list = T.list.filter(x => x['Test'] && x['Tarih'] !== '').map(x => ({ ...x, d: typeof x['Tarih'] === 'number' ? serialDate(x['Tarih']) : parseTr(x['Tarih']), v: typeof x['Değer'] === 'number' ? x['Değer'] : num(String(x['Değer']).replace(/[<>≤≥]/g, '')) }));
    return (STATE.tahlil = { T, list });
  }
  function tahlilDurum(x) {
    const d = String(x['Durum'] || ''); if (d) return /yüksek/i.test(d) ? 'yuksek' : /düşük/i.test(d) ? 'dusuk' : /normal/i.test(d) ? 'normal' : '';
    const lo = x['Referans alt'] === '' ? null : +String(x['Referans alt']).replace(',', '.'), hi = x['Referans üst'] === '' ? null : +String(x['Referans üst']).replace(',', '.');
    if (isNaN(x.v)) return ''; if (hi != null && !isNaN(hi) && x.v > hi) return 'yuksek'; if (lo != null && !isNaN(lo) && x.v < lo) return 'dusuk'; return lo != null || hi != null ? 'normal' : '';
  }
  function labReport(x) {
    const names = ['Rapor bağlantısı', 'Kaynak bağlantısı', 'Rapor URL', 'Kaynak URL', 'Dosya bağlantısı', 'Kaynak dosya'];
    for (const name of names) {
      try {
        const url = new URL(x[name]);
        if (url.protocol === 'https:' && !url.username && !url.password && ['drive.google.com', 'docs.google.com'].includes(url.hostname)) return url.href;
      } catch (e) { }
    }
    return '';
  }
  async function tahlilPanel(kisi) {
    const ekle = `<div class="inline" style="margin:8px 0"><button class="btn" type="button" data-p="fis-al" data-m="file" data-satir="TAHLIL:${esc(kisi)}">📄 Tahlil PDF’i ekle</button><button class="btn ghost" type="button" data-p="fis-al" data-m="camera" data-satir="TAHLIL:${esc(kisi)}">📷 Fotoğraf</button>${gorevBtn('tahlil', true)}</div>`;
    let W; try { W = await loadTahlil(); } catch (e) { return `<h2>Tahlil karşılaştırma</h2>${ekle}${errCard(e)}`; }
    const L = W.list.filter(x => (x['Kişi'] || 'Ben') === kisi && x.d && Number.isFinite(+x.d));
    if (!L.length) return `<h2>Tahlil karşılaştırma</h2><div class="card"><p class="small">Tahlil sonuçlarının PDF’ini ya da fotoğrafını ekle, sonra “Tahlilleri şimdi işlet”e bas. Claude değerleri tabloya çevirir; bir sonraki tahlilde aynı testler burada yan yana karşılaştırılır.</p>${ekle}<p class="small mute">Dosyalar Drive’daki “TAMGA Tahliller” klasörüne, değerler “TAMGA Tahlil Sonuçları” tablosuna yazılır; ikisi de yalnızca sana açık.</p></div>`;
    const tarihler = [...new Set(L.map(x => +x.d))].sort((a, b) => b - a);
    const dateLabel = v => new Date(v).toLocaleDateString('tr-TR');
    const picked = (STATE.tahlilDates || []).filter(d => tarihler.includes(d));
    const gos = (picked.length === 2 ? [...new Set(picked)] : tarihler.slice(0, STATE.tahlilTum ? 12 : 4)).sort((a, b) => a - b);
    const dateOption = v => tarihler.map(d => `<option value="${d}"${d === v ? ' selected' : ''}>${dateLabel(d)}</option>`).join('');
    const picker = tarihler.length > 1 ? `<details class="card mod20-lab-picker"${picked.length === 2 ? ' open' : ''}><summary>Karşılaştırılacak tarihleri seç</summary><form data-lab-compare class="inline"><label>İlk tarih <select name="a">${dateOption(picked[0] || tarihler[1])}</select></label><label>İkinci tarih <select name="b">${dateOption(picked[1] || tarihler[0])}</select></label><button type="submit" class="btn">Yan yana göster</button>${picked.length === 2 ? '<button type="button" class="btn ghost" data-p="lab-reset">Tarih filtresini kaldır</button>' : ''}</form></details>` : '';
    const testler = new Map();
    for (const x of L) {
      const title = String(x['Test']);
      const key = [title.trim().toLocaleLowerCase('tr'), String(x['Birim'] || '').trim().toLocaleLowerCase('tr')].join('\u001f');
      if (!testler.has(key)) testler.set(key, { title, grup: String(x['Grup'] || 'Diğer'), birim: x['Birim'], byD: new Map() });
      testler.get(key).byD.set(+x.d, x);
    }
    const gruplar = new Map();
    for (const t of testler.values()) {
      if (!gos.some(d => t.byD.has(d))) continue;
      if (!gruplar.has(t.grup)) gruplar.set(t.grup, []);
      gruplar.get(t.grup).push(t);
    }
    const son = tarihler[0], disari = L.filter(x => +x.d === son && /yuksek|dusuk/.test(tahlilDurum(x)));
    const hucre = x => { if (!x) return '<td class="bos">–</td>'; const du = tahlilDurum(x); const report = labReport(x); return `<td class="t-${du}">${esc(typeof x['Değer'] === 'number' ? fmt(x['Değer'], 2) : x['Değer'])}${du === 'yuksek' ? ' ▲' : du === 'dusuk' ? ' ▼' : ''}${x['Kurum'] ? `<small class="mute">${esc(x['Kurum'])}</small>` : ''}${report ? `<a class="mod20-lab-source" href="${esc(report)}" target="_blank" rel="noopener noreferrer">Raporu aç</a>` : ''}</td>`; };
    const egilim = t => { const v = gos.map(d => t.byD.get(d)).filter(Boolean); if (v.length < 2) return ''; const [x, y] = v.slice(-2); const a = x.v, b = y.v; if (!Number.isFinite(a) || !Number.isFinite(b) || !a || /[<>≤≥]/.test(x['Değer']) || /[<>≤≥]/.test(y['Değer'])) return ''; const p = (b - a) / Math.abs(a) * 100; return `<small class="${Math.abs(p) < 3 ? 'mute' : ''}">${p > 0 ? '↑' : p < 0 ? '↓' : '→'} %${fmt(Math.abs(p), 0)}</small>`; };
    const tablo = `<div class="card th-kart"><div class="th-scroll"><table class="th-tablo"><thead><tr><th>Test</th>${gos.map(d => `<th>${new Date(d).toLocaleDateString('tr-TR', { day: '2-digit', month: '2-digit', year: '2-digit' })}</th>`).join('')}<th>Referans</th></tr></thead><tbody>
      ${[...gruplar].sort(([a], [b]) => a.localeCompare(b, 'tr')).map(([g, list]) => `<tr class="th-grup"><td colspan="${gos.length + 2}">${esc(g)}</td></tr>` + list.sort((a, b) => a.title.localeCompare(b.title, 'tr')).map(t => { const x = gos.slice().reverse().map(d => t.byD.get(d)).find(Boolean); const ref = x['Referans metni'] || [x['Referans alt'], x['Referans üst']].filter(v => v !== '').join(' – '); return `<tr><td><b>${esc(t.title)}</b><small>${esc(t.birim || '')} ${egilim(t)}</small></td>${gos.map(d => hucre(t.byD.get(d))).join('')}<td class="th-ref">${esc(ref)}</td></tr>`; }).join('')).join('')}
      </tbody></table></div></div>`;
    return `<h2>Tahlil karşılaştırma</h2>${ekle}
      <div class="card th-ozet"><div><small>Son tahlil</small><b>${new Date(son).toLocaleDateString('tr-TR')}</b></div><div><small>Tahlil sayısı</small><b>${tarihler.length}</b></div><div><small>Referans dışı (son)</small><b class="${disari.length ? 'neg' : 'pos'}">${disari.length}</b></div></div>
      ${disari.length ? `<div class="card th-disari">${disari.map(x => `<span class="t-${tahlilDurum(x)}">${esc(x['Test'])}: ${esc(typeof x['Değer'] === 'number' ? fmt(x['Değer'], 2) : x['Değer'])} ${esc(x['Birim'] || '')} ${tahlilDurum(x) === 'yuksek' ? '▲' : '▼'}</span>`).join('')}<p class="small mute">Referans dışı değerleri doktorunla konuş; bu ekran teşhis koymaz.</p></div>` : ''}
      ${picker}${tablo}<div class="inline" style="margin:8px 0">${tarihler.length > 4 && picked.length !== 2 ? `<button class="btn ghost" data-p="tahlil-tum">${STATE.tahlilTum ? 'Son 4 tahlil' : 'Son 12 tahlil'}</button>` : ''}<button class="btn ghost" data-p="tahlil-excel" data-v="${esc(kisi)}">Excel’i indir</button><a class="btn ghost" href="https://docs.google.com/spreadsheets/d/${IDS.tahlilTablo}/edit" target="_blank" rel="noopener noreferrer">Kaynak tabloyu aç</a></div>`;
  }
  async function tahlilExcel(kisi) {
    const W = await loadTahlil(), L = W.list.filter(x => (x['Kişi'] || 'Ben') === kisi);
    const tarihler = [...new Set(L.map(x => +x.d))].sort((a, b) => a - b), testler = {};
    L.forEach(x => { (testler[x['Test']] = testler[x['Test']] || { g: x['Grup'] || 'Diğer', b: x['Birim'] || '', r: x['Referans metni'] || '', d: {} }).d[+x.d] = x; });
    const rows = [['Grup', 'Test', 'Birim', 'Referans', ...tarihler.map(d => new Date(d))]];
    Object.entries(testler).sort((a, b) => a[1].g.localeCompare(b[1].g, 'tr') || a[0].localeCompare(b[0], 'tr')).forEach(([k, t]) => rows.push([t.g, k, t.b, t.r, ...tarihler.map(d => t.d[d] ? (typeof t.d[d]['Değer'] === 'number' ? t.d[d]['Değer'] : String(t.d[d]['Değer'])) : '')]));
    const ham = [W.T.h, ...L.map(x => W.T.h.map(h => x[h]))];
    const blob = window.TAMGA.xlsx([{ name: 'Karşılaştırma', header: true, widths: [18, 26, 10, 18, ...tarihler.map(() => 12)], rows }, { name: 'Tüm değerler', header: true, widths: W.T.h.map(() => 14), rows: ham }]);
    const ad = `Tahliller-${kisi}.xlsx`;
    if (window.Android && window.Android.isApp && window.TAMGA.localDownloads) await window.TAMGA.localDownloads(blob, ad);
    else { const u = URL.createObjectURL(blob), a = document.createElement('a'); a.href = u; a.download = ad; document.body.append(a); a.click(); a.remove(); }
  }
  // ---------- DEFTERDAR · Vergi iadesi (diplomatik KDV iadesi) ----------
  // Kurallar (kullanıcıdan): fiş başına en az 50.000 ₩; restoran, alkol, sigara hariç (fişte varsa fişin tamamı geçersiz);
  // iade edilen tutar fişteki 부가세; yıllık en fazla 20.000.000 ₩ harcama ve 2.000.000 ₩ iade; dönemler takvim çeyrekleri,
  // başvuru son günü sonraki çeyreğin ilk ayının 15'i.
  const VERGI = { min: 50000, yilHarcama: 20000000, yilKdv: 2000000 };
  const ceyrek = d => `${d.getFullYear()}-Ç${Math.floor(d.getMonth() / 3) + 1}`;
  const ceyrekBilgi = key => { const [y, q] = key.split('-Ç').map(Number); const bas = new Date(y, (q - 1) * 3, 1), bit = new Date(y, q * 3, 0), son = new Date(y, q * 3, 15);
    const ay = ['Ocak', 'Şubat', 'Mart', 'Nisan', 'Mayıs', 'Haziran', 'Temmuz', 'Ağustos', 'Eylül', 'Ekim', 'Kasım', 'Aralık'];
    return { y, q, bas, bit, son, ad: `${ay[(q - 1) * 3]} – ${ay[q * 3 - 1]} ${y}` }; };
  const vNum = v => typeof v === 'number' ? v : num(String(v || '0'));
  const vTarih = v => typeof v === 'number' ? serialDate(v) : parseTr(v);
  async function loadVergi(force) {
    if (STATE.vergi && !force) return STATE.vergi;
    const [a, b] = await read(IDS.fin, ["'Vergi iadesi'!A1:M1000", "'Vergi dönemleri'!A1:G40"]);
    const V = objs(a || []), D = objs(b || []);
    const list = V.list.filter(x => x['Dönem'] && x['Satıcı Adı']).map(x => ({ ...x, d: vTarih(x['Tarih']), f: vNum(x['Fiyat (KDV Dahil)']), k: vNum(x['KDV']), ok: x['Uygun'] !== 'Hayır' }));
    const donem = D.list.filter(x => x['Dönem']).map(x => ({ ...x, h: x['Harcama'] === '' ? null : vNum(x['Harcama']), kd: x['KDV'] === '' ? null : vNum(x['KDV']) }));
    return (STATE.vergi = { V, D, list, donem });
  }
  // yıllık sınır içinde iadeyi en çok artıracak fişleri seç (KDV/fiyat oranı yüksek olan önce)
  function sinirSec(rows, kalanH, kalanK) {
    const sec = [], dis = []; let h = 0, k = 0;
    rows.slice().sort((a, b) => b.k / b.f - a.k / a.f).forEach(r => { if (h + r.f <= kalanH && k + r.k <= kalanK) { sec.push(r); h += r.f; k += r.k; } else dis.push(r); });
    return { sec: sec.sort((a, b) => a.d - b.d), dis, h, k };
  }
  async function vergiExcel(key) {
    const W = await loadVergi(), qi = ceyrekBilgi(key);
    const dolu = x => /sınır doldu/i.test(x['Durum'] || ''), bu = W.donem.find(x => x['Dönem'] === key), buDolu = bu && dolu(bu);
    const onceki = W.donem.filter(x => x['Dönem'].startsWith(qi.y + '-') && x['Dönem'] < key && !dolu(x));
    const kullH = onceki.reduce((t, x) => t + (x.h || 0), 0), kullK = onceki.reduce((t, x) => t + (x.kd || 0), 0);
    const rows = W.list.filter(x => x['Dönem'] === key && x.ok);
    const S = buDolu ? { sec: rows.slice().sort((a, b) => a.d - b.d), dis: [], h: 0, k: 0 } : sinirSec(rows, VERGI.yilHarcama - kullH, VERGI.yilKdv - kullK);
    const data = [['S.N', 'Tarih', 'Satıcı Adı', 'Kayıt No.', 'Açıklama', 'Fiyat (KDV Dahil)', 'KDV'], ...S.sec.map((r, i) => [i + 1, r.d, r['Satıcı Adı'], String(r['Kayıt No.']), r['Açıklama'], r.f, r.k])];
    const n = data.length; data.push(['', '', '', '', 'TOPLAM', { f: `SUM(F2:F${n})` }, { f: `SUM(G2:G${n})` }]);
    if (buDolu) data.push(['', '', '', '', 'HESABA YANSIYACAK (yıllık sınır doldu)', '', 0]);
    const ozet = [['Dönem', 'Kapsam', 'Son başvuru', 'Harcama', 'KDV', 'Durum'], ...W.donem.filter(x => x['Dönem'].startsWith(qi.y + '-')).map(x => [x['Dönem'], x['Kapsam'], x['Son başvuru'], dolu(x) ? 0 : x['Dönem'] === key ? S.h : x.h || 0, dolu(x) ? 0 : x['Dönem'] === key ? S.k : x.kd || 0, x['Durum']])];
    const m = ozet.length; ozet.push(['TOPLAM', '', '', { f: `SUM(D2:D${m})` }, { f: `SUM(E2:E${m})` }, ''], ['KALAN', '', '', { f: `${VERGI.yilHarcama}-D${m + 1}` }, { f: `${VERGI.yilKdv}-E${m + 1}` }, '']);
    const sheets = [{ name: key, header: true, widths: [6, 12, 34, 15, 28, 18, 12], formats: { 5: 'money', 6: 'money' }, boldRows: [n, n + 1], rows: data },
      { name: 'Yıllık özet', header: true, widths: [12, 26, 14, 16, 14, 14], formats: { 3: 'money', 4: 'money' }, boldRows: [m, m + 1], rows: ozet }];
    if (S.dis.length) sheets.push({ name: 'Sınır dışı kalan', header: true, widths: [12, 34, 15, 18, 12], formats: { 3: 'money', 4: 'money' }, rows: [['Tarih', 'Satıcı Adı', 'Kayıt No.', 'Fiyat (KDV Dahil)', 'KDV'], ...S.dis.map(r => [r.d, r['Satıcı Adı'], String(r['Kayıt No.']), r.f, r.k])] });
    const blob = window.TAMGA.xlsx(sheets), ad = `Vergi-iadesi-${key}.xlsx`;
    if (window.Android && window.Android.isApp && window.TAMGA.localDownloads) await window.TAMGA.localDownloads(blob, ad);
    else { const u = URL.createObjectURL(blob), a = document.createElement('a'); a.href = u; a.download = ad; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 4000); }
    return S;
  }
  async function viewVergi(heading, refresh) {
    let W; try { W = await loadVergi(); } catch (e) { return heading + errCard(e); }
    const now = new Date(), yil = STATE.vergiYil || now.getFullYear();
    const donem = W.donem.filter(x => x['Dönem'].startsWith(yil + '-'));
    const dolu = x => /sınır doldu/i.test(x['Durum'] || '');
    const H = donem.filter(x => !dolu(x)).reduce((t, x) => t + (x.h || 0), 0), K = donem.filter(x => !dolu(x)).reduce((t, x) => t + (x.kd || 0), 0);
    const bar = (v, max, lab) => { const p = Math.min(100, v / max * 100), asim = v > max; return `<div class="vg-bar"><div class="vg-ust"><span>${lab}</span><b class="${asim ? 'neg' : ''}">${money(v, 'KRW')} <small>/ ${money(max, 'KRW')}</small></b></div><i><i style="width:${p}%" class="${asim ? 'asim' : p > 85 ? 'yakin' : ''}"></i></i><small class="${asim ? 'neg' : 'mute'}">${asim ? `Sınır ${money(v - max, 'KRW')} aşıldı` : `Kalan ${money(max - v, 'KRW')}`}</small></div>`; };
    const simdiQ = ceyrek(now);
    const kart = x => { const qi = ceyrekBilgi(x['Dönem']), gun = Math.ceil((qi.son - now) / 864e5), acik = x['Dönem'] === (STATE.vergiQ || simdiQ);
      const durum = x['Durum'] || 'Yapılacak', renk = /sınır/i.test(durum) ? 'mute' : /onay/i.test(durum) ? 'pos' : /bekl|başvur/i.test(durum) ? 'gold' : gun < 0 ? 'neg' : '';
      const n = W.list.filter(r => r['Dönem'] === x['Dönem']).length;
      const vade = /onay|bekl|başvur|sınır/i.test(durum) ? '' : now < qi.bit ? `<small class="mute">Dönem sürüyor · başvuru ${qi.son.toLocaleDateString('tr-TR')}</small>` : gun >= 0 ? `<small class="${gun <= 7 ? 'neg' : 'gold'}">Son başvuruya ${gun} gün</small>` : `<small class="neg">Son başvuru ${qi.son.toLocaleDateString('tr-TR')} geçti</small>`;
      return `<div class="card vg-q${acik ? ' acik' : ''}"><button class="vg-qb" data-p="vergi-q" data-v="${esc(x['Dönem'])}"><div><b>Ç${qi.q} · ${esc(qi.ad)}</b>${vade}</div><span class="vg-durum ${renk}">${esc(durum)}</span></button>
        <div class="vg-qs"><div><small>Harcama</small><b>${x.h == null ? '–' : money(x.h, 'KRW')}</b></div><div><small>${dolu(x) ? 'İade (sınır doldu)' : 'İade (KDV)'}</small><b class="${dolu(x) ? '' : 'pos'}">${dolu(x) ? money(0, 'KRW') : x.kd == null ? '–' : money(x.kd, 'KRW')}</b></div><div><small>Fiş</small><b>${n || '–'}</b></div></div></div>`; };
    const sec = STATE.vergiQ || simdiQ, rows = W.list.filter(r => r['Dönem'] === sec).sort((a, b) => b.d - a.d);
    const uygun = rows.filter(r => r.ok), red = rows.filter(r => !r.ok), qi = ceyrekBilgi(sec);
    const once = donem.filter(x => x['Dönem'] < sec && !dolu(x)), kH = once.reduce((t, x) => t + (x.h || 0), 0), kK = once.reduce((t, x) => t + (x.kd || 0), 0);
    const secD0 = W.donem.find(x => x['Dönem'] === sec), secDolu = secD0 && dolu(secD0);
    const S = secDolu ? { sec: [], dis: [], h: 0, k: 0 } : sinirSec(uygun, VERGI.yilHarcama - kH, VERGI.yilKdv - kK);
    const topF = uygun.reduce((t, r) => t + r.f, 0), topK = uygun.reduce((t, r) => t + r.k, 0);
    const satir = r => `<div class="fcard noimg vg-f${r.ok ? '' : ' red'}"><div class="fb"><b>${esc(r['Satıcı Adı'])}</b><small>${esc([r.d.toLocaleDateString('tr-TR'), r['Kayıt No.'], r['Açıklama']].filter(Boolean).join(' · '))}</small>${!r.ok && r['Neden'] ? `<small class="neg">${esc(r['Neden'])}</small>` : ''}${r.ok && !secDolu && S.dis.includes(r) ? '<small class="gold">Yıllık sınır nedeniyle bu dönemde bildirilemez</small>' : ''}</div><div class="fv"><b>${money(r.f, 'KRW')}</b><small class="${r.ok ? 'pos' : 'mute'}">KDV ${fmt(r.k)}</small></div></div>`;
    const durumSec = x => `<select class="vg-sel" data-vergi-durum="${x._row}">${['Toplanıyor', 'Yapılacak', 'Başvuruldu', 'Bekliyor', 'Onaylandı', 'Sınır doldu'].map(o => `<option ${x['Durum'] === o ? 'selected' : ''}>${o}</option>`).join('')}</select>`;
    const secD = W.donem.find(x => x['Dönem'] === sec);
    return heading + `<section class="card vg-hero"><div class="vg-hero-copy"><small>${yil} · ${esc(qi.ad)}</small><h2>Vergi iadesi</h2><p>Bu dönemde hesabına yansıyacak</p></div><strong>${money(S.k, 'KRW')}</strong></section>
      <h3>Yıllık limitler</h3><div class="card vg-sinir">${bar(H, VERGI.yilHarcama, 'Yıllık bildirilen harcama')}${bar(K, VERGI.yilKdv, 'Yıllık iade (KDV)')}</div>
      <p class="small mute">Fiş başına en az 50.000 ₩ · restoran, alkol ve sigara içeren fişler geçersiz · iade edilen tutar fişteki 부가세 · başvuru son günü çeyreği izleyen ayın 15’i.</p>
      <h3>Başvuru dönemleri</h3><div class="vg-qlar">${donem.map(kart).join('')}</div>
      <h2>${esc(qi.ad)} fişleri</h2>
      <div class="card vg-ozet"><div><small>Uygun fiş</small><b>${uygun.length}</b></div><div><small>Fiş toplamı</small><b>${money(topF, 'KRW')}</b></div><div><small>Toplam KDV</small><b>${money(topK, 'KRW')}</b></div><div><small>Hesabına yansıyacak</small><b class="${S.k ? 'pos' : ''}">${money(S.k, 'KRW')}</b></div></div>
      ${secDolu ? `<div class="card vg-uyari">${yil} yıllık iade sınırı doldu; bu dönemin fişleri yalnızca kayıt için listeleniyor, iade 0 ₩. ${yil + 1} yılından itibaren hesaplama normale döner.</div>` : ''}
      ${!secDolu && S.dis.length ? `<div class="card vg-uyari">Yıllık sınır nedeniyle bu dönemde ${S.dis.length} fiş (${money(S.dis.reduce((t, r) => t + r.f, 0), 'KRW')}) bildirilemiyor. Excel’e iadeyi en çok artıracak fişler seçildi; kalanlar “Sınır dışı kalan” sayfasında.</div>` : ''}
      <div class="inline" style="margin:10px 0"><button class="btn" data-p="vergi-excel" data-v="${esc(sec)}">Excel’i indir</button>${secD ? durumSec(secD) : ''}${gorevBtn('fis', true)}${refresh}</div>
      ${uygun.length ? `<div class="list">${uygun.map(satir).join('')}</div>` : '<div class="empty">Bu dönemde henüz uygun fiş yok. Fişlerini “Fiş ve ekstre”den yükleyip işlettiğinde buraya düşer.</div>'}
      ${red.length ? `<details class="ulke"><summary><span class="ulke-ad">Geçersiz fişler</span><span class="ulke-net"></span><small>${red.length} fiş · neden yanında</small><i aria-hidden="true"></i></summary><div class="ulke-ic"><div class="list">${red.map(satir).join('')}</div></div></details>` : ''}
      <p class="note">Kaynak: Harcamalar tablosundaki “Vergi iadesi” ve “Vergi dönemleri” sayfaları. Fişler işlenirken 부가세, işyeri vergi numarası ve uygunluk otomatik doldurulur.</p>`;
  }
  document.addEventListener('change', async e => {
    const s = e.target.closest('select[data-vergi-durum]'); if (!s) return;
    try { const W = await loadVergi(true); await write(IDS.fin, cellsFor('Vergi dönemleri', W.D.h, +s.dataset.vergiDurum, { 'Durum': s.value })); STATE.vergi = null; toast('Dönem durumu: ' + s.value); rerender(); }
    catch (err) { toast('Kaydedilemedi: ' + (err.message || err)); }
  });
  async function viewFinans(section) {
    let heading = section === 'analiz' ? '' : '<h1>DEFTERDAR</h1>';
    if (section === 'onay') section = 'hesaplar';
    const archive = window.TAMGA.bankStatement;
    if (section === 'duzenli' || (section === 'harcamalar' && archive?.selectedSubscriptionRoute())) {
      // 2.28: önce üç sınıflı düzenli ödeme listesi; ekstre aktarımı ve eski kayıtlar altta, kapalı
      return heading + '<h2>Düzenli ödemeler</h2>' + (window.TAMGA.duzenliListe?.panel() || '') + (archive?.panel('payments') || '') + autoPaymentPanel(STATE.fin);
    }
    const statement = section === 'harcamalar' ? archive?.panel() || '' : '';
    const paymentsLink = '<button type="button" class="btn ghost" data-go="finans/duzenli">Düzenli ödemeleri aç</button>';
    const refresh = '<button class="btn ghost" data-p="refresh-fin">Yenile</button>';
    const source = '<p class="note">Kaynak: Google Drive’daki Harcamalar tablosu.</p>';
    if (section !== 'hesaplar') STATE.kartAc = null;
    if (section === 'vergi') return viewVergi(heading, refresh);
    if (section === 'fisler') return viewFisler();
    if (section === 'iade') {
      const info = await vatBlock();
      let F = null; try { F = await loadFin(); } catch (e) { }
      const refunds = F ? pendingRefunds(F) : [];
      return heading + '<h2>Geri ödemeler</h2>' + (refunds.length ? `<h3>Beklenen iadeler</h3><div class="list">${refunds.map(incRow).join('')}</div>` : '') +
        (info || '<div class="empty">Vergi iadesi tablosu açılamadı.</div>') + refresh;
    }
    let F;
    try { F = await loadFin(); }
    catch (e) { return heading + (section === 'harcamalar' ? paymentsLink + statement : '') + errCard(e); }
    if (section === 'analiz') return spendCharts(F);
    if (section === 'odemeler' || section === 'buay') {
      const queue = await loadOnay().catch(() => null);
      try { F = { ...F, goals: { ...F.goals, ...await loadBalanceSettings() } }; }
      catch (error) { heading += `<p class="small">Gelir ayarları okunamadı. ${esc(error.message)}</p>`; }
      return heading + monthBalance(F) + closingBlock(F, queue) + viewBuAy(F) + refresh;
    }
    const sumBy = (cur, credit) => F.cards.filter(c => c['Para birimi'] === cur && (c['Tür'] === 'Kredi kartı') === credit && c['Güncel bakiye / borç (tahmini)'] !== '').reduce((t, c) => t + (+c['Güncel bakiye / borç (tahmini)'] || 0), 0);
    const block = (title, cur) => { const bal = sumBy(cur, false), debt = sumBy(cur, true); return `<div class="cblock"><h3>${title}</h3><div class="crow"><span>Hesaplardaki bakiye</span><b>${money(bal, cur)}</b></div><div class="crow"><span>Kredi kartı borcu</span><b class="${debt > 0 ? 'neg' : ''}">${debt > 0 ? '−' : ''}${money(debt, cur)}</b></div><div class="crow tot"><span>Net</span><b class="${bal - debt < 0 ? 'neg' : 'pos'}">${money(bal - debt, cur)}</b></div></div>`; };
    if (section === 'harcamalar') {
      const sel = STATE.spendMonth || 0, rows = spendIn(F, monthStart(sel));
      const id = new URLSearchParams(location.hash.split('?')[1]).get('harcama');
      const selected = F.exp.find(x => x.id && x.id === id);
      const prefs = expenseDisplay();
      const expenseRow = x => `<div class="fcard noimg fin-hareket-logo">${merchantLogo(magazaOf(x).k, prefs)}<div class="fb"><b>${esc(x['Açıklama / işyeri'] || x['Kategori'])}${taksitRozet(x['Taksit'])}</b><small>${esc([x.d.toLocaleDateString('tr-TR'), displayCategory(x, prefs), x['Kart / hesap']].filter(Boolean).join(' · '))}</small>${x['Kontrol'] ? `<small class="neg">⚠ ${esc(x['Kontrol'])}</small>` : ''}</div><div class="fv"><b>${money(x['Tutar (kart para birimi)'], x['Para birimi'])}</b>${x['Para birimi'] !== 'KRW' ? `<small>≈ ${money(krwOf(x, F), 'KRW')}</small>` : ''}</div></div>`;
      if (selected) setTimeout(() => document.getElementById('mod20-expense')?.focus(), 30);
      if (STATE.expFocus && STATE.form === 'exp') {
        STATE.expFocus = false;
        requestAnimationFrame(() => document.querySelector('form[data-form=exp]')?.focus());
      }
      const focus = selected ? `<section class="card mod20-selected" id="mod20-expense" tabindex="-1"><h3>Seçilen harcama</h3>${expenseRow(selected)}</section>` : '';
      const date = monthStart(sel), month = ymd(date).slice(0, 7);
      const all = F.exp.filter(x => ymd(x.d).startsWith(month));
      const rest = all.slice(30);
      const ledger = (await loadOnay().catch(() => null))?.hareket.filter(x => x['Durum'] === 'Onaylandı' && ymd(x.d).startsWith(month)) || [];
      return heading + '<h2>Harcamalar</h2>' + `<div class="inline" style="margin:12px 0"><button class="btn" data-p="form-exp">+ Harcama (BÖRÜ)</button>${refresh}</div>${STATE.form === 'exp' ? expForm(F) : ''}` + focus + monthPicker(sel) + paymentsLink + statement + spendCharts(F, false) + magazaGrafik(F) +
        `<section class="mod20-expense-list"><h3>Hesap hareketleri <small>${monthLabel(date)}</small></h3>${merchantEditor([...all, ...ledger.map(x => ({ 'Açıklama / işyeri': x['Açıklama'] || x['Tür'] }))].map(magazaOf), 'movements')}${all.length ? `<div class="list">${all.slice(0, 30).map(expenseRow).join('')}</div>${rest.length ? `<details class="card"><summary>Diğer ${rest.length} harcama</summary><div class="list">${rest.map(expenseRow).join('')}</div></details>` : ''}` : '<div class="empty">Bu ay kayıtlı harcama yok.</div>'}</section>` +
        (ledger.length ? `<details class="card"><summary>Onaylı hesap işlemleri · ${ledger.length}</summary><div class="list">${ledger.slice(0, 30).map(x => `<div class="fcard noimg fin-hareket-logo">${merchantLogo(magazaOf({ 'Açıklama / işyeri': x['Açıklama'] || x['Tür'] }).k, prefs)}<div class="fb"><b>${esc(x['Açıklama'] || x['Tür'])}</b><small>${esc([trDate(ymd(x.d)), x['Tür']].filter(Boolean).join(' · '))}</small></div><div class="fv"><b>${money(tradeAmount(x['Tutar']), x['Para birimi'])}</b></div></div>`).join('')}</div></details>` : '') +
        '<button type="button" class="btn ghost" data-go="finans/hesaplar">Hesaplar ve hareketleri aç</button>' + budgetBlock(F, rows, false) + source;
    }
    // hesaplar
    if (STATE.kartAc) return heading + await kartDetay(F, STATE.kartAc);
    const netT = sumBy('TRY', false) - sumBy('TRY', true), netK = sumBy('KRW', false) - sumBy('KRW', true), netU = sumBy('USD', false) - sumBy('USD', true);
    const allK = netK + netT * (F.tryKrw || 0) + netU * (F.usdKrw || 0);
    let ulkeEk = null;
    const ulke = (u, cur, sym, open) => { const bal = sumBy(cur, false), debt = sumBy(cur, true), cards = F.cards.filter(c => c['Ülke'] === u);
      return `<details class="ulke" data-ulke="${u}"${open ? ' open' : ''}><summary><span class="ulke-ad">${u}</span><span class="ulke-net ${bal - debt < 0 ? 'neg' : 'pos'}">${money(bal - debt, cur)}</span><small>${cards.length} hesap ve kart</small><i aria-hidden="true"></i></summary>
        <div class="ulke-ic">${block(u + ' (' + sym + ')', cur)}${ulkeEk?.[u] || ''}<div class="list">${cards.map(cardRow).join('')}</div></div></details>`; };
    // 2.45 · Birikim: Kartlar › Tür = "Birikim hesabı" olan hesaplar (ör. dolar hesabı). Net toplama dahildir; ayrıca gösterilir.
    const kurK = (v, cur) => cur === 'KRW' ? v : cur === 'USD' ? v * (F.usdKrw || 0) : cur === 'TRY' ? v * (F.tryKrw || 0) : 0;
    const birikimler = F.cards.filter(c => c['Tür'] === 'Birikim hesabı' && c['Güncel bakiye / borç (tahmini)'] !== '' && c['Durum'] !== 'Kapalı');
    const birK = birikimler.reduce((t, c) => t + kurK(+c['Güncel bakiye / borç (tahmini)'] || 0, c['Para birimi']), 0);
    const ucPara = krw => [money(krw, 'KRW'), F.usdKrw ? fmtUsd(krw / F.usdKrw) : '', F.tryKrw ? money(krw / F.tryKrw, 'TRY') : ''].filter(Boolean);
    const SIMGE = {
      terazi: '<path d="M12 4v16M5 20h14M4 8h16M7 8l-3 6a3 3 0 0 0 6 0zM17 8l-3 6a3 3 0 0 0 6 0zM12 4l-1-1h2z"/>',
      cuzdan: '<path d="M4 7h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H4zM4 7l2-3h10l1 3M16 13h2"/>',
      kasa: '<path d="M4 5h16v14H4zM8 19v2M16 19v2"/><circle cx="12" cy="12" r="3.2"/><path d="M12 8.8V7M15.2 12H17"/>',
    };
    const svg = k => `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${SIMGE[k]}</svg>`;
    const birikimBlok = u => { const bu = birikimler.filter(c => c['Ülke'] === u); if (!bu.length) return '';
      return `<div class="cblock birikim-blok"><h3><span class="bb-ikon">${svg('kasa')}</span>Birikim</h3>${bu.map(c => { const v = +c['Güncel bakiye / borç (tahmini)'] || 0, k = kurK(v, c['Para birimi']);
        return `<div class="bb-satir"><span>${esc(c['Kart / hesap'])}</span><b>${money(v, c['Para birimi'])}</b><small>${[c['Para birimi'] !== 'KRW' ? money(k, 'KRW') : '', c['Para birimi'] !== 'USD' && F.usdKrw ? fmtUsd(k / F.usdKrw) : '', c['Para birimi'] !== 'TRY' && F.tryKrw ? money(k / F.tryKrw, 'TRY') : ''].filter(Boolean).map(x => '≈ ' + x).join(' · ')}</small></div>`; }).join('')}</div>`; };
    ulkeEk = { Kore: birikimBlok('Kore'), Türkiye: birikimBlok('Türkiye') };
    const grp = ulke('Kore', 'KRW', '₩', true) + ulke('Türkiye', 'TRY', '₺', false);
    let O = null; try { O = await loadOnay(); } catch (e) { }
    const kuyruk = O && O.bekleyen.length ? `<h2>Onay bekleyenler <span class="sayi">${O.bekleyen.length}</span></h2><p class="small mute">Fiş ve ekstrelerden okunanlar; onaylayınca hesaplara işlenir.</p>${topluKart(F, O)}${O.bekleyen.map(x => onayKalem(F, { ...x, _es: eslesme(F, O, x) })).join('')}` : '';
    const son = O ? O.hareket.filter(x => x['Durum'] === 'Onaylandı').slice(0, 20) : [];
    const sonHtml = son.length ? `<details class="ulke"><summary><span class="ulke-ad">Son hareketler</span><span class="ulke-net"></span><small>${son.length} onaylı hareket · gelen, ödeme, transfer</small><i aria-hidden="true"></i></summary><div class="ulke-ic"><div class="list">${son.map(x => `<div class="fcard noimg"><div class="fb"><b>${esc(x['Açıklama'])}</b><small>${esc([x.d && x.d.toLocaleDateString('tr-TR'), x['Tür'], [x['Kaynak hesap'], x['Hedef hesap']].filter(Boolean).join(' → ')].filter(Boolean).join(' · '))}</small></div><div class="fv"><b>${money(+String(x['Tutar']).replace(',', '.') || 0, x['Para birimi'])}</b><button class="chip" data-p="hareket-iptal" data-v="${x._row}">Geri al</button></div></div>`).join('')}</div></div></details>` : '';
    const detN = detayBekleyen(F).length;
    const detBant = detN ? `<button type="button" class="card onay-bant detay-bant" data-go="finans/fisler"><b>${detN} harcamanın fiş detayı eksik</b><small>Fişlerini ekle; Claude kalemleri kategorilere dağıtsın. Tutarlar tekrar eklenmez.</small></button>` : '';
    return heading + '<h2>Hesaplar ve hareketler</h2>' + kuyruk + detBant +
      `<section class="card hesap-ozet" aria-label="Hesaplardaki toplam net">
        <div class="ho-bas"><span class="ho-ikon">${svg('terazi')}</span><div><b>Hesaplardaki toplam net</b><small>Bütün hesaplar · kart borçları düşülmüş</small></div></div>
        <div class="ho-tutar ${allK < 0 ? 'neg' : 'pos'}">${money(allK, 'KRW')}</div>
        <div class="ho-doviz">${ucPara(allK).slice(1).map(x => `<span>${x}</span>`).join('')}</div>
        ${birikimler.length ? `<div class="ho-satirlar">
          <div class="ho-satir"><span class="ho-mini">${svg('cuzdan')}</span><span class="ho-ad">Kullanılabilir net<small>birikim hariç</small></span><b class="${allK - birK < 0 ? 'neg' : ''}">${money(allK - birK, 'KRW')}</b></div>
          <div class="ho-satir ho-birikim"><span class="ho-mini">${svg('kasa')}</span><span class="ho-ad">Birikim<small>${esc(birikimler.map(c => c['Kart / hesap']).join(', '))}</small></span></div>
          <div class="ho-uc">${ucPara(birK).map(x => `<span>${x}</span>`).join('')}</div>
        </div>` : ''}
        <p class="ho-kur">Kurlar: 1 $ = ${fmt(F.usdKrw)} ₩ · 1 ₺ = ${fmt(F.tryKrw, 2)} ₩${F.usdTry ? ' · 1 $ = ' + fmt(F.usdTry, 2) + ' ₺' : ''}</p>
      </section>
      <div class="inline" style="margin:12px 0">${gorevBtn('fis', true)}<button class="btn" data-p="form-hareket">+ Hareket</button><button class="btn ghost" data-p="form-bal">+ Bakiye</button>${refresh}</div>
      ${STATE.form === 'hareket' ? onayForm(F, { 'Tür': 'Kart ödemesi', d: new Date(), 'Para birimi': 'KRW' }, 'hareket') : ''}${STATE.form === 'bal' ? balForm(F) : ''}
      <p class="small mute">Bir karta ya da hesaba dokun: hareketleri, bakiye özeti ve düzeltme orada.</p>${grp}${sonHtml}` + source;
  }
  // ---------- DEFTERDAR · Alışveriş yerleri ----------
  const MAGAZA = [
    [/coupang ?eats|쿠팡이츠/i, 'coupangeats', 'Coupang Eats'], [/costco|코스트코/i, 'costco', 'Costco'], [/coupang|쿠팡/i, 'coupang', 'Coupang'], [/nespresso|네스프레소/i, 'nespresso', 'Nespresso'],
    [/7.?eleven|세븐일레븐/i, 'seveneleven', '7-Eleven'], [/gs25/i, 'gs25', 'GS25'], [/\bcu\b|씨유/i, 'cu', 'CU'], [/starbucks|스타벅스/i, 'starbucks', 'Starbucks'], [/paul ?bassett|폴바셋/i, 'paulbassett', 'Paul Bassett'],
    [/e-?mart|이마트/i, 'emart', 'E-mart'], [/homeplus|홈플러스/i, 'homeplus', 'Homeplus'], [/lotte ?mart|롯데마트/i, 'lottemart', 'Lotte Mart'], [/olive ?young|올리브영/i, 'oliveyoung', 'Olive Young'],
    [/daiso|다이소/i, 'daiso', 'Daiso'], [/sk ?(enerji|energy)|sk에너지/i, 'skenerji', 'SK Enerji'], [/gs ?caltex|gs칼텍스/i, 'gscaltex', 'GS Caltex'], [/s-?oil|에쓰오일/i, 'soil', 'S-OIL'],
    [/t-?money|티머니/i, 'tmoney', 'T-money'], [/toss|토스/i, 'toss', 'Toss Pay'], [/kakao ?t\b|카카오 ?t/i, 'kakaot', 'Kakao T'], [/baemin|배달의민족/i, 'baemin', 'Baemin'], [/ikea|이케아/i, 'ikea', 'IKEA'],
    [/uniqlo|유니클로/i, 'uniqlo', 'Uniqlo'], [/mcdonald|맥도날드/i, 'mcdonalds', "McDonald's"], [/burger ?king|버거킹/i, 'burgerking', 'Burger King'], [/\bkfc\b/i, 'kfc', 'KFC'],
    [/partner food/i, 'partnerfood', 'Partner Food'], [/salam/i, 'salam', 'Salam Express'], [/foreign food/i, 'foreignfood', 'Foreign Food Mart'], [/cleantopia|크린토피아/i, 'cleantopia', 'Cleantopia'],
  ];
  const expenseIcons = {
    market: ['Market', 'M3 10h18l-2 9H5zM7 10l4-6m6 6-4-6m-4 9v3m6-3v3'],
    food: ['Yeme içme', 'M5 3v7a3 3 0 0 0 6 0V3M8 3v18m11 0V3c-3 1-4 5-4 9h4'],
    car: ['Araç ve yakıt', 'M3 16v-5l3-5h12l3 5v5zM3 16v3m18-3v3M3 11h18M7 14h1m8 0h1'],
    transport: ['Toplu taşıma', 'M6 3h12a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2zm-2 8h16M8 14h.1m7.9 0h.1M8 17l-3 4m11-4 3 4'],
    home: ['Ev ve kira', 'M2 11 12 3l10 8M5 9v12h14V9m-9 12v-7h4v7'],
    health: ['Sağlık', 'M12 21 4 13a5 5 0 0 1 8-6 5 5 0 0 1 8 6zM7 12h3l2-3 2 5 1-2h2'],
    travel: ['Seyahat', 'M3 13l7-3 1-6q1-3 2 0l1 6 7 3v2l-7-1-1 4 2 2v1h-6v-1l2-2-1-4-7 1z'],
    education: ['Eğitim', 'M2 9l10-5 10 5-10 5zM5 11v5q7 6 14 0v-5m3-2v7'],
    gift: ['Hediye', 'M3 9h18v4H3zm2 4v8h14v-8M12 9v12M12 9C4 9 5 2 9 4q2 1 3 5c8 0 7-7 3-5q-2 1-3 5'],
    coffee: ['Kahve', 'M4 9h12v6a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5zm12 1h2a3 3 0 0 1 0 6h-2M7 3v3m5-3v3M2 22h19'],
    utilities: ['Fatura ve enerji', 'M13 2 4 14h7l-1 8 10-12h-7z'],
    clothes: ['Giyim', 'M8 4 3 7l2 5 3-1v9h8v-9l3 1 2-5-5-3q-4 5-8 0z'],
    tech: ['Teknoloji', 'M3 4h18v12H3zm6 17h6m-3-5v5'],
    care: ['Kişisel bakım', 'M9 5h6m-3 0V2h5m-8 6h6a3 3 0 0 1 3 3v10H6V11a3 3 0 0 1 3-3zm-3 6h12'],
    sport: ['Spor', 'M8 11h8v2H8zM4 7h4v10H4zm-2 3h2v4H2zm14-3h4v10h-4zm4 3h2v4h-2z'],
    leisure: ['Eğlence ve kültür', 'M3 6h18v4a2 2 0 0 0 0 4v4H3v-4a2 2 0 0 0 0-4zm11 1v2m0 2v2m0 2v2'],
    subscription: ['Abonelik', 'M4 9h14l-3-3m3 3-3 3m5 3H6l3 3m-3-3 3-3'],
    finance: ['Finans ve sigorta', 'M4 8h15v12H4a2 2 0 0 1-2-2V8a3 3 0 0 1 3-3h12v3m2 5h-5v3h5'],
    other: ['Diğer', 'M3 3h6v6H3zm12 0h6v6h-6zM3 15h6v6H3zm12 3h6m-3-3v6'],
  };
  const KATEGORI_3B = Object.fromEntries([...['market', 'food', 'car', 'transport', 'coffee', 'utilities', 'clothes', 'tech', 'care', 'sport', 'leisure', 'gift', 'other', 'health']
    .map(k => [k, `img/harcama/${k}.webp`]), ['home', 'img/odeme/ev.webp'], ['subscription', 'img/odeme/abonelik.webp'], ['finance', 'img/odeme/sigorta.webp'],
    ['travel', 'img/yurt/yurtdisi.webp'], ['education', 'img/yurt/ogrenim.webp']]);
  const legacyExpenseIcons = { '◈': 'other', '🛒': 'market', '🍽': 'food', '🚘': 'car', '🏠': 'home', '✚': 'health', '✈': 'travel', '🎓': 'education', '🎁': 'gift', '☕': 'coffee', '⚡': 'utilities' };
  const expenseIconRules = [
    [/saglik|eczane|ilac|doktor|hastane|disci/, 'health'],
    [/kahve|\bkafe\b|cafe/, 'coffee'],
    [/market|gida|manav|supermarket|bakkal/, 'market'],
    [/yemek|restoran|lokanta|restaurant|yeme icme/, 'food'],
    [/arac|yakit|benzin|otopark|otomobil/, 'car'],
    [/ulasim|taksi|metro|otobus|toplu tasima/, 'transport'],
    [/seyahat|ucak|tatil|otel|konaklama/, 'travel'],
    [/fatura|elektrik|dogalgaz|internet|\bsu\b|enerji/, 'utilities'],
    [/esya|elektronik/, 'tech'],
    [/\bev\b|kira|konut|mobilya|aidat/, 'home'],
    [/egitim|okul|kurs|universite|kitap/, 'education'],
    [/hediye|bagis/, 'gift'],
    [/giyim|ayakkabi|tekstil|kiyafet/, 'clothes'],
    [/teknoloji|elektronik|bilgisayar/, 'tech'],
    [/kisisel|bakim|kuafor|kozmetik|temizlik/, 'care'],
    [/spor|fitness/, 'sport'],
    [/eglence|kultur|sinema|konser|tiyatro|hobi/, 'leisure'],
    [/abonelik|dijital|yazilim/, 'subscription'],
    [/sigorta|vergi|banka|finans|kredi/, 'finance'],
  ];
  const expenseDisplayKey = 'tamga:harcamalar:gorsel:v1';
  function expenseDisplay() {
    try { return JSON.parse(localStorage.getItem(expenseDisplayKey)) || {}; } catch { return {}; }
  }
  function saveExpenseDisplay(data) {
    try { localStorage.setItem(expenseDisplayKey, JSON.stringify(data)); }
    catch { throw Error('Cihazda yer kalmadı. Kullanılmayan bir logoyu kaldırıp yeniden dene.'); }
  }
  function displayCategory(row, prefs = expenseDisplay()) {
    return (row.id && prefs.classifications?.[row.id]) || String(row['Kategori'] || 'Diğer');
  }
  function categoryIcon(name, prefs) {
    const selected = prefs.icons?.[name];
    const normalized = modelKey(name);
    const preset = expenseIconRules.find(([pattern]) => pattern.test(normalized))?.[1] || 'other';
    const icon = Object.hasOwn(expenseIcons, selected) ? selected : Object.hasOwn(legacyExpenseIcons, selected) ? legacyExpenseIcons[selected] : preset;
    // 2.22: gerçekçi 3B simgeler (img/harcama, img/odeme, img/yurt); çizgi simge yalnız yedek
    const src = KATEGORI_3B[icon];
    if (src) return `<img class="sp-kategori-isaret" data-icon="${icon}" src="${src}" alt="" width="24" height="24" loading="lazy" decoding="async">`;
    return `<svg class="sp-kategori-isaret" data-icon="${icon}" aria-hidden="true" width="22" height="22" viewBox="0 0 24 24"><path d="${expenseIcons[icon][1]}" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
  }
  function merchantLogo(key, prefs = expenseDisplay()) {
    const logo = prefs.logos?.[key];
    if (isLocalWebp(logo)) return localLogo(logo);
    return `<span class="mg-logo">${window.TAMGA?.logo?.(key, 34) || ''}</span>`;
  }
  const isLocalWebp = value => typeof value === 'string' && /^data:image\/webp;base64,[\w+/]+={0,2}$/.test(value);
  const localLogo = value => `<span class="mg-logo"><img src="${esc(value)}" alt="" width="34" height="34"></span>`;
  function merchantEditor(entries, location) {
    const items = new Map(entries.map(row => [row.k, row.ad]));
    if (!items.size) return '';
    return `<details class="card fin-merchant-edit"><summary>İşletme logoları</summary><form data-form="merchant-logo">
      <label for="fin-merchant-${location}">İşletme</label><select id="fin-merchant-${location}" name="merchant" required>${[...items].sort(([, a],[, b]) => a.localeCompare(b, 'tr')).map(([k, ad]) => `<option value="${esc(k)}">${esc(ad)}</option>`).join('')}</select>
      <label>Görsel <input name="logo" type="file" accept="image/png,image/jpeg,image/webp"></label>
      <div class="inline"><button class="btn" type="submit" name="save">Logoyu kaydet</button><button class="btn ghost" type="submit" name="remove">Logoyu kaldır</button></div>
      <small>Logolar bu cihazda saklanır.</small></form></details>`;
  }
  async function readLocalLogo(file) {
    if (!file || !['image/png', 'image/jpeg', 'image/webp'].includes(file.type) || file.size > 8 * 1024 * 1024) throw Error('8 MB altında PNG, JPEG veya WebP görseli seç.');
    const picture = await createImageBitmap(file).catch(() => { throw Error('Logo açılamadı.'); });
    try {
      const canvas = document.createElement('canvas'); canvas.width = canvas.height = 160;
      const scale = 160 / Math.max(picture.width, picture.height);
      const width = picture.width * scale, height = picture.height * scale;
      canvas.getContext('2d').drawImage(picture, (160 - width) / 2, (160 - height) / 2, width, height);
      const image = canvas.toDataURL('image/webp', 0.82);
      if (!isLocalWebp(image)) throw Error('Bu cihaz WebP logosu oluşturamadı.');
      return image;
    } finally { picture.close(); }
  }
  async function saveMerchantLogo(form, remove) {
    const key = form.elements.merchant.value;
    const prefs = expenseDisplay();
    const logos = { ...prefs.logos };
    if (remove) delete logos[key];
    else logos[key] = await readLocalLogo(form.elements.logo.files[0]);
    saveExpenseDisplay({ ...prefs, logos });
    toast(remove ? 'Logo kaldırıldı' : 'Logo kaydedildi');
  }
  function expenseCategories(F, rows, prefs = expenseDisplay()) {
    return [...new Set([...F.cats, ...rows.map(row => displayCategory(row, prefs)), ...Object.keys(prefs.icons || {})])]
      .filter(name => name && name !== 'Para transferi').sort((a,b) => a.localeCompare(b, 'tr'));
  }
  function expenseClassEditor(F, rows, prefs) {
    const choices = expenseCategories(F, rows, prefs);
    const editable = rows.filter(row => row.id);
    return `<details class="card fin-merchant-edit"><summary>Harcama sınıflarını düzenle</summary>
      <form data-form="expense-icon"><label>Sınıf adı <input name="category" maxlength="60" required list="fin-category-list"></label>
        <datalist id="fin-category-list">${choices.map(name => `<option value="${esc(name)}"></option>`).join('')}</datalist>
        <label>Simge <select name="icon">${Object.entries(expenseIcons).map(([key, [label]]) => `<option value="${key}">${label}</option>`).join('')}</select></label>
        <button type="submit" class="btn">Sınıfı kaydet</button></form>
      ${editable.length && choices.length ? `<form data-form="expense-classification">
        <label>Harcama <select name="expense" required>${editable.map(row => `<option value="${esc(row.id)}">${esc(trDate(ymd(row.d)) + ' · ' + (row['Açıklama / işyeri'] || row['Kategori'] || 'Harcama').slice(0,75))}</option>`).join('')}</select></label>
        <label>Yeni sınıf <select name="category"><option value="">Kayıttaki sınıf</option>${choices.map(name => `<option>${esc(name)}</option>`).join('')}</select></label>
        <button type="submit" class="btn">Sınıfı uygula</button></form>` : ''}
      <small>Grafik için yapılan bu düzenlemeler bu cihazda saklanır.</small></details>`;
  }
  function saveExpenseClassification(form) {
    const prefs = expenseDisplay(), category = form.elements.category.value.trim();
    if (form.dataset.form === 'expense-icon') {
      const icon = form.elements.icon.value;
      if (!category || category === 'Para transferi' || !Object.hasOwn(expenseIcons, icon)) throw Error('Bir sınıf adı ve simge seç.');
      saveExpenseDisplay({ ...prefs, icons: { ...prefs.icons, [category]: icon } });
    } else {
      const expense = form.elements.expense.value;
      if (!STATE.fin?.exp.some(row => row.id === expense)) throw Error('Harcama bulunamadı.');
      const classifications = { ...prefs.classifications };
      if (category) classifications[expense] = category;
      else delete classifications[expense];
      saveExpenseDisplay({ ...prefs, classifications });
    }
    toast('Sınıf kaydedildi');
  }
  function magazaOf(x) {
    const t = (x['Açıklama / işyeri'] || '').trim();
    for (const [re, k, ad] of MAGAZA) if (re.test(t)) return { k, ad };
    let ad = t.replace(/\s*\(.*\)\s*$/, '').replace(/\s+(ödemesi|toplamı?)\b.*$/i, '').trim() || x['Kategori'] || 'Diğer';
    const p = /\(([^)]+)\)/.exec(t); if (/[\uac00-\ud7a3]/.test(ad) && p) ad = p[1];
    return { k: 'ad:' + ad.toLocaleLowerCase('tr').normalize('NFC'), ad };
  }
  function magazaGrafik(F) {
    const don = STATE.magDon || 'ay', now = new Date();
    const bas = don === 'ay' ? new Date(now.getFullYear(), now.getMonth(), 1) : don === '3ay' ? new Date(now.getFullYear(), now.getMonth() - 2, 1) : new Date(now.getFullYear(), 0, 1);
    const rows = F.exp.filter(x => x.d >= bas && x['Kategori'] !== 'Para transferi' && !/toplam/i.test(x['Açıklama / işyeri'] || ''));
    const M = Object.create(null), prefs = expenseDisplay();
    rows.forEach(x => { const m = magazaOf(x), v = krwOf(x, F) || 0; const o = M[m.k] || (M[m.k] = { ...m, v: 0, n: 0, cat: Object.create(null) }); o.v += v; o.n++; const category = displayCategory(x, prefs); o.cat[category] = (o.cat[category] || 0) + v; });
    const L = Object.values(M).sort((a, b) => b.v - a.v), top = L.slice(0, 10), kalan = L.slice(10), max = top[0] ? top[0].v : 1, tum = L.reduce((t, o) => t + o.v, 0);
    const ct = Object.create(null); rows.forEach(x => { const c = displayCategory(x, prefs); ct[c] = (ct[c] || 0) + (krwOf(x, F) || 0); }); const cats = Object.keys(ct).sort((a, b) => ct[b] - ct[a]), renk = c => PAL[cats.indexOf(c) % PAL.length];
    const satir = o => `<div class="mg-s">${merchantLogo(o.k, prefs)}<div class="mg-m"><div class="mg-ust"><b>${esc(o.ad)}</b><span>${money(o.v, 'KRW')}</span></div>
      <div class="mg-bar" style="width:${Math.max(4, o.v / max * 100)}%">${Object.entries(o.cat).sort((a, b) => b[1] - a[1]).map(([c, v]) => `<i style="flex:${v};background:${renk(c)}" title="${esc(c)} ${fmt(v)}"></i>`).join('')}</div>
      <small>${o.n} işlem · %${fmt(o.v / (tum || 1) * 100, 1)}${Object.keys(o.cat).length > 1 ? ' · ' + Object.entries(o.cat).sort((a, b) => b[1] - a[1]).map(([c, v]) => `${esc(c)} ${fmt(v)}`).join(', ') : ' · ' + esc(Object.keys(o.cat)[0])}</small></div></div>`;
    return `<h2>Alışveriş yerleri</h2>${merchantEditor(L, 'stores')}<div class="chips" style="margin:4px 0 8px">${[['ay', 'Bu ay'], ['3ay', 'Son 3 ay'], ['yil', 'Bu yıl']].map(([k, ad]) => `<button class="chip${don === k ? ' on' : ''}" data-p="magd" data-v="${k}">${ad}</button>`).join('')}</div>
      ${top.length ? `<div class="card mg">${top.map(satir).join('')}${kalan.length ? `<p class="small mute" style="margin:8px 0 0">Diğer ${kalan.length} yer: ${money(kalan.reduce((t, o) => t + o.v, 0), 'KRW')}</p>` : ''}
      <div class="mg-lej">${cats.map(c => `<span><i style="background:${renk(c)}"></i>${esc(c)}</span>`).join('')}</div></div>
      <p class="small mute">Çubuk renkleri o yerdeki harcamanın kategorilere dağılımı (fiş detayı girildikçe netleşir). Toplam olarak girilmiş satırlar dışarıda tutuldu.</p>` : '<div class="empty">Bu dönemde harcama yok.</div>'}`;
  }
  const PAL = ['#1f9e8f', '#d7141e', '#2f6db5', '#e0a100', '#178a4c', '#8a4fbf', '#e2627d', '#5a8f9e', '#a86b2d', '#7a7a74'];
  function spendCharts(F, showMonths = true) {
    const sel = STATE.spendMonth || 0;
    const inM = spendIn(F, monthStart(sel)), prefs = expenseDisplay();
    const part = (cur, label) => {
      const rows = inM.filter(x => x['Para birimi'] === cur);
      const by = Object.create(null); rows.forEach(x => { const k = displayCategory(x, prefs); by[k] = (by[k] || 0) + (+x['Tutar (kart para birimi)'] || 0); });
      const list = Object.entries(by).sort((a, b) => b[1] - a[1]); const tot = list.reduce((t, [, v]) => t + v, 0);
      if (!tot) return `<div class="spend"><h3>${label}</h3><p class="note">Bu ay kayıtlı harcama yok.</p></div>`;
      let acc = 0; const stops = list.map(([, v], i) => { const a = acc / tot * 360; acc += v; return `${PAL[i % PAL.length]} ${a}deg ${acc / tot * 360}deg`; }).join(',');
      const totalText = unitMoney(tot, cur);
      return `<div class="spend"><h3>${label}</h3><div class="sp-top"><div class="donut" style="background:conic-gradient(${stops});--toplam-yazi:${Math.min(15, 135 / totalText.length)}px"><span><b>${esc(totalText)}</b><small>toplam</small></span></div>
      <div class="sp-list">${list.map(([k, v], i) => `<div class="sp-row"><i style="background:${PAL[i % PAL.length]}"></i><span>${categoryIcon(k, prefs)}${esc(k)}</span><b>${Math.round(v / tot * 100)}%</b></div>`).join('')}</div></div>
      <div class="sp-bars">${list.map(([k, v], i) => `<div class="sp-bar"><span>${categoryIcon(k, prefs)}${esc(k)}</span><div><i style="width:${v / list[0][1] * 100}%;background:${PAL[i % PAL.length]}"></i></div><b>${money(v, cur)}</b></div>`).join('')}</div></div>`;
    };
    return `<h2>Harcama dağılımı</h2>${showMonths ? monthChips(sel) : ''}${expenseClassEditor(F, inM, prefs)}
    ${part('KRW', 'Kore (₩)')}${part('TRY', 'Türkiye (₺)')}
    <p class="note">Harcamalar kartın para biriminde, ülkelere göre ayrı gösterilir. Tek seferlik büyük kalemler (ör. hastane) oranları etkiler.</p>`;
  }
  const activeCards = F => F.cards.filter(c => c['Durum'] !== 'Kapalı');
  const autoPaymentKey = 'tamga:defterdar:otomatik-odemeler:v1';
  const autoPaymentCurrencies = { TRY: '₺ Türk lirası', KRW: '₩ Kore wonu', USD: '$ ABD doları', EUR: '€ Euro' };
  function autoPayments() {
    try {
      const saved = JSON.parse(localStorage.getItem(autoPaymentKey));
      return Array.isArray(saved) ? saved : [];
    } catch { return []; }
  }
  function autoPaymentPanel(F) {
    const payments = autoPayments().sort((a, b) => b.date.localeCompare(a.date));
    const edited = payments.find(payment => payment.id === STATE.autoPaymentEdit);
    const aliases = F ? activeCards(F).map(card => card['Kart / hesap']).filter(name => typeof name === 'string' && name.replace(/\D/g, '').length <= 4) : [];
    return `<details class="card fin-merchant-edit fin-auto-payments"${STATE.autoPaymentOpen ? ' open' : ''}>
      <summary>Elle kaydedilen otomatik ödemeler${payments.length ? ` · ${payments.length} kayıt` : ''}</summary>
      <form data-form="auto-payment">
        <label>Uygulama veya hizmet <input name="service" maxlength="80" required value="${esc(edited?.service)}" placeholder="Ör. müzik aboneliği"></label>
        <label>Ödeme tarihi <input name="date" type="date" required max="${ymd(new Date())}" value="${esc(edited?.date || ymd(new Date()))}"></label>
        <div class="sel2">
          <label>Tutar <input name="amount" inputmode="decimal" required maxlength="18" value="${edited ? esc(String(edited.amount).replace('.', ',')) : ''}"></label>
          <label>Para birimi <select name="currency">${Object.entries(autoPaymentCurrencies).map(([key, label]) => `<option value="${key}"${key === (edited?.currency || 'KRW') ? ' selected' : ''}>${label}</option>`).join('')}</select></label>
        </div>
        <label>Kart adı <input name="card" autocomplete="off" required maxlength="60" list="fin-auto-card-names" value="${esc(edited?.card)}" placeholder="Ör. günlük alışveriş kartı"></label>
        <datalist id="fin-auto-card-names">${[...new Set(aliases)].map(alias => `<option value="${esc(alias)}"></option>`).join('')}</datalist>
        <label>Logo (isteğe bağlı) <input name="logo" type="file" accept="image/png,image/jpeg,image/webp"></label>
        ${isLocalWebp(edited?.logo) ? `<div class="inline">${localLogo(edited.logo)}<label><input type="checkbox" name="clearLogo"> Mevcut logoyu kaldır</label></div>` : ''}
        <div class="inline"><button type="submit" class="btn">${edited ? 'Değişikliği kaydet' : 'Ödemeyi ekle'}</button>
        ${edited ? '<button type="button" class="btn ghost" data-p="auto-payment-edit">Vazgeç</button>' : ''}</div>
      </form>
      <small>Gerçekleşen ödemeler bu cihazda saklanır. Harcama toplamları mevcut hesap hareketlerinden hesaplanır.</small>
      <div class="list">${payments.map(payment => `<article class="fcard noimg fin-auto-payment">
        <div class="fin-auto-payment-name">
          ${isLocalWebp(payment.logo) ? localLogo(payment.logo) : ''}
          <div class="fb"><b>${esc(payment.service)}</b><small>${esc(trDate(payment.date))} · ${esc(payment.card)}</small></div>
        </div>
        <div class="fv"><b>${unitMoney(payment.amount, payment.currency)}</b></div>
        <div class="inline"><button type="button" class="chip" data-p="auto-payment-edit" data-v="${esc(payment.id)}">Düzenle</button>
        <button type="button" class="chip" data-p="auto-payment-delete" data-v="${esc(payment.id)}">Sil</button></div>
      </article>`).join('')}</div></details>`;
  }
  async function saveAutoPayment(form) {
    const payments = autoPayments(), service = form.elements.service.value.trim(), card = form.elements.card.value.trim();
    const dateInput = form.elements.date, date = dateInput.value;
    const amount = num(form.elements.amount.value), currency = form.elements.currency.value;
    if (!service || service.length > 80 || !card || card.length > 60) throw Error('Uygulama ve kart adını gir.');
    if (card.replace(/\D/g, '').length > 4 || /\d(?:[\s.-]*\d){11}/.test(service)) throw Error('Kart numarası yerine kartın takma adını yaz.');
    if (!date || !dateInput.validity.valid) throw Error('Geçerli bir ödeme tarihi gir.');
    if (!Number.isFinite(amount) || amount <= 0 || !Object.hasOwn(autoPaymentCurrencies, currency)
        || (currency === 'KRW' && !Number.isInteger(amount))) throw Error('Seçtiğin para birimine uygun bir tutar gir.');
    const id = STATE.autoPaymentEdit || crypto.randomUUID();
    const file = form.elements.logo.files[0];
    const previous = payments.find(item => item.id === id);
    const logo = file ? await readLocalLogo(file) : form.elements.clearLogo?.checked ? '' : previous?.logo || '';
    const payment = { id, service, date, amount, currency, card, logo };
    localStorage.setItem(autoPaymentKey, JSON.stringify([...payments.filter(item => item.id !== id), payment]));
    STATE.autoPaymentEdit = null;
    STATE.autoPaymentOpen = true;
    toast('Otomatik ödeme kaydedildi');
  }
  function expForm(F) {
    return `<form class="card pform" data-form="exp" tabindex="-1">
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


  // ---------- ARAÇ ----------
  const scripts = new Map();
  function loadScript(src, integrity) {
    if (!scripts.has(src)) {
      scripts.set(src, new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = src;
        script.integrity = integrity;
        script.crossOrigin = 'anonymous';
        script.onload = resolve;
        script.onerror = () => { scripts.delete(src); script.remove(); reject(Error('Yüklenemedi: ' + src)); };
        document.head.appendChild(script);
      }));
    }
    return scripts.get(src);
  }
  const loadCss = href => { if (!document.querySelector(`link[href="${href}"]`)) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = href; document.head.appendChild(l); } };
  async function loadCar(force, readToken = null) {
    if (STATE.car && !force) return STATE.car;
    const [a, y, g, l, ea, as] = await read(IDS.car, ['Araç!A1:C40', 'Yakıt!A1:AZ', 'Giderler!A1:I1001', 'Listeler!A1:A30', "'Eski araçlar'!A1:L40", "'Alım-satım'!A1:AA30"], 'UNFORMATTED_VALUE', readToken);
    const info = {}, infoRow = {}; a.slice(1).forEach((r, i) => { if (r[0]) { info[r[0]] = r[1] == null ? '' : r[1]; infoRow[r[0]] = i + 2; } });
    const Y = objs(y), G = objs(g);
    const fuel = Y.list.filter(o => typeof o['Tarih'] === 'number').map(o => ({ ...o, d: serialDate(o['Tarih']) })).sort((p, q) => p.d - q.d || (+p['Km sayacı'] || 0) - (+q['Km sayacı'] || 0));
    const exp = G.list.filter(o => typeof o['Tarih'] === 'number').map(o => ({ ...o, d: serialDate(o['Tarih']), next: typeof o['Sonraki tarih'] === 'number' ? serialDate(o['Sonraki tarih']) : null })).sort((p, q) => q.d - p.d);
    STATE.car = { info, infoRow, rows: a.length, Y, G, fuel, exp, old: objs(ea || []).list.filter(x => x['Marka']),
      trade: objs(as || []).list.filter(x => x['Araç']), types: l.slice(1).map(x => x[0]).filter(Boolean) };
    return STATE.car;
  }
  // Km okumaları tarih+km sırasıyla; geriye giden okuma uyarı üretir (sessizce yutulmaz).
  function kmUyarilari(fuel) {
    const ok = fuel.filter(f => +f['Km sayacı'] > 0);
    const out = [];
    for (let i = 1; i < ok.length; i++) {
      if (+ok[i]['Km sayacı'] < +ok[i - 1]['Km sayacı']) out.push(`${ok[i].d.toLocaleDateString('tr-TR')} tarihli ${fmt(ok[i]['Km sayacı'])} km, önceki ${fmt(ok[i - 1]['Km sayacı'])} km okumasından küçük`);
    }
    return out;
  }
  function consumption(fuel) { // tam depodan tam depoya L/100 km; bütün aralıkların km ağırlıklı ortalaması
    const full = fuel.filter(f => f['Tam depo'] === 'Evet' && +f['Km sayacı'] > 0);
    if (full.length < 2) return null;
    let kmTop = 0, litTop = 0, aralik = 0, atlanan = 0, son = null;
    for (let i = 1; i < full.length; i++) {
      const a = full[i - 1], b = full[i];
      const km = +b['Km sayacı'] - +a['Km sayacı'];
      // aralık: a'dan sonra (aynı günse km'si büyük olanlar) b'ye kadar; kısmi dolumlar litreye katılır
      const icinde = fuel.filter(f => f !== a && +f.d >= +a.d && +f.d <= +b.d && (+f.d > +a.d || +f['Km sayacı'] > +a['Km sayacı']) && (+f.d < +b.d || +f['Km sayacı'] <= +b['Km sayacı']));
      const eksik = icinde.some(f => !(+String(f['Litre'] || '').replace(',', '.') > 0));
      if (km <= 0 || eksik || !icinde.length) { atlanan++; continue; }
      const lit = icinde.reduce((t, f) => t + (+String(f['Litre']).replace(',', '.') || 0), 0);
      if (!(lit > 0)) { atlanan++; continue; }
      kmTop += km; litTop += lit; aralik++; son = { km, lit, d0: a.d, d: b.d, l100: lit / km * 100 };
    }
    if (!aralik) return null;
    return { l100: litTop / kmTop * 100, km: kmTop, lit: litTop, d0: son.d0, d: son.d, sonL100: son.l100, aralik, atlanan, uyari: kmUyarilari(fuel) };
  }
  // 2.59 GARAJ estetik: gerçekçi 3B ikon (garaj-estetik.css içinde gömülü şeffaf WebP)
  const gIkon = (ad, cls = '') => `<span class="g-ikon g-ikon-${ad}${cls ? ' ' + cls : ''}" aria-hidden="true"></span>`;
  const gBaslik = (ad, metin) => `<h2 class="g-baslik">${gIkon(ad)}<span>${metin}</span></h2>`;
  const gGiderIkon = tur => /sigorta|kasko/i.test(tur || '') ? 'sigorta-kalkan' : /otopark|park/i.test(tur || '') ? 'otopark' : /muayene|vergi|ruhsat/i.test(tur || '') ? 'takvim-hatirlatma' : /kart|ödeme|odeme/i.test(tur || '') ? 'kart-odeme' : 'bakim-anahtar';
  function trips() { try { return inApp() && window.Android.getTrips ? JSON.parse(window.Android.getTrips()) : []; } catch (e) { return []; } }
  function tripStatus() { try { return inApp() && window.Android.getTripStatus ? JSON.parse(window.Android.getTripStatus()) : null; } catch (e) { return null; } }
  window.bjkTripStatusChanged = () => {
    // Android dosya seçiciden dönünce de bu olay gelir. Araç geçmişi sürüş durumunu kullanmaz.
    if (!STATE.form && /^#arac(?:[/?]|$)/.test(location.hash) && !/^#arac\/gecmis(?:[/?]|$)/.test(location.hash)) rerender();
  };
  const periodStart = p => { const d = today0(); if (p === 'hafta') { const k = (d.getDay() + 6) % 7; d.setDate(d.getDate() - k); } else if (p === 'ay') d.setDate(1); return d; };
  function tripFuelRate(C, cons = C ? consumption(C.fuel) : null) {
    const info = C?.info || {};
    return [cons?.l100, info['Ortalama tüketim (son yakıttan beri)'], info["Ortalama tüketim (0 km'den beri)"]]
      .map(v => Number(String(v ?? '').replace(',', '.'))).find(v => Number.isFinite(v) && v > 0) ?? null;
  }
  function tripFuel(trip, fallback) {
    const rate = Number.isFinite(trip.fuelL100) && trip.fuelL100 > 0 ? trip.fuelL100 : fallback;
    return Number.isFinite(trip.km) && trip.km >= 0 && rate > 0 ? trip.km * rate / 100 : null;
  }
  const tripFuelLabel = litres => litres === null ? 'Ortalama tüketim gerekli' : fmt(litres, 2) + ' L';
  function tripFuelPanel(st, T, rate) {
    const live = st?.recording;
    const trip = live ? st : T.reduce((last, t) => !last || (t.end || t.start) > (last.end || last.start) ? t : last, null);
    if (!trip) return '';
    if (live && rate !== null) window.Android.setTripFuelRate?.(rate);
    const kmLabel = value => Number.isFinite(value) ? fmt(value, 1) + ' km' : 'GPS mesafesi bekleniyor';
    const route = location.hash;
    if (live) setTimeout(() => {
      const panel = document.querySelector('[data-trip-live]');
      if (!panel || panel.dataset.tripPolling || location.hash !== route) return;
      panel.dataset.tripPolling = '1';
      function update() {
        if (!panel.isConnected || location.hash !== route) return;
        const current = tripStatus();
        if (!current?.recording) return;
        if (!document.hidden) {
          panel.querySelector('[data-trip-litres]').textContent = tripFuelLabel(tripFuel(current, rate));
          panel.querySelector('[data-trip-km]').textContent = kmLabel(current.km);
        }
        setTimeout(update, 5000);
      }
      update();
    }, 30);
    return `<section class="card" ${live ? 'data-trip-live' : ''}>
      ${gBaslik('yakit-pompa', live ? 'Devam eden sürüş' : 'Son tamamlanan sürüş')}
      <div class="kpis two"><div class="kpi"><b data-trip-litres>${tripFuelLabel(tripFuel(trip, rate))}</b>
        <span>${live ? 'Şu ana kadar tahmini yakıt' : 'Toplam tahmini yakıt'}</span></div>
        <div class="kpi"><b data-trip-km>${kmLabel(trip.km)}</b><span>GPS mesafesi</span></div></div>
      ${live ? '<button type="button" class="btn ghost" data-p="tripstop">Kaydı durdur</button>' : ''}
    </section>`;
  }
  function driveHistory(T, st, per, rate, fiyat) {
    const from = +periodStart(per), TP = T.filter(t => t.start >= from).sort((a, b) => b.start - a.start);
    const sum = k => TP.reduce((t, x) => t + (+x[k] || 0), 0);
    const perLab = { gun: 'Bugün', hafta: 'Bu hafta', ay: 'Bu ay' };
    if (!inApp()) return gBaslik('surus-direksiyon', 'Sürüşler') + '<div class="card"><p class="small">Yolculuk kaydı yalnızca Android uygulamasında çalışır.</p></div>';
    // 2.10: listeden seçilen tek sürüşün izi
    const sec = STATE.tripSel ? TP.find(t => String(t.start) === STATE.tripSel) : null;
    if (STATE.tripSel && !sec) STATE.tripSel = null;
    setTimeout(() => { if (document.getElementById('tripmap')) drawMap(sec ? [sec] : TP, !!sec).catch(() => { }); }, 30);
    const estimated = TP.map(t => tripFuel(t, rate)).filter(l => l !== null);
    const totL = estimated.length ? estimated.reduce((total, l) => total + l, 0) : null;
    const selectedFuel = sec ? tripFuel(sec, rate) : null;
    return `${gBaslik('surus-direksiyon', 'Sürüşler')}${tripFuelPanel(st, T, rate)}<div class="chips">${['gun', 'hafta', 'ay'].map(k => `<button class="chip" data-p="tripper" data-v="${k}" aria-pressed="${per === k}">${perLab[k]}</button>`).join('')}</div>
      <div class="kpis two"><div class="kpi">${gIkon('yakit-pompa')}<b>${totL == null ? '–' : fmt(totL, 1) + ' L'}</b><span>${perLab[per]} tahmini yakıt${estimated.length && estimated.length < TP.length ? ' · ' + estimated.length + '/' + TP.length + ' sürüş' : ''}</span></div><div class="kpi">${gIkon('kart-odeme')}<b>${totL == null || !fiyat ? '–' : money(totL * fiyat.eL, 'KRW')}</b><span>${perLab[per]} tahmini tutar (indirimli${totL !== null && fiyat && fiyat.gL ? `; pompa ${money(totL * fiyat.gL, 'KRW')}` : ''})</span></div></div>
      <div class="kpis"><div class="kpi">${gIkon('surus-direksiyon')}<b>${TP.length}</b><span>Yolculuk</span></div><div class="kpi">${gIkon('gosterge-km')}<b>${fmt(sum('km'), 1)}</b><span>km</span></div><div class="kpi">${gIkon('takvim-hatirlatma')}<b>${Math.floor(sum('min') / 60)} sa ${Math.round(sum('min') % 60)} dk</b><span>Yolda</span></div><div class="kpi">${gIkon('gosterge-km')}<b>${TP.length ? fmt(TP.reduce((t, x) => t + x.avgKmh * x.km, 0) / (sum('km') || 1)) : '–'}</b><span>Ort. km/s</span></div></div>
      <div class="split"><div><i class="dot c"></i>Şehir içi <b>${fmt(TP.filter(t => !isInter(t)).reduce((a, t) => a + (+t.km || 0), 0), 1)} km</b></div><div><i class="dot x"></i>Şehirlerarası <b>${fmt(TP.filter(isInter).reduce((a, t) => a + (+t.km || 0), 0), 1)} km</b></div></div>
      ${sec ? `<div class="trip-secili"><span>Gösterilen: <b>${esc((sec.from || '?') + ' → ' + (sec.to || '?'))}</b>${selectedFuel !== null ? ` · tahmini yakıt <b>${fmt(selectedFuel, 2)} L</b>${fiyat ? ` ≈ <b>${money(selectedFuel * fiyat.eL, 'KRW')}</b> (indirimli${fiyat.gL ? `; pompa ${money(selectedFuel * fiyat.gL, 'KRW')}` : ''})` : ''}` : ''}</span><button class="chip" data-p="trip-sec" data-v="">Tüm sürüşler</button></div>` : '<p class="small mute">Haritada tek bir sürüşün izini görmek için aşağıdaki listeden sürüşe dokun.</p>'}
      <div id="tripmap" class="tripmap"></div>
      ${TP.length ? `<div class="list" style="margin-top:10px">${TP.slice(0, 40).map(t => { const d = new Date(t.start), on = STATE.tripSel === String(t.start), litres = tripFuel(t, rate); return `<div class="fcard trip-kart${on ? ' trip-kart-on' : ''}" data-p="trip-sec" data-v="${on ? '' : esc(String(t.start))}" role="button" tabindex="0" aria-pressed="${on}">${gIkon('surus-direksiyon')}<div class="fb"><b>${esc((t.from || '?') + ' → ' + (t.to || '?'))} <span class="ttag ${isInter(t) ? 'x' : 'c'}">${isInter(t) ? 'şehirlerarası' : 'şehir içi'}</span></b><small>${d.getDate()} ${AY[d.getMonth()]} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')} · ${t.min} dk · ort. ${t.avgKmh} km/s · en yüksek ${t.maxKmh} km/s${litres !== null ? ` · tahmini yakıt ${fmt(litres, 2)} L${fiyat ? ` ≈ ${money(litres * fiyat.eL, 'KRW')} (indirimli${fiyat.gL ? `; pompa ${money(litres * fiyat.gL, 'KRW')}` : ''})` : ''}` : ''}</small><a class="pl-link" href="geo:${t.toLat},${t.toLng}?q=${t.toLat},${t.toLng}">📍 Varış noktasını haritada aç</a></div><div class="fv"><b>${fmt(t.km, 1)}</b><small>km</small></div></div>`; }).join('')}</div>` : `<div class="empty">${gIkon('surus-direksiyon')}<span>${perLab[per]} kayıtlı yolculuk yok.</span></div>`}
      ${tripSetup(st)}`;
  }
  function garageOverview(C, T, now, m0, fuelM) {
    const records = C.exp.filter(e => e.next).sort((a, b) => a.next - b.next);
    const upcoming = records.find(e => e.next >= now) || records.at(-1);
    const km = T.filter(t => t.start >= +m0).reduce((total, t) => total + (+t.km || 0), 0);
    const costs = C.exp.filter(e => e.d >= m0).reduce((total, e) => total + (+e['Tutar (₩)'] || 0), fuelM);
    const satir = (go, ikon, baslik, alt, etiket) => `<button type="button" class="card g-ov-satir" data-go="${go}">${gIkon(ikon)}<span class="g-ov-govde"><b>${baslik}</b>${alt ? `<small>${alt}</small>` : ''}</span><small class="g-ov-etiket">${etiket} <span aria-hidden="true">›</span></small></button>`;
    return `<section class="mod20-overview" aria-labelledby="garaj-plan"><h2 id="garaj-plan" class="g-baslik">${gIkon('arac-suv')}<span>Araç özeti</span></h2><div class="mod20-actions mod20-garage-actions">
      ${C.fuel.length ? satir('arac/giderler', 'yakit-pompa', 'Alımları ve giderleri aç', '', 'Yakıt kayıtları') : ''}
      ${upcoming ? satir('arac/bakim-drive', 'takvim-hatirlatma', esc(upcoming.next.toLocaleDateString('tr-TR')), esc(upcoming['Açıklama'] || upcoming['Tür'] || 'Bakım'), upcoming.next < now ? 'Tarihi geçmiş son kayıt' : 'Sıradaki bakım veya sigorta') : satir('arac/bakim', 'bakim-anahtar', 'Planı aç', '', 'Bakım ve sigorta')}
      ${costs || km ? satir('arac/giderler', 'kart-odeme', money(costs, 'KRW'), costs && km > 0 ? `${money(costs / km, 'KRW')} / kayıtlı km · ${fmt(km, 1)} km` : '', 'Bu ay kayıtlı gider') : ''}
    </div></section>`;
  }
  async function garajBakim(records = null) {
    const car = await loadCar().catch(() => null);
    const km = car ? carStats(car, trips(), null).km : null;
    const hedef = 15000;
    const kalanKm = km === null ? null : hedef - km;
    const kmMetni = kalanKm === null ? 'Kilometre kaydı gerekli'
      : kalanKm > 0 ? fmt(kalanKm) + ' km kaldı' : kalanKm === 0 ? 'Bakım zamanı geldi' : fmt(-kalanKm) + ' km aşıldı';
    const monthDay = iso => {
      const d = new Date(iso + 'T00:00:00Z');
      return /^\d{4}-\d{2}-\d{2}$/.test(iso) && Number.isFinite(+d) && d.toISOString().slice(0, 10) === iso ? +d : null;
    };
    const tarihYaz = d => new Date(monthDay(d)).toLocaleDateString('tr-TR', { dateStyle: 'medium', timeZone: 'UTC' });
    const bugun = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(new Date());
    const duzenli = window.TAMGA?.duzenliListe;
    const items = records?.find(r => r.scope === 'finans/duzenli-liste')?.values?.items || [];
    const plans = items.filter(i => i.durum !== 'iptal' && (i.tur === 'sigorta' || /sigorta|kasko/.test(categoryName(i.kategori)))
      && /\b(arac|trafik|otomobil|kasko|torres)\b|자동차\s*보험/.test(categoryName([i.ad, i.kategori, i.id, i.taksit?.ad, i.not].join(' ').replaceAll('-', ' ')).normalize('NFC')));
    const tarihler = (list) => list.filter(d => monthDay(d) !== null).sort();
    const policeTarihleri = tarihler([
      ...plans.map(i => i.bitis),
      ...(records || []).filter(r => r.scope === 'arac/bakim' && categoryName(r.values?.kind) === 'sigorta').map(r => r.values.due),
      ...(car?.exp || []).filter(e => /sigorta|kasko/.test(categoryName(e['Tür'])) && e.next).map(e => ymd(e.next)),
      boruIso(car?.info['Sigorta bitiş tarihi']), boruIso(car?.info['Poliçe bitiş tarihi']),
    ]);
    const bitis = policeTarihleri.find(d => d >= bugun) || policeTarihleri.at(-1);
    const kalanGun = bitis ? (monthDay(bitis) - monthDay(bugun)) / 864e5 : null;
    const gunMetni = kalanGun === null ? 'Bitiş tarihi gerekli'
      : kalanGun > 0 ? fmt(kalanGun) + ' gün kaldı' : kalanGun === 0 ? 'Bugün sona eriyor' : fmt(-kalanGun) + ' gün önce bitti';
    const odemeler = plans.flatMap(i => {
      const p = duzenli?.taksitPlani(i, bugun);
      if (!p) return [];
      return [`<p><span>${esc(i.ad)}</span><br><strong>${fmt(p.kalan)} taksit kaldı</strong>
        ${p.sonraki ? '<small> · Sıradaki ' + esc(tarihYaz(p.sonraki)) + '</small>' : ''}</p>`];
    });
    return `<section class="garaj-sahne" aria-label="Bakım ve sigorta sayaçları">
      <div class="kpis two">
        <article class="kpi">${gIkon('bakim-anahtar')}<span>15.000 km bakımı</span><b>${kmMetni}</b>
          <span>${km === null ? '<a href="#arac/guncel">Gösterge bilgilerini aç</a>' : 'Güncel sayaç ' + fmt(km) + ' km'}</span></article>
        <article class="kpi">${gIkon('sigorta-kalkan')}<span>Sigorta bitişi</span><b>${gunMetni}</b>
          <span>${bitis ? esc(tarihYaz(bitis)) : records ? 'Sigorta kaydının Sonraki tarih alanına gir' : 'Kayıtları görmek için arşivi aç'}</span></article>
      </div>
      <article class="card"><h3>${gIkon('kart-odeme')} Sigorta ödeme planı</h3>
        ${odemeler.length ? '<p class="small mute">Kalan taksit, ödeme takvimine göre hesaplanır.</p>' + odemeler.join('')
          : '<p class="small mute">' + (records ? 'Araç sigortası için kayıtlı taksit planı bulunamadı.' : 'Ödeme planını görmek için arşivi aç.') + '</p>'}
        <button type="button" class="btn ghost" data-go="finans/duzenli">Düzenli ödemeleri aç</button>
      </article></section>`;
  }
  async function viewArac(section) {
    const heading = `<h1 class="garaj-baslik">${gIkon('arac-suv')}<span>GARAJ</span></h1>`;
    const sar = html => `<section class="garaj-sahne">${html}</section>`;
    if (section === 'surusler') {
      const car = inApp() ? await loadCar().catch(() => null) : null;
      const last = car?.fuel.filter(f => +f['Litre'] && +f['Tutar (₩)']).at(-1);
      const price = last ? fuelParts(last) : null;
      return sar(heading + driveHistory(trips(), tripStatus(), STATE.tripPer || 'hafta', tripFuelRate(car), price?.eL ? price : null));
    }
    let C;
    try { C = await loadCar(); }
    catch (e) { return sar(heading + (section === 'gecmis' ? garagePhotoEditor() : '') + errCard(e)); }
    const I = C.info;
    const refresh = '<button class="btn ghost" data-p="refresh-car">Yenile</button>';
    if (section === 'gecmis') {
      const piyasa = await loadPiyasa().catch(() => null);
      const rates = piyasa ? { TRY: piyVal(piyasa, 'USD/TRY'), KRW: piyVal(piyasa, 'USD/KRW'), GAU: piyVal(piyasa, 'Gram altın (TRY, yaklaşık)') } : {};
      return sar(heading + historyBlock(C, rates) + garajDegerFormu(C) + garagePhotoEditor() + refresh);
    }
    if (section === 'bakim-drive') {
      const records = C.exp.filter(e => e.next || /bakım|sigorta|muayene|servis/i.test(e['Tür']));
      return sar(heading + `${gBaslik('bakim-anahtar', 'Drive bakım kayıtları')}${records.length ? `<div class="list">${records.map(e => `<div class="fcard noimg"><div class="fb"><b>${esc([e['Tür'], e['Açıklama']].filter(Boolean).join(' · '))}</b><small>${esc(e.d.toLocaleDateString('tr-TR'))}${e.next ? ' · Sonraki tarih ' + esc(e.next.toLocaleDateString('tr-TR')) : ''}</small></div></div>`).join('')}</div>` : '<div class="empty">' + gIkon('sigorta-kalkan') + '<span>Bakım veya sigorta kaydı yok.</span></div>'}` + refresh);
    }
    const today = today0(), m0 = new Date(today.getFullYear(), today.getMonth(), 1);
    const totals = fuelTotals(C.fuel, today, m0);
    const priced = C.fuel.filter(f => +f['Litre'] && +f['Tutar (₩)']); const lastP = priced.length ? priced[priced.length - 1] : null;
    const cons = consumption(C.fuel);
    const T = trips(), ks = carStats(C, T, cons);
    const summary = `<div class="kpis two"><div class="kpi">${gIkon('surus-direksiyon')}<b>${fmt(ks.cityKm, 1)} km</b><span>Şehir içi (kayıtlı yolculuklar)</span></div>
    <div class="kpi">${gIkon('gosterge-km')}<b>${fmt(ks.interKm, 1)} km</b><span>Şehirlerarası (kayıtlı yolculuklar)</span></div>
    <div class="kpi">${gIkon('yakit-pompa')}<b>${money(totals.month.e, 'KRW')}</b><span>Bu ay yakıt</span></div>
    <div class="kpi">${gIkon('kart-odeme')}<b>${lastP ? fmt(fuelParts(lastP).eL) + ' ₩' : '–'}</b><span>Son litre (indirimli)${lastP && fuelParts(lastP).dL ? ' · pompa ' + fmt(fuelParts(lastP).gL) + ' ₩' : ''}</span></div></div>`;
    if (section === 'guncel') {
      setTimeout(() => { if (document.getElementById('car3d')) draw3d(I).catch(() => { }); }, 30);
      const odo = STATE.form === 'odo' ? `<form class="card" data-form="odo"><p class="small mute">Gösterge panelindeki değerleri yaz. Kilometre yeni başlangıç noktası olur, sonraki kayıtlı sürüşler üzerine eklenir. Ortalamalar, bu andan sonra iki tam depo yakıt kaydı oluşana kadar göstergedeki değer olarak gösterilir. Boş bıraktığın alan değişmez.</p>
        ${field('Göstergedeki km', `<input name="km" inputmode="numeric" required value="${ks.km || ''}">`)}
        <div class="sel2">${field("Ortalama L/100 km · 0 km'den beri (Trip A)", `<input name="lifeA" inputmode="decimal" placeholder="ör. 13,1" value="${ks.life ? String(Math.round(ks.life * 10) / 10).replace('.', ',') : ''}">`)}${field('Ortalama L/100 km · son yakıttan beri (Trip B)', `<input name="sinceB" inputmode="decimal" placeholder="ör. 14,1" value="${ks.since ? String(Math.round(ks.since * 10) / 10).replace('.', ',') : ''}">`)}</div>
        ${field('Son yakıttan beri km (Trip B)', `<input name="sinceKm" inputmode="decimal" placeholder="ör. 237,1" value="${ks.sinceKm ? String(Math.round(ks.sinceKm * 10) / 10).replace('.', ',') : ''}">`)}<div class="inline"><button class="btn" type="submit">Kaydet</button><button class="btn ghost" type="button" data-p="form-close">Vazgeç</button></div></form>` : '';
      const kayitYok = inApp() && !T.length ? `<div class="card"><p class="small">Henüz kayıtlı sürüş yok, bu yüzden kilometre ilerlemiyor. <a href="#arac/surusler">Sürüşler</a> sekmesinde aracın Bluetooth’unu seç ve izinleri ver; bağlanınca kayıt kendiliğinden başlar.</p></div>` : '';
      return sar(heading + carHero(I, ks, C.fuel.at(-1)) + tripFuelPanel(tripStatus(), T, tripFuelRate(C, cons)) + fuelSummary(totals, m0) + garageOverview(C, T, today, m0, totals.month.e) + `<div class="inline" style="margin:10px 0"><button class="btn ghost" data-p="form-odo">Gösterge bilgilerini düzenle</button><button type="button" class="btn ghost" data-go="arac/gecmis">Araç galerisi</button><button type="button" class="btn ghost" data-go="arac/yol">Yol tarifi</button></div>` + odo + kayitYok + summary + officialBlock(I, ks, T) + refresh);
    }
    const kmUyari = kmUyarilari(C.fuel); return sar(`${heading}${kmUyari.length ? `<div class="card"><b>⚠ Kilometre uyarısı</b><p class="small">${kmUyari.map(esc).join('<br>')}. Kayıtları kontrol et; tüketim hesabı bu aralıkları atlar.</p></div>` : ''}${fuelSummary(totals, m0)}${summary}
    <div class="inline" style="margin:12px 0"><button class="btn" data-p="form-fuel">+ Yakıt (BÖRÜ)</button><button class="btn ghost" data-p="form-cexp">+ Gider</button>${refresh}</div>
    ${STATE.form === 'fuel' ? fuelForm(C, STATE.fuelEdit ? C.fuel.find(o => o._row === STATE.fuelEdit) : null) : STATE.form === 'cexp' ? cexpForm(C) : ''}
    ${gBaslik('yakit-pompa', 'Yakıt alımları')}${C.fuel.length ? `<div class="list">${C.fuel.slice().reverse().slice(0, 12).map(f => `<div class="fcard">${gIkon('yakit-pompa')}<div class="fb"><b>${esc(f['İstasyon'] || 'Yakıt')}</b><small>${esc([f.d.toLocaleDateString('tr-TR'), +f['Litre'] ? fmt(f['Litre'], 1) + ' L' : '', +f['Km sayacı'] ? fmt(f['Km sayacı']) + ' km' : '', f['Tam depo'] === 'Evet' ? 'tam depo' : '', (p => p.dsc ? `pompa ${fmt(p.g)} ₩${p.L ? ` (${fmt(p.gL)} ₩/L, litre başı −${fmt(p.dL)})` : ''}` : '')(fuelParts(f)), f['Not']].filter(Boolean).join(' · '))}</small></div><div class="fv yakit-fv">${(p => `<b>${money(p.e, 'KRW')}</b>${p.dsc ? `<small class="pos">−${fmt(p.dsc)} ₩ indirim</small>` : ''}${p.L ? `<small>${fmt(p.eL)} ₩/L</small>` : ''}`)(fuelParts(f))}<button class="chip" data-p="fuel-duzenle" data-v="${f._row}" style="margin-top:4px">Düzenle</button></div></div>`).join('')}</div>` : '<div class="empty">' + gIkon('yakit-pompa') + '<span>Henüz yakıt kaydı yok.</span></div>'}${fuelReport(C)}
    ${gBaslik('bakim-anahtar', 'Giderler')}${C.exp.length ? `<div class="list">${C.exp.slice(0, 12).map(e => `<div class="fcard">${gIkon(gGiderIkon(e['Tür']))}<div class="fb"><b>${esc(e['Tür'])}${e['Açıklama'] ? ': ' + esc(e['Açıklama']) : ''}</b><small>${esc([e.d.toLocaleDateString('tr-TR'), e['Kart / hesap'], e['Not']].filter(Boolean).join(' · '))}</small></div><div class="fv"><b>${e['Tutar (₩)'] ? money(e['Tutar (₩)'], 'KRW') : '–'}</b></div></div>`).join('')}</div>` : '<div class="empty">' + gIkon('bakim-anahtar') + '<span>Henüz gider kaydı yok.</span></div>'}
    <p class="note">Yakıt ve giderler Drive’daki Araç tablosundan gelir. Yolculuk kayıtları yalnızca telefonda tutulur, hiçbir yere gönderilmez.</p>`);
  }
  function carPhotos() {
    if (!inApp() || !window.Android.getCarPhotos) return [];
    try {
      const photos = JSON.parse(window.Android.getCarPhotos());
      return Array.isArray(photos) ? photos.filter(x => x && /^\d+\.jpg$/.test(x.id) && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(x.src)).reverse() : [];
    } catch (e) { return []; }
  }
  const garagePhotoKey = 'tamga:garaj:ozel-fotograflar:v1';
  const garagePhotoLimit = 3_000_000;
  const modelKey = name => String(name).toLocaleLowerCase('tr').normalize('NFD')
    .replace(/\p{M}/gu, '').replace(/ı/g, 'i').replace(/[^a-z0-9]+/g, ' ').trim();
  function garagePhotos() {
    try { return JSON.parse(localStorage.getItem(garagePhotoKey)) || []; } catch { return []; }
  }
  function garagePhoto(name, photos = garagePhotos()) {
    const model = ' ' + modelKey(name) + ' ';
    return photos.find(photo => photo.models.some(alias => model.includes(' ' + alias + ' ')))?.src;
  }
  // Plakasız, uygulamayla birlikte gelen model görselleri; kullanıcının kendi paketi önceliklidir.
  function garageStudioPhoto(name) {
    const key = modelKey(name);
    const models = [
      [/\bkamiq\b/, 'kamiq'],
      [/\b208\b/, 'peugeot-208'],
      [/\bleon\b/, 'seat-leon'],
      [/\btivoli\b/, 'tivoli'],
      [/\bfiesta\b/, 'fiesta'],
    ];
    const match = models.find(([pattern]) => pattern.test(key));
    return match ? 'img/garaj/' + match[1] + '.jpg' : '';
  }
  function garagePhotoEditor() {
    const count = garagePhotos().length;
    const keepOpen = STATE.garagePhotosOpen;
    STATE.garagePhotosOpen = false;
    return `<details class="card fin-merchant-edit"${keepOpen ? ' open' : ''}><summary>Özel araç fotoğrafları${count ? ` · ${count} fotoğraf` : ''}</summary>
      <form data-form="garage-photos">
        <label>GARAJ fotoğraf paketi <input type="file" name="photos" accept=".tamgagaraj,.json,application/octet-stream,application/json" required></label>
        <button type="submit" class="btn">Fotoğrafları aktar</button>
        ${count ? '<button type="submit" name="remove" formnovalidate class="btn ghost">Paketi bu cihazdan kaldır</button>' : ''}
      </form>
      <small>Fotoğraflar bu cihazda saklanır. Yeni bir paket önceki paketin yerini alır.</small></details>`;
  }
  async function saveGaragePhotos(form, remove) {
    STATE.garagePhotosOpen = true;
    if (remove) {
      if (confirm('Aktarılan araç fotoğrafları bu cihazdan kaldırılsın mı?')) localStorage.removeItem(garagePhotoKey);
      return;
    }
    const file = form.elements.photos.files[0];
    if (!file || file.size > garagePhotoLimit) throw Error('En fazla 3 MB boyutunda bir GARAJ paketi seç.');
    let bundle;
    try { bundle = JSON.parse(await file.text()); } catch { throw Error('GARAJ paketi okunamadı.'); }
    if (bundle?.format !== 'tamga-garaj-v1' || !Array.isArray(bundle.photos)
        || !bundle.photos.length || bundle.photos.length > 20) throw Error('GARAJ paketi geçersiz.');
    const photos = bundle.photos.map(photo => {
      if (!Array.isArray(photo?.models) || !photo.models.length || photo.models.length > 8
          || photo.models.some(name => typeof name !== 'string' || name.length > 80 || !modelKey(name))
          || !isLocalWebp(photo.src)) {
        throw Error('Pakette geçersiz model veya fotoğraf var.');
      }
      return { models: photo.models.map(modelKey), src: photo.src };
    });
    await Promise.all(photos.map(({ src }) => {
      const image = new Image();
      image.src = src;
      return image.decode().catch(() => { throw Error('Pakette açılmayan bir araç fotoğrafı var.'); });
    }));
    try { localStorage.setItem(garagePhotoKey, JSON.stringify(photos)); }
    catch { throw Error('Bu cihazda fotoğraflar için yeterli alan yok.'); }
    toast(`${photos.length} araç fotoğrafı aktarıldı`);
  }
  window.bjkCarPhotosChanged = () => { if (/^#arac(?:\/|$)/.test(location.hash)) { toast('Fotoğraf eklendi'); rerender(); } };
  const cityOf = (t, w) => (w === 'from' ? t.fromCity : t.toCity) || String((w === 'from' ? t.from : t.to) || '').split(',').pop().trim();
  // Kural: varış ya da çıkış yeri Seul dışında bir '-시' (si) şehriyse şehirlerarası; gerisi şehir içi
  const isSiCity = c => { c = String(c || '').trim(); if (!c) return false; if (/^서울|^seul|^seoul/i.test(c)) return false; return /시$/.test(c) || /[- ]si$/i.test(c); };
  function isInter(t) { return isSiCity(cityOf(t, 'to')) || isSiCity(cityOf(t, 'from')); }
  const serialDT = v => typeof v === 'number' ? new Date((v - 25569) * 864e5 + new Date().getTimezoneOffset() * 6e4) : parseTr(v);
  function carStats(C, T, cons) {
    const I = C.info, base = +String(I['Başlangıç kilometresi']).replace(',', '.') || 0, t0 = +serialDT(I['Kilometre kayıt zamanı']) || 0;
    const after = T.filter(t => t.start >= t0);
    const tripKm = after.reduce((a, t) => a + (+t.km || 0), 0);
    // Kilometre: en son okunan gösterge değeri (Araç sayfası ya da km'li son yakıt kaydı) + ondan sonraki kayıtlı yolculuklar.
    // Yakıt kaydının saati yok; o günün öğlesi kabul edilir.
    const okumalar = [{ km: base, t: t0, kaynak: 'gösterge kaydı' }, ...C.fuel.filter(f => +f['Km sayacı']).map(f => ({ km: +f['Km sayacı'], t: +f.d + 12 * 3600e3, kaynak: 'yakıt kaydı' }))].filter(o => o.km);
    const capa = okumalar.sort((a, b) => b.t - a.t)[0] || { km: 0, t: 0, kaynak: '' };
    const sonra = T.filter(t => t.start >= capa.t), sonraKm = sonra.reduce((a, t) => a + (+t.km || 0), 0);
    const km = capa.km ? Math.round(capa.km + sonraKm) : null;
    const kmAcik = capa.km ? { capaKm: capa.km, capaT: capa.t, kaynak: capa.kaynak, n: sonra.length, sonraKm } : null;
    // son yakıt alımı gösterge kaydından sonraysa "son yakıttan beri" sıfırdan sayılır
    const lastFuel = C.fuel.filter(f => +f['Litre']).slice(-1)[0];
    const fuelAfter = lastFuel && +lastFuel.d >= t0 - 864e5;
    const nm = v => +String(v == null ? '' : v).replace(',', '.') || 0;
    let sinceKm = nm(I['Son yakıttan beri km']);
    if (fuelAfter) sinceKm = after.filter(t => t.start >= +lastFuel.d).reduce((a, t) => a + (+t.km || 0), 0);
    else sinceKm += tripKm;
    const lifeG = nm(I["Ortalama tüketim (0 km'den beri)"]) || null, sinceG = nm(I['Ortalama tüketim (son yakıttan beri)']) || null;
    // gösterge değerleri elle girildiyse, o andan sonra iki tam depo oluşana kadar göstergedeki ortalama esas alınır
    const consYeni = cons && +cons.d0 >= t0 - 864e5 ? cons : null;
    // iki tam depodan sonra: ömür boyu ortalamayı gösterge + yakıt defteriyle birleştir
    let life = lifeG, lifeSrc = 'gösterge';
    if (consYeni && lifeG && base) { const L0 = lifeG * base / 100; life = (L0 + cons.lit) / (base + cons.km) * 100; lifeSrc = 'gösterge + yakıt defteri'; }
    const since = cons && +cons.d >= t0 - 864e5 ? cons.l100 : (fuelAfter ? (cons ? cons.l100 : null) : sinceG), sinceSrc = cons && (+cons.d >= t0 - 864e5 || fuelAfter) ? 'son iki tam depo' : 'gösterge';
    const all = T;
    return { km, kmAcik, tripKm, sinceKm, life, lifeSrc, since, sinceSrc,
      cityKm: all.filter(t => !isInter(t)).reduce((a, t) => a + (+t.km || 0), 0), interKm: all.filter(isInter).reduce((a, t) => a + (+t.km || 0), 0) };
  }

  // KGM resmî tüketim (KGM 2026/27 Torres kataloğu, km/L): [karma, şehir içi, şehirlerarası]
  const TORRES_OFF = { '2WD17': { l: '2WD · 17"', v: [11.0, 10.0, 12.4] }, '2WD18': { l: '2WD · 18/20"', v: [10.9, 9.9, 12.3] }, '4WD': { l: '4WD', v: [10.2, 9.1, 11.8] } };
  const kmL2L = x => 100 / x;
  function officialBlock(I, ks, T) {
    const pref = String(I['Versiyon (çekiş / jant)'] || '').toUpperCase();
    const auto = /4WD/.test(pref) ? '4WD' : /1[89]|20/.test(pref) ? '2WD18' : /17/.test(pref) ? '2WD17' : null;
    const key = auto || '2WD17';
    const [comb, city, hwy] = TORRES_OFF[key].v.map(kmL2L);
    const mine = ks.life || ks.since;
    if (!mine) return '';
    const cityKm = ks.cityKm, interKm = ks.interKm, tot = cityKm + interKm;
    const exp = tot > 5 ? (cityKm * city + interKm * hwy) / tot : null;
    const rows = [['Resmî şehir içi', city], ['Resmî karma', comb], ['Resmî şehirlerarası', hwy]];
    if (exp) rows.unshift([`Sizin sürüş karışımınız için beklenen (%${Math.round(cityKm / tot * 100)} şehir içi)`, exp]);
    const max = Math.max(mine, ...rows.map(r => r[1])) * 1.08;
    const bar = (lab, v, me) => { const d = mine - v, pct = d / v * 100;
      return `<div class="ocmp${me ? ' me' : ''}"><div class="oc-h"><span>${esc(lab)}</span><b>${fmt(v, 1)} <small>L/100 km · ${fmt(100 / v, 1)} km/L</small></b></div>
      <div class="oc-t"><i style="width:${v / max * 100}%"></i></div>${me ? '' : `<small class="oc-d ${d > 0 ? 'neg' : 'pos'}">${d > 0 ? '+' : ''}${fmt(d, 1)} L/100 km · ${d > 0 ? '%' + fmt(pct, 0) + ' fazla' : '%' + fmt(-pct, 0) + ' az'}</small>`}</div>`; };
    return `<h2>Resmî değerlerle karşılaştırma</h2><div class="card offcmp">
      <p class="small mute" style="margin:0 0 4px">${esc('Torres 1.5 T-GDI · ' + TORRES_OFF[key].l)}${auto ? '' : ' (versiyon tabloya girilene kadar varsayılan)'}</p>
      ${bar('Sizin ortalamanız (' + (ks.life ? "0 km'den beri" : 'son yakıttan beri') + ')', mine, true)}
      ${rows.map(r => bar(r[0], r[1])).join('')}
      <p class="note">Resmî değerler KGM kataloğundaki ölçümlerdir (8 ileri otomatik, 1.5 T-GDI). Kısa ve trafikte geçen yolculuklar, kış ve klima tüketimi artırır; ortalama hızınız 19 km/s olduğu için en anlamlı kıyas şehir içi değeridir.</p></div>`;
  }
  const IMGC = {};
  function vehicleImage(value) {
    const raw = String(value || '').trim();
    const source = /^=(?:IMAGE|HYPERLINK)\(\s*"([^"]+)"/i.exec(raw)?.[1] || raw;
    if (/^[a-zA-Z0-9_-]{10,}$/.test(source)) return { id: source };
    try {
      const url = new URL(source);
      if (url.protocol !== 'https:' || url.username || url.password) return null;
      if (url.hostname === 'drive.google.com' || url.hostname === 'docs.google.com') {
        const id = url.searchParams.get('id') || /\/d\/([a-zA-Z0-9_-]+)/.exec(url.pathname)?.[1];
        const resourceKey = url.searchParams.get('resourcekey');
        if (/^[a-zA-Z0-9_-]{10,}$/.test(id || '')) return { id, resourceKey };
      }
      return { url: url.href };
    } catch { return null; }
  }

  async function driveImg(id, resourceKey) {
    const cacheKey = id + (resourceKey || '');
    if (IMGC[cacheKey]) return IMGC[cacheKey];
    const t = await getToken();
    const headers = { Authorization: 'Bearer ' + t };
    if (resourceKey && /^[\w-]+$/.test(resourceKey)) headers['X-Goog-Drive-Resource-Keys'] = id + '/' + resourceKey;
    const r = await fetch(`https://www.googleapis.com/drive/v3/files/${encodeURIComponent(id)}?alt=media`, { headers });
    if (!r.ok) throw new Error('görsel ' + r.status);
    return (IMGC[cacheKey] = URL.createObjectURL(await r.blob()));
  }
  const tradeUnits = [['₺', 'TRY'], ['₩', 'KRW'], ['$', 'USD']];
  function tradeAmount(value) {
    if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return null;
    const amount = typeof value === 'number' ? value : num(value);
    return Number.isFinite(amount) ? amount : null;
  }
  function tradeRow(C, x) {
    const words = value => String(value).toLocaleLowerCase('tr').match(/[\p{L}\p{N}]+/gu) || [];
    const name = words([x['Marka'], x['Model']].filter(Boolean).join(' '));
    const candidates = C.trade.filter(row => {
      const tokens = words(row['Araç']);
      return tokens.length && name.includes(tokens[0]) && name.includes(tokens.at(-1));
    });
    return candidates.find(row => words(row['Araç']).join(' ') === name.join(' ')) || (candidates.length === 1 ? candidates[0] : null);
  }
  function tradeDate(value) {
    if (typeof value === 'number' && value > 10000) {
      const date = serialDate(value);
      return { year: date.getFullYear(), month: date.getMonth() + 1 };
    }
    const source = String(value ?? '').trim();
    const iso = source.match(/^(\d{4})(?:[-/.](\d{1,2})(?:[-/.]\d{1,2})?)?$/);
    const local = source.match(/^(?:\d{1,2}[./-])?(\d{1,2})[./-](\d{4})$/);
    const named = source.toLocaleLowerCase('tr').match(/^(\p{L}+)\s+(\d{4})$/u);
    const year = Number(iso?.[1] || local?.[2] || named?.[2]);
    const monthText = iso?.[2] || local?.[1];
    const month = named ? AY.findIndex(label => label.toLocaleLowerCase('tr') === named[1]) + 1 : Number(monthText || 0);
    return year >= 1900 && (monthText || named ? month > 0 && month <= 12 : true) ? { year, month } : null;
  }
  function ownership(start, end, period) {
    if (start?.month && end?.month) {
      const months = (end.year - start.year) * 12 + end.month - start.month;
      if (months < 0) return '';
      if (!months) return 'Bir aydan kısa';
      return [months >= 12 && `${Math.floor(months / 12)} yıl`, months % 12 && `${months % 12} ay`].filter(Boolean).join(' ');
    }
    const years = String(period || '').match(/\b(?:19|20)\d{2}\b/g) || [];
    const span = start && end ? end.year - start.year : years.length === 2 ? Number(years[1]) - Number(years[0]) : 0;
    return span > 0 ? `Yaklaşık ${span} yıl` : '';
  }
  // Tarihsel gram altın (TL/g, TCMB EVDS külçe altın satış fiyatı aylık ortalaması; piyasa verisi, kişisel veri değil)
  const ALTIN_GECMIS = { '2020-06': 382.84, '2024-01': 2069.67, '2024-11': 3076.73, '2026-01': 6817.67 };
  const ayAnahtar = d => d && d.month ? d.year + '-' + String(d.month).padStart(2, '0') : null;
  // Güncel araç TR tahmini değeri: tablodaki alan esas; yoksa Aralık 2026 TR ikinci el düşük km ilanlarına dayalı etiketli tahmin
  function garajTahminiDeger(C) {
    const v = tradeAmount((C.info || {})['Güncel tahmini değer (TR) (₺)']);
    const tarih = (C.info || {})['Tahmini değer tarihi'] || '';
    return v > 0 ? { deger: v, tarih: String(tarih), kaynak: 'tabloda kayıtlı tahmin' } : { deger: 2310000, tarih: 'Aralık 2026', kaynak: 'TR ikinci el düşük km ilanları (tahmin, düzenlenebilir)' };
  }
  function garajDegerFormu(C) {
    const t = garajTahminiDeger(C);
    return `<details class="card"><summary>Güncel araç · Türkiye tahmini değeri</summary>
      <p class="small mute">Şu an kullanılan: <b>${unitMoney(t.deger, 'TRY')}</b> (${esc(t.tarih)} · ${esc(t.kaynak)}). Bu bir tahmindir; kesin değer değildir.</p>
      <form data-form="garaj-deger"><div class="sel2">${field('Tahmini değer (₺)', `<input name="deger" inputmode="numeric" required value="${t.deger}">`)}${field('Değer tarihi', `<input name="tarih" value="${esc(t.tarih)}" placeholder="ör. Aralık 2026">`)}</div>
      <button class="btn" type="submit">Tahmini kaydet</button></form></details>`;
  }
  async function saveGarajDeger(f) {
    const deger = num(f.deger.value); if (!(deger > 0)) throw new Error('Tahmini değer okunamadı');
    const C = await loadCar(true), R = C.infoRow;
    const satir = (ad, i) => R[ad] || C.rows + 1 + i;
    await write(IDS.car, [
      { range: `'Araç'!A${satir('Güncel tahmini değer (TR) (₺)', 0)}:C${satir('Güncel tahmini değer (TR) (₺)', 0)}`, values: [['Güncel tahmini değer (TR) (₺)', deger, 'Kullanıcının girdiği TR piyasa tahmini']] },
      { range: `'Araç'!A${satir('Tahmini değer tarihi', 1)}:B${satir('Tahmini değer tarihi', 1)}`, values: [['Tahmini değer tarihi', f.tarih.value.trim()]] }]);
    STATE.car = null; toast('Tahmini değer kaydedildi');
  }
  function tradeLines(row, bought, sold, rates, C, x) {
    if (!row) return '';
    const buyTry = tradeAmount(row['Alış ₺']), buyUsd = tradeAmount(row['Alış $']);
    const sellTry = tradeAmount(row['Satış ₺']), sellUsd = tradeAmount(row['Satış $']);
    const guncel = !!(x && x._now);
    const tahmin = guncel && C ? garajTahminiDeger(C) : null;
    const cikisTry = guncel ? tahmin.deger : sellTry; // satış ya da şimdi satsam (TR tahmini)
    if (buyTry == null && cikisTry == null) return '';
    const usdTry = rates.TRY > 0 ? rates.TRY : null, gramBugun = rates.GAU > 0 ? rates.GAU : null;
    const isaret = v => (v > 0 ? '+' : v < 0 ? '−' : '') + unitMoney(Math.abs(v), 'TRY');
    const yuzde = (v, baz) => baz > 0 ? ` · %${fmt(Math.abs(v) / baz * 100, 1)}` : '';
    const satir = (baslik, aciklama, deger, fark, baz, ikon) => ({ fark, html: `<li><span class="g-senaryo">${ikon ? gIkon(ikon) : ''}<span><b>${baslik}</b><small>${aciklama}</small></span></span><span class="fv"><b>${deger}</b>${fark != null ? `<small class="${fark > 0 ? 'pos' : fark < 0 ? 'neg' : ''}">${isaret(fark)}${yuzde(fark, baz)}</small>` : ''}</span></li>` });
    const bloklar = [];
    // 1) Araç senaryosu
    if (buyTry != null && cikisTry != null) {
      const fark = cikisTry - buyTry;
      bloklar.push(satir(guncel ? '1 · Araç (şimdi satsam, TR tahmini)' : '1 · Araç', `Alış ${unitMoney(buyTry, 'TRY')} → ${guncel ? 'tahmini değer' : 'satış'} ${unitMoney(cikisTry, 'TRY')}${guncel ? ' · ' + esc(tahmin.tarih) + ', ' + esc(tahmin.kaynak) : ''}`, unitMoney(cikisTry, 'TRY'), fark, buyTry, 'arac-suv'));
    }
    // 2) Dolar senaryosu: satış TL'si o günkü kurla dolar, bugün tekrar TL (satılan araçta satış $, güncelde alış $)
    const dolarBaz = guncel ? buyUsd : sellUsd, dolarBazTry = guncel ? buyTry : sellTry;
    if (dolarBaz != null && usdTry) {
      const bugun = dolarBaz * usdTry;
      bloklar.push(satir(guncel ? '2 · Dolar (alış tutarı dolarda kalsaydı)' : '2 · Dolar (satıp dolar tutsaydım)', `${unitMoney(dolarBazTry, 'TRY')} → $${fmt(dolarBaz)} → bugünkü kurla`, unitMoney(bugun, 'TRY'), dolarBazTry != null ? bugun - dolarBazTry : null, dolarBazTry, 'dolar'));
    }
    // 3) Altın senaryosu: satış TL'si o ayın gram fiyatıyla gram, bugün tekrar TL
    const altinAy = ayAnahtar(guncel ? bought : sold), gramOgun = altinAy ? ALTIN_GECMIS[altinAy] : null;
    const altinBazTry = guncel ? buyTry : sellTry;
    if (altinBazTry != null && gramOgun && gramBugun) {
      const gram = altinBazTry / gramOgun, bugun = gram * gramBugun;
      bloklar.push(satir(guncel ? '3 · Altın (alış tutarı altında kalsaydı)' : '3 · Altın (satıp altın alsaydım)', `${unitMoney(altinBazTry, 'TRY')} → ${fmt(gram, 1)} g (${altinAy} ort. ${fmt(gramOgun)} ₺/g, TCMB) → bugünkü gramla`, unitMoney(bugun, 'TRY'), bugun - altinBazTry, altinBazTry, 'altin'));
    } else if (altinBazTry != null) {
      bloklar.push(satir('3 · Altın', gramBugun ? 'Satış ayına ait tarihsel gram fiyatı kayıtlı değil' : 'Bugünkü gram altın fiyatı alınamadı', '–', null, null, 'altin'));
    }
    // Sahiplik maliyeti: bu araca kayıtlı yakıt+gider (KRW) varsa göster; yoksa uydurma
    let maliyet = '';
    if (C && x) {
      const key = v => String(v || '').trim().toLocaleLowerCase('tr');
      const ad = key([x['Marka'], x['Model']].filter(Boolean).join(' '));
      const yakit = C.fuel.filter(e => key(e['Araç'] || e['Marka / model']) === ad).reduce((t, e) => t + fuelParts(e).e, 0);
      const gider = C.exp.filter(e => key(e['Araç'] || e['Marka / model']) === ad).reduce((t, e) => t + (+e['Tutar (₩)'] || 0), 0);
      if (yakit || gider) maliyet = `<p class="small mute">Kayıtlı sahiplik gideri: yakıt ${money(yakit, 'KRW')} + bakım/diğer ${money(gider, 'KRW')} = <b>${money(yakit + gider, 'KRW')}</b> (yalnız GARAJ'a işlenmiş kayıtlar).</p>`;
    }
    const alisSatir = buyTry != null ? `<div class="gtr"><strong>Alış</strong>${bought ? `<small>${[bought.month && AY[bought.month - 1], bought.year].filter(Boolean).join(' ')}</small>` : ''}<b>${unitMoney(buyTry, 'TRY')}</b>${buyUsd != null ? `<b>$${fmt(buyUsd)}</b>` : ''}</div>` : '';
    const cikisSatir = cikisTry != null ? `<div class="gtr"><strong>${guncel ? 'Tahmini değer (TR)' : 'Satış'}</strong>${sold ? `<small>${[sold.month && AY[sold.month - 1], sold.year].filter(Boolean).join(' ')}</small>` : ''}<b>${unitMoney(cikisTry, 'TRY')}</b>${sellUsd != null ? `<b>$${fmt(sellUsd)}</b>` : ''}</div>` : '';
    if (!bloklar.length) return `<div class="gtrade">${alisSatir}${cikisSatir}</div>`;
    return `<div class="gtrade">${alisSatir}${cikisSatir}
      <section class="gtrade-diff"><h4 class="g-baslik">${gIkon('alim-satim', 'g-ikon-kucuk')}<span>Üç senaryo (bugünkü kur/gramla)</span></h4><ul>${bloklar.map(b => b.fark != null && b.fark === Math.max(...bloklar.map(x => x.fark ?? -Infinity)) ? b.html.replace('<li>', '<li class="g-en-iyi">').replace('</b><small>', '</b> <span class="g-en-iyi-rozet">En iyi senaryo</span><small>') : b.html).join('')}</ul>${maliyet}
      <p class="small mute">Dolar ve altın satırları, satış tutarının o gün çevrilip bugün geri çevrilmesidir; kur farkı araç kârı değildir. Yatırım tavsiyesi değildir.</p></section></div>`;
  }
  function tradeSummary(C) {
    const rows = (C.trade || []).filter(r => typeof r['Satış $'] === 'number' && typeof r['Alış $'] === 'number');
    if (!rows.length) return '';
    const al = rows.reduce((t, r) => t + r['Alış $'], 0), sat = rows.reduce((t, r) => t + r['Satış $'], 0), d = sat - al;
    return `<div class="kpis"><div class="kpi"><b>$${fmt(al)}</b><span>Satılan ${rows.length} aracın alış toplamı</span></div><div class="kpi"><b>$${fmt(sat)}</b><span>Satış toplamı</span></div>
      <div class="kpi"><b class="${d >= 0 ? 'pos' : 'neg'}">${d >= 0 ? '+' : '−'}$${fmt(Math.abs(d))}</b><span>Dolar bazında toplam sonuç</span></div></div>`;
  }
  function historyBlock(C, rates) {
    const currentPhoto = carPhotos()[0]?.src;
    const privatePhotos = garagePhotos();
    const items = [...C.old, { 'Dönem': 'Güncel araç', 'Marka': C.info['Marka / model'] || 'Araç', 'Model yılı': C.info['Model yılı'], 'Motor': C.info['Motor'], 'Renk': C.info['Renk'], _now: true }];
    setTimeout(() => document.querySelectorAll('img[data-drive]').forEach(im => driveImg(im.dataset.drive, im.dataset.driveKey).then(url => {
      im.src = url;
      im.classList.add('on');
    }).catch(() => {
      im.removeAttribute('data-drive');
      im.closest('.gimg')?.replaceChildren(Object.assign(document.createElement('span'), { className: 'gnow', textContent: 'Fotoğraf açılamadı' }));
    })), 40);
    return `${gBaslik('alim-satim', 'Araç geçmişi')}${tradeSummary(C)}<p class="small mute">Her araçta üç senaryo: araç sonucu, satış tutarı dolarda kalsaydı ve altında kalsaydı bugünkü karşılığı. Güncel araçta Türkiye tahmini değeri kullanılır.</p><div class="garage mod20-car-gallery">${items.map(x => { const name = [x['Marka'], x['Model']].filter(Boolean).join(' ');
      const photo = ['Görsel', 'Fotoğraf', 'Fotoğraf bağlantısı', 'Fotoğraf URL'].map(key => vehicleImage(x[key])).find(Boolean);
      const privateCover = garagePhoto(name, privatePhotos);
      const studioCover = !x._now && garageStudioPhoto(name);
      const cover = privateCover ? `<img src="${privateCover}" alt="${esc(name)}" loading="lazy">`
        : x._now ? `<img src="${currentPhoto || 'img/otag/garaj-arac.webp'}" alt="${esc(name)}" loading="lazy">`
        : studioCover ? `<img src="${studioCover}" alt="${esc(name)} · 3B model görseli" loading="lazy" decoding="async">`
        : photo?.id ? `<img data-drive="${esc(photo.id)}" data-drive-key="${esc(photo.resourceKey)}" alt="${esc(name)}" loading="lazy">`
        : photo?.url ? `<img src="${esc(photo.url)}" alt="${esc(name)}" loading="lazy" referrerpolicy="no-referrer">`
        : '<span class="gnow">Fotoğraf yok</span>';
      const trade = tradeRow(C, x), bought = tradeDate(trade?.['Alış (ay/yıl)']), sold = tradeDate(trade?.['Satış (ay/yıl)']);
      const kept = ownership(bought, sold, x['Dönem']);
      const key = s => String(s || '').trim().toLocaleLowerCase('tr');
      const matching = C.exp.filter(e => key(e['Araç'] || e['Marka / model']) === key(name));
      const matchingFuel = C.fuel.filter(e => key(e['Araç'] || e['Marka / model']) === key(name));
      return `<article class="gcar${x._now ? ' now' : ''}">
      <div class="gimg">${cover}<span class="gimg-etiket">${esc(x['Dönem'])}${kept ? ' · ' + esc(kept) : ''}</span></div>
      <div class="gbody"><span class="gyear">${esc(x['Dönem'])}</span><b>${esc(name)}</b>
      <dl class="g-ozellikler">${[['Model yılı', x['Model yılı'], 'takvim-hatirlatma'], ['Motor', x['Motor'], 'bakim-anahtar'], ['Yakıt', x['Yakıt'], 'yakit-pompa'], ['Vites', x['Vites'], 'surus-direksiyon'], ['Renk', x['Renk'], 'arac-suv'], ['Donanım paketi', x['Donanım paketi'] || (x['O yılın paketleri'] ? 'Paket? ' + x['O yılın paketleri'] : ''), 'alim-satim'], ['Sahiplik süresi', kept, 'gosterge-km']].filter(([, v]) => v).map(([etiket, deger, ikon]) => `<div class="g-ozellik">${gIkon(ikon, 'g-ikon-kucuk')}<span><dt>${etiket}</dt><dd>${esc(deger)}</dd></span></div>`).join('')}</dl>
      ${x._now ? '<button type="button" class="btn ghost" data-go="arac/guncel">Araç sayfasını aç</button>' : matching.length || matchingFuel.length ? `<details><summary>Bakım, yakıt ve gider</summary><ul>${[...matching.map(e => [e.d, e['Açıklama'] || e['Tür'], e['Tutar (₩)']]), ...matchingFuel.map(e => [e.d, e['İstasyon'] || 'Yakıt', fuelParts(e).e])].sort((a, b) => b[0] - a[0]).map(([date, title, cost]) => `<li>${esc(date.toLocaleDateString('tr-TR'))} · ${esc(title)}${cost ? ` · ${money(cost, 'KRW')}` : ''}</li>`).join('')}</ul></details>` : ''}</div>${tradeLines(trade, bought, sold, rates, C, x)}</article>`; }).join('')}</div>`;
  }
  function carHero(I, ks, fuel) {
    const P = carPhotos();
    const privateCover = garagePhoto(I['Marka / model'] || '');
    const shortDate = d => d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' });
    const consumption = ks.life > 0 ? ks.life : ks.since;
    const anchor = ks.kmAcik;
    const stats = `<span class="c3stat"><b>${ks.km ? fmt(ks.km) + ' km' : '–'}</b><span>Kilometre${anchor ? ' <i class="c3chevron" aria-hidden="true"></i>' : ''}</span></span>
      ${consumption > 0 ? `<span class="c3stat"><b>${fmt(consumption, 1)} <small>L/100 km</small></b><span>Ort. tüketim</span></span>` : ''}
      <span class="c3stat"><b>${fuel ? money(fuelParts(fuel).e, 'KRW') : '–'}</b><span>Son yakıt${fuel ? ' · ' + esc(shortDate(fuel.d)) : ''}</span></span>`;
    const origin = anchor ? [anchor.capaT && shortDate(new Date(anchor.capaT)), anchor.kaynak, fmt(anchor.capaKm)].filter(Boolean).join(' ') : '';
    const strip = anchor ? `<details class="c3distance"><summary class="c3stats">${stats}</summary>
      <p class="c3calc"><strong>Kilometre hesabı</strong> · ${esc(origin)} + ${anchor.n} sürüş (${fmt(anchor.sonraKm, 1)} km)</p></details>`
      : `<div class="c3stats">${stats}</div>`;
    const meta = [I['Model yılı'], I['Motor'], I['Renk']].filter(Boolean).join(' · ');
    const info = `<header class="c3info"><div><span class="c3eyebrow">Garajım</span><b>${esc(I['Marka / model'] || 'Araç')}</b>${meta ? `<small>${esc(meta)}</small>` : ''}</div>${I['Plaka'] ? `<span class="plate">${esc(I['Plaka'])}</span>` : ''}</header>`;
    const tools = inApp() && window.Android.pickCarPhotos ? `<div class="c3tools"><button class="btn sm" data-p="carphoto-add">+ Fotoğraf</button>${P.length ? '<button class="btn sm ghost" data-p="carphoto-del">Bu fotoğrafı sil</button>' : ''}</div>` : '';
    const all = [...(privateCover ? [{ src: privateCover, private: true }] : []), ...P, { src: 'img/otag/garaj-arac.webp', id: '' }];
    return `<div class="car3d photo mod20-car-hero">${info}<div class="cgal-frame"><div class="cgal" id="cgal" tabindex="0" aria-label="Araç fotoğraf galerisi">${all.map((x, i) => `<img src="${x.src}" ${x.id ? `data-id="${esc(x.id)}"` : ''} alt="${x.private ? 'Özel araç fotoğrafı' : x.id ? 'Yüklenen araç fotoğrafı ' + (i + 1) : 'Temsili araç görseli'}" decoding="async"${i ? ' loading="lazy"' : ''}>`).join('')}</div>
      ${all.length > 1 ? `<div class="cdots" aria-hidden="true">${all.map((_, i) => `<i class="${i ? '' : 'on'}"></i>`).join('')}</div>` : ''}</div>${strip}</div>${tools}`;
  }
  document.addEventListener('scroll', e => {
    const g = e.target; if (!g || g.id !== 'cgal') return;
    const i = Math.round(g.scrollLeft / g.clientWidth); g.parentNode.querySelectorAll('.cdots i').forEach((d, k) => d.classList.toggle('on', k === i));
  }, true);
  function tripSetup(st) {
    if (!st) return '';
    const ok = st.fine && st.background && st.bluetooth;
    const row = (lab, good, hint) => `<div class="crow"><span>${lab}</span><b class="${good ? 'pos' : 'neg'}">${good ? '✓' : hint || '✗'}</b></div>`;
    let devs = '';
    if (STATE.pickCar) {
      let L = []; try { L = JSON.parse(window.Android.listBtDevices()); } catch (e) { }
      devs = `<div class="list" style="margin-top:8px">${L.length ? L.map(d => `<button class="row" data-p="setcar" data-a="${esc(d.addr)}" data-n="${esc(d.name)}"><span class="d"><b>🚗</b></span><span class="t">${esc(d.name)}<small>${esc(d.addr)}</small></span><span></span></button>`).join('') : '<div class="empty">Eşleşmiş Bluetooth cihazı bulunamadı. Önce Bluetooth iznini verin ve telefonu araca bir kez eşleyin.</div>'}</div>`;
    }
    return `${gBaslik('surus-direksiyon', 'Otomatik kayıt')}<div class="card">
      ${row('Konum izni', st.fine)}${row('Konum: “Her zaman izin ver”', st.background, 'ayarlardan')}${row('Bluetooth izni', st.bluetooth)}${row('Bildirim izni', st.notify)}
      ${row('Araç Bluetooth’u', !!st.carName, 'seçilmedi')}${st.carName ? `<p class="small mute" style="margin:4px 0">Seçili: ${esc(st.carName)}</p>` : ''}
      ${row('Şu an kayıt', st.recording, 'kapalı')}
      <div class="inline" style="margin-top:10px">${!ok ? '<button class="btn" data-p="perm">İzinleri ver</button>' : ''}<button class="btn ghost" data-p="pickcar">${st.carName ? 'Aracı değiştir' : 'Aracı seç'}</button>
      ${st.recording ? '<button class="btn ghost" data-p="tripstop">Kaydı durdur</button>' : '<button class="btn ghost" data-p="tripstart">Elle başlat</button>'}</div>${devs}
      <p class="note">Telefon seçtiğiniz aracın Bluetooth’una bağlanınca kayıt kendiliğinden başlar, bağlantı kopunca biter. Kayıt sürerken bildirim çubuğunda “Yolculuk kaydediliyor” görünür.</p></div>`;
  }
  async function drawMap(TP, tek) {
    const el = document.getElementById('tripmap'); if (!el) return;
    loadCss('https://unpkg.com/leaflet@1.9.4/dist/leaflet.css');
    await loadScript('https://unpkg.com/leaflet@1.9.4/dist/leaflet.js', 'sha256-20nQCchB9co0qIjJZRGuk2/Z9VM+kNiyxNV1lvTlZBo=');
    if (!window.L || !document.getElementById('tripmap')) return;
    const map = L.map(el, { zoomControl: true, attributionControl: true });
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18, attribution: '© OpenStreetMap' }).addTo(map);
    const all = [];
    TP.forEach((t, i) => {
      if (!t.pts || t.pts.length < 2) return;
      L.polyline(t.pts, { color: tek || i === 0 ? '#d7141e' : '#111', weight: tek ? 5 : 4, opacity: tek || i === 0 ? .95 : .55 }).addTo(map); all.push(...t.pts);
      if (tek) { L.circleMarker(t.pts[0], { radius: 7, color: '#fff', weight: 2, fillColor: '#2f9e44', fillOpacity: 1 }).addTo(map).bindTooltip('Başlangıç'); L.circleMarker(t.pts[t.pts.length - 1], { radius: 7, color: '#fff', weight: 2, fillColor: '#d7141e', fillOpacity: 1 }).addTo(map).bindTooltip('Varış'); }
    });
    if (all.length) map.fitBounds(all, { padding: [20, 20] }); else map.setView([37.5665, 126.978], 11);
  }
  // Genel, stilize SUV (marka/model tasarımı değil)
  async function draw3d(I) {
    const el = document.getElementById('car3d'); if (!el) return;
    await loadScript('https://cdnjs.cloudflare.com/ajax/libs/three.js/r128/three.min.js', 'sha512-dLxUelApnYxpLt6K2iomGngnHO83iUvZytA3YjDUCjT0HDOHKXnVYdf3hU4JjM8uEhxf9nD1/ey98U3t2vZ0qQ==');
    if (!window.THREE || !document.getElementById('car3d')) return;
    const W = el.clientWidth, H = el.clientHeight;
    const scene = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera(35, W / H, 0.1, 100); cam.position.set(6.2, 2.6, 6.2); cam.lookAt(0, 0.6, 0);
    const r = new THREE.WebGLRenderer({ antialias: true, alpha: true }); r.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); r.setSize(W, H); el.appendChild(r.domElement);
    scene.add(new THREE.HemisphereLight(0xffffff, 0x444444, 0.9)); const dl = new THREE.DirectionalLight(0xffffff, 0.8); dl.position.set(5, 8, 4); scene.add(dl);
    const paint = new THREE.MeshStandardMaterial({ color: 0xb3a48f, metalness: 0.35, roughness: 0.45 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x1d1d1d, metalness: 0.2, roughness: 0.6 });
    const glass = new THREE.MeshStandardMaterial({ color: 0x223040, metalness: 0.6, roughness: 0.15 });
    const car = new THREE.Group();
    const box = (w, h, d, m, x, y, z) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.set(x, y, z); car.add(b); return b; };
    box(4.5, 0.9, 1.9, paint, 0, 0.85, 0);          // gövde
    box(4.55, 0.25, 1.95, dark, 0, 0.42, 0);         // alt koruma
    const cab = box(2.7, 0.75, 1.75, paint, -0.25, 1.65, 0); // kabin
    box(2.72, 0.55, 1.77, glass, -0.25, 1.62, 0).scale.set(1, 1, 1.002); // camlar (şerit)
    box(0.06, 0.62, 1.5, glass, 1.13, 1.6, 0);       // ön cam
    box(1.2, 0.05, 1.6, dark, -0.4, 2.06, 0);        // tavan rayı
    box(0.05, 0.14, 1.5, dark, 2.26, 0.95, 0);       // ön ızgara
    box(0.05, 0.08, 0.5, new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x777777 }), 2.27, 1.12, 0.62);
    box(0.05, 0.08, 0.5, new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0x777777 }), 2.27, 1.12, -0.62);
    box(0.05, 0.1, 1.7, new THREE.MeshStandardMaterial({ color: 0xaa1111, emissive: 0x440000 }), -2.27, 1.12, 0);
    const wheelG = new THREE.CylinderGeometry(0.42, 0.42, 0.32, 28); const rimM = new THREE.MeshStandardMaterial({ color: 0x9a9a9a, metalness: 0.8, roughness: 0.3 });
    [[1.45, 0.98], [1.45, -0.98], [-1.45, 0.98], [-1.45, -0.98]].forEach(([x, z]) => { const w = new THREE.Mesh(wheelG, dark); w.rotation.x = Math.PI / 2; w.position.set(x, 0.42, z); car.add(w); const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.34, 20), rimM); rim.rotation.x = Math.PI / 2; rim.position.set(x, 0.42, z); car.add(rim); });
    if (I['Plaka']) { const c = document.createElement('canvas'); c.width = 256; c.height = 64; const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 64); g.strokeStyle = '#111'; g.lineWidth = 4; g.strokeRect(2, 2, 252, 60); g.fillStyle = '#111'; g.font = 'bold 30px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(String(I['Plaka']), 128, 34);
      const pm = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c) }); [[2.285, 0], [-2.285, Math.PI]].forEach(([x, ry]) => { const p = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.16), pm); p.position.set(x, 0.72, 0); p.rotation.y = ry + Math.PI / 2; car.add(p); }); }
    scene.add(car);
    const ground = new THREE.Mesh(new THREE.CircleGeometry(3.6, 48), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.12 })); ground.rotation.x = -Math.PI / 2; scene.add(ground);
    let rot = 0.6, drag = null, auto = true;
    el.addEventListener('pointerdown', e => { drag = e.clientX; auto = false; el.setPointerCapture(e.pointerId); });
    el.addEventListener('pointermove', e => { if (drag != null) { rot += (e.clientX - drag) * 0.01; drag = e.clientX; } });
    el.addEventListener('pointerup', () => { drag = null; });
    const reduce = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    (function loop() { if (!document.body.contains(el)) return; if (auto && !reduce) rot += 0.004; car.rotation.y = rot; r.render(scene, cam); requestAnimationFrame(loop); })();
  }
  // Oran Araç tablosundan alınır. Oran bilgisi eksikse mevcut tahmin kullanılır.
  function fuelRate(C) { const v = parseFloat(String((C.info || {})['Diplomatik indirim (%)'] || '').replace(',', '.')); return v > 0 && v < 100 ? v / 100 : 0.42475; }
  function fuelParts(f) {
    const g = Math.max(0, +f['Tutar (₩)'] || 0);
    const value = f['Ekstre tutarı (₩)'];
    const net = value == null || String(value).trim() === '' ? NaN : num(value);
    const eHam = Number.isFinite(net) && net >= 0 && net <= g ? net : null;
    const dHam = f['Diplomatik indirim (₩)'] === '' || f['Diplomatik indirim (₩)'] == null ? null : +f['Diplomatik indirim (₩)'] || 0;
    // Tutarlılık: ekstre + indirim = pompa; negatif indirim ya da pompadan büyük ekstre olamaz
    const dsc = Math.min(g, Math.max(0, eHam != null ? g - eHam : (dHam || 0)));
    const e = g - dsc;
    const L = +String(f['Litre'] || '').replace(',', '.') || 0;
    return { g, e, dsc, L, gL: L ? g / L : 0, eL: L ? e / L : 0, dL: L ? dsc / L : 0 };
  }
  function kesimDonemi(d, gun) { // ekstre kesim günü 'gun': gun+1 .. sonraki ayın gun'ü bir dönem
    const y = d.getFullYear(), m = d.getMonth(); const end = d.getDate() <= gun ? new Date(y, m, gun) : new Date(y, m + 1, gun);
    return { key: end.getFullYear() + '-' + String(end.getMonth() + 1).padStart(2, '0'), end, start: new Date(end.getFullYear(), end.getMonth() - 1, gun + 1) };
  }
  function fuelTotals(fuel, today, monthStart) {
    const yearStart = new Date(today.getFullYear(), 0, 1);
    const total = () => ({ g: 0, e: 0, dsc: 0, L: 0, count: 0, measured: 0 });
    const month = total(), year = total();
    for (const f of fuel) {
      if (f.d < yearStart || f.d > today) continue;
      const parts = fuelParts(f);
      for (const period of f.d >= monthStart ? [month, year] : [year]) {
        period.g += parts.g;
        period.e += parts.e;
        period.dsc += parts.dsc;
        period.L += parts.L;
        period.count++;
        if (parts.L > 0) period.measured++;
      }
    }
    return { month, year };
  }
  function fuelSummary({ month, year }, start) {
    const card = (label, o) => `<article class="kpi"><span>${esc(label)}</span><b>${o.measured ? fmt(o.L, 1) + ' L' : '–'}</b>
      ${o.count ? `<span>Pompa <strong>${money(o.g, 'KRW')}</strong></span><span>İndirimli ödeme <strong>${money(o.e, 'KRW')}</strong></span>
      <span class="pos">Diplomatik indirim <strong>${money(o.dsc, 'KRW')}</strong></span>
      ${o.measured < o.count ? '<span>Litre toplamı, miktarı girilen kayıtları kapsar</span>' : ''}` : '<span>Yakıt alımı kayıtlı değil</span>'}</article>`;
    return `<section aria-labelledby="garaj-yakit"><h2 class="g-baslik" id="garaj-yakit">${gIkon('yakit-pompa')}<span>Yakıt ve diplomatik indirim</span></h2>
      <div class="kpis two">${card(AY[start.getMonth()] + ' ' + start.getFullYear(), month)}${card(start.getFullYear() + ' toplamı', year)}</div></section>`;
  }
  function fuelReport(C) {
    const gun = parseInt((C.info || {})['Ekstre kesim günü'], 10) || 5;
    const per = {}, yil = {};
    C.fuel.forEach(f => { if (!f.d) return; const p = fuelParts(f); const k = kesimDonemi(f.d, gun); const y = f.d.getFullYear();
      for (const [M, key, extra] of [[per, k.key, k], [yil, y, null]]) { const o = M[key] || (M[key] = { g: 0, e: 0, dsc: 0, L: 0, n: 0, k: extra }); o.g += p.g; o.e += p.e; o.dsc += p.dsc; o.L += p.L; o.n++; } });
    const row = (ad, o) => `<div class="crow"><span>${ad}<small class="mute"> · ${o.n} alım${o.L ? ' · ' + fmt(o.L, 1) + ' L' : ''}</small></span><b>${money(o.e, 'KRW')}<small class="pos" style="display:block;font-weight:600">−${money(o.dsc, 'KRW')} indirim</small></b></div>`;
    const ps = Object.keys(per).sort().reverse().slice(0, 6), ys = Object.keys(yil).sort().reverse();
    if (!ps.length) return '';
    return `${gBaslik('kart-odeme', 'Ekstre dönemleri ve yıllık toplam')}<p class="small mute">Kesim günü ${gun}: her dönem önceki ayın ${gun + 1}’inden bu ayın ${gun}’ine kadar. Tutarlar ekstreye yansıyan; altında uygulanan diplomatik indirim.</p>
      <div class="card">${ps.map(k => { const o = per[k]; return row(`${o.k.start.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' })} – ${o.k.end.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short', year: 'numeric' })}`, o); }).join('')}</div>
      <div class="card">${ys.map(y => row(`<b>${y} yılı</b>`, yil[y])).join('')}${ys.map(y => { const o = yil[y]; return o.g ? `<p class="small mute" style="margin:4px 0 0">${y}: pompa ${money(o.g, 'KRW')} → ekstre ${money(o.e, 'KRW')} · ortalama indirim %${fmt(o.dsc / o.g * 100, 1)}</p>` : ''; }).join('')}</div>`;
  }
  function fuelForm(C, x) {
    const p = x ? fuelParts(x) : null, nv = v => v === '' || v == null ? '' : String(v).replace('.', ',');
    return `<form class="card pform" data-form="fuel">${x ? `<input type="hidden" name="row" value="${x._row}"><h3 style="margin-top:0">Yakıt kaydını düzenle</h3>` : ''}
      <div class="sel2">${field('Tarih', `<input type="date" name="date" required value="${x ? ymd(x.d) : ymd(new Date())}">`)}${field('Km sayacı', `<input name="km" inputmode="numeric" placeholder="ör. 12345" value="${x ? esc(x['Km sayacı']) : ''}">`)}</div>
      <div class="sel2">${field('Litre', `<input name="lit" inputmode="decimal" placeholder="ör. 42,5" value="${x ? esc(nv(x['Litre'])) : ''}">`)}${field('Pompa tutarı (₩)', `<input name="amount" inputmode="numeric" required placeholder="ör. 72000" value="${p ? p.g : ''}">`)}</div>
      <div class="sel2">${field('Tam depo', `<select name="full">${['Evet', 'Hayır'].map(o => `<option ${x && x['Tam depo'] === o ? 'selected' : ''}>${o}</option>`).join('')}</select>`)}${field('İstasyon', `<input name="station" placeholder="ör. SK Enerji" value="${x ? esc(x['İstasyon']) : ''}">`)}</div>
      ${field('Kart', `<input name="card" value="${esc(x ? x['Kart'] : C.info['Yakıt kartı'] || '')}">`)}
      ${x ? field('Ekstreye yansıyan (₩) — boş bırakırsan indirim oranıyla hesaplanır', `<input name="ekstre" inputmode="numeric" value="${p && p.dsc ? p.e : ''}">`) : ''}
      <label class="small" style="display:flex;gap:8px;align-items:center;margin:6px 0"><input type="checkbox" name="dip" ${!x || (p && p.dsc) ? 'checked' : ''}> Diplomatik indirim uygula (%${fmt(fuelRate(C) * 100, 2)}; ekstreye indirimli tutar yansır)</label>
      <label class="small" style="display:flex;gap:8px;align-items:center;margin:6px 0"><input type="checkbox" name="toexp" checked> ${x ? 'Harcamalar tablosundaki karşılığını da güncelle' : 'Harcamalar tablosuna ekstre tutarıyla “Yakıt” olarak ekle'}</label>
      <div class="inline"><button class="btn" type="submit">Kaydet</button><button class="btn ghost" type="button" data-p="form-close">Vazgeç</button>${x ? `<button class="btn ghost" type="button" data-p="fuel-sil" data-v="${x._row}" style="margin-left:auto">${STATE.silOnay === x._row ? 'Eminim, sil' : 'Sil'}</button>` : ''}</div></form>`;
  }
  const fuelExpenseRef = o => /^GARAJ yakıt #(\d+)(?:\s|$)/.exec(String(o['Not'] || ''))?.[1];
  function shinhanFuelCard(C, cards) {
    const configured = String(C.info['Yakıt kartı'] || '').trim();
    const names = cards.filter(c => c['Tür'] === 'Kredi kartı' && c['Durum'] !== 'Kapalı' && c['Para birimi'] === 'KRW')
      .map(c => c['Kart / hesap']).filter(name => kartAnahtar(name) === 'shinhancard');
    if (names.includes(configured)) return configured;
    if (names.length === 1) return names[0];
    if (names.length > 1) throw Error('Araç tablosundaki Yakıt kartı alanına kartının Kartlar’daki tam adını yaz.');
    return kartAnahtar(configured) === 'shinhancard' ? configured : 'Shinhan Card';
  }
  function fuelExpenseSchema(H) {
    if (!['Tarih', 'Kategori', 'Kart / hesap', 'Tutar (kart para birimi)', 'Not'].every(key => H.h.includes(key))) {
      throw Error('Harcamalar tablosunda yakıtı karta bağlamak için gereken sütunlar eksik.');
    }
  }
  async function addFuelExpense(H, fuel) {
    fuelExpenseSchema(H);
    const { g, e, dsc } = fuelParts(fuel);
    // X19: not tek başına "var" sayılmaz; başka yakıtı gösteren notlu satır bu yakıtın karşılığı değildir.
    const exists = H.list.some(o => o['Kategori'] === 'Yakıt' && (
      (!fuelExpenseRef(o) || fuelExpenseRef(o) === String(fuel._row))
        && !['Onay bekliyor', 'Reddedildi', 'Silindi'].includes(o['Durum']) && (!o['Para birimi'] || o['Para birimi'] === 'KRW')
        && kartAnahtar(o['Kart / hesap']) === kartAnahtar(fuel['Kart'])
        && typeof o['Tarih'] === 'number' && num(o['Tutar (kart para birimi)']) === e
        && (+serialDate(o['Tarih']) === +fuel.d || (fuel['İstasyon']
          && categoryName(o['Açıklama / işyeri']) === categoryName(fuel['İstasyon'])
          && Math.abs(serialDate(o['Tarih']) - fuel.d) <= 4 * 864e5))
    ));
    if (exists) return false;
    await write(IDS.fin, cellsFor('Harcamalar', H.h, firstEmpty(H.list, 'Tarih'), {
      'Tarih': trDate(ymd(fuel.d)), 'Açıklama / işyeri': fuel['İstasyon'] || 'Yakıt', 'Kategori': 'Yakıt',
      'Kart / hesap': fuel['Kart'], 'Tutar (kart para birimi)': e, 'Para birimi': 'KRW', 'Kaynak': 'Elle',
      'Not': 'GARAJ yakıt #' + fuel._row + (dsc ? ' · pompa ' + g + ' ₩, diplomatik indirim ' + dsc + ' ₩ (KDV iadesine girmez)' : ''),
    }));
    STATE.fin = null;
    return true;
  }
  // X19 / ERG-74: "GARAJ yakıt #N" notu tek başına bağlantı sayılmaz (satır numarası sıralamayla kayar).
  // Eşleşme TAMGA.garajDefterdar.giderEsle ile: Bağlantı sütunu ya da tarih + kart + ekstre tutarı birebir TEK aday.
  // durum: 'tam' (r dolu) · 'yok' · 'coklu' · 'belirsiz' (son ikisinde silme/düzenleme durur, iki kayıt da korunur).
  async function fuelHarcama(x, C = null) {
    const GD = window.TAMGA && window.TAMGA.garajDefterdar;
    if (!GD) throw new Error('GARAJ–DEFTERDAR eşleştirmesi yüklenmedi; Harcamalar’a dokunulmadı');
    // T10: sabit 1501 satır sınırı yok; sağa eklenen Kimlik/Bağlantı/Sürüm sütunları da okunur.
    const [h] = await read(IDS.fin, ['Harcamalar!A1:AZ']); const H = objs(h);
    if (!H.h.length) throw new Error('Harcamalar okunamadı; hiçbir şey yazılmadı');
    const gunOf = o => (typeof o['Tarih'] === 'number' ? +serialDate(o['Tarih']) : NaN);
    const diger = C ? C.fuel.filter(o => o._row !== x._row).map(o => ({ satir: o._row, gun: +o.d, kart: o['Kart'], ekstre: fuelParts(o).e })) : null;
    const esle = GD.giderEsle({ yakit: { satir: x._row, gun: +x.d, kart: x['Kart'], ekstre: fuelParts(x).e, kimlik: x['Kimlik'] || '' },
      harcamalar: H.list, basliklar: H.h, kartAnahtar, gunOf, tutarOf: o => num(o['Tutar (kart para birimi)']), digerYakitlar: diger });
    return { H, r: esle.durum === 'tam' ? esle.kayit : null, esle };
  }
  // Satır yazımından hemen önce yeniden okur: satır hâlâ aynı kayıt değilse yazım yapılmaz (araya sıralama/ekleme girmiş olabilir).
  async function satirHalaAyni(id, sayfa, basliklar, beklenen, alanlar) {
    const [v] = await read(id, [`'${sayfa}'!A${beklenen._row}:${colL(basliklar.length - 1)}${beklenen._row}`]);
    const o = {}; basliklar.forEach((b, i) => { o[b] = ((v && v[0]) || [])[i] ?? ''; });
    return window.TAMGA.garajDefterdar.satirUyar(o, beklenen, alanlar);
  }
  // X21: yeniden okuma kaydı belirleyen bütün alanları karşılaştırır (sayfada var olanlar; formül sütunları hariç).
  const yakitAlan = h => window.TAMGA.garajDefterdar.alanlar(h, window.TAMGA.garajDefterdar.YAKIT_ALANLARI);
  const giderAlan = h => window.TAMGA.garajDefterdar.alanlar(h, window.TAMGA.garajDefterdar.GIDER_ALANLARI);
  function cexpForm(C) {
    return `<form class="card pform" data-form="cexp">
      <div class="sel2">${field('Tarih', `<input type="date" name="date" required value="${ymd(new Date())}">`)}${field('Tür', `<select name="type">${C.types.map(t => `<option>${esc(t)}</option>`).join('')}</select>`)}</div>
      ${field('Açıklama', '<input name="desc">')}
      <div class="sel2">${field('Tutar (₩)', '<input name="amount" inputmode="numeric">')}${field('Sonraki tarih (hatırlatma)', '<input type="date" name="next">')}</div>
      ${field('Not', '<input name="note">')}
      <div class="inline"><button class="btn" type="submit">Kaydet</button><button class="btn ghost" type="button" data-p="form-close">Vazgeç</button></div></form>`;
  }
  async function saveFuel(f, C = null) {
    const amount = Math.round(num(f.amount.value)); if (!Number.isFinite(amount) || amount <= 0) throw new Error('Tutar okunamadı');
    C ||= await loadCar(true);
    // X20: düzenlenen kayıt formdaki satır numarasından değil, ekran açılırken alınan değişmez seçim kopyasından doğrulanır.
    let eski = null;
    if (f.row) { const sec = window.TAMGA.garajDefterdar.secimDogrula(STATE.fuelSecim, C.fuel, C.Y.h); if (sec.dur) throw new Error(sec.neden); eski = sec.kayit; }
    const editRow = eski ? eski._row : 0;
    const row = editRow || firstEmpty(C.Y.list, 'Tarih');
    const finance = !eski ? await read(IDS.fin, ['Kartlar!A1:Z40', 'Harcamalar!A1:AZ']) : null;
    const H = finance ? objs(finance[1]) : null;
    if (H && f.toexp.checked) fuelExpenseSchema(H);
    const card = eski ? f.card.value.trim() || eski['Kart'] : shinhanFuelCard(C, objs(finance[0]).list);
    const v = { 'Tarih': trDate(f.date.value), 'Tutar (₩)': amount, 'Tam depo': f.full.value, 'İstasyon': f.station.value.trim(), 'Kart': card,
      'Kaynak': eski ? (eski['Kaynak'] || 'Telefon') : 'BÖRÜ' };
    if (f.km.value || eski) v['Km sayacı'] = f.km.value ? num(f.km.value) : ''; if (f.lit.value || eski) v['Litre'] = f.lit.value ? num(f.lit.value) : '';
    const elle = f.ekstre?.value.trim() ? Math.round(num(f.ekstre.value)) : null;
    if (elle !== null && (!Number.isFinite(elle) || elle < 0 || elle > amount)) throw new Error('Ekstre tutarı sıfır ile pompa tutarı arasında olmalı.');
    const yeniKm = f.km.value ? num(f.km.value) : 0;
    const oncekiKm = C.fuel.filter(o => o._row !== editRow && +o['Km sayacı'] > 0).map(o => +o['Km sayacı']);
    if (yeniKm && oncekiKm.length && yeniKm < Math.max(...oncekiKm) && !confirm(`Girilen km (${fmt(yeniKm)}) önceki en büyük okumadan (${fmt(Math.max(...oncekiKm))}) küçük. Yine de kaydedilsin mi?`)) throw new Error('Km kaydı iptal edildi');
    const dsc = !f.dip.checked ? 0 : elle !== null ? amount - elle : Math.round(amount * fuelRate(C)), ekstre = amount - dsc;
    v['Ekstre tutarı (₩)'] = ekstre; v['Diplomatik indirim (₩)'] = dsc;
    if (!['Tarih', 'Tutar (₩)', 'Kart', 'Kaynak', 'Ekstre tutarı (₩)', 'Diplomatik indirim (₩)'].every(key => C.Y.h.includes(key))) {
      throw Error('Yakıt tablosunda tutar, indirim ve kartı kaydetmek için gereken sütunlar eksik.');
    }
    let duz = null;
    if (eski) {   // X19: eşleşme ve karar yazımdan ÖNCE; belirsizse hiçbir şey yazılmaz
      const { H, r, esle } = await fuelHarcama(eski, C);
      const plan = window.TAMGA.garajDefterdar.duzenlemePlani(esle, f.toexp.checked);
      if (plan.dur) throw new Error(plan.neden);
      if (!await satirHalaAyni(IDS.car, 'Yakıt', C.Y.h, eski, yakitAlan(C.Y.h))) throw new Error('Yakıt satırı okumadan sonra değişti; hiçbir şey yazılmadı, Yenile');
      if (plan.gider != null && r && !await satirHalaAyni(IDS.fin, 'Harcamalar', H.h, r, giderAlan(H.h))) throw new Error('Harcamalar satırı okumadan sonra değişti; hiçbir şey yazılmadı, Yenile');
      duz = { H, r: plan.gider != null ? r : null, not: plan.not };
    }
    await write(IDS.car, cellsFor('Yakıt', C.Y.h, row, v));
    STATE.car = null;
    if (eski) {
      let not = '';
      if (duz.r) {
        // X21: yakıt yazıldı; gider değiştirilmeden hemen önce yeniden doğrulanır. Arada değiştiyse yarım işlem bildirilir, telafi yapılmaz.
        let tamam = false;
        try {
          if (await satirHalaAyni(IDS.fin, 'Harcamalar', duz.H.h, duz.r, giderAlan(duz.H.h))) {
            await write(IDS.fin, cellsFor('Harcamalar', duz.H.h, duz.r._row, { 'Tarih': trDate(f.date.value), 'Açıklama / işyeri': f.station.value.trim() || 'Yakıt', 'Kart / hesap': card, 'Tutar (kart para birimi)': ekstre }));
            tamam = true;
          } else not = ' · YARIM İŞLEM: Harcamalar satırı arada değişti, gider güncellenmedi; Harcamalar’ı elle kontrol edin';
        } catch (err) { not = ' · YARIM İŞLEM: Harcamalar güncellemesinin sonucu doğrulanamadı (' + (err.message || err) + '); Harcamalar’ı elle kontrol edin'; }
        if (tamam) { STATE.fin = null; not = ' · Harcamalar da güncellendi'; }
      }
      else if (f.toexp.checked) not = ' · ' + (duz.not || 'Harcamalar’da eşleşen kayıt bulunamadı, oraya dokunulmadı');
      STATE.car = null; STATE.form = null; STATE.fuelEdit = null; STATE.fuelSecim = null; toast('Yakıt kaydı güncellendi' + not); return;
    }
    const added = f.toexp.checked && await addFuelExpense(H, { ...v, _row: row, d: new Date(f.date.value + 'T00:00:00') });
    STATE.form = null;
    toast('Yakıt kaydedildi · indirimli tutar ' + money(ekstre, 'KRW')
      + (f.toexp.checked ? (added ? ' · Harcamalar’a eklendi' : ' · Harcamalar’da karşılığı zaten var') : ''));
  }
  async function saveOdo(f) {
    const km = num(f.km.value); if (!km || km < 0) throw new Error('Kilometre okunamadı');
    const C = await loadCar(true), R = C.infoRow, d = new Date(), p2 = n => String(n).padStart(2, '0');
    const zaman = `${p2(d.getDate())}.${p2(d.getMonth() + 1)}.${d.getFullYear()} ${p2(d.getHours())}:${p2(d.getMinutes())}`;
    const yeni = (k, i) => R[k] || C.rows + 1 + i;
    const data = [{ range: `'Araç'!A${yeni('Başlangıç kilometresi', 0)}:C${yeni('Başlangıç kilometresi', 0)}`, values: [['Başlangıç kilometresi', km, `Göstergeden uygulamayla girildi (${zaman})`]] },
      { range: `'Araç'!A${yeni('Kilometre kayıt zamanı', 1)}:B${yeni('Kilometre kayıt zamanı', 1)}`, values: [['Kilometre kayıt zamanı', zaman]] }];
    let ek = 2;
    for (const [alan, ad, not] of [['lifeA', "Ortalama tüketim (0 km'den beri)", 'Gösterge Trip A'], ['sinceB', 'Ortalama tüketim (son yakıttan beri)', 'Gösterge Trip B'], ['sinceKm', 'Son yakıttan beri km', 'Gösterge Trip B']]) {
      const v = f[alan] && f[alan].value.trim(); if (!v) continue; const n = num(v); if (!(n >= 0)) throw new Error(ad + ' okunamadı');
      const r = R[ad] || C.rows + 1 + ek++; data.push({ range: `'Araç'!A${r}:C${r}`, values: [[ad, n, `${not} (${zaman}, uygulamadan)`]] });
    }
    await write(IDS.car, data);
    STATE.car = null; STATE.form = null; toast(`Kilometre ${fmt(km)} olarak kaydedildi`);
  }
  async function saveCexp(f) {
    const C = await loadCar(true); const row = firstEmpty(C.G.list, 'Tarih');
    const v = { 'Tarih': trDate(f.date.value), 'Tür': f.type.value, 'Açıklama': f.desc.value.trim(), 'Not': f.note.value.trim() };
    if (f.amount.value) v['Tutar (₩)'] = num(f.amount.value); if (f.next.value) v['Sonraki tarih'] = trDate(f.next.value);
    await write(IDS.car, cellsFor('Giderler', C.G.h, row, v));
    let not = '';
    if (f.toexp && f.toexp.checked && v['Tutar (₩)']) {
      const [h] = await read(IDS.fin, ['Harcamalar!A1:O1501']); const H = objs(h);
      const gun = +new Date(f.date.value + 'T00:00:00'), tutar = v['Tutar (₩)'];
      const varOlan = H.list.find(o => typeof o['Tarih'] === 'number' && Math.abs(+serialDate(o['Tarih']) - gun) <= 4 * 864e5 && Math.abs((+o['Tutar (kart para birimi)'] || 0) - tutar) <= Math.max(1.5, tutar * 0.01) && String(o['Not'] || '').includes('GARAJ gider #'));
      if (varOlan) not = ' · Harcamalar’da karşılığı zaten var';
      else {
        const r2 = firstEmpty(H.list, 'Tarih');
        await write(IDS.fin, cellsFor('Harcamalar', H.h, r2, { 'Tarih': trDate(f.date.value), 'Açıklama / işyeri': [f.type.value, f.desc.value.trim()].filter(Boolean).join(' · '), 'Kategori': 'Araç', 'Tutar (kart para birimi)': tutar, 'Kaynak': 'Elle', 'Not': `GARAJ gider #${row}` }));
        STATE.fin = null; not = ' · Harcamalar’a da yansıdı';
      }
    }
    STATE.car = null; STATE.form = null; toast('Gider kaydedildi' + not);
  }


  // ---------- KASA: şifre kasası (yerel, Android) + belgeler (Drive, gizli klasör) ----------
  const DOC_KATS = ['Kimlik / pasaport', 'Diplomatik / resmi', 'Sağlık', 'Banka / finans', 'Araç', 'Ev / kira', 'Sözleşme', 'Eğitim / iş', 'Diğer'];
  const DRIVE = 'https://www.googleapis.com/drive/v3/files';
  async function loadDocs(force) {
    if (STATE.docs && !force) return STATE.docs;
    const q = encodeURIComponent(`'${IDS.docs}' in parents and trashed=false`);
    const j = await gapi(`${DRIVE}?q=${q}&pageSize=300&orderBy=modifiedTime desc&fields=files(id,name,mimeType,size,modifiedTime,webViewLink,appProperties)`);
    STATE.docs = j.files || []; return STATE.docs;
  }
  const docIcon = m => /pdf/.test(m) ? '📄' : /image/.test(m) ? '🖼️' : /sheet|excel/.test(m) ? '📊' : /word|document/.test(m) ? '📝' : /zip|compressed/.test(m) ? '🗜️' : '📎';
  const kb = n => !n ? '' : n > 1048576 ? fmt(n / 1048576, 1) + ' MB' : fmt(n / 1024) + ' KB';
  async function viewKasa() {
    const hasVault = inApp() && window.Android.openVault;
    let html = `<h1>KASA</h1>
    <div class="card vaultcard"><div><b>🔒 Şifre kasası</b><small>Kartlar, uygulama ve sosyal medya hesapları. Ana şifre ya da parmak iziyle açılır; yalnızca bu telefonda, şifreli durur.</small></div>
    ${hasVault ? '<button class="btn" data-p="vault">Kasayı aç</button>' : `<p class="small mute">${inApp() ? 'Kasa için uygulamanın yeni sürümünü kurun.' : 'Kasa yalnızca Android uygulamasında açılır.'}</p>`}</div>
    <h2>Belgeler</h2>`;
    let D;
    try { D = await loadDocs(); } catch (e) { return html + errCard(e); }
    const kat = STATE.docKat || 'Tümü', q = (STATE.docQ || '').toLocaleLowerCase('tr');
    const katOf = f => (f.appProperties && f.appProperties.kat) || 'Diğer';
    const used = ['Tümü', ...DOC_KATS.filter(k => D.some(f => katOf(f) === k))];
    const L = D.filter(f => (kat === 'Tümü' || katOf(f) === kat) && (!q || f.name.toLocaleLowerCase('tr').includes(q)));
    html += `<div class="inline" style="margin-bottom:10px">${inApp() && window.Android.pickDocument ? '<button class="btn" data-p="doc-add">+ Belge yükle</button>' : ''}<button class="btn ghost" data-p="doc-refresh">Yenile</button></div>
    ${STATE.docPending ? docForm() : ''}
    <input class="search" id="docq" placeholder="Belge ara" value="${esc(STATE.docQ || '')}">
    <div class="chips">${used.map(k => `<button class="chip" data-p="dockat" data-v="${esc(k)}" aria-pressed="${k === kat}">${esc(k)}</button>`).join('')}</div>
    ${L.length ? `<div class="list">${L.map(f => `<div class="fcard noimg doc"><a class="fb" href="${esc(f.webViewLink)}" target="_blank" rel="noopener"><b>${docIcon(f.mimeType)} ${esc(f.name)}</b><small>${esc([katOf(f), new Date(f.modifiedTime).toLocaleDateString('tr-TR'), kb(+f.size)].filter(Boolean).join(' · '))}</small></a>
      <div class="fv"><button class="mini" data-p="doc-del" data-id="${esc(f.id)}" data-n="${esc(f.name)}">${STATE.docDel === f.id ? 'Emin misiniz?' : 'Sil'}</button></div></div>`).join('')}</div>`
      : `<div class="empty">${D.length ? 'Sonuç yok.' : 'Henüz belge yok. “+ Belge yükle” ile telefonunuzdan ekleyin ya da bilgisayardan Drive’daki Kişisel › Belgeler klasörüne atın.'}</div>`}
    <p class="note">Belgeler Google Drive’daki gizli “Kişisel › Belgeler” klasöründe durur; yalnızca siz erişebilirsiniz. Silinen belge Drive çöp kutusuna gider, 30 gün içinde geri alınabilir.</p>`;
    setTimeout(() => { const i = document.getElementById('docq'); if (i) i.oninput = () => { STATE.docQ = i.value; clearTimeout(STATE._dq); STATE._dq = setTimeout(() => { rerender(); setTimeout(() => { const j = document.getElementById('docq'); if (j) { j.focus(); j.setSelectionRange(j.value.length, j.value.length); } }, 30); }, 350); }; }, 30);
    return html;
  }
  function docForm() {
    const p = STATE.docPending, base = p.name.replace(/\.[^.]+$/, ''), ext = (p.name.match(/\.[^.]+$/) || [''])[0];
    return `<form class="card pform" data-form="doc">
      <p class="small" style="margin:0 0 6px">${docIcon(p.mime)} ${esc(p.name)} · ${kb(Math.round(p.b64.length * 0.75))}</p>
      ${field('Belge adı', `<input name="name" value="${esc(base)}" required><input type="hidden" name="ext" value="${esc(ext)}">`)}
      ${field('Kategori', `<select name="kat">${DOC_KATS.map(k => `<option>${esc(k)}</option>`).join('')}</select>`)}
      <div class="inline"><button class="btn" type="submit">Yükle</button><button class="btn ghost" type="button" data-p="doc-cancel">Vazgeç</button></div></form>`;
  }
  window.bjkDocPicked = (name, mime, b64) => { STATE.docPending = { name, mime, b64 }; rerender(); };
  window.bjkDocError = m => toast(m);
  async function saveDoc(f) {
    const p = STATE.docPending; if (!p) return;
    const t = await getToken();
    const bin = atob(p.b64), bytes = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const meta = { name: f.name.value.trim() + f.ext.value, parents: [IDS.docs], appProperties: { kat: f.kat.value } };
    const body = new FormData();
    body.append('metadata', new Blob([JSON.stringify(meta)], { type: 'application/json' }));
    body.append('file', new Blob([bytes], { type: p.mime }));
    const r = await fetch('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id', { method: 'POST', headers: { Authorization: 'Bearer ' + t }, body });
    if (!r.ok) { const j = await r.json().catch(() => ({})); throw new Error((j.error && j.error.message) || 'Yükleme hatası ' + r.status); }
    STATE.docPending = null; STATE.docs = null; toast('Belge yüklendi');
  }


  // ---------- NOTLAR ----------
  const NOTE_COLORS = { 'Yok': '', 'Sarı': '#f6e7a8', 'Yeşil': '#cfe9c8', 'Mavi': '#cfe0f5', 'Pembe': '#f5d0dc', 'Turuncu': '#f8d9b8', 'Gri': '#dddddd' };
  const nowTr = () => { const d = new Date(), p = n => String(n).padStart(2, '0'); return `${p(d.getDate())}.${p(d.getMonth() + 1)}.${d.getFullYear()} ${p(d.getHours())}:${p(d.getMinutes())}`; };
  const parseTr = s => { const m = String(s || '').match(/(\d{1,2})\.(\d{1,2})\.(\d{4})(?:\s+(\d{1,2}):(\d{2}))?/); return m ? new Date(+m[3], m[2] - 1, +m[1], +(m[4] || 0), +(m[5] || 0)) : new Date(0); };
  const txt = v => "'" + String(v == null ? '' : v);
  async function loadNotes(force) {
    if (STATE.notes && !force) return STATE.notes;
    const [r] = await read(IDS.notes, ['Notlar!A1:H2000'], 'FORMATTED_VALUE');
    const N = objs(r);
    N.items = N.list.filter(o => String(o['Başlık']).trim() || String(o['İçerik']).trim()).map(o => ({ ...o, t: parseTr(o['Güncelleme'] || o['Oluşturma']) }));
    STATE.notes = N; return N;
  }
  const linkify = s => esc(s).replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>').replace(/\n/g, '<br>');
  async function viewNotlar() {
    let N;
    try { N = await loadNotes(); } catch (e) { return `<h1>NOTLAR</h1>${errCard(e)}`; }
    if (STATE.noteEdit) return noteEditor(N);
    // Bağlantılı (şifreli, cihazdaki) notlar aynı listede, etiketleriyle
    const A = window.TAMGA && window.TAMGA.localArchive, acik = !!(A && A.unlocked && A.unlocked());
    let yerel = [];
    if (acik) { try { yerel = (await A.list(true)).filter(r => r.scope === 'notlar/baglantilar').map(r => ({ yerel: true, ID: r.id, 'Başlık': r.values.title || '', 'İçerik': [r.values.note, r.values.related && 'İlgili: ' + r.values.related, r.values.url].filter(Boolean).join('\n'), 'Etiket': r.values.tags || '', 'Güncelleme': r.values.date || '', t: new Date(r.updated || 0) })); } catch (e) { } }
    const tagsOf = o => String(o['Etiket'] || '').split(/[,#]/).map(x => x.trim()).filter(Boolean);
    const all = N.items.concat(yerel);
    const q = (STATE.noteQ || '').toLocaleLowerCase('tr'), tag = STATE.noteTag || 'Tümü';
    const tags = ['Tümü', ...[...new Set(all.flatMap(tagsOf))].sort((a, b) => a.localeCompare(b, 'tr')), ...(yerel.length ? ['🔒 Şifreli'] : [])];
    const L = all.filter(o => (tag === 'Tümü' || (tag === '🔒 Şifreli' ? o.yerel : tagsOf(o).includes(tag))) && (!q || (o['Başlık'] + ' ' + o['İçerik'] + ' ' + o['Etiket']).toLocaleLowerCase('tr').includes(q)))
      .sort((a, b) => (b['Sabit'] === 'Evet') - (a['Sabit'] === 'Evet') || b.t - a.t);
    const card = o => { const c = NOTE_COLORS[o['Renk']] || ''; const body = String(o['İçerik']); return `<button class="ncard${c ? ' tinted' : ''}${o.yerel ? ' yerel' : ''}" ${o.yerel ? 'data-go="notlar/baglantilar"' : `data-p="note-open" data-id="${esc(o['ID'])}"`} style="${c ? `background:${c}` : ''}">${o.yerel ? '<span class="pin">🔒</span>' : ''}
      ${o['Sabit'] === 'Evet' ? '<span class="pin">📌</span>' : ''}${o['Başlık'] ? `<b>${esc(o['Başlık'])}</b>` : ''}<p>${esc(body.length > 220 ? body.slice(0, 220) + '…' : body).replace(/\n/g, '<br>')}</p>
      <small>${esc([o['Etiket'], o['Güncelleme'] || o['Oluşturma']].filter(Boolean).join(' · '))}</small></button>`; };
    setTimeout(() => { const i = document.getElementById('noteq'); if (i) i.oninput = () => { STATE.noteQ = i.value; clearTimeout(STATE._nq); STATE._nq = setTimeout(() => { rerender(); setTimeout(() => { const j = document.getElementById('noteq'); if (j) { j.focus(); j.setSelectionRange(j.value.length, j.value.length); } }, 30); }, 300); }; }, 30);
    return `<h1>NOTLAR</h1>
      <div class="inline" style="margin-bottom:10px"><button class="btn" data-p="note-new">+ Not (BÖRÜ)</button><button class="btn ghost" data-go="notlar/baglantilar">+ Şifreli not</button><button class="btn ghost" data-p="note-refresh">Yenile</button></div>
      ${acik ? '' : '<p class="small mute">Şifreli (bağlantılı) notların da burada görünmesi için yerel arşivi aç.</p>'}
      <input class="search" id="noteq" placeholder="Notlarda ara" value="${esc(STATE.noteQ || '')}">
      ${tags.length > 1 ? `<div class="chips">${tags.map(t => `<button class="chip" data-p="note-tag" data-v="${esc(t)}" aria-pressed="${t === tag}">${esc(t)}</button>`).join('')}</div>` : ''}
      ${L.length ? `<div class="notes">${L.map(card).join('')}</div>` : `<div class="empty">${N.items.length ? 'Sonuç yok.' : 'Henüz not yok.'}</div>`}
      <p class="note">Notlar Drive’daki gizli “Notlar” tablosunda durur; 🔒 işaretliler yalnız bu telefonda, şifreli. Etiketler iki kaynakta ortak süzülür. Bana sohbette “not al: …” yazarsanız ben de ekleyebilirim.</p>`;
  }
  function noteEditor(N) {
    const id = STATE.noteEdit, o = id === 'new' ? {} : (N.items.find(x => String(x['ID']) === String(id)) || {});
    const tags = [...new Set(N.items.map(x => String(x['Etiket']).trim()).filter(Boolean))];
    const view = id !== 'new' && !STATE.noteEditing;
    if (view) {
      const c = NOTE_COLORS[o['Renk']] || '';
      return `<div class="inline" style="margin-bottom:10px"><button class="btn ghost" data-p="note-back">← Notlar</button><button class="btn" data-p="note-editmode">Düzenle</button></div>
        <article class="noteview${c ? ' tinted' : ''}" style="${c ? `background:${c}` : ''}">${o['Sabit'] === 'Evet' ? '<span class="pin">📌</span>' : ''}<h1>${esc(o['Başlık'] || 'Not')}</h1><div class="nbody">${linkify(o['İçerik'])}</div>
        <small>${esc([o['Etiket'], 'Oluşturma: ' + (o['Oluşturma'] || '–'), 'Güncelleme: ' + (o['Güncelleme'] || '–')].filter(Boolean).join(' · '))}</small></article>
        <div class="inline" style="margin-top:12px"><button class="btn ghost" data-p="note-pin">${o['Sabit'] === 'Evet' ? 'Sabitlemeyi kaldır' : '📌 Üste sabitle'}</button><button class="btn ghost" data-p="note-copy">Kopyala</button><button class="btn ghost" data-p="note-del">${STATE.noteDel ? 'Silmek için tekrar dokunun' : 'Sil'}</button></div>`;
    }
    return `<form class="card pform noteform" data-form="note">
      <input name="title" class="ntitle" placeholder="Başlık" value="${esc(o['Başlık'] || '')}">
      <textarea name="body" rows="12" placeholder="Notunuz…">${esc(o['İçerik'] || '')}</textarea>
      <div class="sel2">${field('Etiket', `<input name="tag" list="ntags" value="${esc(o['Etiket'] || '')}" placeholder="ör. İş, Ev, Fikir"><datalist id="ntags">${tags.map(t => `<option value="${esc(t)}">`).join('')}</datalist>`)}
      ${field('Renk', `<select name="color">${Object.keys(NOTE_COLORS).map(k => `<option ${k === (o['Renk'] || 'Yok') ? 'selected' : ''}>${k}</option>`).join('')}</select>`)}</div>
      <label class="small" style="display:flex;gap:8px;align-items:center;margin:6px 0"><input type="checkbox" name="pin" ${o['Sabit'] === 'Evet' ? 'checked' : ''}> Üste sabitle</label>
      <div class="inline"><button class="btn" type="submit">Kaydet</button><button class="btn ghost" type="button" data-p="${id === 'new' ? 'note-back' : 'note-viewmode'}">Vazgeç</button></div></form>`;
  }
  async function saveNote(f) {
    const N = await loadNotes(true), id = STATE.noteEdit;
    if (!f.title.value.trim() && !f.body.value.trim()) throw new Error('Not boş');
    const ex = id === 'new' ? null : N.items.find(x => String(x['ID']) === String(id));
    const row = ex ? ex._row : firstEmpty(N.list, 'ID');
    const nid = ex ? String(ex['ID']) : String(Date.now()), now = nowTr();
    const v = { 'ID': txt(nid), 'Başlık': txt(f.title.value.trim()), 'İçerik': txt(f.body.value.replace(/\s+$/, '')), 'Etiket': txt(f.tag.value.trim()), 'Sabit': f.pin.checked ? 'Evet' : 'Hayır', 'Renk': f.color.value, 'Güncelleme': txt(now) };
    if (!ex) v['Oluşturma'] = txt(now);
    await write(IDS.notes, cellsFor('Notlar', N.h, row, v));
    STATE.notes = null; STATE.noteEdit = nid; STATE.noteEditing = false; toast('Not kaydedildi');
  }
  async function noteAction(a) {
    const N = await loadNotes(), o = N.items.find(x => String(x['ID']) === String(STATE.noteEdit)); if (!o) return;
    if (a === 'pin') { await write(IDS.notes, cellsFor('Notlar', N.h, o._row, { 'Sabit': o['Sabit'] === 'Evet' ? 'Hayır' : 'Evet' })); STATE.notes = null; }
    if (a === 'del') { await write(IDS.notes, cellsFor('Notlar', N.h, o._row, Object.fromEntries(N.h.map(k => [k, ''])))); STATE.notes = null; STATE.noteEdit = null; toast('Not silindi'); }
    rerender();
  }

  // ---------- olaylar ----------
  const rerender = () => window.bjkRender && window.bjkRender();
  document.addEventListener('click', e => {
    const t = e.target.closest('[data-p]'); if (!t) return;
    const a = t.dataset.p;
    if (a === 'refresh-cal') { STATE.cal = null; rerender(); }
    else if (a === 'refresh-fin') { STATE.vergi = null; STATE.fin = null; STATE.vat = null; balanceSettings = null; expireApprovalQueue(); rerender(); }
    else if (a === 'retry') { TOKEN = null; STATE.cal = STATE.fin = null; rerender(); }
    else if (a === 'auto-payment-edit') {
      STATE.autoPaymentEdit = t.dataset.v || null;
      STATE.autoPaymentOpen = true;
      rerender();
      if (STATE.autoPaymentEdit) setTimeout(() => document.querySelector('[data-form="auto-payment"] [name="service"]')?.focus(), 100);
    }
    else if (a === 'auto-payment-delete') {
      if (STATE.busy || !confirm('Bu otomatik ödeme kaydı silinsin mi?')) return;
      try {
        localStorage.setItem(autoPaymentKey, JSON.stringify(autoPayments().filter(item => item.id !== t.dataset.v)));
        if (STATE.autoPaymentEdit === t.dataset.v) STATE.autoPaymentEdit = null;
        STATE.autoPaymentOpen = true;
        toast('Otomatik ödeme silindi');
        rerender();
      } catch { toast('Kayıt bu cihazdan silinemedi'); }
    }
    else if (a === 'caltab') { STATE.calTab = t.dataset.v; rerender(); }
    else if (a === 'calcat') { STATE.calCat = t.dataset.v || ''; rerender(); }
    else if (a === 'trip-sec') { if (e.target.closest('a')) return; STATE.tripSel = t.dataset.v || null; rerender(); setTimeout(() => document.getElementById('tripmap')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 120); }
    else if (a === 'cal-katil') { if (STATE.busy) return; STATE.busy = true; t.disabled = true; katilimKaydet(t).catch(err => toast(err.message)).finally(() => { STATE.busy = false; }); }
    else if (a === 'note-new') { if (window.TAMGA?.boruMotor) window.TAMGA.boruMotor.bos('not'); else { STATE.noteEdit = 'new'; STATE.noteEditing = true; rerender(); } }
    else if (a === 'note-open') { STATE.noteEdit = t.dataset.id; STATE.noteEditing = false; STATE.noteDel = false; rerender(); window.scrollTo(0, 0); }
    else if (a === 'note-back') { STATE.noteEdit = null; STATE.noteEditing = false; rerender(); }
    else if (a === 'note-editmode') { STATE.noteEditing = true; rerender(); }
    else if (a === 'note-viewmode') { STATE.noteEditing = false; rerender(); }
    else if (a === 'note-refresh') { STATE.notes = null; rerender(); }
    else if (a === 'note-tag') { STATE.noteTag = t.dataset.v; rerender(); }
    else if (a === 'note-pin') { noteAction('pin').catch(err => toast(err.message)); }
    else if (a === 'note-copy') { const o = (STATE.notes && STATE.notes.items || []).find(x => String(x['ID']) === String(STATE.noteEdit)); if (o && navigator.clipboard) navigator.clipboard.writeText((o['Başlık'] ? o['Başlık'] + '\n\n' : '') + o['İçerik']).then(() => toast('Kopyalandı'), () => toast('Kopyalanamadı')); }
    else if (a === 'note-del') { if (!STATE.noteDel) { STATE.noteDel = true; t.textContent = 'Silmek için tekrar dokunun'; setTimeout(() => { STATE.noteDel = false; t.textContent = 'Sil'; }, 4000); return; } STATE.noteDel = false; noteAction('del').catch(err => toast(err.message)); }
    else if (a === 'vault') { window.Android.openVault(); }
    else if (a === 'doc-add') { window.Android.pickDocument(); }
    else if (a === 'doc-cancel') { STATE.docPending = null; rerender(); }
    else if (a === 'doc-refresh') { STATE.docs = null; rerender(); }
    else if (a === 'dockat') { STATE.docKat = t.dataset.v; rerender(); }
    else if (a === 'doc-del') {
      if (STATE.docDel !== t.dataset.id) { STATE.docDel = t.dataset.id; t.textContent = 'Emin misiniz?'; setTimeout(() => { if (STATE.docDel === t.dataset.id) { STATE.docDel = null; t.textContent = 'Sil'; } }, 4000); return; }
      STATE.docDel = null;
      gapi(`${DRIVE}/${t.dataset.id}`, { method: 'PATCH', body: JSON.stringify({ trashed: true }) }).then(() => { STATE.docs = null; toast('Çöp kutusuna taşındı'); rerender(); }).catch(err => toast(err.message));
    }
    else if (a === 'torvar') { STATE.torVar = t.dataset.v; rerender(); }
    else if (a === 'carphoto-add') { window.Android.pickCarPhotos(); }
    else if (a === 'carphoto-del') {
      const g = document.getElementById('cgal'); if (!g) return;
      const imgs = g.querySelectorAll('img'); const img = imgs[Math.round(g.scrollLeft / g.clientWidth)] || imgs[0];
      if (!img) return;
      if (!img.dataset.id) { toast('Paket fotoğraflarını Araç geçmişi bölümünden yönetebilirsin.'); return; }
      if (STATE.delArm !== img.dataset.id) { STATE.delArm = img.dataset.id; t.textContent = 'Silmek için tekrar dokunun'; setTimeout(() => { STATE.delArm = null; t.textContent = 'Bu fotoğrafı sil'; }, 4000); return; }
      STATE.delArm = null; window.Android.deleteCarPhoto(img.dataset.id); toast('Fotoğraf silindi'); rerender();
    }
    else if (a === 'refresh-car') { STATE.car = null; rerender(); }
    else if (a === 'form-fuel') { STATE.fuelSecim = null; if (window.TAMGA?.boruMotor) window.TAMGA.boruMotor.bos('yakit'); else { STATE.form = 'fuel'; STATE.fuelEdit = null; rerender(); } }
    else if (a === 'form-odo') { STATE.form = 'odo'; rerender(); }
    else if (a === 'fuel-duzenle') { STATE.form = 'fuel'; STATE.fuelEdit = +t.dataset.v; STATE.silOnay = null;
      STATE.fuelSecim = (STATE.car && window.TAMGA?.garajDefterdar?.secimKopyasi(STATE.car.fuel.find(o => o._row === STATE.fuelEdit), STATE.car.Y.h)) || null; rerender(); setTimeout(() => document.querySelector('form[data-form=fuel]')?.scrollIntoView({ block: 'start', behavior: 'smooth' }), 80); }
    else if (a === 'fuel-sil') {
      const r = +t.dataset.v, GD = window.TAMGA && window.TAMGA.garajDefterdar;
      if (STATE.silOnay !== r) {   // X20: onay satır numarasına değil, seçim anındaki değişmez kopyaya bağlanır
        STATE.silOnay = r;
        if (!STATE.fuelSecim || STATE.fuelSecim.satir !== r) STATE.fuelSecim = (STATE.car && GD && GD.secimKopyasi(STATE.car.fuel.find(o => o._row === r), STATE.car.Y.h)) || null;
        rerender(); return;
      }
      t.disabled = true;
      (async () => { try {
        if (!GD) throw new Error('GARAJ–DEFTERDAR eşleştirmesi yüklenmedi; hiçbir şey silinmedi');
        const C = await loadCar(true);
        const sec = GD.secimDogrula(STATE.fuelSecim, C.fuel, C.Y.h);
        if (sec.dur) throw new Error(sec.neden);
        const x = sec.kayit;
        const { r: hr, esle } = await fuelHarcama(x, C);
        const plan = GD.silmePlani(esle);   // X19: belirsiz ya da çoklu eşleşmede iki kayıt da korunur
        if (plan.dur) throw new Error(plan.neden);
        // X22: iki dosya arasında güvenli bağlı silme ve kesinti kurtarması merkezi yazıcıyla gelecek; eski yolda bağlı silme yapılmaz.
        if (hr) throw new Error('Bu yakıtın Harcamalar’da bağlı gideri var; eski yolda bağlı silme kapalı, yakıt ve gider korundu. Önce gideri DEFTERDAR’da kontrol edin.');
        if (!await satirHalaAyni(IDS.car, 'Yakıt', C.Y.h, x, yakitAlan(C.Y.h))) throw new Error('Yakıt satırı okumadan sonra değişti; hiçbir şey silinmedi, Yenile');
        // X22: tam satır boşaltma yok; formül hücreleri (null) korunur, yalnız veri hücreleri boşaltılır.
        const aralik = `'Yakıt'!A${x._row}:${colL(C.Y.h.length - 1)}${x._row}`;
        const [fr] = await read(IDS.car, [aralik], 'FORMULA');
        await write(IDS.car, [{ range: aralik, values: [GD.formulKoruyanBosaltma(C.Y.h.length, (fr && fr[0]) || [])] }]);
        STATE.car = null; STATE.form = null; STATE.fuelEdit = null; STATE.silOnay = null; STATE.fuelSecim = null;
        toast('Yakıt kaydı silindi (formüller korundu)' + (plan.not ? ' · ' + plan.not : '')); rerender();
      } catch (err) { t.disabled = false; toast('Silinemedi: ' + (err.message || err)); } })();
    }
    else if (a === 'form-cexp') { STATE.form = 'cexp'; rerender(); }
    else if (a === 'tripper') { STATE.tripPer = t.dataset.v; rerender(); }
    else if (a === 'perm') { window.Android.requestTripPermissions(); }
    else if (a === 'pickcar') { STATE.pickCar = !STATE.pickCar; rerender(); }
    else if (a === 'setcar') { window.Android.setCar(t.dataset.a, t.dataset.n); STATE.pickCar = false; toast('Araç seçildi: ' + t.dataset.n); rerender(); }
    else if (a === 'tripstart') { window.Android.startTrip(); }
    else if (a === 'tripstop') { window.Android.stopTrip(); }
    else if (a === 'spendm') {
      const scroll = t.closest('.mod20-months').scrollLeft;
      const focused = t === document.activeElement;
      STATE.spendMonth = +t.dataset.v;
      Promise.resolve(rerender()).then(() => {
        const selected = document.querySelector(`.mod20-months [data-v="${t.dataset.v}"][aria-pressed="true"]`);
        if (!selected) return;
        selected.closest('.mod20-months').scrollLeft = scroll;
        if (focused) selected.focus({ preventScroll: true });
      });
    }
    else if (a === 'spend-open') { STATE.spendMonth = +t.dataset.v; window.bjkNavigate?.('finans/harcamalar'); }
    else if (a === 'refresh-news') { STATE.news = null; rerender(); }
    else if (a === 'news-old') { STATE.newsIdx = +t.dataset.v; rerender(); window.scrollTo(0, 0); }
    else if (a === 'cal-kaydir') { const f = t.closest('form[data-form="cal-edit"]'); if (f) saatKaydir(f, Number(t.dataset.v)); }
    else if (a === 'form-cal') { if (window.TAMGA?.boruMotor) window.TAMGA.boruMotor.bos('randevu'); else { STATE.form = 'cal'; rerender(); } }
    else if (a === 'form-exp') { if (window.TAMGA?.boruMotor) window.TAMGA.boruMotor.bos('fis'); else { STATE.form = 'exp'; rerender(); } }
    else if (a === 'form-bal') { STATE.form = 'bal'; rerender(); }
    else if (a === 'form-hareket') { STATE.form = 'hareket'; rerender(); }
    else if (a === 'fis-al') fisAl(t.dataset.m, t.dataset.satir);
    else if (a === 'tahlil-tum') { STATE.tahlilTum = !STATE.tahlilTum; rerender(); }
    else if (a === 'lab-reset') { STATE.tahlilDates = null; rerender(); }
    else if (a === 'tahlil-excel') { tahlilExcel(t.dataset.v).then(() => toast('Excel hazır')).catch(err => toast('Excel hazırlanamadı: ' + (err.message || err))); }
    else if (a === 'vergi-q') { STATE.vergiQ = t.dataset.v; rerender(); }
    else if (a === 'vergi-excel') { t.disabled = true; vergiExcel(t.dataset.v).then(S => { t.disabled = false; toast(`Excel hazır: ${S.sec.length} fiş, hesabına yansıyacak ${fmt(S.k)} ₩`); }).catch(err => { t.disabled = false; toast('Excel hazırlanamadı: ' + (err.message || err)); }); }
    else if (a === 'dag-ekle') { const fs = t.closest('fieldset.dag'); fs.querySelector('.dag-list').insertAdjacentHTML('beforeend', fs.querySelector('.dag-tpl').innerHTML); dagTopla(fs); }
    else if (a === 'magd') { STATE.magDon = t.dataset.v; rerender(); }
    else if (a === 'detay-yok') {
      t.disabled = true;
      (async () => { try { const [h] = await read(IDS.fin, ['Harcamalar!A1:O1501']); const H = objs(h); const r = H.list.find(x => x._row === +t.dataset.v);
        if (r) await write(IDS.fin, cellsFor('Harcamalar', H.h, r._row, { 'Not': [r['Not'], 'detay gerekmiyor'].filter(Boolean).join(' · ') }));
        STATE.fin = null; toast('Listeden çıkarıldı'); rerender(); } catch (err) { t.disabled = false; toast('Kaydedilemedi: ' + (err.message || err)); } })();
    }
    else if (a === 'kart-ac') { STATE.kartAc = t.dataset.v; STATE.form = null; rerender(); window.scrollTo(0, 0); }
    else if (a === 'kart-kapat') { STATE.kartAc = null; STATE.form = null; rerender(); }
    else if (a === 'form-hareket-kart') { STATE.form = 'hareket'; rerender(); }
    else if (a === 'gorev') gorevCalistir(t.dataset.v);
    else if (a === 'onay-duzenle') { const box = document.querySelector(`[data-onay-form="${t.dataset.v}"]`); if (box) { box.hidden = !box.hidden; STATE.onayAcik = box.hidden ? null : +t.dataset.v; } }
    else if (a === 'onay-hizli') { const f = document.querySelector(`[data-onay-form="${t.dataset.v}"] form`); if (f) { t.disabled = true; t.textContent = 'İşleniyor…'; f.requestSubmit(); } }
    else if (a === 'onay-yenile') { expireApprovalQueue(); STATE.fin = null; rerender(); }
    else if (a === 'onay-toplu') {
      if (STATE.busy) return; STATE.busy = true; t.disabled = true; t.textContent = 'İşleniyor…';
      onaylaToplu(String(t.dataset.v).split(',').map(Number).filter(Boolean)).finally(() => { STATE.busy = false; rerender(); });
    }
    else if (a === 'onay-red' || a === 'hareket-iptal') {
      (async () => { try {
        const O = await loadOnay(true);
        if (a === 'onay-red') await write(IDS.fin, cellsFor('Onay kuyruğu', O.Q.h, +t.dataset.v, { 'Durum': 'Reddedildi' }));
        else await write(IDS.fin, cellsFor('Hareketler', O.H.h, +t.dataset.v, { 'Durum': 'İptal' }));
        expireApprovalQueue(); STATE.fin = null; toast(a === 'onay-red' ? 'Reddedildi' : 'Hareket geri alındı'); rerender();
      } catch (e) { toast('Yapılamadı: ' + (e.message || e)); } })();
    }
    else if (a === 'form-bud') { STATE.form = 'bud'; rerender(); }
    else if (a === 'fis-refresh') { STATE.fin = null; rerender(); }
    else if (a === 'piy-refresh') { STATE.piyForce = true; rerender(); }
    else if (a === 'rap-sablon') { STATE.rapSablon = t.dataset.v; rerender(); }
    else if (a === 'form-close') { STATE.form = null; if (location.hash === '#ajanda/takvim?yeni=1') window.bjkNavigate('ajanda/takvim'); else rerender(); }
  });
  document.addEventListener('submit', async e => {
    const f = e.target.closest('form[data-form]'); if (!f) return;
    e.preventDefault();
    if (STATE.busy) return; STATE.busy = true;
    const btn = f.querySelector('[type=submit]'); if (btn) { btn.disabled = true; btn.textContent = 'Kaydediliyor…'; }
    try {
      if (f.dataset.form === 'merchant-logo') await saveMerchantLogo(f, e.submitter?.name === 'remove');
      else if (f.dataset.form === 'auto-payment') await saveAutoPayment(f);
      else if (f.dataset.form === 'garage-photos') await saveGaragePhotos(f, e.submitter?.name === 'remove');
      else if (['expense-icon', 'expense-classification'].includes(f.dataset.form)) saveExpenseClassification(f);
      else if (f.dataset.form === 'finance-settings') {
        await saveFinanceSettings(f);
        if (btn) { btn.disabled = false; btn.textContent = 'Kaydet'; }
        return;
      }
      if (f.dataset.form === 'cal') await saveCal(f);
      else if (f.dataset.form === 'cal-edit') await saveCalendarEdit(f);
      else if (f.dataset.form === 'cal-kategori') await kategoriEkle(f);
      else if (f.dataset.form === 'exp') await saveExp(f);
      else if (f.dataset.form === 'bal') { await saveBal(f); expireApprovalQueue(); }
      else if (f.dataset.form === 'onay') await saveHareket(f, +f.dataset.row);
      else if (f.dataset.form === 'hareket') await saveHareket(f, 0);
      else if (f.dataset.form === 'bud') await saveBud(f);
      else if (f.dataset.form === 'rap') await saveRap(f);
      else if (f.dataset.form === 'ocakpay') await saveOcakPay(f);
      else if (f.dataset.form === 'oneri') await saveOneri(f);
      else if (f.dataset.form === 'fuel') await saveFuel(f);
      else if (f.dataset.form === 'odo') await saveOdo(f);
      else if (f.dataset.form === 'cexp') await saveCexp(f);
      else if (f.dataset.form === 'garaj-deger') await saveGarajDeger(f);
      else if (f.dataset.form === 'doc') await saveDoc(f);
      else if (f.dataset.form === 'note') await saveNote(f);
      rerender();
    } catch (err) { toast('Kaydedilemedi: ' + (err.message || err)); if (btn) { btn.disabled = false; btn.textContent = 'Kaydet'; } }
    finally { STATE.busy = false; }
  });

  // ---------- GÜNDEM ----------
  // AHVAL · Kurlar ve altın (Harcamalar tablosundaki "Piyasa" sayfası, Google Finance) + kur çevirici
  const PIY_KEY = 'tamga:piyasa:v1';
  async function loadPiyasa(force) {
    if (STATE.piy && !force && Date.now() - STATE.piy.at < 5 * 60e3) return STATE.piy;
    try {
      const [r] = await read(IDS.fin, ['Piyasa!A1:E12']);
      const by = {}; r.slice(1).forEach(x => { if (x[0]) by[x[0]] = { v: typeof x[1] === 'number' ? x[1] : null, prev: typeof x[2] === 'number' ? x[2] : null, ch: typeof x[3] === 'number' ? x[3] : null, note: x[4] || '' }; });
      const upd = by['Güncelleme'] && by['Güncelleme'].v ? +serialDate(by['Güncelleme'].v) : Date.now();
      STATE.piy = { by, upd, at: Date.now() };
      try { localStorage.setItem(PIY_KEY, JSON.stringify(STATE.piy)); } catch (e) { }
    } catch (e) {
      try { const c = JSON.parse(localStorage.getItem(PIY_KEY) || 'null'); if (c) { STATE.piy = { ...c, cached: true }; return STATE.piy; } } catch (_) { }
      throw e;
    }
    return STATE.piy;
  }
  const piyVal = (P, k) => P.by[k] && P.by[k].v;
  // Para birimi görselleri: gerçek banknot kopyası değil, her para birimi için özgün, renk kodlu banknot/külçe çizimi
  const PARA = {
    USD: { ad: 'ABD doları', sem: '$', a: '#2f6b4f', b: '#9cc9a4', yazi: 'DOLLAR' },
    EUR: { ad: 'Euro', sem: '€', a: '#2b4f8f', b: '#9fbbe8', yazi: 'EURO' },
    KRW: { ad: 'Kore wonu', sem: '₩', a: '#8a6a1f', b: '#f0d58a', yazi: 'WON' },
    TRY: { ad: 'Türk lirası', sem: '₺', a: '#7a2f63', b: '#e6a6cf', yazi: 'LİRA' },
    GAU: { ad: 'Gram altın', sem: 'Au', a: '#9a7418', b: '#ffe08a', yazi: '24 AYAR' },
  };
  function bayrak(k, x, y, r) {
    const c = `<clipPath id="bc${k}${x}"><circle cx="${x}" cy="${y}" r="${r}"/></clipPath><circle cx="${x}" cy="${y}" r="${r + 1.5}" fill="#fff" opacity=".9"/>`;
    const g = inner => `${c}<g clip-path="url(#bc${k}${x})">${inner}</g>`;
    if (k === 'TRY') return g(`<rect x="${x - r}" y="${y - r}" width="${2 * r}" height="${2 * r}" fill="#e30a17"/><circle cx="${x - r * .18}" cy="${y}" r="${r * .5}" fill="#fff"/><circle cx="${x - r * .05}" cy="${y}" r="${r * .4}" fill="#e30a17"/><circle cx="${x + r * .42}" cy="${y}" r="${r * .14}" fill="#fff"/>`);
    if (k === 'USD') return g(`${[0, 1, 2, 3, 4, 5, 6].map(i => `<rect x="${x - r}" y="${y - r + i * 2 * r / 7}" width="${2 * r}" height="${r / 7}" fill="#b22234"/>`).join('')}<rect x="${x - r}" y="${y - r}" width="${r}" height="${r}" fill="#3c3b6e"/>`);
    if (k === 'EUR') return g(`<rect x="${x - r}" y="${y - r}" width="${2 * r}" height="${2 * r}" fill="#003399"/>${Array.from({ length: 12 }, (_, i) => `<circle cx="${x + Math.cos(i * Math.PI / 6) * r * .58}" cy="${y + Math.sin(i * Math.PI / 6) * r * .58}" r="${r * .08}" fill="#ffcc00"/>`).join('')}`);
    if (k === 'KRW') return g(`<rect x="${x - r}" y="${y - r}" width="${2 * r}" height="${2 * r}" fill="#fff"/><path d="M${x - r * .45} ${y} a${r * .45} ${r * .45} 0 0 1 ${r * .9} 0 a${r * .225} ${r * .225} 0 0 1 -${r * .45} 0 a${r * .225} ${r * .225} 0 0 0 -${r * .45} 0z" fill="#cd2e3a"/><path d="M${x - r * .45} ${y} a${r * .45} ${r * .45} 0 0 0 ${r * .9} 0 a${r * .225} ${r * .225} 0 0 1 -${r * .45} 0 a${r * .225} ${r * .225} 0 0 0 -${r * .45} 0z" fill="#0047a0"/>`);
    return g(`<rect x="${x - r}" y="${y - r}" width="${2 * r}" height="${2 * r}" fill="#c9a43a"/>`);
  }
  function paraArt(k, w) {
    const P = PARA[k]; if (!P) return ''; w = w || 120; const h = Math.round(w * .56);
    if (k === 'GAU') return `<svg class="para-art" data-k="GAU" viewBox="0 0 160 90" width="${w}" height="${h}" aria-hidden="true"><defs><linearGradient id="au1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff1b8"/><stop offset=".45" stop-color="#e0b23e"/><stop offset="1" stop-color="#8a6512"/></linearGradient></defs>
      <path d="M28 70 L48 22 H112 L132 70 Z" fill="url(#au1)" stroke="#6e500e" stroke-width="1.5"/><path d="M48 22 L56 30 H104 L112 22" fill="none" stroke="#fff7d1" stroke-opacity=".6"/><text x="80" y="55" text-anchor="middle" font-family="Montserrat,sans-serif" font-weight="800" font-size="15" fill="#5a400a">999.9</text><text x="80" y="66" text-anchor="middle" font-family="Archivo,sans-serif" font-size="7" fill="#5a400a" letter-spacing="1.5">FINE GOLD · 1 g</text></svg>`;
    const id = 'pg' + k;
    return `<svg class="para-art" data-k="${k}" viewBox="0 0 160 90" width="${w}" height="${h}" aria-hidden="true"><defs><linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${P.b}"/><stop offset="1" stop-color="${P.a}"/></linearGradient>
      <pattern id="${id}p" width="8" height="8" patternUnits="userSpaceOnUse"><path d="M0 4 Q2 0 4 4 T8 4" fill="none" stroke="#fff" stroke-opacity=".18" stroke-width=".6"/></pattern></defs>
      <rect x="2" y="2" width="156" height="86" rx="7" fill="url(#${id})"/><rect x="2" y="2" width="156" height="86" rx="7" fill="url(#${id}p)"/>
      <rect x="8" y="8" width="144" height="74" rx="4" fill="none" stroke="#fff" stroke-opacity=".45" stroke-dasharray="1 2"/>
      <circle cx="118" cy="45" r="25" fill="#fff" fill-opacity=".14"/><circle cx="118" cy="45" r="19" fill="none" stroke="#fff" stroke-opacity=".35"/>
      <text x="118" y="54" text-anchor="middle" font-family="Montserrat,sans-serif" font-weight="800" font-size="26" fill="#fff" fill-opacity=".92">${P.sem}</text>
      <text x="16" y="24" font-family="Montserrat,sans-serif" font-weight="800" font-size="11" fill="#fff" letter-spacing="2">${P.yazi}</text>
      <text x="16" y="76" font-family="Archivo,sans-serif" font-weight="700" font-size="9" fill="#fff" fill-opacity=".85">${k}</text>
      ${bayrak(k, 34, 50, 10)}</svg>`;
  }
  function degisim(x) {
    if (!Number.isFinite(x)) return '';
    const percent = '%' + fmt(Math.abs(x * 100), 2);
    const [color, arrow, direction] = x > 0 ? ['pos', '↑', 'artış'] : x < 0 ? ['neg', '↓', 'düşüş'] : ['mute', '–', 'değişim'];
    return `<small class="para-ch ${color}" title="Önceki kapanışa göre" aria-label="Önceki kapanışa göre ${percent} ${direction}"><span aria-hidden="true">${arrow}</span> ${percent}</small>`;
  }
  function paraKart(P, k) {
    const R = { USD: [['USD/KRW', '₩', 2], ['USD/TRY', '₺', 4]], EUR: [['EUR/KRW', '₩', 2], ['EUR/TRY', '₺', 4], ['EUR/USD', '$', 4]], TRY: [['TRY/KRW', '₩', 2]], GAU: [['Gram altın (KRW, yaklaşık)', '₩', 0], ['Gram altın (TRY, yaklaşık)', '₺', 0], ['Ons altın (USD, yaklaşık)', '$ /ons', 0]] }[k] || [];
    const sat = R.filter(([key]) => P.by[key] && P.by[key].v != null);
    if (!sat.length) return '';
    return `<div class="para-kart" style="--pa:${PARA[k].a};--pb:${PARA[k].b}">${paraArt(k, 132)}<div class="para-bilgi"><small>${k === 'GAU' ? '1 gram' : '1 ' + k} · ${esc(PARA[k].ad)}</small>
      ${sat.map(([key, u, dig], i) => `<div class="para-sat${i ? ' ikincil' : ''}"><b>${fmt(P.by[key].v, dig)} <em>${u}</em></b>${degisim(P.by[key].ch)}</div>`).join('')}</div></div>`;
  }
  function piyRow(P, key, label, dig, unit = '') {
    const x = P.by[key]; if (!x || x.v == null) return '';
    return `<div class="kur"><span>${esc(label)}</span><b>${fmt(x.v, dig)}${unit}</b>${degisim(x.ch)}</div>`;
  }
  async function kurCard() {
    try {
      const P = await loadPiyasa();
      const mini = (k, key, unit, digits) => P.by[key]?.v != null ? `<button type="button" class="para-mini" data-go="gundem/piyasa" style="--pa:${PARA[k].a};--pb:${PARA[k].b}">
        <span class="para-mini-ust"><span class="para-mini-isaret" aria-hidden="true">${PARA[k].sem}</span><span>${k === 'GAU' ? 'Gram altın' : key}</span></span>
        <b>${fmt(P.by[key].v, digits)} <em>${unit}</em></b>${degisim(P.by[key].ch)}</button>` : '';
      const cards = mini('USD', 'USD/KRW', '₩', 0) + mini('USD', 'USD/TRY', '₺', 2) + mini('EUR', 'EUR/TRY', '₺', 2) + mini('TRY', 'TRY/KRW', '₩', 1) + mini('GAU', 'Gram altın (TRY, yaklaşık)', '₺', 0);
      return cards ? `<section data-ahval-kurlar aria-label="Güncel kurlar"><div class="para-serit">${cards}</div><p class="note">Değişim önceki kapanışa göre${P.cached ? ' · Son alınan değerler' : ''}.</p></section>` : '';
    } catch (e) { return ''; }
  }
  // Çevirici: her birim için 1 biriminin ₩ karşılığı
  function rateMap(P) {
    const usd = piyVal(P, 'USD/KRW'), eur = piyVal(P, 'EUR/KRW'), tl = piyVal(P, 'TRY/KRW'), g = piyVal(P, 'Gram altın (KRW, yaklaşık)');
    return { KRW: 1, USD: usd, EUR: eur, TRY: tl, GAU: g };
  }
  const UNITS = [['KRW', 'Won (₩)'], ['USD', 'Dolar ($)'], ['EUR', 'Euro (€)'], ['TRY', 'Lira (₺)'], ['GAU', 'Gram altın']];
  function convert(P, amount, from) {
    const R = rateMap(P); if (!R[from] || !isFinite(amount)) return '';
    const krw = amount * R[from];
    const show = (u, v) => u === 'KRW' ? money(v, 'KRW') : u === 'TRY' ? money(v, 'TRY') : u === 'USD' ? '$' + fmt(v, 2) : u === 'EUR' ? '€' + fmt(v, 2) : fmt(v, 3) + ' g';
    return `<div class="cv-sonuc">${UNITS.filter(([u]) => u !== from && R[u]).map(([u, l]) => `<div class="cv-s" style="--pa:${PARA[u].a};--pb:${PARA[u].b}">${paraArt(u, 54)}<span><small>${esc(l)}</small><b>${show(u, krw / R[u])}</b></span></div>`).join('')}</div>`;
  }
  async function viewPiyasa() {
    let P; try { P = await loadPiyasa(STATE.piyForce); STATE.piyForce = false; } catch (e) { return errCard(e); }
    const sel = STATE.cvFrom || 'USD', amt = STATE.cvAmt ?? 100;
    const when = new Date(P.upd).toLocaleString('tr-TR', { dateStyle: 'short', timeStyle: 'short' });
    return `<div class="para-kartlar">${['USD', 'EUR', 'TRY', 'GAU'].map(k => paraKart(P, k)).join('')}</div>
      <form class="card pform cv-kart" data-cv><h3>Kur çevirici</h3>
        <div class="cv-gir">${paraArt(sel, 86)}<input name="amt" inputmode="decimal" value="${esc(String(amt).replace('.', ','))}" data-cv-amt aria-label="Tutar"></div>
        <div class="cv-birim" role="radiogroup">${UNITS.map(([u, l]) => `<label class="cv-b${u === sel ? ' on' : ''}" style="--pa:${PARA[u].a};--pb:${PARA[u].b}"><input type="radio" name="from" value="${u}" ${u === sel ? 'checked' : ''}><span>${PARA[u].sem}</span>${u}</label>`).join('')}</div>
        <div data-cv-out>${convert(P, num(String(amt)), sel)}</div></form>
      <h3>Türkiye</h3><div class="card kurlar"><div class="kur-grid">${piyRow(P, 'USD/TRY', 'Dolar', 4, ' ₺')}${piyRow(P, 'EUR/TRY', 'Euro', 4, ' ₺')}${piyRow(P, 'Gram altın (TRY, yaklaşık)', 'Gram altın (24 ayar)', 0, ' ₺')}</div></div>
      <h3>Kore</h3><div class="card kurlar"><div class="kur-grid">${piyRow(P, 'USD/KRW', 'Dolar', 2, ' ₩')}${piyRow(P, 'EUR/KRW', 'Euro', 2, ' ₩')}${piyRow(P, 'Gram altın (KRW, yaklaşık)', 'Gram altın', 0, ' ₩')}</div></div>
      <h3>Çapraz</h3><div class="card kurlar"><div class="kur-grid">${piyRow(P, 'TRY/KRW', '1 lira', 2, ' ₩')}${piyRow(P, 'EUR/USD', '1 euro', 4, ' $')}${piyRow(P, 'Ons altın (USD, yaklaşık)', 'Ons altın', 0, ' $')}</div></div>
      <div class="inline" style="margin:10px 0"><button class="btn ghost" data-p="piy-refresh">Yenile</button></div>
      <p class="note">Piyasa ortası kurlar, Google Finance · ${esc(when)}${P.cached ? ' · bağlantı yok, son alınan değerler' : ''} · yaklaşık 20 dk gecikmeli. Değişim önceki kapanışa göredir. Banka ve döviz bürosu alış-satış fiyatları %1–2 farklı olabilir. Altın, uluslararası fiyattan hesaplanır; Kapalıçarşı ve Kore iç piyasası (KRX) fiyatları biraz farklı olabilir.</p>`;
  }
  document.addEventListener('input', e => {
    const f = e.target.closest('form[data-cv]'); if (!f || !STATE.piy) return;
    const from = (f.querySelector('input[name=from]:checked') || {}).value || 'USD';
    STATE.cvAmt = f.amt.value; STATE.cvFrom = from;
    f.querySelectorAll('.cv-b').forEach(l => l.classList.toggle('on', l.querySelector('input').checked));
    const art = f.querySelector('.cv-gir .para-art'); if (art && art.dataset.k !== from) { art.outerHTML = paraArt(from, 86); }
    const out = f.querySelector('[data-cv-out]'); if (out) out.innerHTML = convert(STATE.piy, num(f.amt.value), from);
  });
  document.addEventListener('change', e => { const f = e.target.closest('form[data-cv]'); if (f) f.dispatchEvent(new Event('input', { bubbles: true })); });
  document.addEventListener('submit', e => {
    const form = e.target.closest('form[data-lab-compare]');
    if (!form) return;
    e.preventDefault();
    const a = +form.elements.a.value, b = +form.elements.b.value;
    if (a === b) { toast('Karşılaştırmak için iki farklı tarih seç.'); return; }
    STATE.tahlilDates = [a, b];
    rerender();
  });
  document.addEventListener('change', e => {
    if (!e.target.matches('[data-mod20-month] [name=year]')) return;
    const month = e.target.form.elements.month;
    const current = monthStart(0);
    const max = +e.target.value === current.getFullYear() ? current.getMonth() : 11;
    for (const option of month.options) option.disabled = +option.value > max;
    if (+month.value > max) month.value = String(max);
  });
  document.addEventListener('submit', e => {
    const form = e.target.closest('form[data-mod20-month]');
    if (!form) return;
    e.preventDefault();
    const year = +form.elements.year.value, month = +form.elements.month.value, current = monthStart(0);
    const offset = (current.getFullYear() - year) * 12 + current.getMonth() - month;
    if (!form.elements.month.value || !(year >= 1900 && Number.isInteger(year) && Number.isInteger(month) && month >= 0 && month <= 11 && offset >= 0)) return;
    STATE.spendMonth = offset;
    Promise.resolve(rerender()).then(() => document.querySelector('.mod20-period summary')?.focus({ preventScroll: true }));
  });
  document.addEventListener('submit', e => { if (e.target.closest('form[data-cv]')) e.preventDefault(); }, true);
  async function viewGundem(section) {
    const title = section === 'arsiv' ? '<h3>Seoul Gündem arşivi</h3>' : '<h1>AHVAL</h1>';
    let failed;
    try {
      if (!STATE.news) { const [r] = await read(IDS.cal, ["'Gündem arşivi'!A1:G400"], 'FORMATTED_VALUE'); STATE.news = objs(r).list.filter(x => x['Tarih']).reverse(); }
    } catch (e) { failed = e; }
    const header = title + (section === 'arsiv' ? '' : await kurCard());
    if (failed) return header + errCard(failed);
    const L = STATE.news;
    if (!L.length) return `${header}<section class="card" aria-labelledby="ahval-bos-baslik"><h3 id="ahval-bos-baslik">Henüz sayı yok</h3><p class="small mute">Yeni bir bülten yayımlandığında burada görünür.</p><div class="inline"><button type="button" class="btn ghost" data-p="refresh-news">Yenile</button></div></section>`;
    const i = Math.min(STATE.newsIdx || 0, L.length - 1), n = L[i];
    const lines = s => String(s || '').split(/\n+/).map(x => x.trim()).filter(Boolean);
    return `${header}
    <div class="hero news"><div class="meta"><span>Seoul Gündem</span><span>${esc(n['Tarih'])}</span><span>Sayı ${esc(n['Sayı'])}</span></div><div class="nm" style="font-size:26px;margin:8px 0">${esc(n['Manşet'])}</div>
    ${n['PDF'] ? `<a class="btn" style="display:inline-flex;align-items:center;background:#fff;color:#111;border-color:#fff;text-decoration:none" href="${esc(n['PDF'])}">PDF’yi aç</a>` : '<span class="small">PDF yok</span>'}</div>
    <h2>Başlıklar</h2><div class="card">${lines(n['Başlıklar']).map(x => /^#/.test(x) ? `<h3>${esc(x.replace(/^#+\s*/, ''))}</h3>` : `<div class="hl">${esc(x.replace(/^[-•]\s*/, ''))}</div>`).join('')}</div>
    ${n['Not'] ? `<p class="note">${esc(n['Not'])}</p>` : ''}
    ${i ? `<div class="inline" style="margin:10px 0"><button class="btn ghost" data-p="news-old" data-v="0">En son sayıya dön</button></div>` : ''}
    <details class="ulke arsiv-acil"${i ? ' open' : ''}><summary><span class="ulke-ad">Önceki sayılar</span><span class="ulke-net">${L.length}</span><small>Seoul Gündem arşivi, sayıya dokununca açılır</small><i aria-hidden="true"></i></summary><div class="ulke-ic"><div class="list">${L.map((x, k) => `<button class="row" data-p="news-old" data-v="${k}" ${k === i ? 'aria-current="true"' : ''}><span class="d"><b>${esc(String(x['Tarih']).split('.')[0])}</b>${esc(AY[(+String(x['Tarih']).split('.')[1] || 1) - 1].slice(0, 3))}</span><span class="t">${esc(x['Manşet'])}<small>Sayı ${esc(x['Sayı'])}</small></span><span></span></button>`).join('')}</div></div></details>
    <div class="inline" style="margin-top:12px"><button class="btn ghost" type="button" data-go="gundem/arsiv">Haber arşivi</button><button class="btn ghost" data-p="refresh-news">Yenile</button></div>`;
  }

  function contentSnapshot() {
    const item = (title, source, route, date, body, due, timeline = false) => ({ title, source, route, date, body, due, timeline });
    return [
      ...(STATE.cal?.ev || []).map(e => item(e.title, 'VAKANÜVİS · Randevular', 'ajanda/takvim', ymd(e.d), [e.place, e.note].filter(Boolean).join(' · '))),
      ...(STATE.fin?.exp || []).map(e => ({ ...item(e['Açıklama / işyeri'] || e['Kategori'], 'DEFTERDAR · Harcamalar', 'finans/harcamalar', ymd(e.d), [e['Kategori'], e['Tutar (kart para birimi)']].join(' · ')), id: e.id })),
      ...(STATE.car?.exp || []).map(e => item(e['Açıklama'] || e['Tür'], 'Garaj · Giderler', 'arac/giderler', ymd(e.d), e['Not'], e.next ? ymd(e.next) : '')),
      ...(STATE.notes?.items || []).map(e => item(e['Başlık'], 'Notlar', 'notlar/notlarim', '', e['İçerik'])),
    ].filter(row => row.title);
  }

  function timelineMilestones() {
    const trade = STATE.car?.trade || [];
    const parse = window.TAMGA.seyirDates?.parse;
    if (!parse) return [];
    const localDate = value => {
      const text = String(value || '').trim();
      if (parse(text)) return text;
      const month = /^(0?[1-9]|1[0-2])[./](\d{4})$/.exec(text);
      if (month) return `${month[2]}-${month[1].padStart(2, '0')}`;
      const day = /^(\d{1,2})[./](\d{1,2})[./](\d{4})$/.exec(text);
      const iso = day && `${day[3]}-${day[2].padStart(2, '0')}-${day[1].padStart(2, '0')}`;
      return iso && parse(iso) ? iso : '';
    };
    return trade.flatMap(x => ['Alış', 'Satış'].flatMap(kind => {
      const date = localDate(x[`${kind} (ay/yıl)`]);
      return date ? [{ key: `garaj-${x._row}-${kind}`, title: `${x['Araç']} · ${kind}`, date, route: 'arac/gecmis' }] : [];
    }));
  }

  // Ana ekran widget'ı için araç özeti (km çapası: son gösterge ya da km'li yakıt kaydı; sonraki yolculuklar telefonda eklenir)
  async function widgetArac(cachedOnly = false) {
    const token = TOKEN || sheetsReadToken;
    const C = cachedOnly && !token ? STATE.car : await loadCar(false, cachedOnly ? token : null);
    if (!C) return null;
    const I = C.info;
    const base = +String(I['Başlangıç kilometresi']).replace(',', '.') || 0, t0 = +serialDT(I['Kilometre kayıt zamanı']) || 0;
    const ok = [{ km: base, t: t0 }, ...C.fuel.filter(f => +f['Km sayacı']).map(f => ({ km: +f['Km sayacı'], t: +f.d + 12 * 3600e3 }))].filter(o => o.km).sort((a, b) => b.t - a.t)[0];
    const lf = C.fuel.filter(f => f.d).sort((a, b) => b.d - a.d)[0], p = lf ? fuelParts(lf) : null;
    const yakit = lf ? ['Son yakıt ' + lf.d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' }), p.L ? fmt(p.L, 1) + ' L' : '', fmt(p.e) + ' ₩', p.eL ? fmt(p.eL) + ' ₩/L' : ''].filter(Boolean).join(' · ') : '';
    return { ad: I['Marka / model'] || '', capaKm: ok ? ok.km : 0, capaT: ok ? ok.t : 0, yakit, surusL100: tripFuelRate(C) };
  }
  function eylem(action) {
    if (action === 'fis-camera') return fisAl('camera', '');
    if (window.TAMGA?.boruMotor && (action === 'form-exp' || String(action).startsWith('boru-'))) return window.TAMGA.boruMotor.eylem(action);
    if (action !== 'form-exp') return;
    STATE.form = 'exp';
    STATE.expFocus = true;
    if (location.hash === '#finans/harcamalar') rerender();
    else location.hash = 'finans/harcamalar';
  }

  // ---------- OTAĞ · yalnız dikkat isteyen küçük göstergeler ve AHVAL tek satırı ----------
  async function otagGostergeler() {
    const out = [];
    // 2.26: Drive yedeği 3 gündür alınamadıysa ya da şifresiz alındıysa en üstte uyar
    try { const y = window.TAMGA?.yedek?.saglik?.(); if (y) out.push(y); } catch (e) { }
    const F = STATE.fin || (TOKEN || sheetsReadToken ? await loadFin().catch(() => null) : null);
    if (F) {
      const m0 = monthStart(0), spent = sumK(spendIn(F, m0), F), inc = incomeKrw(F), goal = goalKrw(F);
      const sinir = inc != null && goal != null ? inc - goal : null;
      const gun = new Date().getDate(), ayGun = new Date(m0.getFullYear(), m0.getMonth() + 1, 0).getDate();
      if (sinir > 0) {
        const oran = spent / sinir, beklenen = gun / ayGun;
        if (oran >= 0.85 || (oran > beklenen + 0.15 && oran >= 0.5)) out.push({ baslik: 'Aylık harcama', deger: '%' + Math.round(oran * 100), alt: oran >= 1 ? 'birikim hedefi aşıldı' : 'birikim hedefi riskte', rota: 'finans', seviye: oran >= 1 ? 'kritik' : 'uyari' });
      }
      const asan = budgetRows(F, spendIn(F, m0)).filter(r => r.limit && r.spent > r.limit);
      if (asan.length) out.push({ baslik: 'Bütçe aşıldı', deger: String(asan.length), alt: asan.slice(0, 2).map(r => r.k).join(', '), rota: 'finans', seviye: 'uyari' });
    }
    try {
      STATE.vergiOzet ||= await read(IDS.fin, ["'Vergi iadesi'!A1:M2000"]).then(([r]) => ({ at: Date.now(), V: objs(r) }));
      const V = STATE.vergiOzet.V, now = new Date(), y = now.getFullYear(), q = Math.floor(now.getMonth() / 3) + 1;
      const bu = `${y}-Ç${q}`, onceki = q === 1 ? `${y - 1}-Ç4` : `${y}-Ç${q - 1}`;
      const toplaniyor = V.list.filter(x => x['Uygun'] === 'Evet' && x['Durum'] === 'Toplanıyor');
      const eksik = toplaniyor.filter(x => !String(x['Kayıt No.'] || '').trim() || !(+String(x['KDV']).replace(',', '.') > 0)).length;
      if (eksik) out.push({ baslik: 'KDV iadesi', deger: String(eksik), alt: 'fişte kayıt no / KDV eksik', rota: 'finans/vergi', seviye: 'uyari' });
      const basvuru = [0, 3, 6, 9].includes(now.getMonth()) && now.getDate() <= 15 && toplaniyor.some(x => x['Dönem'] === onceki);
      if (basvuru) out.push({ baslik: 'KDV başvurusu', deger: `${15 - now.getDate()} gün`, alt: onceki + ' son gün ayın 15’i', rota: 'finans/vergi', seviye: 15 - now.getDate() <= 3 ? 'kritik' : 'uyari' });
      void bu;
    } catch (e) { }
    return out;
  }
  async function otagAhval() {
    const P = await loadPiyasa().catch(() => null);
    const kur = k => { const x = P?.by?.[k]; return x && x.v != null ? { ad: k, v: x.v, ch: x.ch } : null; };
    if (!STATE.news) { try { const [r] = await read(IDS.cal, ["'Gündem arşivi'!A1:G400"], 'FORMATTED_VALUE'); STATE.news = objs(r).list.filter(x => x['Tarih']).reverse(); } catch (e) { } }
    const n = STATE.news?.[0];
    return { kurlar: [kur('USD/KRW'), kur('TRY/KRW'), kur('USD/TRY')].filter(Boolean), manset: n ? String(n['Manşet'] || '') : '', tarih: n ? String(n['Tarih'] || '') : '' };
  }

  async function ajandaOlaylari() { const C = await loadCal(true); return C.ev.filter(e => e.status !== 'İptal').map(e => ({ tarih: ymd(e.d), saat: e.start, baslik: e.title, kategori: e.cat })); }
  async function takvimKategoriler() { try { return kategoriListesi(await loadCal()); } catch (e) { return calCategories; } }
  // 2.22 Kart dönemleri: Kartlar'daki "Hesap kesim günü" (31 = ay sonu) ve "Son ödeme günü"ne göre
  // sıradaki ekstrenin dönemi, o döneme düşen onaylı harcamalar (tahmini ekstre) ve açık dönemin harcaması.
  // Kesim günü son ödeme gününden büyükse dönem bir önceki ayda kapanır (Hyundai 28→10, Lotte ay sonu→14); değilse aynı ayda (Shinhan 1→15).
  function kartDonemSinir(y, m, gun) { const son = new Date(y, m + 1, 0).getDate(); return new Date(y, m, Math.min(gun, son)); }
  function kartDonemi(kesim, odeme, vade) {
    const geri = kesim >= odeme ? 1 : 0;
    const end = kartDonemSinir(vade.getFullYear(), vade.getMonth() - geri, kesim);
    const onceki = kartDonemSinir(vade.getFullYear(), vade.getMonth() - geri - 1, kesim);
    return { start: new Date(onceki.getFullYear(), onceki.getMonth(), onceki.getDate() + 1), end };
  }
  // Taksitli harcama (Harcamalar › Taksit > 1) tutarın n'de biri olarak alım ayından başlayıp n ekstreye yayılır:
  // k. taksit alım tarihinin k ay sonrasına düşen dönemde sayılır; kuruş farkı son taksite eklenir. Tek çekim bütün olarak dönemine girer.
  function taksitPayi(e, a, b) {
    const tutar = +e['Tutar (kart para birimi)'] || 0, n = taksitN(e['Taksit']);
    if (n <= 1) return e.d >= a && e.d <= b ? tutar : 0;
    const pay = Math.floor(tutar / n);
    let t = 0;
    for (let k = 0; k < n; k++) {
      const gun = Math.min(e.d.getDate(), new Date(e.d.getFullYear(), e.d.getMonth() + k + 1, 0).getDate());
      const d = new Date(e.d.getFullYear(), e.d.getMonth() + k, gun);
      if (d >= a && d <= b) t += k === n - 1 ? tutar - pay * (n - 1) : pay;
    }
    return t;
  }
  function kartAnahtar(name) {
    const normalized = categoryName(name).normalize('NFC').replace(/[^a-z0-9가-힣]/g, '');
    if (/^(samsung(?:card|kart)?|삼성카드)$/.test(normalized)) return 'samsungcard';
    if (/^(?:shinhan(?:card|kart|karti|yakit|yakitkarti|diplomatik)*|신한카드|신한)$/.test(normalized)) return 'shinhancard';
    return normalized;
  }

  async function kartDonemleri() {
    const F = await loadFin();
    const bugun = new Date(); bugun.setHours(0, 0, 0, 0);
    const cards = F.cards.filter(c => c['Tür'] === 'Kredi kartı' && c['Durum'] !== 'Kapalı' && c['Para birimi'] === 'KRW');
    return cards.map(c => {
      const kart = c['Kart / hesap'], kesim = parseInt(c['Hesap kesim günü'], 10), odeme = parseInt(c['Son ödeme günü'], 10);
      const key = kartAnahtar(kart);
      const unique = key && cards.filter(other => kartAnahtar(other['Kart / hesap']) === key).length === 1;
      const matches = name => name === kart || (unique && kartAnahtar(name) === key);
      if (!(odeme >= 1 && odeme <= 31)) return { kart, kesin: null, sorun: 'Son ödeme günü eksik.' };
      let vade = kartDonemSinir(bugun.getFullYear(), bugun.getMonth(), odeme);
      if (vade < bugun) vade = kartDonemSinir(bugun.getFullYear(), bugun.getMonth() + 1, odeme);
      const toplam = (a, b) => F.exp.filter(e => matches(e['Kart / hesap']) && e.d && e['Kategori'] !== 'Para transferi' && !['Onay bekliyor', 'Reddedildi'].includes(e['Durum']))
        .reduce((t, e) => t + taksitPayi(e, a, b), 0);
      const kesin = F.dues.filter(x => matches(x['Kart']) && x.d && Number.isFinite(x['Tutar']) && Math.abs(x.d - vade) < 3 * 864e5)
        .sort((a, b) => Math.abs(a.d - vade) - Math.abs(b.d - vade))[0];
      // Süren taksitlerin aylık payı her ekstreye eklenir (Taksitler sayfası); peşin alım tutarı dönemde zaten Harcamalar'da.
      const taksit = (F.inst || []).filter(x => matches(x['Kart']) && +x['Kalan taksit'] > 0).reduce((t, x) => t + (+x['Aylık ödeme (faiz dahil)'] || +x['Aylık anapara'] || 0), 0);
      const out = { kart, kesim: kesim || null, odeme, vade: ymd(vade), kesin: kesin?.['Tutar'] ?? null, taksit, not: c['Kullanım notu'] || '' };
      if (kesim >= 1 && kesim <= 31) {
        const d = kartDonemi(kesim, odeme, vade);
        out.donem = { start: ymd(d.start), end: ymd(d.end), tutar: toplam(d.start, d.end), kapandi: d.end < bugun };
        if (d.end < bugun) { // sıradaki ödemenin dönemi kapandı: şimdi işleyen dönem bir sonraki ödemeye gider
          const v2 = kartDonemSinir(vade.getFullYear(), vade.getMonth() + 1, odeme), d2 = kartDonemi(kesim, odeme, v2);
          out.acik = { vade: ymd(v2), start: ymd(d2.start), end: ymd(d2.end), tutar: toplam(d2.start, d2.end) };
        }
      } else out.sorun = 'Hesap kesim günü eksik.';
      return out;
    });
  }
  window.BJKP = { kartDonemleri, kartAnahtar, taksitPayi, calDegisiklik, ajandaOlaylari, kategoriRenk, takvimKategoriler, otagGostergeler, otagAhval, driveToken: async interactive => interactive ? getToken() : (TOKEN || await silentToken()), financeSettings, widgetArac, eylem, otagOzet, tahlilPanel, gorevBtn, piyData: loadPiyasa, piyasa: viewPiyasa, oneriler: viewOneriler, addOneri, askClaude, claudeAnswers, ocakPay, feed, holidays, lifeTasks, raporlar: viewRaporlar, ajanda: viewAjanda, finans: viewFinans, gundem: viewGundem, arac: viewArac, garajBakim, kasa: viewKasa, notlar: viewNotlar, contentSnapshot, approvedExpenses, seyirApprovedExpenses: approvedExpenses, openExpense, uploadReceiptFile, timelineMilestones, queueBoruReceipt, approveBoruAppointment, boruSecenekler, boruOnayToplu, boruVergi, boruTahlilKisiler, boruTahlil, boruYakit, boruNot };
})();
