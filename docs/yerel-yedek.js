/* TAMGA · Otomatik Drive yedeği
   - Şifreli yerel arşiv (.tamgayerel) günde bir kez kullanıcının kendi Drive'ındaki "TAMGA Yedek" klasörüne yüklenir.
     Dosya arşiv parolasıyla şifrelidir; Google dahil kimse içeriği okuyamaz. Yedek almak için arşivin açık olması gerekmez.
   - SEYİR arşivi (.tamgaseyir) aynı klasöre ayrıca yüklenir.
   - Her türden son 7 yedek tutulur, eskiler silinir.
   - Uygulama yeniden kurulduğunda "Arşiv oluştur" ekranında Drive'daki yedekten geri yükleme sunulur. */
(function (root) {
  'use strict';
  const KLASOR = 'TAMGA Yedek', LS = 'tamga:yedek:v1', ARALIK = 20 * 3600e3, SAKLA = 7;
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const durum = () => { try { return JSON.parse(root.localStorage.getItem(LS) || '{}'); } catch (e) { return {}; } };
  const yaz = o => { try { root.localStorage.setItem(LS, JSON.stringify({ ...durum(), ...o })); } catch (e) { } };
  const archive = () => root.TAMGA?.localArchive;
  const ymd = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const boyut = n => n > 1e6 ? (n / 1e6).toFixed(1) + ' MB' : Math.max(1, Math.round(n / 1e3)) + ' KB';
  const zaman = t => t ? new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).format(new Date(t)) : '';

  async function token(etkilesimli) {
    const b = root.BJKP?.driveToken;
    if (!b) throw Error('Google bağlantısı hazır değil.');
    const t = await b(etkilesimli);
    if (!t) throw Error('Google girişi yok.');
    return t;
  }
  async function api(t, url, opt = {}) {
    const r = await fetch(url, { ...opt, headers: { Authorization: 'Bearer ' + t, ...(opt.headers || {}) } });
    if (!r.ok) { const j = await r.json().catch(() => ({})); throw Error((j.error && j.error.message) || 'Drive hatası ' + r.status); }
    return r;
  }
  const q = s => encodeURIComponent(s);

  async function klasor(t) {
    const kayitli = durum().klasor;
    if (kayitli) {
      try { const r = await api(t, `https://www.googleapis.com/drive/v3/files/${kayitli}?fields=id,trashed`); const j = await r.json(); if (!j.trashed) return kayitli; } catch (e) { }
    }
    const r = await api(t, `https://www.googleapis.com/drive/v3/files?q=${q(`name='${KLASOR}' and mimeType='application/vnd.google-apps.folder' and trashed=false and 'root' in parents`)}&fields=files(id)`);
    let id = ((await r.json()).files || [])[0]?.id;
    if (!id) {
      const c = await api(t, 'https://www.googleapis.com/drive/v3/files?fields=id', { method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: KLASOR, mimeType: 'application/vnd.google-apps.folder', description: 'TAMGA şifreli yerel arşiv ve SEYİR yedekleri. Silme.' }) });
      id = (await c.json()).id;
    }
    yaz({ klasor: id });
    return id;
  }

  // Büyük dosyalar için kesintiye dayanıklı (resumable) yükleme
  async function yukle(t, ad, blob, klasorId) {
    const r = await api(t, 'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id', { method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': 'application/octet-stream', 'X-Upload-Content-Length': String(blob.size) },
      body: JSON.stringify({ name: ad, parents: [klasorId], mimeType: 'application/octet-stream' }) });
    const yer = r.headers.get('Location');
    if (!yer) throw Error('Drive yükleme adresi alınamadı.');
    const p = await fetch(yer, { method: 'PUT', headers: { 'Content-Type': 'application/octet-stream' }, body: blob });
    if (!p.ok) throw Error('Drive yüklemesi tamamlanamadı (' + p.status + ').');
    return (await p.json()).id;
  }

  async function listele(t, klasorId) {
    const r = await api(t, `https://www.googleapis.com/drive/v3/files?q=${q(`'${klasorId}' in parents and trashed=false`)}&orderBy=createdTime desc&pageSize=100&fields=files(id,name,size,createdTime)`);
    return ((await r.json()).files || []).map(f => ({ ...f, tur: /\.tamgaseyir$/i.test(f.name) ? 'seyir' : /\.tamgayerel$/i.test(f.name) ? 'yerel' : '' })).filter(f => f.tur);
  }

  async function budama(t, dosyalar) {
    for (const tur of ['yerel', 'seyir']) {
      for (const f of dosyalar.filter(x => x.tur === tur).slice(SAKLA)) {
        try { await api(t, `https://www.googleapis.com/drive/v3/files/${f.id}`, { method: 'DELETE' }); } catch (e) { }
      }
    }
  }

  let calisiyor = null;
  async function yedekle({ zorla = false, etkilesimli = false } = {}) {
    if (calisiyor) return calisiyor;
    calisiyor = (async () => {
      const A = archive();
      if (!A?.available?.() || !(await A.hasProfile())) return { atlandi: 'arşiv yok' };
      if (!zorla && Date.now() - (durum().son || 0) < ARALIK) return { atlandi: 'yakın zamanda alındı' };
      if (root.navigator?.onLine === false) return { atlandi: 'çevrimdışı' };
      try {
        const t = await token(etkilesimli);
        const kid = await klasor(t);
        const gun = ymd(), sonuc = { son: Date.now(), hata: '' };
        const yerel = await A.exportBackup();
        await yukle(t, `TAMGA-YEREL-${gun}.tamgayerel`, yerel, kid);
        sonuc.yerelBoyut = yerel.size;
        const S = root.TAMGA.seyirStore, SA = root.TAMGA.seyirArchive;
        const geziler = S ? await S.listTrips().catch(() => []) : [];
        if (S && SA && geziler.length) {
          const paket = SA.pack(await S.snapshot());
          await yukle(t, `TAMGA-SEYIR-${gun}.tamgaseyir`, paket, kid);
          sonuc.seyirBoyut = paket.size; sonuc.seyirSayi = geziler.length;
        }
        await budama(t, await listele(t, kid));
        yaz(sonuc);
        return sonuc;
      } catch (e) {
        yaz({ hata: e.message, hataZaman: Date.now() });
        if (zorla) throw e;
        return { hata: e.message };
      }
    })().finally(() => { calisiyor = null; });
    return calisiyor;
  }

  async function indir(t, id) {
    const r = await api(t, `https://www.googleapis.com/drive/v3/files/${id}?alt=media`);
    return await r.blob();
  }

  // ---------- Arayüz ----------
  function durumKarti() {
    const d = durum();
    const satir = d.son ? `Son yedek: <b>${esc(zaman(d.son))}</b> · arşiv ${esc(boyut(d.yerelBoyut || 0))}${d.seyirBoyut ? ` · SEYİR ${esc(boyut(d.seyirBoyut))} (${d.seyirSayi} ziyaret)` : ''}` : 'Henüz Drive yedeği alınmadı.';
    const hata = d.hata && (!d.son || (d.hataZaman || 0) > d.son) ? `<p class="small neg">Son deneme başarısız: ${esc(d.hata)}</p>` : '';
    return `<div class="card yedek-drive" data-yedek-kart><h3>Otomatik Drive yedeği</h3>
      <p class="small mute">Şifreli arşiv ve SEYİR, günde bir kez Google Drive'ındaki “${KLASOR}” klasörüne kendiliğinden yedeklenir. Arşiv yedeği parolanla şifrelidir; son ${SAKLA} yedek saklanır.</p>
      <p class="small">${satir}</p>${hata}
      <div class="inline"><button type="button" class="btn" data-yedek="simdi">Şimdi Drive'a yedekle</button><button type="button" class="btn ghost" data-yedek="liste">Yedekleri göster</button></div>
      <p class="small" role="status" data-yedek-durum></p><div data-yedek-liste></div></div>`;
  }

  function geriYukleKarti() {
    return `<div class="card yedek-drive" data-yedek-kart><h3>Drive'daki yedekten geri yükle</h3>
      <p class="small mute">TAMGA'yı yeniden kurduysan, yeni parola oluşturmadan önce Drive'daki son yedeği eski arşiv parolanla geri yükle.</p>
      <button type="button" class="btn" data-yedek="liste">Drive'daki yedekleri bul</button>
      <p class="small" role="status" data-yedek-durum></p><div data-yedek-liste></div></div>`;
  }

  function listeHtml(dosyalar) {
    if (!dosyalar.length) return '<p class="small mute">Drive’da TAMGA yedeği bulunamadı.</p>';
    const yerel = dosyalar.filter(f => f.tur === 'yerel'), seyir = dosyalar.filter(f => f.tur === 'seyir');
    const satir = f => `<label class="yedek-satir"><input type="radio" name="yedek-${f.tur}" value="${esc(f.id)}"${f === (f.tur === 'yerel' ? yerel[0] : seyir[0]) ? ' checked' : ''}><span><b>${esc(zaman(f.createdTime))}</b><small>${esc(f.name)} · ${esc(boyut(+f.size || 0))}</small></span></label>`;
    return `${yerel.length ? `<form class="content-form" data-yedek-geri="yerel"><h4>Şifreli arşiv</h4>${yerel.map(satir).join('')}
        <div class="field"><label for="yedek-parola">Arşiv parolası (yedeği aldığın parola)</label><input id="yedek-parola" name="parola" type="password" autocomplete="current-password" required></div>
        <button type="submit" class="btn">Arşivi geri yükle</button></form>` : ''}
      ${seyir.length ? `<form class="content-form" data-yedek-geri="seyir"><h4>SEYİR</h4>${seyir.map(satir).join('')}
        <button type="submit" class="btn ghost">SEYİR'i geri yükle</button><small class="mute">Mevcut seyahatler korunur, yalnızca eksikler eklenir.</small></form>` : ''}`;
  }

  const kartOf = el => el.closest('[data-yedek-kart]');
  const bildir = (kart, m) => { const s = kart?.querySelector('[data-yedek-durum]'); if (s) s.textContent = m; };

  root.document?.addEventListener('click', async e => {
    const b = e.target.closest('[data-yedek]'); if (!b) return;
    const kart = kartOf(b); b.disabled = true;
    try {
      if (b.dataset.yedek === 'simdi') {
        bildir(kart, 'Drive’a yedekleniyor…');
        const r = await yedekle({ zorla: true, etkilesimli: true });
        bildir(kart, r.atlandi ? 'Yedek alınmadı: ' + r.atlandi + '.' : 'Yedek Drive’a yüklendi.');
        const yeni = root.document.createElement('div'); yeni.innerHTML = durumKarti(); kart.replaceWith(yeni.firstElementChild);
      } else if (b.dataset.yedek === 'liste') {
        bildir(kart, 'Drive’daki yedekler aranıyor…');
        const t = await token(true);
        kart.querySelector('[data-yedek-liste]').innerHTML = listeHtml(await listele(t, await klasor(t)));
        bildir(kart, '');
      }
    } catch (err) { bildir(kart, err.message); } finally { b.disabled = false; }
  });

  root.document?.addEventListener('submit', async e => {
    const f = e.target.closest('[data-yedek-geri]'); if (!f) return;
    e.preventDefault();
    const kart = kartOf(f), tur = f.dataset.yedekGeri, id = f.querySelector(`input[name="yedek-${tur}"]:checked`)?.value;
    if (!id) return;
    const btn = f.querySelector('button[type="submit"]'); btn.disabled = true;
    try {
      bildir(kart, 'Yedek indiriliyor…');
      const blob = await indir(await token(true), id);
      if (tur === 'yerel') {
        bildir(kart, 'Yedek doğrulanıyor ve geri yükleniyor…');
        const n = await archive().restoreBackup(blob, f.elements.parola.value);
        bildir(kart, `${n} kayıt geri yüklendi. Arşiv açıldı.`);
      } else {
        const veri = await root.TAMGA.seyirArchive.unpack(blob);
        const r = await root.TAMGA.seyirStore.merge(veri);
        bildir(kart, `${r.trips} seyahat ve ${r.photos} fotoğraf eklendi; ${r.kept} mevcut seyahat korundu.`);
      }
      setTimeout(() => root.bjkRender?.(), 1200);
    } catch (err) { bildir(kart, err.message); btn.disabled = false; }
  });

  // Kendiliğinden yedek: açılıştan bir süre sonra, arka plana geçerken ve uygulama açık kaldıkça saatte bir denetlenir (günde en çok bir yedek)
  const dene = () => yedekle().catch(() => { });
  if (root.document) {
    setTimeout(dene, 45e3);
    root.document.addEventListener('visibilitychange', () => { if (root.document.visibilityState === 'hidden') dene(); });
    setInterval(dene, 3600e3);
  }

  root.TAMGA ||= {};
  root.TAMGA.yedek = { yedekle, durum, durumKarti, geriYukleKarti, listeHtml };
})(typeof window !== 'undefined' ? window : globalThis);
