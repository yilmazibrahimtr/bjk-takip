/* SAĞLIK › Aktivite ve uyku
   Samsung Health → Health Connect → TAMGA (yalnızca okuma, yalnızca bu cihazda).
   Samsung'un kendi "uyku skoru" Health Connect'e aktarılmaz; burada gösterilen puan
   TAMGA'nın uyku süresi ve evrelerinden yaptığı tahmindir. */
(function (root) {
  'use strict';
  const LS = 'tamga:hc:son', LG = 'tamga:hc:gun', LH = 'tamga:adim:hedef';
  const S = { st: null, data: null, err: '', gun: 7 };
  try { S.data = JSON.parse(localStorage.getItem(LS) || 'null'); S.gun = +localStorage.getItem(LG) || 7; } catch (e) { }
  const A = () => root.Android && root.Android.healthStatus ? root.Android : null;
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const fmt = n => Math.round(+n || 0).toLocaleString('tr-TR');
  const sure = m => { m = Math.round(m); return Math.floor(m / 60) + ' sa ' + String(m % 60).padStart(2, '0') + ' dk'; };
  const hedef = () => { try { return +localStorage.getItem(LH) || 8000; } catch (e) { return 8000; } };

  function puan(u) { // 0–100 tahmini: süre (50), derin+REM payı (30), uyanıklık (20)
    const ev = u.evre || {}, top = u.dk || (u.bit - u.bas) / 60000, uy = ev.uyanik || 0, net = Math.max(0, top - uy);
    const sP = net >= 420 && net <= 540 ? 50 : net < 420 ? Math.max(0, 50 - (420 - net) / 4) : Math.max(30, 50 - (net - 540) / 6);
    const evreli = (ev.derin || 0) + (ev.hafif || 0) + (ev.rem || 0);
    const kal = evreli ? Math.min(30, ((ev.derin || 0) + (ev.rem || 0)) / evreli / 0.45 * 30) : null;
    const uP = top ? Math.max(0, 20 - uy / top * 100) : 0;
    return { p: Math.round(kal == null ? (sP + uP) / 70 * 100 : sP + kal + uP), net, top, evreli: !!evreli };
  }
  function geceler(d) { // aynı geceye düşen parçaları birleştir (uyanış gününe göre)
    const M = {};
    (d.uyku || []).forEach(u => { const k = new Date(u.bit).toLocaleDateString('sv-SE'); const o = M[k] || (M[k] = { bas: u.bas, bit: u.bit, evre: {}, n: 0 });
      o.bas = Math.min(o.bas, u.bas); o.bit = Math.max(o.bit, u.bit); o.n++; o._dk = (o._dk || 0) + (u.bit - u.bas) / 60000;
      Object.entries(u.evre || {}).forEach(([e, v]) => { o.evre[e] = (o.evre[e] || 0) + v; }); });
    return Object.entries(M).map(([k, o]) => ({ k, ...o, dk: o._dk })).sort((a, b) => b.k.localeCompare(a.k));
  }

  function govde() {
    const an = A();
    if (!an) return `<div class="card hc-bos"><b>Yalnızca TAMGA Android uygulamasında</b><p class="small mute">Adım, kalori ve uyku verisi telefondaki Health Connect’ten okunur; tarayıcıda bu ekran boş kalır.</p></div>`;
    const st = S.st;
    if (!st) return `<div class="card hc-bos"><p class="small mute">Health Connect durumu soruluyor…</p></div>`;
    if (st.sdk !== 'hazir') return `<div class="card hc-bos"><b>${st.sdk === 'guncelle' ? 'Health Connect güncellenmeli' : 'Health Connect bulunamadı'}</b><p class="small mute">Play Store’dan Health Connect’i kur ya da güncelle, sonra bu ekrana dön.</p><button class="btn" data-hc="izin">Play Store’u aç</button></div>`;
    if (!st.izin && !st.kismi) return `<div class="card hc-bos"><b>Samsung Health’i bağla</b>
      <ol class="small hc-adim"><li>Samsung Health › Ayarlar › <b>Health Connect</b> › veri paylaşımını aç (Adımlar, Uyku, Yakılan kalori).</li><li>Aşağıdaki düğmeyle TAMGA’ya <b>okuma</b> izni ver.</li></ol>
      <div class="inline"><button class="btn" data-hc="izin">Health Connect izni ver</button><button class="btn ghost" data-hc="izinayar">Health Connect’te aç</button></div>
      ${S.dondu ? `<p class="small" style="color:#e2c27a">İzin penceresi açılmadıysa ya da izin verilmediyse “Health Connect’te aç”a bas: Uygulama izinleri › TAMGA › Adımlar, Uyku, Kalori anahtarlarını aç, sonra buraya dön.</p>` : ''}
      ${S.err ? `<p class="small neg">${esc(S.err)}</p>` : ''}<p class="small mute">TAMGA yalnızca okur; veriler cihazdan çıkmaz.</p></div>`;
    const d = S.data;
    const ust = `<div class="chips hc-sec">${[7, 14, 30].map(g => `<button class="chip${S.gun === g ? ' on' : ''}" data-hc="gun" data-v="${g}">${g} gün</button>`).join('')}<button class="chip" data-hc="yenile">↻ Yenile</button>${st.izin ? '' : '<button class="chip" data-hc="izin">Eksik izinler</button>'}</div>`;
    if (!d) return ust + `<div class="card hc-bos"><p class="small mute">${S.err ? esc(S.err) : 'Veriler okunuyor…'}</p></div>`;
    const G = (d.gun || []).slice(-S.gun), H = hedef();
    const bugun = G[G.length - 1] || {}, adimlar = G.filter(x => x.adim != null), ort = adimlar.length ? adimlar.reduce((t, x) => t + x.adim, 0) / adimlar.length : 0;
    const kcalG = G.filter(x => x.kcal != null), ortK = kcalG.length ? kcalG.reduce((t, x) => t + x.kcal, 0) / kcalG.length : 0;
    const N = geceler(d).slice(0, S.gun), son = N[0], sp = son ? puan(son) : null;
    const max = Math.max(H, ...G.map(x => x.adim || 0));
    const kpi = `<div class="kpis two hc-kpi">
      <div class="kpi"><b>${bugun.adim != null ? fmt(bugun.adim) : '–'}</b><span>Bugün adım · hedef ${fmt(H)}</span><i class="hc-hat"><i style="width:${Math.min(100, (bugun.adim || 0) / H * 100)}%"></i></i></div>
      <div class="kpi"><b>${fmt(ort)}</b><span>${S.gun} gün ortalama adım</span></div>
      <div class="kpi"><b>${bugun.kcal != null ? fmt(bugun.kcal) + ' kcal' : '–'}</b><span>Bugün yakılan${bugun.aktifKcal != null ? ' · aktif ' + fmt(bugun.aktifKcal) : ''}</span></div>
      <div class="kpi"><b>${son ? sure(sp.net) : '–'}</b><span>${son ? 'Son uyku · tahmini puan ' + sp.p : 'Uyku kaydı yok'}</span></div></div>`;
    const bar = G.length ? `<h2>Adımlar</h2><div class="card hc-grafik"><div class="hc-bar">${G.map(x => { const v = x.adim || 0; const dt = new Date(x.tarih + 'T12:00'); return `<div class="hc-s${v >= H ? ' ok' : ''}" title="${esc(dt.toLocaleDateString('tr-TR'))}: ${fmt(v)} adım"><i style="height:${Math.max(2, v / max * 100)}%"></i><small>${G.length > 14 ? (dt.getDate() % 5 === 0 ? dt.getDate() : '') : dt.toLocaleDateString('tr-TR', { weekday: 'narrow' })}</small></div>`; }).join('')}<span class="hc-hedef" style="bottom:calc(${H / max * 100}% * .86 + 18px)"></span></div>
      <p class="small mute">Kalori ortalaması ${fmt(ortK)} kcal/gün · hedef çizgisi ${fmt(H)} adım <button class="chip" data-hc="hedef">Hedefi değiştir</button></p></div>` : '';
    const uyku = N.length ? `<h2>Uyku kayıtları</h2><div class="list">${N.map(n => { const p = puan(n), ev = n.evre, top = (ev.derin || 0) + (ev.hafif || 0) + (ev.rem || 0) + (ev.uyanik || 0);
      const seg = top ? ['derin', 'rem', 'hafif', 'uyanik'].map(e => ev[e] ? `<i class="e-${e}" style="width:${ev[e] / top * 100}%" title="${e} ${sure(ev[e])}"></i>` : '').join('') : '<i class="e-diger" style="width:100%"></i>';
      const t = x => new Date(x).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' });
      return `<div class="card hc-gece"><div class="hc-gb"><div><b>${esc(new Date(n.k + 'T12:00').toLocaleDateString('tr-TR', { weekday: 'long', day: 'numeric', month: 'long' }))}</b><small>${t(n.bas)} – ${t(n.bit)} · ${sure(p.net)} uyku${n.n > 1 ? ' · ' + n.n + ' parça' : ''}</small></div><span class="hc-puan p${p.p >= 80 ? 3 : p.p >= 60 ? 2 : 1}">${p.p}</span></div>
        <div class="hc-evre">${seg}</div>${top ? `<small class="mute">Derin ${sure(ev.derin || 0)} · REM ${sure(ev.rem || 0)} · Hafif ${sure(ev.hafif || 0)} · Uyanık ${sure(ev.uyanik || 0)}</small>` : '<small class="mute">Evre bilgisi yok (yalnızca süre)</small>'}</div>`; }).join('')}</div>
      <p class="small mute">Puan TAMGA’nın tahminidir (süre, derin+REM payı, uyanıklık). Samsung Health’in kendi uyku skoru Health Connect’e aktarılmadığı için birebir aynı olmayabilir.</p>` : '<div class="empty">Seçili dönemde uyku kaydı yok. Samsung Health’te uyku paylaşımının açık olduğunu kontrol et.</div>';
    return ust + kpi + bar + uyku + `<p class="small mute">Son okuma ${new Date(d.okundu).toLocaleString('tr-TR')} · Kaynak: Health Connect (Samsung Health). <button class="chip" data-hc="ayar">Health Connect ayarları</button></p>`;
  }
  function ciz() { const el = document.getElementById('hc-kok'); if (el) el.innerHTML = govde(); }
  function oku() { const an = A(); if (an) { S.err = ''; an.healthRead(30); } }

  root.bjkHealthStatus = j => { try { S.st = JSON.parse(j); } catch (e) { S.st = { sdk: 'yok' }; } if (S.st.sdk === 'hazir' && (S.st.izin || S.st.kismi)) oku(); ciz(); };
  root.bjkHealthData = j => { try { S.data = JSON.parse(j); localStorage.setItem(LS, j); } catch (e) { } ciz(); try { root.TAMGA.widget && root.TAMGA.widget.gonder(true); } catch (e) { } };
  root.bjkHealthError = m => { S.err = m; ciz(); };
  root.bjkHealthDondu = () => { S.dondu = true; };
  // izin ekranından ya da Health Connect ayarlarından dönünce durumu yeniden sor
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && document.getElementById('hc-kok') && A()) A().healthStatus(); });

  document.addEventListener('click', e => {
    const b = e.target.closest('[data-hc]'); if (!b) return; const an = A(); const k = b.dataset.hc;
    if (k === 'izin' && an) { S.err = ''; an.healthRequest(); setTimeout(() => { if (S.st && !S.st.izin) { S.dondu = true; ciz(); } }, 4000); }
    else if (k === 'izinayar' && an) { if (an.healthOpenPermissions) an.healthOpenPermissions(); else an.healthOpenSettings(); }
    else if (k === 'yenile') { S.data = null; ciz(); oku(); }
    else if (k === 'ayar' && an) an.healthOpenSettings();
    else if (k === 'gun') { S.gun = +b.dataset.v; try { localStorage.setItem(LG, S.gun); } catch (x) { } ciz(); }
    else if (k === 'hedef') { const f = document.getElementById('hc-hedef-f'); if (f) { f.remove(); return; }
      b.insertAdjacentHTML('afterend', `<form id="hc-hedef-f" class="inline" style="margin-top:8px"><input name="h" inputmode="numeric" value="${hedef()}" style="max-width:120px"><button class="btn" type="submit">Kaydet</button></form>`); }
  });
  document.addEventListener('submit', e => {
    if (e.target.id !== 'hc-hedef-f') return; e.preventDefault();
    const v = parseInt(String(e.target.h.value).replace(/\D/g, ''), 10); if (v > 0) { try { localStorage.setItem(LH, v); } catch (x) { } } ciz();
  });

  root.TAMGA = root.TAMGA || {};
  root.TAMGA.aktivite = function () {
    setTimeout(() => { const an = A(); if (an) an.healthStatus(); }, 0);
    return `<p class="small mute">Samsung Health verileri Health Connect üzerinden okunur. TAMGA yalnızca okur; veriler bu telefondan çıkmaz.</p><div id="hc-kok">${govde()}</div>`;
  };
})(typeof window !== 'undefined' ? window : globalThis);
