/* TAMGA · Otomatik Drive yedeği
   - Şifreli yerel arşiv (.tamgayerel) günde bir kez kullanıcının kendi Drive'ındaki "TAMGA Yedek" klasörüne yüklenir.
     Dosya arşiv parolasıyla şifrelidir; Google dahil kimse içeriği okuyamaz. Yedek almak için arşivin açık olması gerekmez.
   - SEYİR arşivi (.tamgaseyir) aynı klasöre ayrıca yüklenir. 2.26'dan itibaren yedek-sifre.js ile şifrelenir
     (anahtar arşivde; arşiv bir kez açılınca hazırlanır). İP-3a (ERG-01): anahtar yoksa SEYİR şifresiz YÜKLENMEZ; o gün SEYİR
     yedeği atlanır, Drive'daki önceki SEYİR yedekleri korunur ve uyarı gösterilir. Eski şifresiz yedekler okunmaya devam eder.
   - İP-3a (ERG-63): anahtar, arşiv yedeği dışa aktarılmadan ÖNCE hazırlanır; böylece SEYİR'i şifreleyen özel anahtar aynı günün
     arşiv yedeğinde bulunur. Arşiv açıksa anahtarın o arşivde kayıtlı olduğu da doğrulanır.
   - 2.26: yükleme sonrası boyut doğrulanır; Drive appProperties'e yalnız sayılar yazılır (kayıt/fotoğraf adedi, şifreli mi).
   - Budama: her türden son 7 yedek + son 12 ayın her birinden bir yedek tutulur; eskiler kalıcı silinmez, Drive çöp kutusuna
     taşınır (30 gün geri alınabilir). Yeni yedek öncekilere göre çok küçükse (veri kaybı belirtisi) hiçbir yedek budanmaz.
   - Uygulama yeniden kurulduğunda "Arşiv oluştur" ekranında Drive'daki yedekten geri yükleme sunulur. */
(function (root) {
  'use strict';
  const KLASOR = 'TAMGA Yedek', LS = 'tamga:yedek:v1', ARALIK = 20 * 3600e3, SAKLA = 7, AYLIK = 12, SURUM = '2.26';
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
  async function yukle(t, ad, blob, klasorId, ozellik = {}) {
    const appProperties = Object.fromEntries(Object.entries({ tamga: '1', surum: SURUM, ...ozellik }).map(([k, v]) => [k, String(v)]));
    const r = await api(t, 'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id', { method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': 'application/octet-stream', 'X-Upload-Content-Length': String(blob.size) },
      body: JSON.stringify({ name: ad, parents: [klasorId], mimeType: 'application/octet-stream', appProperties }) });
    const yer = r.headers.get('Location');
    if (!yer) throw Error('Drive yükleme adresi alınamadı.');
    const p = await fetch(yer, { method: 'PUT', headers: { 'Content-Type': 'application/octet-stream' }, body: blob });
    if (!p.ok) throw Error('Drive yüklemesi tamamlanamadı (' + p.status + ').');
    const id = (await p.json()).id;
    // Yükleme doğrulaması: Drive'daki boyut gönderilenle aynı olmalı
    const m = await (await api(t, `https://www.googleapis.com/drive/v3/files/${id}?fields=id,size`)).json();
    if (+m.size !== blob.size) throw Error(`Drive'a yüklenen ${ad} eksik görünüyor (${m.size} / ${blob.size} bayt).`);
    return id;
  }

  async function listele(t, klasorId) {
    const r = await api(t, `https://www.googleapis.com/drive/v3/files?q=${q(`'${klasorId}' in parents and trashed=false`)}&orderBy=createdTime desc&pageSize=200&fields=files(id,name,size,createdTime,appProperties)`);
    return ((await r.json()).files || []).map(f => ({ ...f, tur: /\.tamgaseyir$/i.test(f.name) ? 'seyir' : /\.tamgayerel$/i.test(f.name) ? 'yerel' : '' })).filter(f => f.tur);
  }

  /** Budanacak yedekleri seçer (saf işlev, test edilir). dosyalar: yeniden eskiye. Dönüş: { sil: [...], durdu: 'neden' | '' } */
  function budamaPlani(dosyalar, { sakla = SAKLA, aylik = AYLIK } = {}) {
    const sil = [];
    for (const tur of ['yerel', 'seyir']) {
      const liste = dosyalar.filter(x => x.tur === tur).sort((a, b) => String(b.createdTime).localeCompare(String(a.createdTime)));
      if (!liste.length) continue;
      // Veri kaybı belirtisi: en yeni yedekteki kayıt sayısı, sayısı bilinen önceki yedeklerin en büyüğünün yarısından azsa budama yapılmaz
      const sayi = f => { const v = +(f.appProperties?.kayit ?? f.appProperties?.ziyaret); return Number.isFinite(v) ? v : null; };
      const yeni = sayi(liste[0]), enCok = Math.max(0, ...liste.slice(1).map(sayi).filter(v => v !== null));
      if (yeni !== null && enCok >= 4 && yeni < enCok / 2) return { sil: [], durdu: `${tur === 'yerel' ? 'Arşiv' : 'SEYİR'} yedeğindeki kayıt sayısı birden düştü (${yeni} / ${enCok}); eski yedekler korunuyor` };
      const tut = new Set(liste.slice(0, sakla).map(f => f.id));
      // Ay çapası: her ayın en eski yedeği; son `aylik` ay için tutulur
      const capa = new Map();
      for (const f of liste) capa.set(String(f.createdTime).slice(0, 7), f.id);
      [...capa.keys()].sort().reverse().slice(0, aylik).forEach(ay => tut.add(capa.get(ay)));
      sil.push(...liste.filter(f => !tut.has(f.id)));
    }
    return { sil, durdu: '' };
  }

  async function budama(t, dosyalar) {
    const plan = budamaPlani(dosyalar);
    // Kalıcı silme yok: Drive çöp kutusuna taşınır (30 gün içinde geri alınabilir)
    for (const f of plan.sil) {
      try { await api(t, `https://www.googleapis.com/drive/v3/files/${f.id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ trashed: true }) }); } catch (e) { }
    }
    return plan;
  }

  const SEYIR_ATLANDI = 'SEYİR yedeği bugün alınmadı: şifreleme anahtarı hazır değil. Arşivin kilidini bir kez açın; Drive’daki önceki SEYİR yedekleri korunuyor.';
  /** ERG-01/63: SEYİR'i şifreleyecek açık anahtar. Anahtar yoksa ya da (arşiv açıkken) özel anahtarı arşivde bulunamazsa null döner. */
  async function seyirAnahtari(A, YS) {
    const acik = await YS.acikAnahtar().catch(() => null);
    if (!acik) return null;
    if (A.unlocked?.()) {
      const kayitli = await A.list(true).then(l => l.some(r => r.scope === YS.SCOPE && r.values?.kid === acik.kid), () => false);
      if (!kayitli) return null;
    }
    return acik;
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
        const gun = ymd(), sonuc = { son: Date.now(), hata: '', uyari: '' };
        const S = root.TAMGA.seyirStore, SA = root.TAMGA.seyirArchive, YS = root.TAMGA.yedekSifre;
        // ERG-63: anahtar arşiv yedeğinden önce hazırlanır (ilk gün de SEYİR'in özel anahtarı aynı günün arşiv yedeğine girer)
        if (YS && A.unlocked?.()) await YS.anahtarHazirla(A).catch(() => null);
        const yerel = await A.exportBackup();
        const say = A.stats ? await A.stats().catch(() => null) : null;
        await yukle(t, `TAMGA-YEREL-${gun}.tamgayerel`, yerel, kid, { tur: 'yerel', sifreli: 1, ...(say ? { kayit: say.kayit, ek: say.ek } : {}) });
        sonuc.yerelBoyut = yerel.size; sonuc.yerelKayit = say?.kayit ?? null;
        let geziler = null;
        try {
          if (S && SA) geziler = await S.listTrips();
        } catch { /* Okuma hatası boş liste sayılmaz. */ }
        if (!Array.isArray(geziler)) {
          Object.assign(sonuc, { seyirAtlandi: true, seyirBoyut: 0, seyirSayi: null, seyirFoto: null, seyirSifreli: null,
            uyari: 'SEYİR yedeği bugün alınmadı. Gezi listesi okunamadı veya arşiv modülü hazır değil. Önceki yedekler korundu.' });
        } else if (geziler.length) {
          const acik = YS ? await seyirAnahtari(A, YS) : null;
          if (!acik) {
            // ERG-01: şifresiz SEYİR yüklenmez; önceki SEYİR yedekleri Drive'da kalır
            Object.assign(sonuc, { seyirAtlandi: true, seyirBoyut: 0, seyirSayi: geziler.length, seyirFoto: null, seyirSifreli: null, uyari: SEYIR_ATLANDI });
          } else {
            const anlik = await S.snapshot();
            const paket = await YS.sifrele(SA.pack(anlik), acik.key, acik.kid, { tur: 'seyir', icerik: 'TAMGASY2', uygulama: SURUM });
            await yukle(t, `TAMGA-SEYIR-${gun}.tamgaseyir`, paket, kid, { tur: 'seyir', sifreli: 1, ziyaret: anlik.trips.length, foto: anlik.photos.length });
            sonuc.seyirBoyut = paket.size; sonuc.seyirSayi = geziler.length; sonuc.seyirFoto = anlik.photos.length; sonuc.seyirSifreli = true; sonuc.seyirAtlandi = false;
          }
        }
        // SEYİR anahtarı eski arşivlerden birinde olabilir. İki türü de koru.
        const plan = sonuc.seyirAtlandi ? { sil: [], durdu: '' } : await budama(t, await listele(t, kid));
        if (plan.durdu) sonuc.uyari = [sonuc.uyari, plan.durdu].filter(Boolean).join(' · ');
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
    const satir = d.son ? `Son yedek: <b>${esc(zaman(d.son))}</b> · arşiv ${esc(boyut(d.yerelBoyut || 0))}${d.yerelKayit != null ? ` (${d.yerelKayit} kayıt)` : ''}${d.seyirBoyut ? ` · SEYİR ${esc(boyut(d.seyirBoyut))} (${d.seyirSayi} ziyaret${d.seyirFoto != null ? `, ${d.seyirFoto} fotoğraf` : ''}${d.seyirSifreli ? ', şifreli' : d.seyirSifreli === false ? ', şifresiz' : ''})` : ''}` : 'Henüz Drive yedeği alınmadı.';
    const s = saglik();
    const hata = d.hata && (!d.son || (d.hataZaman || 0) > d.son) ? `<p class="small neg">Son deneme başarısız: ${esc(d.hata)}</p>` : '';
    const uyari = [d.uyari, s && s.kod === 'eski' ? s.alt.split(':')[0] + '.' : ''].filter(Boolean).map(u => `<p class="small neg">${esc(u)}</p>`).join('');
    return `<div class="card yedek-drive" data-yedek-kart><h3>Otomatik Drive yedeği</h3>
      <p class="small mute">Şifreli arşiv ve SEYİR, günde bir kez Google Drive'ındaki “${KLASOR}” klasörüne kendiliğinden yedeklenir. Arşiv ve SEYİR yedekleri şifrelidir. Son ${SAKLA} yedek ve son ${AYLIK} ayın her birinden bir yedek saklanır; eskiler Drive çöp kutusuna taşınır (30 gün geri alınabilir).</p>
      <p class="small">${satir}</p>${hata}${uyari}
      <div class="inline"><button type="button" class="btn" data-yedek="simdi">Şimdi Drive'a yedekle</button><button type="button" class="btn ghost" data-yedek="liste">Yedekleri göster</button></div>
      <p class="small" role="status" data-yedek-durum></p><div data-yedek-liste></div></div>`;
  }

  function geriYukleKarti() {
    return `<div class="card yedek-drive" data-yedek-kart><h3>Drive'daki yedekten geri yükle</h3>
      <p class="small mute">TAMGA'yı yeniden kurduysan Drive'daki son yedeği eski arşiv parolanla geri yükle. Yeni parolayı önce oluşturduysan da olur: boş arşivin kilidini açıp Kasa › Yedekleme'den geri yükle.</p>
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
        const g = archive().sonGeriYukleme?.();
        bildir(kart, g?.yenidenSifrelendi ? `${n} kayıt geri yüklendi ve bu cihazın arşiv parolasıyla şifrelendi. Kilidi bu cihazdaki parolanla açmaya devam et.` : `${n} kayıt geri yüklendi. Arşiv açıldı.`);
      } else {
        const veri = root.TAMGA.yedekSifre ? await root.TAMGA.yedekSifre.seyirAc(blob) : await root.TAMGA.seyirArchive.unpack(blob);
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

  /** OTAĞ göstergesi için yedek sağlığı: sorun yoksa null. */
  function saglik(simdi = Date.now()) {
    const d = durum();
    if (!d.son && !d.hata) return null;
    const gun = d.son ? Math.floor((simdi - d.son) / 864e5) : null;
    if (d.son == null || gun >= 3) return { kod: 'eski', baslik: 'Drive yedeği', deger: d.son ? gun + ' gün' : 'yok', alt: d.son ? `Son başarılı yedek ${gun} gün önce${d.hata ? ': ' + d.hata : ''}` : 'Henüz başarılı yedek yok', rota: 'kasa/yedekleme', seviye: gun >= 7 || !d.son ? 'kritik' : 'uyari' };
    if (d.uyari) return { kod: 'uyari', baslik: 'Drive yedeği', deger: '!', alt: d.uyari, rota: 'kasa/yedekleme', seviye: 'uyari' };
    return null;
  }

  root.TAMGA ||= {};
  root.TAMGA.yedek = { yedekle, durum, durumKarti, geriYukleKarti, listeHtml, saglik, budamaPlani };
  if (typeof module === 'object' && module.exports) module.exports = { budamaPlani };
})(typeof window !== 'undefined' ? window : globalThis);
