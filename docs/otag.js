/* OTAĞ günlük özeti ve Spor menüsü. */
(function (root) {
  'use strict';

  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const ymd = new Intl.DateTimeFormat('sv-SE', { dateStyle: 'short', timeZone: 'Asia/Seoul' });
  const date = new Intl.DateTimeFormat('tr-TR', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'Asia/Seoul' });
  const day = new Intl.DateTimeFormat('tr-TR', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
  const seoulTime = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  const clock = zone => new Intl.DateTimeFormat('tr-TR', { timeZone: zone, hour: '2-digit', minute: '2-digit' }).format();
  const safeRoute = value => typeof value === 'string' && /^[a-z][a-z0-9/-]*$/.test(value) ? value : 'ajanda/takvim';
  const fullDate = /^\d{4}-\d{2}-\d{2}$/;
  const utcNoon = key => new Date(key + 'T12:00:00Z');
  function offsetDay(key, offset) {
    const value = utcNoon(key);
    value.setUTCDate(value.getUTCDate() + offset);
    return value.toISOString().slice(0, 10);
  }
  let tick, refreshVisibleSummary;

  function dueLabel(due, time, now) {
    const d = utcNoon(due);
    if (!Number.isFinite(+d)) return '';
    const today = ymd.format(now);
    const label = due < today ? 'Gecikti' : due === today ? 'Bugün' : due === offsetDay(today, 1) ? 'Yarın' : day.format(d);
    return [label, time && String(time).slice(0, 5)].filter(Boolean).join(' · ');
  }

  function privateTitle(route) {
    if (route.startsWith('finans')) return 'Finans hatırlatması';
    if (route.startsWith('saglik')) return 'Sağlık hatırlatması';
    if (route.startsWith('ajanda')) return 'Takvim hatırlatması';
    return 'Kişisel hatırlatma';
  }

  function isHealthItem(item, route) {
    if (/^saglik(?:\/|$)/.test(route) || route === 'ocak/kontroller') return true;
    if (item.kind !== 'randevu') return false;
    const category = String(item.category ?? '').toLocaleLowerCase('tr-TR')
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/ı/g, 'i');
    return /\b(?:saglik|hastane|doktor|klinik|disci)\b/.test(category);
  }

  function calendarRows(items, matches, privatePreview, now = new Date()) {
    const today = ymd.format(now);
    const games = matches.flatMap(match => {
      const when = new Date(match.date);
      if (!Number.isFinite(+when) || (match.state && !['upcoming', 'live'].includes(match.state))) return [];
      return [{ title: root.TAMGA.sports?.clubDisplayName(match.opp) || match.opp, due: fullDate.test(match.date) ? match.date : ymd.format(when),
        time: match.timed ? new Intl.DateTimeFormat('tr-TR', { timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit' }).format(when) : '',
        route: match.sport === 'b' ? 'b-fikstur' : 'f-fikstur', source: match.sport === 'b' ? 'BASKETBOL' : 'FUTBOL', kind: 'mac', match }];
    });
    const seen = new Set();
    return [...items, ...games].filter(item => item.title && fullDate.test(item.due))
      .sort((a, b) => (a.due + (a.time || '')).localeCompare(b.due + (b.time || ''))).flatMap(item => {
        const base = item.kind === 'tatil' ? 'ajanda/takvim' : safeRoute(item.route);
        const route = item.id ? `${base}?kayit=${encodeURIComponent(item.id)}` : base;
        const key = JSON.stringify([item.due, item.time || '', item.title, route]);
        if (seen.has(key)) return [];
        seen.add(key);
        const hidden = privatePreview && !['tatil', 'mac'].includes(item.kind);
        return [{ route, due: item.due, time: item.time || '', end: item.end || '', kind: item.kind, match: item.match, category: item.category || '', title: hidden ? privateTitle(base) : item.title,
          label: hidden ? '' : String(item.source || '').split(' · ')[0],
          detail: dueLabel(item.due, item.time, now), mark: item.kind === 'mac' ? '◇' : '◷',
          health: isHealthItem(item, base),
          attention: item.due < today && !['tatil', 'randevu', 'mac'].includes(item.kind),
          action: base.startsWith('kasa') ? 'Belgeyi aç' : item.kind === 'randevu' ? 'Hazırlığı aç' : item.kind === 'tatil' ? 'Takvime bak' : 'Kaydı aç' }];
      });
  }

  function summary(items, pending, matches, privatePreview, now = new Date()) {
    const today = ymd.format(now);
    const time = seoulTime.format(now);
    const rows = calendarRows(items, matches, privatePreview, now).filter(row => {
      if (row.due !== today) return false;
      if (row.match?.state === 'live') { row.inProgress = true; return true; }
      if (row.match?.timed) return Date.parse(row.match.date) >= +now;
      if (row.time && row.end && row.time <= time && time < row.end) row.inProgress = true;
      const deadline = row.end || row.time;
      return !deadline || deadline >= time;
    });
    const visible = rows.filter(row => !['mac', 'tatil'].includes(row.kind))
      .sort((a, b) => Number(b.inProgress === true) - Number(a.inProgress === true) || Number(b.health) - Number(a.health));
    if (Number.isInteger(pending) && pending > 0) visible.push({
      kind: 'onay', route: 'finans/onay', title: `${pending} kayıt onay bekliyor`, label: 'DEFTERDAR',
      detail: 'Onay kuyruğu', mark: '₩', attention: true, action: 'İncele',
    });
    if (visible.length < 3) visible.push(...rows.filter(row => row.kind === 'tatil').slice(0, 3 - visible.length));
    visible.push(...rows.filter(row => row.kind === 'mac'));
    return visible;
  }

  function nextAppointment(appointments, now = new Date()) {
    const today = ymd.format(now), time = seoulTime.format(now);
    return appointments.find(row => row.title && (row.due > today || (row.due === today && (!row.time || row.time >= time))));
  }

  // ---------- OTAĞ 2.5: şimdi ne var, ne onay bekliyor, bugün ne bitecek ----------
  const hm = v => { const [h, m] = String(v || '').split(':').map(Number); return Number.isFinite(h) ? h * 60 + (m || 0) : null; };
  const hmYaz = d => String(Math.floor(((d % 1440) + 1440) % 1440 / 60)).padStart(2, '0') + ':' + String(((d % 60) + 60) % 60).padStart(2, '0');
  function selam(now = new Date()) {
    const dakika = hm(seoulTime.format(now));
    if (dakika < 300 || dakika >= 1380) return 'İyi geceler';
    if (dakika < 720) return 'Günaydın';
    return dakika < 1080 ? 'İyi günler' : 'İyi akşamlar';
  }
  function donem(now = new Date()) {
    const h = hm(seoulTime.format(now)) / 60;
    return h < 12 ? ['sabah', 'Günü planla'] : h >= 18 ? ['aksam', 'Günü kapat, yarına bak'] : ['gun', 'Bugün'];
  }
  function kalanYazi(dakika) {
    if (dakika <= 0) return 'şimdi';
    if (dakika < 60) return dakika + ' dk sonra';
    const s = Math.floor(dakika / 60), d = dakika % 60;
    return s >= 24 ? '' : `${s} sa${d ? ' ' + d + ' dk' : ''} sonra`;
  }
  const TUR_AD = { Harcama: 'fiş', Transfer: 'havale', 'Gelen para': 'gelen para', 'Kart ödemesi': 'kart ödemesi', 'Nakit çekim': 'nakit çekim', 'İade': 'iade' };
  function onayDagilim(pending, turler = {}, randevu = 0, eposta = 0) {
    const parcalar = Object.entries(turler).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).map(([t, n]) => `${n} ${TUR_AD[t] || t.toLocaleLowerCase('tr')}`);
    if (!parcalar.length && pending > 0) parcalar.push(`${pending} kayıt`);
    if (randevu) parcalar.push(`${randevu} randevu`);
    if (eposta) parcalar.push(`${eposta} e-posta`);
    const toplam = (pending || 0) + randevu + eposta;
    return toplam ? `${toplam} kayıt: ${parcalar.join(', ')}` : '';
  }
  function renderOnay(data, privatePreview) {
    const pending = Number.isInteger(data.pending) ? data.pending : 0;
    const drafts = root.TAMGA.localArchive?.unlocked() ? (data.drafts || []) : [];
    const ulak = root.TAMGA.ulak?.okunmamis?.() || 0;
    const ozet = onayDagilim(pending, data.turler, drafts.length, ulak);
    if (!ozet) return '';
    const total = pending + drafts.length + ulak;
    const satir = (row, etiket) => `<button type="button" class="otag5-satir" data-go="${esc(row.route)}"><span><small>${esc(etiket)}</small><strong>${esc(privatePreview ? etiket : row.title)}</strong></span><i aria-hidden="true">›</i></button>`;
    const liste = [...(data.review || []).slice(0, 3).map(r => satir(r, 'Fiş / harcama')), ...drafts.slice(0, 2).map(r => satir(r, 'Randevu taslağı'))].join('');
    return `<section class="otag5-onay" aria-labelledby="otag-onay"><div class="otag5-onay-ust"><span class="otag5-rozet">${total}</span>
      <div><h2 id="otag-onay">Onay bekliyor</h2><p>${esc(ozet)}</p></div></div>${liste}
      <div class="otag5-dugmeler">${pending ? `<button type="button" class="btn" data-go="finans/onay">Tek tek incele</button>${pending > 1 ? '<button type="button" class="btn ghost" data-go="finans/onay">Toplu onay</button>' : ''}` : ''}
      ${drafts.length ? '<button type="button" class="btn ghost" data-go="ajanda/takvim">Randevu taslakları</button>' : ''}${ulak ? '<button type="button" class="btn ghost" data-go="ulak">ULAK</button>' : ''}</div></section>`;
  }
  function siradaki(rows, now = new Date()) {
    const today = ymd.format(now), saat = hm(seoulTime.format(now)), yarin = offsetDay(today, 1);
    const sira = list => list.sort((a, b) => (a.due + (a.time || '99')).localeCompare(b.due + (b.time || '99')));
    const bugun = sira(rows.filter(r => r.due === today && r.time && r.kind !== 'tatil' && (hm(r.end || r.time) ?? 0) >= saat));
    if (bugun.length) return { row: bugun[0], bugun: true, kalan: hm(bugun[0].time) - saat, suruyor: hm(bugun[0].time) <= saat };
    const ertesi = sira(rows.filter(r => r.due === yarin && r.kind !== 'tatil'));
    return ertesi.length ? { row: ertesi[0], bugun: false } : null;
  }
  function renderSiradaki(rows, appointments, privatePreview, now = new Date()) {
    const s = siradaki(rows, now);
    if (!s) return '';
    const r = s.row, ap = (appointments || []).find(a => a.title === r.title && a.due === r.due) || {};
    const baslik = privatePreview ? 'Takvim hatırlatması' : r.title;
    const kalan = s.bugun ? (s.suruyor ? 'Şu an sürüyor' : kalanYazi(s.kalan)) : 'Yarın' + (r.time ? ' · ' + r.time : '');
    const yolaCik = s.bugun && !s.suruyor && r.kind !== 'mac' && r.time && (ap.place || r.health || r.kind === 'randevu') ? hmYaz(hm(r.time) - 30) : '';
    const goturulecek = !privatePreview && ap.note ? String(ap.note).slice(0, 120) : '';
    return `<section class="otag5-siradaki${s.bugun ? '' : ' otag5-yarin'}" aria-labelledby="otag-siradaki">
      <div class="otag5-siradaki-ust"><small>${s.bugun ? 'Sıradaki' : 'Bugün başka iş yok · yarının ilk işi'}</small><b class="otag5-kalan">${esc(kalan)}</b></div>
      <h2 id="otag-siradaki">${esc(baslik)}</h2>
      <p class="otag5-meta">${esc([r.time && (s.bugun ? r.time + (r.end ? '–' + r.end : '') : ''), !privatePreview && ap.place, r.label].filter(Boolean).join(' · '))}</p>
      ${yolaCik || goturulecek ? `<ul class="otag5-hazirlik">${yolaCik ? `<li><span aria-hidden="true">⇢</span>Yola çıkış ~${yolaCik} <small>(30 dk pay)</small></li>` : ''}${goturulecek ? `<li><span aria-hidden="true">✓</span>${esc(goturulecek)}</li>` : ''}</ul>` : ''}
      <button type="button" class="otag5-git" data-go="${esc(r.route)}">${esc(r.kind === 'mac' ? 'Maçı aç' : 'Ayrıntı')} <span aria-hidden="true">›</span></button></section>`;
  }
  function gunAkisi(rows, now = new Date()) {
    const today = ymd.format(now), saat = hm(seoulTime.format(now));
    return rows.filter(r => r.due === today).sort((a, b) => (a.time || '').localeCompare(b.time || '')).map(r => ({ ...r, bitti: Boolean(r.time) && (hm(r.end || r.time) ?? 1e9) < saat }));
  }
  // 2.8: satır simgesi — randevuda kategori 3B simgesi, maçta kullanıcının atadığı logo (yoksa kulüp arması)
  function satirSimge(r) {
    if (r.kind === 'mac' && r.match) {
      // Önce maçın organizasyonunun logosu (Süper Lig, Avrupa Ligi, BSL, EuroLeague); bulunamazsa rakibin logosu
      const org = root.TAMGA.takvimKat?.orgLogo(r.match.org, r.match.sport);
      if (org) return `<img class="otag5-ikon" src="${esc(org)}" alt="${esc(r.match.org || '')}" width="28" height="28">`;
      const ozel = root.TAMGA.logoSecim?.al(r.match.opp, r.match.sport);
      if (ozel) return `<img class="otag5-ikon" src="${ozel}" alt="" width="28" height="28">`;
      return root.TAMGA.sports?.teamBadge?.({ name: r.match.opp, logo: r.match.oppLogo }, r.match.sport, 'otag5-ikon otag5-arma') || '';
    }
    return r.category && root.TAMGA.takvimKat ? root.TAMGA.takvimKat.simge(r.category, { boyut: 28, sinif: 'otag5-ikon' }) : '';
  }
  function renderAkis(rows, privatePreview, now = new Date()) {
    const [kod, ad] = donem(now), today = ymd.format(now), yarin = offsetDay(today, 1);
    const liste = gunAkisi(rows, now), gorunen = liste.slice(0, 5);
    const renk = r => r.category && root.BJKP?.kategoriRenk ? ` style="--kat:${esc(root.BJKP.kategoriRenk(r.category))}"` : '';
    const satir = r => `<li class="${r.bitti ? 'otag5-bitti' : ''}${r.kind === 'mac' ? ' otag5-mac' : ''}${r.category ? ' otag5-kat' : ''}"${renk(r)}><button type="button" data-go="${esc(r.route)}"><time>${esc(r.time || 'Gün boyu')}</time><span class="otag5-ikon-k" aria-hidden="true">${satirSimge(r)}</span>
      <span><strong>${esc(r.title)}</strong>${r.category || r.label ? `<small>${esc(r.category || r.label)}</small>` : ''}</span><i aria-hidden="true">${r.bitti ? '✓' : '›'}</i></button></li>`;
    const yarinListe = kod === 'aksam' ? rows.filter(r => r.due === yarin && r.kind !== 'tatil').slice(0, 3) : [];
    return `<div class="otag5-akis"><ol>${gorunen.map(satir).join('') || '<li class="otag5-bos">Bugün için takvimde iş yok.</li>'}</ol>
      ${liste.length > 5 ? `<button type="button" class="otag5-daha" data-go="ajanda/takvim?gun=${today}">+${liste.length - 5} iş daha · VAKANÜVİS</button>` : ''}
      ${yarinListe.length ? `<h3 class="otag5-alt-baslik">Yarın</h3><ol>${yarinListe.map(r => satir({ ...r, bitti: false })).join('')}</ol>` : ''}
      ${void ad || ''}</div>`;
  }
  function macKartlari(rows, now) {
    const today = ymd.format(now);
    return rows.filter(r => r.due === today && r.kind === 'mac')
      .sort((a,b) => Number(b.match?.state === 'live') - Number(a.match?.state === 'live')).slice(0, 2);
  }
  function renderBaglam(rows, trips, privatePreview, now = new Date(), cards = macKartlari(rows, now)) {
    const today = ymd.format(now), kartlar = [];
    for (const m of cards) kartlar.push(`<button type="button" class="otag5-baglam otag5-b-spor" data-canli="${m.match?.state === 'live'}" data-go="${esc(m.route)}">${root.TAMGA.logoSecim?.al(m.match?.opp, m.match?.sport) ? `<img src="${root.TAMGA.logoSecim.al(m.match.opp, m.match.sport)}" alt="" width="40" height="40">` : '<img src="img/simge/spor.webp" alt="" width="40" height="40">'}<span><small>SERENCEBEY · ${m.match?.state === 'live' ? 'CANLI' : 'Maç günü'}</small><strong>${esc(m.title)}</strong><small>${esc([m.time, m.label].filter(Boolean).join(' · '))}</small></span></button>`);
    const kontrol = rows.find(r => r.due === today && r.health);
    if (kontrol) kartlar.push(`<button type="button" class="otag5-baglam otag5-b-ocak" data-go="ocak/kontroller"><img src="img/simge/saglik.webp" alt="" width="40" height="40"><span><small>OCAK · kontrol günü</small><strong>${esc(privatePreview ? 'Sağlık kontrolü' : kontrol.title)}</strong><small>${esc(kontrol.time || 'Bugün')}</small></span></button>`);
    for (const t of (trips || []).filter(t => t.start && t.start <= today && (t.end || t.start) >= today).slice(0, 1)) kartlar.push(`<button type="button" class="otag5-baglam otag5-b-seyir" data-go="seyahat/ziyaretler?ziyaret=${encodeURIComponent(t.id)}"><img src="img/simge/seyahat.webp" alt="" width="40" height="40"><span><small>SEYİR · yoldasın</small><strong>${esc([t.city, t.country].filter(Boolean).join(', '))}</strong><small>${esc(t.end && t.end !== t.start ? 'dönüş ' + t.end.split('-').reverse().slice(0, 2).join('.') : 'bugün')}</small></span></button>`);
    return kartlar.length ? `<div class="otag5-baglamlar">${kartlar.join('')}</div>` : '';
  }
  function renderGosterge(liste) {
    const l = (liste || []).slice(0, 3);
    return l.length ? `<div class="otag5-gostergeler" role="list" aria-label="Dikkat isteyenler">${l.map(g => `<button type="button" role="listitem" class="otag5-gosterge otag5-g-${esc(g.seviye || 'uyari')}" data-go="${esc(g.rota)}"><small>${esc(g.baslik)}</small><b>${esc(g.deger)}</b><small>${esc(g.alt || '')}</small></button>`).join('')}</div>` : '';
  }
  function renderAhval(a) {
    const kur = (a?.kurlar || []).slice(0, 2).map(k => `<span>${esc(k.ad)} <b>${esc(new Intl.NumberFormat('tr-TR', { maximumFractionDigits: k.v < 100 ? 2 : 0 }).format(k.v))}</b>${Number.isFinite(k.ch) && k.ch ? `<i class="${k.ch > 0 ? 'pos' : 'neg'}">${k.ch > 0 ? '▲' : '▼'}</i>` : ''}</span>`).join('');
    return `<button type="button" class="otag5-ahval" data-go="gundem"><small>AHVAL</small><span class="otag5-kur">${kur || 'Kurlar'}</span><strong>${esc(a?.manset || 'Günün bülteni')}</strong><i aria-hidden="true">›</i></button>`;
  }

  async function limited(task, fallback) {
    let timeout;
    try { return await Promise.race([task, new Promise(resolve => { timeout = setTimeout(() => resolve(fallback), 4000); })]); }
    catch { return fallback; }
    finally { clearTimeout(timeout); }
  }

  async function loadAgenda(refresh = false, onDeferred = null) {
    const matches = Promise.resolve(root.TAMGA.matchFeed?.()).then(rows => rows || []).catch(() => []);
    const local = limited(root.TAMGA.content?.homeReminders(), []);
    const drafts = limited(root.TAMGA.boruBelge?.pendingAppointments() || [], []);
    const trips = limited(root.TAMGA.seyirStore?.listTrips?.() || Promise.resolve([]), []);
    const fallback = { items: [], pending: null };
    const readRemote = async () => {
      try { return (await root.BJKP?.otagOzet(refresh, true)) || fallback; }
      catch {
        const cached = refresh ? await limited(root.BJKP?.otagOzet(false, true), fallback) : fallback;
        return { ...(cached || fallback), failed: true };
      }
    };
    const remote = readRemote();
    const [first, reminders, games, appointments, seyir] = await Promise.all([refresh ? remote : limited(remote, null), local, limited(matches, null), drafts, trips]);
    const assemble = (result, fixtures) => ({
      ...result, items: [...(reminders || []), ...(result.items || [])], matches: fixtures || [], drafts: appointments, trips: seyir || [],
    });
    if (!first || !games) onDeferred?.(Promise.all([remote, matches]).then(([result, fixtures]) => assemble(result, fixtures)));
    return assemble(first || fallback, games);
  }

  const paints = new WeakMap();
  const renderedSummaries = new WeakMap();
  let havaAcik = false;
  async function paint(node, refresh = false) {
    const box = node.closest('.otag30-today');
    const refreshButton = box.querySelector('[data-otag-refresh]');
    const message = box.querySelector('[data-otag-status]');
    const paintId = {};
    paints.set(node, paintId);
    delete node.dataset.otagAwaitingGoogle;
    if (refreshButton) refreshButton.disabled = true;
    message.textContent = refresh ? 'Google kayıtları güncelleniyor…' : '';
    const draw = (data, checking = false) => {
      if (!node.isConnected || paints.get(node) !== paintId) return;
      const privatePreview = root.TAMGA.hub.preferences().privatePreview;
      const now = new Date();
      const renderCurrent = () => {
        if (!node.isConnected || paints.get(node) !== paintId) return;
        const rows = calendarRows(data.items, data.matches, privatePreview, new Date());
        const baglam = node.closest('.otag5')?.querySelector('[data-otag-baglam]');
        const an = new Date();
        const cards = baglam ? macKartlari(rows, an) : [];
        const program = rows.filter(row => !cards.includes(row));
        if (baglam) {
          const content = renderBaglam(rows, data.trips, privatePreview, an, cards);
          if (renderedSummaries.get(baglam) !== content) {
            baglam.innerHTML = content;
            renderedSummaries.set(baglam, content);
          }
        }
        const baslik = node.closest('.otag30-today')?.querySelector('[data-otag-donem]');
        if (baslik) baslik.textContent = donem()[1];
        const html = renderOnay(data, privatePreview) + renderSiradaki(program, data.appointments, privatePreview, an) + renderAkis(program, privatePreview, an);
        if (html !== renderedSummaries.get(node)) {
          node.innerHTML = html;
          renderedSummaries.set(node, html);
        }
      };
      refreshVisibleSummary = renderCurrent;
      renderCurrent();
      node.removeAttribute('aria-busy');
      // Göstergeler: yalnız dikkat isteyenler; hiçbiri yoksa satır hiç görünmez
      const kok = node.closest('.otag5');
      const yakinKontrol = calendarRows(data.items, data.matches, privatePreview, now)
        .filter(r => r.health && r.due > ymd.format(now) && r.due <= offsetDay(ymd.format(now), 3))
        .map(r => ({ baslik: 'Yaklaşan kontrol', deger: dueLabel(r.due, r.time, now), alt: privatePreview ? 'Sağlık' : r.title, rota: r.route, seviye: 'bilgi' }));
      root.TAMGA.boruMotor?.takvimEsitle?.().then(n => { if (n > 0 && node.isConnected) paint(node); });
      root.TAMGA.logoSecim?.esitle?.().then(y => { if (y && node.isConnected) paint(node); }).catch(() => {});
      limited(root.BJKP?.otagGostergeler?.() || Promise.resolve([]), []).then(list => {
        const yer = kok?.querySelector('[data-otag-gosterge]');
        if (yer?.isConnected) yer.innerHTML = renderGosterge([...(list || []), ...yakinKontrol]);
      });
      if (refreshButton) refreshButton.disabled = false;
      if (data.approvalAwaitingSignIn) node.dataset.otagAwaitingGoogle = '';
      if (checking && refreshButton) message.textContent = 'Onay kuyruğu kontrol ediliyor…';
      else if (data.approvalAwaitingSignIn) message.textContent = '';
      else if (data.approvalUnavailable) message.textContent = 'Onay kuyruğu okunamadı. Güncelle ile yeniden dene.';
      else if (data.failed) message.textContent = 'Google kayıtları yenilenemedi. Son açılan kayıtlar gösteriliyor.';
      else if (data.updated) message.textContent = 'Son Google güncellemesi · ' + new Intl.DateTimeFormat('tr-TR', { timeStyle: 'short' }).format(data.updated);
      else message.textContent = '';
    };
    let deferred;
    const data = await loadAgenda(refresh, task => { deferred = task; });
    draw(data, Boolean(deferred));
    if (deferred) draw(await deferred);
  }

  function startClocks() {
    clearInterval(tick);
    tick = setInterval(() => {
      const nodes = root.document.querySelectorAll('[data-clk]');
      if (!nodes.length) { clearInterval(tick); return; }
      for (const node of nodes) node.textContent = clock(node.dataset.clk);
      const greeting = root.document.querySelector('[data-otag-selam]');
      if (greeting && greeting.textContent !== selam()) greeting.textContent = selam();
      refreshVisibleSummary?.();
    }, 20000);
  }

  // Sık kullanılanlar: cihazdaki kullanım istatistiğinden en çok açılan bölümler + iki hızlı BÖRÜ işlemi
  const VARSAYILAN = ['finans', 'ajanda/takvim', 'arac', 'saglik'];
  function sikKullanilan() {
    const B = root.TAMGA.bolum, hub = root.TAMGA.hub;
    const enCok = B?.enCok?.(6) || [];
    const taban = r => r.split(/[/?]/)[0];
    const rotalar = [...enCok, ...VARSAYILAN.filter(v => !enCok.some(r => taban(r) === taban(v)))].slice(0, 6);
    const simge = r => B?.simgeHtml?.(r) || hub?.art?.(r.split(/[/?]/)[0]) || '';
    const kutu = (r, ad, eylem) => `<button type="button" class="otag5-sik-k"${eylem ? ` data-boru-eylem="${eylem}"` : ` data-go="${esc(r)}"`}><span class="otag5-sik-s" aria-hidden="true">${simge(r)}</span><span>${esc(ad)}</span></button>`;
    return `<section class="otag5-sik" aria-labelledby="otag-sik"><div class="otag5-bolum-ust"><h2 id="otag-sik">Sık kullanılanlar</h2>${enCok.length ? '' : '<small>Kullandıkça kendini düzenler</small>'}</div>
      <div class="otag5-sik-izgara">${rotalar.map(r => kutu(r, B?.etiket?.(r) || r)).join('')}
        ${kutu('fis', 'Fiş çek', 'boru-kamera')}${kutu('bilge', 'Belge ver', 'boru-dosya')}</div></section>`;
  }
  function muhruBagla(button, panel) {
    if (!button || !panel || button.dataset.bagli) return;
    button.dataset.bagli = '1';
    let start, long = false;
    button.addEventListener('pointerdown', e => {
      if (!e.isPrimary || e.button !== 0) return;
      start = e.timeStamp;
      long = false;
    });
    button.addEventListener('pointercancel', () => { start = undefined; long = false; });
    button.addEventListener('pointerup', e => {
      if (!e.isPrimary || start === undefined) return;
      long = e.timeStamp - start >= 550;
      start = undefined;
    });
    button.addEventListener('contextmenu', e => e.preventDefault());
    button.addEventListener('click', e => {
      if (long && e.detail) {
        long = false;
        root.bjkNavigate('ekle');
      } else if (!panel.open) panel.showModal();
    });
    panel.addEventListener('click', e => {
      if (e.target.closest('button')) panel.close();
    });
  }

  function home() {
    const hava = root.TAMGA.hava;
    return `<section class="otag30 otag5" aria-labelledby="otag-baslik">
      <header class="otag5-bar">
        <img class="otag5-cadir" src="img/otag-v30/otag-diorama.webp" alt="" width="48" height="40" decoding="async">
        <div class="otag5-bar-yazi"><h1 id="otag-baslik">OTAĞ</h1><time datetime="${ymd.format()}">${date.format()}</time></div>
        <button type="button" class="otag5-takvim" data-go="ajanda/takvim?ay=${ymd.format().slice(0, 7)}" aria-label="Tüm takvimi aç"><img src="img/simge/ajanda.webp" alt="" width="30" height="30"><b>${ymd.format().slice(8)}</b></button>
        <div class="otag5-saatler" role="group" aria-label="Yerel saatler">
          <span><small>Seul</small><b data-clk="Asia/Seoul">${clock('Asia/Seoul')}</b></span>
          <span><small>İstanbul</small><b data-clk="Europe/Istanbul">${clock('Europe/Istanbul')}</b></span>
        </div>
        <div class="otag-manzara">
          <strong data-otag-selam>${selam()}</strong>
          <svg viewBox="0 0 220 80" aria-hidden="true" focusable="false">
            <circle cx="147" cy="35" r="22" fill="var(--gunes)"/>
            <g class="otag-yorunge" fill="none" stroke="#c1bdff" transform="rotate(-22 147 35)">
              <ellipse cx="147" cy="35" rx="60" ry="11"/><ellipse cx="147" cy="35" rx="75" ry="16"/>
            </g>
            <path fill="var(--dag)" d="M0 80L43 58 54 60 99 26 116 42 131 39 158 54 193 30 220 42V80Z"/>
            <path fill="var(--tepe)" d="M0 80L55 68 87 51 117 61 167 44 185 53 220 41V80Z"/>
            <path class="otag-kule" d="M160 52l2-22h-2v-6h3V9h1v15h3v6h-2l2 22Z"/>
            <path class="otag-cam" d="M168 74l10-17h-6l9-17h-4l8-18 8 18h-4l9 17h-6l10 17Z"/>
            <path d="M24 80Q94 63 133 68T220 55V80Z"/>
          </svg>
        </div>
      </header>
      <div class="otag5-hava" data-otag-hava>${hava ? hava.serit(hava.oku(), havaAcik) : ''}</div>
      <div data-otag-baglam></div>
      <section class="otag30-today otag5-bugun" aria-labelledby="otag-bugun">
        <div class="otag5-bolum-ust"><h2 id="otag-bugun" data-otag-donem>${donem()[1]}</h2>
          ${root.Android?.requestToken ? '<button type="button" class="otag5-yenile" data-otag-refresh>Güncelle</button>' : ''}</div>
        <div data-otag-today aria-busy="true"><p class="otag5-bos">Gün hazırlanıyor…</p></div>
        <p class="otag30-sync" data-otag-status role="status"></p>
      </section>
      ${sikKullanilan()}
      <div data-otag-gosterge></div>
      <div data-otag-ahval>${renderAhval(null)}</div>
      <nav class="otag-dok" aria-label="OTAĞ kısayolları">
        <button type="button" data-go="akis">Divan</button>
        <button type="button" data-go="ara">Ara</button>
        <button type="button" data-muhur aria-label="Mühür · ÖRS’ü aç, BÖRÜ için basılı tut" aria-haspopup="dialog" aria-controls="otag-ors">
          <svg aria-hidden="true" width="34" height="34" viewBox="0 0 36 36" stroke="currentColor" stroke-width="2.6" fill="none">
            <path d="M4 13V8L18 3L32 8V13L18 8L4 13ZM18 8V32M9 15L18 24L27 15M10 24L18 32L26 24"/>
          </svg>
        </button>
        <button type="button" data-go="moduller">Favori</button>
        <button type="button" data-go="ayarlar">Ayarlar</button>
      </nav>
      <dialog id="otag-ors" aria-labelledby="ors-baslik">
        <h2 id="ors-baslik">ÖRS</h2><button type="button" data-kapat autofocus>Kapat</button>
        <button type="button" data-go="finans/harcamalar">Harcamalar</button>
        <button type="button" data-go="ajanda/takvim">Takvim</button>
        <button type="button" data-go="notlar/notlarim">Notlarım</button>
        <button type="button" data-go="arac/giderler">Araç giderleri</button>
        <button type="button" data-go="ekle">BÖRÜ’yü aç</button>
      </dialog>
    </section>`;
  }

  function after() {
    const node = root.document.querySelector('[data-otag-today]');
    if (!node) return;
    muhruBagla(root.document.querySelector('[data-muhur]'), root.document.querySelector('#otag-ors'));
    paint(node);
    havaCiz();
    limited(root.BJKP?.otagAhval?.() || Promise.resolve(null), null).then(a => {
      const yer = root.document.querySelector('[data-otag-ahval]');
      if (yer?.isConnected && a) yer.innerHTML = renderAhval(a);
    });
    startClocks();
  }

  async function havaCiz(zorla = false) {
    const hava = root.TAMGA.hava, yer = root.document?.querySelector('[data-otag-hava]');
    if (!hava || !yer) return;
    const kayit = await hava.getir(zorla);
    if (yer.isConnected) yer.innerHTML = hava.serit(kayit, havaAcik);
  }

  root.TAMGA = root.TAMGA || {};
  root.TAMGA.otag = home;
  root.TAMGA.otagParca = { onayDagilim, siradaki, gunAkisi, donem, selam, muhruBagla, macKartlari, renderBaglam, kalanYazi, renderGosterge };
  root.TAMGA.otagAfter = after;
  root.TAMGA.otagSummary = summary;
  root.TAMGA.otagAgenda = { load: loadAgenda, rows: calendarRows, nextAppointment, today: () => ymd.format() };
  root.TAMGA.spor = async () => `<h1>SERENCEBEY</h1>${await root.TAMGA.sports.matchDay?.() || ''}`;
  root.addEventListener?.('tamga:google-ready', () => {
    const pending = root.document?.querySelector('[data-otag-awaiting-google]');
    if (pending) paint(pending);
  });
  root.document?.addEventListener('click', event => {
    const button = event.target.closest('[data-otag-refresh]');
    if (button) { paint(button.closest('.otag30-today').querySelector('[data-otag-today]'), true); havaCiz(true); }
    if (event.target.closest('[data-hava-ac]')) {
      havaAcik = !havaAcik;
      const yer = root.document.querySelector('[data-otag-hava]'), hava = root.TAMGA.hava;
      if (yer && hava) yer.innerHTML = hava.serit(hava.oku(), havaAcik);
    }
  });
})(typeof window !== 'undefined' ? window : globalThis);
