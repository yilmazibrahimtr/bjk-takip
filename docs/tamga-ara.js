(function (root) {
  'use strict';

  const tamga = root.TAMGA ||= {};
  const doc = root.document;
  const maxFileBytes = 20 * 1024 * 1024;
  const maxArchiveBytes = 10 * 1024 * 1024;
  const chunkSize = 256 * 1024;
  const typeNames = new Map([
    ['image/jpeg', 'JPEG fotoğraf'], ['image/png', 'PNG görsel'], ['image/webp', 'WebP görsel'],
    ['image/gif', 'GIF görsel'], ['application/pdf', 'PDF belge'],
  ]);
  const tableTypes = new Map([
    ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'Excel tablosu'], ['text/csv', 'CSV tablosu'], ['text/plain', 'Metin dosyası'],
  ]);
  const extensions = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'application/pdf': 'pdf' };
  const extraCommands = [
    ['Divan', 'Bugün ve bu hafta', 'akis'], ['Yaşam Akışı', 'Yıla göre kişisel arşiv', 'akis?gorunum=yasam'],
    ['BÖRÜ', 'Fiş, belge, fotoğraf, Excel veya yazı oku ve işle', 'ekle'], ['Ayarlar', 'Tema ve gizlilik', 'ayarlar'],
  ];
  const nav = route => root.bjkNavigate?.(route);
  const esc = value => String(value ?? '').replace(/[&<>"']/g, char =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
  const normalize = value => String(value || '').toLocaleLowerCase('tr').normalize('NFD')
    .replace(/\p{Diacritic}/gu, '').replace(/ı/g, 'i');
  let current = null, photoUrl = '', queryTicket = 0, fileTicket = 0;
  let searchTimer, sendBusy = false, statusMessage = '';

  function mediaType(header) {
    const begins = (...bytes) => bytes.every((value, i) => header[i] === value);
    const textAt = (offset, literal) => [...literal].every((char, i) => header[offset + i] === char.charCodeAt(0));
    if (begins(0xff, 0xd8, 0xff)) return 'image/jpeg';
    if (begins(137, 80, 78, 71, 13, 10, 26, 10)) return 'image/png';
    if (textAt(0, 'RIFF') && textAt(8, 'WEBP')) return 'image/webp';
    if (textAt(0, 'GIF87a') || textAt(0, 'GIF89a')) return 'image/gif';
    if (textAt(0, '%PDF-')) return 'application/pdf';
    return '';
  }

  const fileName = name => String(name || 'Paylaşılan dosya').replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 180);
  async function validateFile(file) {
    if (!file?.size || file.size > maxFileBytes) throw Error('Bir dosya en fazla 20 MB olabilir.');
    const type = mediaType(new Uint8Array(await file.slice(0, 12).arrayBuffer()));
    if (!type) throw Error('JPEG, PNG, WebP, GIF veya PDF dosyası seç.');
    const name = fileName(file.name).replace(/\.[^.]+$/, '') || 'Dosya';
    return new File([file], name + '.' + extensions[type], { type, lastModified: file.lastModified });
  }

  function safeRoute(route) {
    const value = String(route || '');
    return /^[a-z][a-z0-9/-]*(?:\?[a-z]+=[a-zA-Z0-9_%.-]+)?$/.test(value) ? value : '';
  }
  const recordLink = (route, key, id) => id && route && !route.includes('?') ? route + '?' + key + '=' + encodeURIComponent(id) : route;

  function ranked(rows, query, scope = 'all') {
    const needle = normalize(query).trim();
    const words = needle.split(/\s+/).filter(Boolean);
    if (!words.length) return [];
    const found = [];
    for (const item of rows) {
      if (!item?.title || !safeRoute(item.route) || (scope !== 'all' && item.type !== scope)) continue;
      const title = normalize(item.title), context = normalize([item.subtitle, item.date].join(' '));
      if (!words.every(word => title.includes(word) || context.includes(word))) continue;
      const relevance = words.reduce((sum, word) => sum + (title.includes(word) ? 5 : 1), 0)
        + (title === needle ? 24 : title.startsWith(needle) ? 14 : 0);
      found.push({ item, relevance });
    }
    return found.sort((a, b) => b.relevance - a.relevance ||
      String(b.item.date || '').localeCompare(String(a.item.date || '')) ||
      a.item.title.localeCompare(b.item.title, 'tr'))
      .slice(0, 45).map(result => result.item);
  }

  async function callList(fn) {
    try { return (await fn?.()) || []; } catch { return []; }
  }
  async function entries(query, scope) {
    const sections = (tamga.hub?.filtered(query) || []).map(row => ({
      type: 'section', title: row.title, subtitle: row.mod[0], route: row.route,
    }));
    const commands = extraCommands.map(([title, subtitle, route]) => ({ type: 'section', title, subtitle, route }));
    if (scope === 'section') return [...commands, ...sections];

    const [trips, local] = await Promise.all([
      callList(tamga.seyir20?.searchEntries), callList(tamga.content?.recordEntries),
    ]);
    const cached = root.BJKP?.contentSnapshot?.() || [];
    return [
      ...commands, ...sections,
      ...trips.map(row => ({ ...row, type: 'record' })),
      ...local.map(row => ({ ...row, type: 'record', route: recordLink(row.route, 'kayit', row.id || row.recordId) })),
      ...cached.map(row => ({ type: 'record', title: row.title, subtitle: row.source, date: row.date,
        route: row.route === 'finans/harcamalar' ? recordLink(row.route, 'harcama', row.id) : row.route })),
    ];
  }

  function searchView() {
    return `<section class="divan20 divan30-arama" aria-labelledby="divan20-search-title">
      <div class="divan30-arama-ustu">
        <header class="divan30-baslik"><h1 id="divan20-search-title">Ara</h1><kbd title="Mac’te Command ve K">Ctrl K</kbd></header>
        <form data-divan20-search>
          <div class="divan20-field"><label for="divan20-query">Kayıt veya bölüm ara</label>
            <div class="divan30-arama-komutu"><input id="divan20-query" name="query" type="search" maxlength="180" enterkeyhint="search" autocomplete="off" placeholder="Örn. Ankara 2024 veya bakım"><button class="divan30-gonder" type="submit" aria-label="Aramayı çalıştır">↵</button></div>
          </div>
          <div class="divan20-field divan30-kapsam"><label for="divan20-scope">Kapsam</label><select id="divan20-scope" name="scope"><option value="all">Tümü</option>
            <option value="record">Kayıtlar</option><option value="section">Kurultay</option></select></div>
        </form>
      </div>
      ${tamga.ulak?.peopleSearch() || ''}
      <div class="divan30-bulunanlar"><div data-divan20-results aria-live="polite"></div>
        <section class="divan30-hizli" aria-labelledby="divan30-hizli-baslik"><h2 id="divan30-hizli-baslik">Hızlı erişim</h2>
          ${extraCommands.map(([title, subtitle, route]) => `<button type="button" data-go="${esc(route)}">
            <span><strong>${esc(title)}</strong><small>${esc(subtitle)}</small></span><span aria-hidden="true">↗</span></button>`).join('')}
        </section>
      </div>
    </section>`;
  }

  const dateLabel = date => tamga.seyirDates?.format?.(date) || date || '';
  function searchOutput(rows) {
    if (!rows.length) return '<p class="divan20-note">Sonuç bulunamadı.</p>';
    return `<div class="divan20-results"><h2>${rows.length} sonuç</h2>${rows.map(row =>
      `<button type="button" data-go="${esc(row.route)}" class="divan20-row"><span class="divan30-sonuc-simge" aria-hidden="true">${tamga.hub?.routeArt(row.route) || ''}</span>
        <span class="divan30-sonuc-tur">${row.type === 'section' ? 'Bölüm' : 'Kayıt'}</span>
        <span class="divan30-sonuc-ad"><strong>${esc(row.title)}</strong>${row.subtitle ? `<small>${esc(row.subtitle)}</small>` : ''}</span>
        ${row.date ? `<small class="divan30-sonuc-tarih">${esc(dateLabel(row.date))}</small>` : '<span></span>'}<span class="divan30-sonuc-ok" aria-hidden="true">↗</span>
      </button>`).join('')}</div>`;
  }

  function search(form) {
    const output = form.closest('.divan20').querySelector('[data-divan20-results]');
    const query = form.elements.query.value.trim();
    const ticket = ++queryTicket;
    clearTimeout(searchTimer);
    if (!query) { output.textContent = ''; return; }
    const display = async () => {
      const scope = form.elements.scope.value;
      const archiveOpen = Boolean(tamga.localArchive?.unlocked());
      const rows = await entries(query, scope);
      if (ticket !== queryTicket || !output.isConnected) return;
      // Başka bir bölüm yüklenirken arşiv kilitlendiyse eski özel sonuçları ekrana taşımayız.
      if (archiveOpen && !tamga.localArchive?.unlocked()) return search(form);
      output.innerHTML = searchOutput(ranked(rows, query, scope));
    };
    searchTimer = setTimeout(display, 130);
  }

  function replacePending(value) {
    fileTicket += 1;
    if (photoUrl) URL.revokeObjectURL(photoUrl);
    photoUrl = '';
    if (current?.native?.id && current.native.id !== value?.native?.id) root.Android?.discardSharedFile?.(current.native.id);
    current = value;
  }
  // Paylaşılan yazı: yalnız bir bağlantıysa eski AHVAL/GARAJ seçenekleri, değilse doğrudan BÖRÜ okur.
  function receiveSharedText(text) {
    if (!(typeof text === 'string' && text.trim())) return;
    const clean = text.trim().slice(0, 2048);
    statusMessage = '';
    if (tamga.boruMotor?.metin && !/^https?:\/\/\S+$/i.test(clean)) {
      replacePending(null);
      tamga.boruMotor.metin(clean);
    } else replacePending({ text: clean, imported: true });
    nav('ekle');
  }
  function receiveNativeFile() {
    let meta;
    try { meta = JSON.parse(root.Android?.sharedFileInfo?.() || 'null'); } catch { return; }
    if (meta?.error) { statusMessage = String(meta.error); nav('ekle'); return; }
    if (!meta?.id || !(typeNames.has(meta.mime) || tableTypes.has(meta.mime)) || !Number.isSafeInteger(meta.size) || meta.size <= 0 || meta.size > maxFileBytes) return;
    if (current?.native?.id === meta.id) return;
    replacePending({ native: meta, imported: true });
    statusMessage = '';
    nav('ekle');
  }
  root.bjkShareFileReady = receiveNativeFile;

  function reviewArea() {
    if (current?.text != null) {
      return '<form class="divan20-panel" data-divan20-text><div class="divan20-field"><label for="divan20-text">Metin veya HTTPS bağlantısı</label>'
        + '<textarea name="text" id="divan20-text" rows="4" maxlength="2048" required>' + esc(current.text) + '</textarea></div>'
        + '<div class="divan20-tools"><button class="btn" type="submit" value="haber">AHVAL’de taslak aç</button>'
        + '<button class="btn ghost" type="submit" value="adres">GARAJ’da adresi aç</button>'
        + '<button class="btn ghost" type="button" data-divan20-action="clear">Vazgeç</button></div></form>';
    }
    if (current?.native && !current.file) {
      const { name, mime, size } = current.native;
      const tablo = tableTypes.has(mime), boru = Boolean(tamga.boruMotor?.paylasilan);
      return '<section class="divan20-panel"><h2>Paylaşılan dosya</h2><p class="divan20-file-name">' + esc(fileName(name)) +
        '</p><p class="divan20-note">' + esc(typeNames.get(mime) || tableTypes.get(mime)) + ' · ' + sizeLabel(size) + '</p>'
        + '<div class="divan20-tools">' + (boru ? '<button class="btn" type="button" data-divan20-action="boru">BÖRÜ okusun ve işlesin</button>' : '')
        + (tablo ? '' : '<button class="btn' + (boru ? ' ghost' : '') + '" type="button" data-divan20-action="preview">Olduğu gibi ekle</button>')
        + '<button class="btn ghost" type="button" data-divan20-action="clear">Vazgeç</button></div>'
        + (tablo ? '' : '<p class="divan20-note">Olduğu gibi ekle: SEYİR fotoğrafı, KASA belgesi ya da DEFTERDAR fiş klasörü.</p>') + '</section>';
    }
    if (!current?.file) return '';
    const file = current.file;
    const image = file.type.startsWith('image/');
    const canSaveReceipt = Boolean(root.Android?.requestToken && root.BJKP?.uploadReceiptFile);
    const canSaveDocument = Boolean(tamga.localArchive?.unlocked() && file.size <= maxArchiveBytes);
    const canSaveTrip = Boolean(image && tamga.seyir20?.addPhotos);
    return '<form class="divan20-panel divan30-inceleme" data-divan20-file><h2>Dosyayı incele ve ekle</h2><figure class="divan30-dosya">'
      + (image && photoUrl ? '<img class="divan20-preview" src="' + esc(photoUrl) + '" alt="Seçilen fotoğrafın önizlemesi">' : '')
      + '<figcaption><p class="divan20-file-name">' + esc(file.name) + '</p><p class="divan20-note">' + esc(typeNames.get(file.type)) + ' · ' + sizeLabel(file.size) + '</p></figcaption></figure>'
      + '<div class="divan30-hedef"><div class="divan20-field"><label for="divan20-target">Nereye eklensin?</label><select id="divan20-target" name="target" required>'
      + '<option value="">Bölüm seç</option>' + (canSaveTrip ? '<option value="travel">SEYİR · Ziyaret fotoğrafı</option>' : '')
      + (canSaveReceipt ? '<option value="receipt">DEFTERDAR · Fiş Gelen</option>' : '')
      + (canSaveDocument ? '<option value="document">KASA · Şifreli belge</option>' : '') + '</select></div>'
      + '<div data-divan20-target></div>'
      + (!canSaveReceipt && !root.Android ? '<p class="divan20-note">DEFTERDAR’a fiş göndermek için Android uygulamasını aç.</p>' : '')
      + (!canSaveDocument && file.size <= maxArchiveBytes ? '<p class="divan20-note"><button type="button" class="divan20-link" data-go="kasa/belgeler">KASA için arşivin kilidini aç</button></p>' : '')
      + '<div class="divan20-tools"><button class="btn" type="submit" disabled>Ekle</button>'
      + '<button class="btn ghost" type="button" data-divan20-action="clear">Vazgeç</button></div></div></form>';
  }

  const sizeLabel = size => new Intl.NumberFormat('tr-TR', { maximumFractionDigits: 1 }).format(size >= 1048576 ? size / 1048576 : size / 1024)
    + (size >= 1048576 ? ' MB' : ' KB');
  let sonIslem = '';
  async function intakeView() {
    const islem = new URLSearchParams(root.location.hash.split('?')[1]).get('islem') || '';
    if (islem && islem + root.location.hash !== sonIslem && tamga.boruMotor) {
      sonIslem = islem + root.location.hash;
      if (islem === 'randevu') tamga.boruMotor.bos('randevu');
      else if (islem === 'fis') tamga.boruMotor.eylem(root.Android?.boruCamera ? 'boru-kamera' : 'form-exp');
    }
    const accept = 'image/*,application/pdf';
    const art = key => tamga.hub?.art(key) || '';
    return `<section class="divan20 divan30-ekle" aria-labelledby="divan20-intake-title">
      <header class="divan30-baslik"><h1 id="divan20-intake-title">BÖRÜ</h1></header>
      <p class="small mute">Fiş, tahlil, randevu, sertifika, Excel ya da yazı ver; BÖRÜ okur, türünü tanır, sen onaylayınca ilgili yere işler.</p>
      <div class="inline"><button type="button" class="btn ghost" data-go="bilge/arama">BÖRÜ'ye sor</button><button type="button" class="btn ghost" data-go="bilge/dokumantasyon">Raporlar ve belgeler</button></div>
      <div aria-live="polite" class="divan20-status" data-divan20-status>${esc(statusMessage)}</div>
      <div data-divan20-review>${reviewArea()}</div>
      ${tamga.boruMotor ? tamga.boruMotor.panel() : ''}
      <section data-boru-doc class="boru-elle">
        <h2 class="boru-elle-baslik">Elle ekle</h2>
        <div class="inline">
          ${tamga.boruMotor ? `<button type="button" class="chip" data-boru-m-bos="fis">Harcama</button>
          <button type="button" class="chip" data-boru-m-bos="randevu">Randevu</button>
          <button type="button" class="chip" data-boru-m-bos="yakit">Yakıt</button>
          <button type="button" class="chip" data-boru-m-bos="tahlil">Tahlil</button>
          <button type="button" class="chip" data-boru-m-bos="gebelik">Gebelik kontrolü</button>
          <button type="button" class="chip" data-boru-m-bos="not">Not</button>` : `<button type="button" class="chip" data-go="ajanda/takvim?yeni=1">Randevu</button>
          <button type="button" class="chip" data-divan20-action="expense">Harcama</button>`}
          <button type="button" class="chip" data-go="ajanda/gorevler?yeni=1">Görev</button>
        </div>
        <p class="small mute" data-boru-progress role="status"></p><div data-boru-preview></div>
      </section>
      <details><summary>Diğer ekleme seçenekleri</summary><div class="divan20-intake">
        <div class="divan30-dosya-sec">
          <label class="divan20-pick divan30-kaynak">${art('fis')}<strong>Fotoğraf veya dosya seç</strong><small>Seyahat fotoğrafı, fiş veya PDF</small>
            <input type="file" aria-label="Fotoğraf veya dosya seç" accept="${accept}" data-divan20-pick></label>
          ${root.Android ? `<label class="divan20-pick divan30-kamera"><strong>Fotoğraf çek</strong><span aria-hidden="true">↗</span>
            <input type="file" aria-label="Fotoğraf çek" accept="${accept}" capture="environment" data-divan20-pick></label>` : ''}
        </div>
        <div class="divan30-kayit-sec">
          <button type="button" class="divan20-pick" data-divan20-action="text">${art('gundem')}<span><strong>Bağlantı veya adres</strong><small>AHVAL ya da GARAJ</small></span></button>
          <button type="button" class="divan20-pick" data-go="seyahat/ziyaretler?yeni=1">${art('seyahat')}<span><strong>Ziyaret aç</strong><small>SEYİR</small></span></button>
        </div>
      </div></details>
    </section>`;
  }

  function setStatus(message) {
    statusMessage = message;
    const location = doc?.querySelector('[data-divan20-status]');
    if (location) location.textContent = message;
  }
  function renderReview() {
    const panel = doc?.querySelector('[data-divan20-review]');
    if (panel) panel.innerHTML = reviewArea();
  }
  function setPreview(file, native) {
    replacePending({ file, native });
    photoUrl = file.type.startsWith('image/') ? URL.createObjectURL(file) : '';
    setStatus('');
    renderReview();
    doc?.querySelector('#divan20-target')?.focus();
  }

  async function previewNative() {
    const meta = current?.native;
    if (!meta) return;
    const ticket = ++fileTicket;
    const parts = [];
    setStatus('Dosya hazırlanıyor…');
    try {
      for (let offset = 0; offset < meta.size; offset += chunkSize) {
        if (ticket !== fileTicket) return;
        const count = Math.min(chunkSize, meta.size - offset);
        const encoded = root.Android.readSharedFile(meta.id, offset, count);
        if (!encoded || encoded.length > Math.ceil(count / 3) * 4) throw Error('Paylaşım dosyası açılamadı.');
        const decoded = Uint8Array.from(atob(encoded), char => char.charCodeAt(0));
        if (decoded.length !== count) throw Error('Paylaşım dosyası eksik.');
        parts.push(decoded);
        await new Promise(resolve => setTimeout(resolve, 0));
      }
      const file = await validateFile(new File(parts, meta.name, { type: meta.mime }));
      if (ticket === fileTicket) setPreview(file, meta);
    } catch (error) {
      if (ticket === fileTicket) setStatus(error.message || 'Paylaşım dosyası açılamadı.');
    }
  }

  async function prepareTarget(form) {
    const target = form.elements.target.value;
    const area = form.querySelector('[data-divan20-target]');
    const save = form.querySelector('[type="submit"]');
    save.disabled = true;
    area.textContent = '';
    if (!target) return;
    if (target === 'travel') {
      area.textContent = 'SEYİR ziyaretleri açılıyor…';
      const visits = await callList(tamga.seyir20?.searchEntries);
      if (!form.isConnected || form.elements.target.value !== target) return;
      area.innerHTML = visits.length ?
        '<div class="divan20-field"><label for="divan20-visit">Ziyaret</label><select id="divan20-visit" name="visit" required><option value="">Ziyaret seç</option>'
          + visits.map(item => '<option value="' + esc(item.recordId) + '">' + esc([item.title, dateLabel(item.date)].filter(Boolean).join(' · ')) + '</option>').join('')
          + '</select></div>' : '<p class="divan20-note">Önce SEYİR’de bir ziyaret oluştur. <button class="divan20-link" type="button" data-go="seyahat/ziyaretler?yeni=1">Ziyaret ekle</button></p>';
      save.disabled = !visits.length;
      return;
    }
    if (target === 'document') {
      area.innerHTML = '<div class="divan20-field"><label for="divan20-doc-title">Belge başlığı</label>'
        + '<input id="divan20-doc-title" name="title" maxlength="160" required value="' + esc(current.file.name.replace(/\.[^.]+$/, '').slice(0, 160)) + '"></div>';
    }
    if (target === 'receipt') area.textContent = 'Dosya Drive’daki Fiş Gelen kutusuna gider. İşlendikten sonra kaydı DEFTERDAR’da sen onaylarsın.';
    save.disabled = false;
  }

  async function confirmFile(form) {
    if (sendBusy || !current?.file) return;
    const pending = current;
    const file = pending.file;
    const target = form.elements.target.value;
    const button = form.querySelector('[type="submit"]');
    sendBusy = true;
    for (const field of form.elements) field.disabled = true;
    setStatus('Ekleniyor…');
    try {
      if (target === 'travel') {
        const id = form.elements.visit?.value;
        const count = await tamga.seyir20.addPhotos(id, [file]);
        if (!count?.added) throw Error('Fotoğraf eklenemedi.');
        if (current !== pending) return;
        replacePending(null);
        renderReview();
        setStatus('Fotoğraf SEYİR’e eklendi.');
        return nav(recordLink('seyahat/ziyaretler', 'ziyaret', id));
      }
      if (target === 'document') {
        const title = form.elements.title?.value.trim();
        if (!title || file.size > maxArchiveBytes) throw Error('KASA için bir başlık ve en fazla 10 MB dosya gerekli.');
        const record = await tamga.localArchive.save({ scope: 'kasa/belgeler', values: { title, kind: 'Diğer' } }, null, { encrypted: true, file });
        if (current !== pending) return;
        replacePending(null);
        renderReview();
        setStatus('KASA belgesi eklendi.');
        return nav(recordLink('kasa/belgeler', 'kayit', record.id));
      }
      if (target !== 'receipt') throw Error('Önce bir bölüm seç.');
      if (await root.BJKP.uploadReceiptFile(file) !== 1) throw Error('Fiş eklenemedi.');
      if (current !== pending) return;
      replacePending(null);
      renderReview();
      setStatus('Fiş Gelen’e eklendi. İşleme ve onay durumunu DEFTERDAR’da izleyebilirsin.');
      const status = doc.querySelector('[data-divan20-status]');
      if (status?.isConnected) {
        const link = doc.createElement('button');
        link.type = 'button';
        link.className = 'divan20-link';
        link.dataset.go = 'finans/fisler';
        link.textContent = 'DEFTERDAR’ı aç';
        status.append(' ', link);
      }
    } catch (error) {
      if (current === pending) setStatus(error.message || 'Dosya eklenemedi.');
    } finally {
      sendBusy = false;
      if (button.isConnected) for (const field of form.elements) field.disabled = false;
    }
  }

  function afterRoute(view) {
    if (view === 'ekle' && root.location?.hash === '#ekle?islem=fis') {
      const receipt = doc.querySelector('[data-boru-pick="receipt"]');
      if (receipt) {
        root.history.replaceState(root.history.state, '', '#ekle');
        receipt.click();
      }
    }
    if (view === 'ara') {
      const searchField = doc.querySelector('#divan20-query');
      if (searchField && root.matchMedia?.('(pointer: fine)').matches) searchField.focus({ preventScroll: true });
    }
    if (!root.location) return;
    const [route, query = ''] = root.location.hash.slice(1).split('?');
    const args = new URLSearchParams(query);
    if (args.has('kayit') && (route.startsWith(view + '/') || (view === 'akis' && route.startsWith('ajanda/')))) {
      const id = args.get('kayit');
      if (/^[\w.-]{1,180}$/.test(id)) {
        Promise.resolve(tamga.content?.openRecord?.(id, route)).catch(() => {});
      }
    }
  }

  doc?.addEventListener('input', event => {
    if (event.target.id === 'divan20-query') search(event.target.form);
  });
  doc?.addEventListener('change', async event => {
    const field = event.target;
    if (field.id === 'divan20-scope') search(field.form);
    if (field.id === 'divan20-target') await prepareTarget(field.form);
    if (!field.hasAttribute('data-divan20-pick') || !field.files?.length) return;
    const file = field.files[0];
    field.value = '';
    const ticket = ++fileTicket;
    try {
      const safe = await validateFile(file);
      if (ticket === fileTicket) setPreview(safe);
    } catch (error) { if (ticket === fileTicket) setStatus(error.message); }
  });
  doc?.addEventListener('click', event => {
    const action = event.target.closest('[data-divan20-action]')?.dataset.divan20Action;
    if (action === 'clear' || action === 'text') {
      replacePending(action === 'text' ? { text: '' } : null);
      setStatus('');
      renderReview();
      if (action === 'text') doc.querySelector('#divan20-text')?.focus();
    } else if (action === 'expense') root.BJKP?.eylem?.('form-exp');
    else if (action === 'preview') previewNative();
    else if (action === 'boru' && current?.native && tamga.boruMotor?.paylasilan) {
      const meta = current.native;
      current = null; // dosya BÖRÜ işini bitirince silinir
      renderReview();
      tamga.boruMotor.paylasilan(meta);
    }
  });
  doc?.addEventListener('submit', event => {
    const form = event.target;
    if (form.hasAttribute('data-divan20-search')) { event.preventDefault(); search(form); }
    if (form.hasAttribute('data-divan20-file')) { event.preventDefault(); confirmFile(form); }
    if (!form.hasAttribute('data-divan20-text')) return;
    event.preventDefault();
    const value = form.elements.text.value.trim();
    if (!value) return;
    const isAddress = event.submitter?.value === 'adres';
    const url = tamga.hub?.findSharedUrl?.(value);
    if (!isAddress && !url) return setStatus('Haber için geçerli bir HTTPS bağlantısı gir.');
    if (isAddress) tamga.yol?.prepare?.(value);
    else tamga.content?.prefillNews?.(url);
    replacePending(null);
    setStatus('');
    nav(isAddress ? 'arac/yol' : 'gundem/arsiv');
  });
  doc?.addEventListener('keydown', event => {
    if (event.isComposing || event.defaultPrevented || !(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'k') return;
    event.preventDefault();
    if (root.location.hash === '#ara') doc.querySelector('#divan20-query')?.focus();
    else nav('ara');
  });
  doc?.addEventListener('DOMContentLoaded', receiveNativeFile);
  tamga.divan20 = { searchView, intakeView, afterRoute, receiveSharedText, ranked, mediaType };
})(globalThis);
