/* TAMGA · Maç logoları (2.8)
   Kullanıcı her takıma kendi (ör. 3B) logosunu atar. Asıl kayıt şifreli yerel arşivde
   (scope 'spor/logolar') durur ve günlük Drive yedeğine girer; arşiv kilitliyken de
   görünsün diye küçük bir önbellek localStorage'da tutulur (arşivden yeniden kurulur). */
(function (root) {
  'use strict';
  const LS = 'tamga:logo:onbellek:v1', SCOPE = 'spor/logolar', BOYUT = 160;
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const anahtar = (name, sport) => (['b', 'p', 'k', 'o', 'e'].includes(sport) ? sport : 'f') + ':' + (root.TAMGA?.sports?.clubKey?.(name) || String(name || '').toLocaleLowerCase('tr').replace(/[^\p{L}\p{N}]+/gu, ''));
  const oku = () => { try { return JSON.parse(root.localStorage.getItem(LS) || '{}'); } catch (e) { return {}; } };
  const yaz = o => { try { root.localStorage.setItem(LS, JSON.stringify(o)); } catch (e) { } };
  const gecerli = v => typeof v === 'string' && /^data:image\/(png|webp);base64,[A-Za-z0-9+/=]+$/.test(v) && v.length < 400000;

  function al(name, sport) { const v = oku()[anahtar(name, sport)]; return gecerli(v) ? v : ''; }

  const archive = () => root.TAMGA?.localArchive;
  let esitlendi = false;
  // Arşiv açıkken önbelleği arşivden yeniden kur (başka cihazdan geri yüklenen yedekler için)
  async function esitle() {
    const A = archive();
    if (esitlendi || !A?.unlocked?.()) return false;
    esitlendi = true;
    const kayitlar = (await A.list(true)).filter(r => r.scope === SCOPE);
    if (!kayitlar.length) return false;
    const o = oku();
    kayitlar.forEach(r => { if (gecerli(r.values?.logo) && r.values?.anahtar) o[r.values.anahtar] = r.values.logo; });
    yaz(o);
    return true;
  }

  // Seçilen resmi saydamlığı koruyarak 160 px kareye sığdırıp PNG'ye çevir
  function kucult(file) {
    return new Promise((resolve, reject) => {
      if (!file || !/^image\//.test(file.type) || file.size > 8e6) { reject(Error('PNG, WebP ya da JPEG seç (en çok 8 MB).')); return; }
      const url = URL.createObjectURL(file), img = new Image();
      img.onload = () => {
        const s = Math.min(1, BOYUT / Math.max(img.width, img.height)), w = Math.round(img.width * s), h = Math.round(img.height * s);
        const c = root.document.createElement('canvas'); c.width = BOYUT; c.height = BOYUT;
        c.getContext('2d').drawImage(img, (BOYUT - w) / 2, (BOYUT - h) / 2, w, h);
        URL.revokeObjectURL(url);
        resolve(c.toDataURL('image/png'));
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(Error('Resim okunamadı.')); };
      img.src = url;
    });
  }

  async function kaydet(name, sport, file) {
    const A = archive();
    if (!A?.unlocked?.()) throw Error('Logoyu saklamak için önce şifreli arşivi aç (YADİGÂR › Kasa ya da OCAK’tan).');
    const logo = await kucult(file), k = anahtar(name, sport);
    const onceki = (await A.list(true)).find(r => r.scope === SCOPE && r.values?.anahtar === k);
    await A.save({ scope: SCOPE, values: { title: name, anahtar: k, spor: { p: 'Oyuncu', b: 'Basketbol', k: 'Takvim simgesi', o: 'Organizasyon', e: 'Okul' }[sport] || 'Futbol', logo } }, onceki || null, { encrypted: true });
    const o = oku(); o[k] = logo; yaz(o);
  }
  async function kaldir(name, sport) {
    const A = archive(), k = anahtar(name, sport);
    if (A?.unlocked?.()) {
      const onceki = (await A.list(true)).find(r => r.scope === SCOPE && r.values?.anahtar === k);
      if (onceki) await A.remove(onceki);
    }
    const o = oku(); delete o[k]; yaz(o);
  }

  // Rakip sayfasındaki logo kartı; oyuncu sayfasında (sport 'p') fotoğraf kartı
  function kart(name, sport) {
    const var_ = al(name, sport), oyuncu = sport === 'p';
    const baslik = oyuncu ? 'Oyuncu fotoğrafı' : 'Maç logosu';
    const metin = oyuncu ? (var_ ? 'Bu fotoğraf kadro ve maç sayfalarında görünür.' : 'Kaynakta bu oyuncunun fotoğrafı yok; kendi seçtiğin fotoğrafı ekleyebilirsin.')
      : (var_ ? 'Bu takım için seçtiğin logo maçlarda, OTAĞ’da ve takvimde görünür.' : 'Bu takıma kendi (ör. 3B, şeffaf PNG) logonu ata; maçlarda ve OTAĞ’da onu görürsün.');
    return `<section class="card logo-sec" data-logo-takim="${esc(name)}" data-logo-spor="${['b', 'p', 'k', 'o', 'e'].includes(sport) ? sport : 'f'}">
      <div class="logo-sec-ic">${var_ ? `<img src="${var_}" alt="" width="56" height="56">` : '<span class="logo-sec-bos" aria-hidden="true">?</span>'}
      <div><b>${baslik}</b><p class="small mute">${metin}</p></div></div>
      <div class="inline"><label class="btn ghost">${var_ ? 'Değiştir' : oyuncu ? 'Fotoğraf ekle' : 'Logo seç'}<input type="file" accept="image/png,image/webp,image/jpeg" data-logo-dosya hidden></label>${var_ ? '<button type="button" class="btn ghost" data-logo-kaldir>Kaldır</button>' : ''}</div>
      <p class="small" role="status"></p></section>`;
  }

  // Küçük satır: takvim kategorisi ('k') ya da organizasyon ('o') simgesini değiştir
  function satir(name, sport, varsayilan) {
    const var_ = al(name, sport);
    return `<div class="logo-satir" data-logo-takim="${esc(name)}" data-logo-spor="${sport}"><img src="${esc(var_ || varsayilan)}" alt="" width="36" height="36">
      <span>${esc(name)}</span><label class="chip">${var_ ? 'Değiştir' : 'Kendi simgen'}<input type="file" accept="image/png,image/webp" data-logo-dosya hidden></label>${var_ ? '<button type="button" class="chip" data-logo-kaldir>Varsayılan</button>' : ''}<small role="status"></small></div>`;
  }

  if (root.document) {
    root.document.addEventListener('change', async e => {
      const inp = e.target.closest?.('[data-logo-dosya]'); if (!inp) return;
      const kutu = inp.closest('[data-logo-takim]'), st = kutu.querySelector('[role="status"]');
      try { st.textContent = 'Kaydediliyor…'; await kaydet(kutu.dataset.logoTakim, kutu.dataset.logoSpor, inp.files[0]); root.bjkRender?.(); }
      catch (err) { st.textContent = err.message; }
    });
    root.document.addEventListener('click', async e => {
      const b = e.target.closest?.('[data-logo-kaldir]'); if (!b) return;
      const kutu = b.closest('[data-logo-takim]');
      try { await kaldir(kutu.dataset.logoTakim, kutu.dataset.logoSpor); root.bjkRender?.(); } catch (err) { kutu.querySelector('[role="status"]').textContent = err.message; }
    });
  }

  root.TAMGA ||= {};
  root.TAMGA.logoSecim = { al, kaydet, kaldir, esitle, kart, satir, anahtar, gecerli };
})(typeof window !== 'undefined' ? window : globalThis);
