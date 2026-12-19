(function (root) {
  'use strict';

  const DATABASE = 'tamga-content-v1';
  const MAX_FILE_BYTES = 10 * 1024 * 1024;
  // ERG-03: kaydetme ve geri yükleme aynı kayıt sınırını kullanır (eskiden kaydetmede sınır yoktu, geri yüklemede 128 KB'tı;
  // büyük ekstre kaydı olan yedek bütünüyle geri yüklenemiyordu). Eski yedekler bu sınırın altında kaldığı için okunur.
  const MAX_RECORD_BYTES = 4 * 1024 * 1024;
  const MAX_BACKUP_BYTES = 64 * 1024 * 1024;
  const ITERATIONS = 600000;
  const text = new TextEncoder();
  const decode = new TextDecoder();
  const profileMessage = 'TAMGA yerel arşiv v1';
  let session = null;
  let database;

  function open() {
    if (database) return database;
    database = new Promise((resolve, reject) => {
      const request = root.indexedDB.open(DATABASE, 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore('profile');
        request.result.createObjectStore('records', { keyPath: 'id' });
        request.result.createObjectStore('files');
      };
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        request.result.onversionchange = () => { request.result.close(); database = null; };
        resolve(request.result);
      };
    }).catch(error => { database = null; throw error; });
    return database;
  }

  async function transaction(stores, mode, action) {
    const db = await open();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(stores, mode);
      let result, failure;
      tx.oncomplete = () => resolve(result);
      tx.onabort = () => reject(failure || tx.error || Error('Arşiv işlemi tamamlanamadı.'));
      const fail = error => { failure = error; tx.abort(); };
      action(tx, value => { result = value; }, fail);
    });
  }

  function get(store, key) {
    return transaction(store, 'readonly', (tx, done) => {
      const request = key == null ? tx.objectStore(store).getAll() : tx.objectStore(store).get(key);
      request.onsuccess = () => done(request.result);
    });
  }

  function available() {
    return Boolean(root.indexedDB && root.crypto?.subtle);
  }

  async function derive(password, salt) {
    const crypto = root.crypto.subtle;
    const material = await crypto.importKey('raw', text.encode(password), 'PBKDF2', false, ['deriveKey']);
    return crypto.deriveKey({ name: 'PBKDF2', salt, iterations: ITERATIONS, hash: 'SHA-256' }, material,
      { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  }

  async function seal(key, label, bytes) {
    const iv = root.crypto.getRandomValues(new Uint8Array(12));
    const data = await root.crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: text.encode(label) }, key, bytes);
    return { iv, data };
  }

  function unseal(key, label, value) {
    return root.crypto.subtle.decrypt({ name: 'AES-GCM', iv: value.iv, additionalData: text.encode(label) }, key, value.data);
  }

  const unlocked = () => Boolean(session);
  const lock = () => {
    if (!session) return;
    session = null;
    root.dispatchEvent?.(new Event('tamga:archive-locked'));
  };
  const hasProfile = async () => Boolean(await get('profile', 'v1'));

  async function unlock(password, create = false) {
    if (!available()) throw Error('Şifreli arşiv güvenli bir uygulama veya tarayıcı bağlantısı gerektirir.');
    const profile = await get('profile', 'v1');
    if (!profile && !create) throw Error('Önce arşiv parolanı oluştur.');
    if (profile && create) throw Error('Arşiv daha önce oluşturulmuş. Sayfayı yenile ve parolanı gir.');
    if (create && password.length < 12) throw Error('Arşiv parolası en az 12 karakter olmalı.');
    const salt = profile?.salt || root.crypto.getRandomValues(new Uint8Array(16));
    const key = await derive(password, salt);
    if (profile) {
      try {
        if (decode.decode(await unseal(key, 'profile:v1', profile.check)) !== profileMessage) throw Error();
      } catch {
        throw Error('Parola yanlış veya şifreli arşiv okunamadı.');
      }
    } else {
      const check = await seal(key, 'profile:v1', text.encode(profileMessage));
      await transaction('profile', 'readwrite', tx => tx.objectStore('profile').add({ salt, check }, 'v1'));
    }
    session = key;
    root.dispatchEvent?.(new Event('tamga:archive-unlocked'));
  }

  function activeKey() {
    if (!session) throw Error('Önce yerel arşivin kilidini aç.');
    return session;
  }

  async function list(includePrivate = false) {
    const key = includePrivate ? activeKey() : null;
    const entries = await get('records');
    const records = [];
    for (const entry of entries) {
      if (entry.encrypted) {
        if (key) records.push(JSON.parse(decode.decode(await unseal(key, `record:${entry.id}`, entry.value))));
      } else records.push(entry.value);
    }
    if (key && key !== session) throw Error('Yerel arşiv kilitlendi.');
    return records;
  }

  function change(id, revision, update) {
    return transaction(['records', 'files'], 'readwrite', (tx, done, fail) => {
      const records = tx.objectStore('records'), files = tx.objectStore('files');
      const current = records.get(id);
      current.onsuccess = () => {
        if ((current.result?.revision ?? 0) !== revision) {
          fail(Error('Bu kayıt başka bir pencerede değişti. Yenileyip yeniden dene.'));
          return;
        }
        update(records, files);
        done();
      };
    });
  }

  async function save(record, previous, options) {
    const { encrypted, file, removeAttachment } = options;
    const key = encrypted ? activeKey() : null;
    const id = previous?.id || root.crypto.randomUUID();
    const revision = (previous?.revision || 0) + 1;
    const value = { ...record, id, revision, encrypted, updated: Date.now(), attachment: removeAttachment ? null : previous?.attachment || null };
    let sealedFile;
    if (file?.size) {
      if (!encrypted || file.size > MAX_FILE_BYTES) throw Error('Dosya boyutu en fazla 10 MB olabilir.');
      value.attachment = { name: file.name, size: file.size };
      sealedFile = await seal(key, `file:${id}`, await file.arrayBuffer());
    }
    const json = text.encode(JSON.stringify(value));
    if (json.byteLength > MAX_RECORD_BYTES) throw Error('Kayıt çok büyük (en fazla 4 MB). Yedekten geri yüklenebilmesi için daha küçük parçalara ayır.');
    const stored = { id, revision, encrypted, value: encrypted ? await seal(key, `record:${id}`, json) : value };
    if (key && key !== session) throw Error('Yerel arşiv kilitlendi.');
    await change(id, revision - 1, (records, files) => {
      records.put(stored);
      if (sealedFile) files.put(sealedFile, id);
      else if (removeAttachment) files.delete(id);
    });
    return value;
  }

  function remove(record) {
    if (record.encrypted) activeKey();
    return change(record.id, record.revision, (records, files) => {
      records.delete(record.id);
      files.delete(record.id);
    });
  }

  async function attachment(record) {
    const key = activeKey();
    const file = await get('files', record.id);
    if (!file || !record.attachment) throw Error('Bu kayıtta dosya bulunamadı.');
    const bytes = await unseal(key, `file:${record.id}`, file);
    if (key !== session) throw Error('Yerel arşiv kilitlendi.');
    return new Blob([bytes], { type: 'application/octet-stream' });
  }

  function base64(value) {
    let string = '';
    const bytes = new Uint8Array(value);
    for (let start = 0; start < bytes.length; start += 16384) string += String.fromCharCode(...bytes.subarray(start, start + 16384));
    return btoa(string);
  }

  function bytes(value, max) {
    if (typeof value !== 'string' || value.length > Math.ceil(max / 3) * 4) throw Error('Yedekte geçersiz alan var.');
    const data = Uint8Array.from(atob(value), character => character.charCodeAt(0));
    if (data.length > max) throw Error('Yedekte geçersiz alan var.');
    return data;
  }

  const serialize = ({ iv, data }) => ({ iv: base64(iv), data: base64(data) });
  function deserialize(value, limit) {
    const iv = bytes(value?.iv, 12), data = bytes(value?.data, limit + 16);
    if (iv.length !== 12 || data.length < 16) throw Error('Yedek dosyası geçersiz.');
    return { iv, data };
  }

  const disaAktarimOzeti = new WeakMap();
  async function exportBackup() {
    const snapshot = await transaction(['profile', 'records', 'files'], 'readonly', (tx, done) => {
      const profile = tx.objectStore('profile').get('v1');
      const records = tx.objectStore('records').getAll();
      const files = tx.objectStore('files').getAll();
      const ids = tx.objectStore('files').getAllKeys();
      ids.onsuccess = () => done({ profile: profile.result, records: records.result, files: new Map(ids.result.map((id, i) => [id, files.result[i]])) });
    });
    if (!snapshot.profile) throw Error('Henüz şifreli arşiv oluşturulmadı.');
    const { salt, check } = snapshot.profile;
    const entries = snapshot.records.filter(row => row.encrypted).map(row => ({ id: row.id, revision: row.revision,
      record: serialize(row.value), file: snapshot.files.has(row.id) ? serialize(snapshot.files.get(row.id)) : null }));
    const blob = new Blob([JSON.stringify({ format: 'tamga-yerel', version: 1, salt: base64(salt), check: serialize(check), entries })], { type: 'application/octet-stream' });
    if (blob.size > MAX_BACKUP_BYTES) throw Error('Şifreli yedek 64 MB sınırını aşıyor.');
    // ERG-03: sayılar dosyayla aynı anlık görüntüden gelir (Drive'daki kayıt sayısı dosyanın içeriğiyle tutarlı)
    disaAktarimOzeti.set(blob, {
      kayit: entries.length, ek: entries.filter(e => e.file).length, acik: snapshot.records.length - entries.length,
      sinirAsan: snapshot.records.filter(r => r.encrypted && r.value.data.byteLength > MAX_RECORD_BYTES + 16).length,
    });
    return blob;
  }

  const ANAHTAR_SCOPE = 'sistem/yedek-anahtari';
  const BASKA_ARSIV = 'Bu yedek başka bir şifreli arşive ait ve bu cihazdaki arşivde kayıt var. Kayıtlar korunsun diye geri yükleme yapılmadı.';
  const KILIDI_AC = 'Bu yedek başka bir şifreli arşive ait. Bu cihazdaki arşiv boşsa önce kendi parolanla kilidini aç ve yeniden dene; yedekteki kayıtlar bu cihazın parolasıyla şifrelenir.';

  function arsivAnlik() {
    return transaction(['profile', 'records', 'files'], 'readonly', (tx, done) => {
      const profile = tx.objectStore('profile').get('v1');
      const records = tx.objectStore('records').getAll();
      const files = tx.objectStore('files').getAllKeys();
      files.onsuccess = () => done({ profile: profile.result, records: records.result, files: files.result });
    });
  }
  const parmakIzi = records => records.map(r => `${r.id}:${r.revision}`).sort().join('|');

  /** ERG-64: yeni cihazda önce parola oluşturulduysa arşiv "boş" sayılır: dosya eki ve şifresiz kayıt yok, şifreli kayıtların
      hepsi kendiliğinden üretilen SEYİR yedek anahtarı. Boşsa o anki oturum anahtarı döner; değilse hata. Hiçbir şey silinmez. */
  async function bosArsivAnahtari(anlik) {
    if (anlik.files.length || anlik.records.some(r => !r.encrypted)) throw Error(BASKA_ARSIV);
    const key = session;
    if (!key) throw Error(KILIDI_AC);
    try {
      if (decode.decode(await unseal(key, 'profile:v1', anlik.profile.check)) !== profileMessage) throw Error();
    } catch {
      throw Error(KILIDI_AC);
    }
    for (const row of anlik.records) {
      const kayit = JSON.parse(decode.decode(await unseal(key, `record:${row.id}`, row.value)));
      if (kayit.scope !== ANAHTAR_SCOPE || kayit.attachment || !kayit.values?.kid) throw Error(BASKA_ARSIV);
    }
    return key;
  }

  let sonGeri = null;
  async function restoreBackup(file, password) {
    if (!file?.size || file.size > MAX_BACKUP_BYTES) throw Error('En fazla 64 MB boyutunda bir TAMGA yerel yedeği seç.');
    const data = JSON.parse(await file.text());
    if (data?.format !== 'tamga-yerel' || data.version !== 1 || !Array.isArray(data.entries)) throw Error('Bu dosya TAMGA yerel arşiv yedeği değil.');
    const salt = bytes(data.salt, 16);
    if (salt.length !== 16) throw Error('Yedek dosyası geçersiz.');
    const check = deserialize(data.check, 100);
    const key = await derive(password, salt);
    try {
      if (decode.decode(await unseal(key, 'profile:v1', check)) !== profileMessage) throw Error();
    } catch {
      throw Error('Yedek parolası yanlış veya dosya okunamadı.');
    }
    // ERG-64: başka bir profile ait yedek yalnız boş arşive alınır; kayıtlar bu cihazın anahtarıyla yeniden şifrelenir
    const once = await arsivAnlik();
    const baska = Boolean(once.profile) && base64(once.profile.salt) !== data.salt;
    const hedef = baska ? await bosArsivAnahtari(once) : key;
    const ids = new Set();
    const entries = [];
    for (const entry of data.entries) {
      const { id, revision } = entry;
      if (!/^[a-f0-9-]{36}$/.test(id) || ids.has(id) || !Number.isSafeInteger(revision) || revision < 1) throw Error('Yedek dosyası geçersiz.');
      ids.add(id);
      let value = deserialize(entry.record, MAX_RECORD_BYTES);
      const duz = await unseal(key, `record:${id}`, value);
      const record = JSON.parse(decode.decode(duz));
      if (record.id !== id || record.revision !== revision || !record.encrypted || typeof record.scope !== 'string' || typeof record.values?.title !== 'string') throw Error('Yedekte geçersiz kayıt var.');
      let attached = entry.file ? deserialize(entry.file, MAX_FILE_BYTES) : null;
      if (Boolean(attached) !== Boolean(record.attachment)) throw Error('Yedekte belge eki eksik.');
      if (attached) {
        const content = await unseal(key, `file:${id}`, attached);
        if (content.byteLength !== record.attachment.size) throw Error('Yedekte belge eki bozuk.');
        if (baska) attached = await seal(hedef, `file:${id}`, content);
      }
      if (baska) value = await seal(hedef, `record:${id}`, duz);
      entries.push({ id, revision, encrypted: true, value, attached });
    }
    if (baska && hedef !== session) throw Error('Yerel arşiv kilitlendi.');
    const written = await transaction(['profile', 'records', 'files'], 'readwrite', (tx, done, fail) => {
      const profiles = tx.objectStore('profile'), records = tx.objectStore('records'), files = tx.objectStore('files');
      const oldProfile = profiles.get('v1');
      const oldRecords = records.getAll();
      const oldFiles = files.getAllKeys();
      oldFiles.onsuccess = () => {
        const p = oldProfile.result;
        if (baska) {
          // Okumadan bu yana arşiv değiştiyse (başka pencere) hiçbir şey yazılmaz
          if (!p || base64(p.salt) !== base64(once.profile.salt) || oldFiles.result.length || parmakIzi(oldRecords.result) !== parmakIzi(once.records)) {
            fail(Error('Arşiv bu sırada değişti. Hiçbir kayıt yazılmadı; yeniden dene.'));
            return;
          }
        } else if (p && base64(p.salt) !== data.salt) {
          fail(Error(BASKA_ARSIV));
          return;
        }
        if (!p) profiles.add({ salt, check }, 'v1');
        const current = new Set(oldRecords.result.map(r => r.id));
        let count = 0;
        for (const { attached, ...entry } of entries) {
          if (current.has(entry.id)) continue;
          records.add(entry);
          if (attached) files.add(attached, entry.id);
          count++;
        }
        done(count);
      };
    });
    // ERG-03: geri yükleme sonrası sayım. Yedekteki her kimlik arşivde olmalı (eklenen + zaten olan = yedekteki).
    const sonra = new Set(await transaction('records', 'readonly', (tx, done) => { const r = tx.objectStore('records').getAllKeys(); r.onsuccess = () => done(r.result); }));
    const eksik = entries.filter(e => !sonra.has(e.id)).length;
    if (eksik) throw Error(`Geri yükleme doğrulanamadı: yedekteki ${eksik} kayıt arşivde görünmüyor.`);
    sonGeri = { eklenen: written, korunan: entries.length - written, yedekteki: entries.length, yenidenSifrelendi: baska };
    if (!baska) session = key;
    root.dispatchEvent?.(new Event('tamga:archive-unlocked'));
    return written;
  }

  // ---------- İP-3c · Seçili modülleri geri yükleme ----------
  // Modül = kapsamın ilk parçası, sınır tam eşleşir: 'kasa' → 'kasa' ve 'kasa/…'; 'kasa2/…' değil.
  const MODULLER = Object.freeze({
    kasa: 'KASA', kunye: 'ACUN (Künye)', saglik: 'SAĞLIK', ocak: 'OCAK', finans: 'DEFTERDAR', arac: 'GARAJ', ajanda: 'VAKANÜVİS',
    notlar: 'NOTLAR', seyahat: 'SEYİR planları', gundem: 'AHVAL', bilge: 'BÖRÜ', spor: 'Spor', ulak: 'ULAK', sistem: 'Yedek anahtarı',
  });
  const modulOf = scope => String(scope).split('/')[0];
  const planlar = new WeakMap(), uygulanan = new WeakSet();

  async function oturumDogrula(profile) {
    const key = session;
    if (!key || !profile) throw Error('Seçili modülleri geri yüklemek için önce bu cihazdaki arşivin kilidini aç.');
    try { if (decode.decode(await unseal(key, 'profile:v1', profile.check)) !== profileMessage) throw Error(); } catch { throw Error('Yerel arşiv kilitlendi. Yeniden aç ve planı yeniden çıkar.'); }
    return key;
  }

  /** Salt okunur plan: hiçbir şey yazmaz. Yedeğin tamamı doğrulanır (bozuk kayıt varsa plan çıkmaz).
      secenek.moduller: MODULLER anahtarları (boş ya da tanınmayan seçim hata verir; tam geri yüklemeye dönüşmez).
      secenek.seyirVar: async (kimlikler) => Set — KÜNYE kayıtlarının bağlı olduğu SEYİR ziyaretlerinden cihazda olanlar. */
  async function geriYuklemePlani(file, password, { moduller, seyirVar } = {}) {
    if (!Array.isArray(moduller) || !moduller.length) throw Error('Geri yüklenecek modül seçilmedi.');
    const secim = [...new Set(moduller)];
    if (secim.some(m => !Object.prototype.hasOwnProperty.call(MODULLER, m))) throw Error('Geçersiz modül seçimi; hiçbir şey yapılmadı.');
    if (!file?.size || file.size > MAX_BACKUP_BYTES) throw Error('En fazla 64 MB boyutunda bir TAMGA yerel yedeği seç.');
    let data; try { data = JSON.parse(await file.text()); } catch { throw Error('Bu dosya TAMGA yerel arşiv yedeği değil.'); }
    if (data?.format !== 'tamga-yerel' || data.version !== 1 || !Array.isArray(data.entries)) throw Error('Bu dosya TAMGA yerel arşiv yedeği değil.');
    const salt = bytes(data.salt, 16);
    if (salt.length !== 16) throw Error('Yedek dosyası geçersiz.');
    const yedekAnahtari = await derive(password, salt);
    try { if (decode.decode(await unseal(yedekAnahtari, 'profile:v1', deserialize(data.check, 100))) !== profileMessage) throw Error(); } catch { throw Error('Yedek parolası yanlış veya dosya okunamadı.'); }
    const once = await arsivAnlik();
    const key = await oturumDogrula(once.profile);
    // Cihazdaki kayıtlar: kimlik → sürüm, belge anahtarı (kapsam|documentKey) → kimlik
    const cihaz = new Map(), belgeler = new Map();
    for (const row of once.records) {
      cihaz.set(row.id, row.revision);
      const r = row.encrypted ? JSON.parse(decode.decode(await unseal(key, `record:${row.id}`, row.value))) : row.value;
      if (r.documentKey) belgeler.set(`${r.scope}|${r.documentKey}`, row.id);
    }
    const ids = new Set(), adaylar = [];
    for (const entry of data.entries) {
      const { id, revision } = entry;
      if (!/^[a-f0-9-]{36}$/.test(id) || ids.has(id) || !Number.isSafeInteger(revision) || revision < 1) throw Error('Yedek dosyası geçersiz.');
      ids.add(id);
      const duz = await unseal(yedekAnahtari, `record:${id}`, deserialize(entry.record, MAX_RECORD_BYTES));
      const record = JSON.parse(decode.decode(duz));
      if (record.id !== id || record.revision !== revision || !record.encrypted || typeof record.scope !== 'string' || typeof record.values?.title !== 'string') throw Error('Yedekte geçersiz kayıt var.');
      const attached = entry.file ? deserialize(entry.file, MAX_FILE_BYTES) : null;
      if (Boolean(attached) !== Boolean(record.attachment)) throw Error('Yedekte belge eki eksik.');
      let icerik = null;
      if (attached) { icerik = await unseal(yedekAnahtari, `file:${id}`, attached); if (icerik.byteLength !== record.attachment.size) throw Error('Yedekte belge eki bozuk.'); }
      adaylar.push({ id, revision, record, duz, icerik });
    }
    const sayim = () => ({ eklenecek: 0, korunacak: 0, cakisan: 0, ek: 0 });
    const toplam = sayim(), modulSayim = {}, cakismalar = [], ekle = [], ekModulAdaylari = new Map();
    const durumOf = a => {
      if (cihaz.has(a.id)) return cihaz.get(a.id) === a.revision ? 'korunacak' : 'cakisan';
      if (a.record.documentKey && belgeler.has(`${a.record.scope}|${a.record.documentKey}`)) return 'cakisan';
      return 'eklenecek';
    };
    for (const a of adaylar) {
      const m = modulOf(a.record.scope), d = durumOf(a);
      if (secim.includes(m)) {
        const ms = modulSayim[m] ||= sayim();
        ms[d]++; toplam[d]++;
        if (d === 'eklenecek') { ekle.push(a); if (a.icerik) { ms.ek++; toplam.ek++; } }
        if (d === 'cakisan') cakismalar.push({ modul: m, baslik: MODULLER[m],
          neden: cihaz.has(a.id) ? 'Aynı kayıt cihazda farklı sürümde' : 'Aynı belge anahtarı cihazda başka kayıtta' });
      } else if (m === 'sistem' && d === 'eklenecek') {
        // Seçilen modüllerle birlikte önerilir, onaysız eklenmez: SEYİR ve ek yedeklerini açan anahtar
        ekModulAdaylari.set(a.id, a);
      }
    }
    // KÜNYE–SEYİR: eklenecek KÜNYE kayıtlarının bağlı olduğu SEYİR ziyaretleri cihazda olmalı
    const eksikBagimlilik = [];
    const bagli = ekle.filter(a => modulOf(a.record.scope) === 'kunye' && a.record.values?.seyirId);
    if (bagli.length) {
      let var_ = null;
      try { var_ = seyirVar ? await seyirVar([...new Set(bagli.map(a => a.record.values.seyirId))]) : null; } catch { var_ = null; }
      const eksik = var_ ? bagli.filter(a => !var_.has(a.record.values.seyirId)).length : bagli.length;
      if (eksik) eksikBagimlilik.push({ tur: 'seyir', sayi: eksik, neden: var_ ? 'Bağlı SEYİR ziyareti bu cihazda yok. Önce SEYİR yedeğini geri yükle.' : 'SEYİR ziyaretleri okunamadı; bağlar doğrulanamadı.' });
    }
    const ekModuller = ekModulAdaylari.size ? [{ modul: 'sistem', ad: MODULLER.sistem, sayi: ekModulAdaylari.size, neden: 'SEYİR ve ek yedeklerini açan anahtar. Cihazdaki anahtarlar ezilmez.' }] : [];
    const plan = Object.freeze({
      moduller: secim, sayim: toplam, modulSayim, cakismalar, eksikBagimlilik, ekModuller,
      uygulanabilir: !cakismalar.length && !eksikBagimlilik.length,
    });
    planlar.set(plan, { key, ekle, seyirVar, baglar: [...new Set(bagli.map(a => a.record.values.seyirId))], ekModul: [...ekModulAdaylari.values()], salt: base64(once.profile.salt), iz: parmakIzi(once.records), dosyalar: once.files.join('|') });
    return plan;
  }

  /** Planı uygular: hedef plandan bu yana değişmediyse yalnız eksikleri tek işlemde ekler. Aynı plan ikinci kez uygulanmaz.
      secenek.ekModuller: planın önerdiği ek modüllerden onaylananlar (yalnız 'sistem'). */
  async function planiUygula(plan, { ekModuller = [] } = {}) {
    const ic = planlar.get(plan);
    if (!ic) throw Error('Plan tanınmadı; yeniden plan çıkar.');
    if (uygulanan.has(plan)) throw Error('Bu plan zaten uygulandı. Yeni bir plan çıkarırsan yalnız eksikler görünür.');
    if (!plan.uygulanabilir) throw Error(plan.cakismalar.length ? 'Çakışan kayıtlar var; hiçbir şey yazılmadı.' : 'Eksik bağımlılık var; hiçbir şey yazılmadı.');
    if (ekModuller.some(m => !plan.ekModuller.some(x => x.modul === m))) throw Error('Planda olmayan modül onaylanamaz.');
    const key = session;
    if (!key || key !== ic.key) throw Error('Yerel arşiv kilitlendi ya da değişti. Yeniden aç ve planı yeniden çıkar.');
    uygulanan.add(plan); // eşzamanlı ikinci onay da burada reddedilir
    try {
      return await planYaz(plan, ic, key, ekModuller);
    } catch (e) {
      uygulanan.delete(plan); // hiçbir şey yazılmadı; hedef değişmediyse aynı plan yeniden denenebilir
      throw e;
    }
  }
  async function planYaz(plan, ic, key, ekModuller) {
    const yazilacak = [...ic.ekle, ...(ekModuller.includes('sistem') ? ic.ekModul : [])];
    const hazir = [];
    for (const a of yazilacak) hazir.push({ id: a.id, revision: a.revision, encrypted: true, value: await seal(key, `record:${a.id}`, a.duz), attached: a.icerik ? await seal(key, `file:${a.id}`, a.icerik) : null });
    if (ic.baglar.length) {
      let mevcut;
      try { mevcut = await ic.seyirVar([...ic.baglar]); }
      catch { throw Error('SEYİR doğrulanamadı. Hiçbir kayıt yazılmadı.'); }
      if (!mevcut || ic.baglar.some(id => !mevcut.has(id)))
        throw Error('Bağlı SEYİR ziyareti bulunamadı. Planı yeniden çıkar.');
    }
    if (session !== key) throw Error('Yerel arşiv kilitlendi. Hiçbir kayıt yazılmadı.');
    {
      const n = await transaction(['profile', 'records', 'files'], 'readwrite', (tx, done, fail) => {
        const p = tx.objectStore('profile').get('v1'), records = tx.objectStore('records'), files = tx.objectStore('files');
        const r = records.getAll(), f = files.getAllKeys();
        f.onsuccess = () => {
          if (!p.result || base64(p.result.salt) !== ic.salt || parmakIzi(r.result) !== ic.iz || f.result.join('|') !== ic.dosyalar) {
            fail(Error('Arşiv plandan sonra değişti. Hiçbir kayıt yazılmadı; planı yeniden çıkar.'));
            return;
          }
          for (const { attached, ...row } of hazir) { records.add(row); if (attached) files.add(attached, row.id); }
          done(hazir.length);
        };
      });
      return { eklenen: n, ek: hazir.filter(h => h.attached).length };
    }
  }

  /** ERG-04: şifresiz ("public") kayıtlar arşiv yedeğine girmiyordu. Ek yedek (yerel-yedek.js, şifreli kap) için dışa aktarılır. */
  async function acikKayitlar() {
    return (await get('records')).filter(r => !r.encrypted).map(r => r.value);
  }
  /** Şifresiz kayıtları yalnız ekler: aynı kimlik varsa dokunmaz. Önce hepsi denetlenir; biri geçersizse hiçbiri yazılmaz. */
  async function acikKayitlariYukle(kayitlar, { yalnizDenetle = false } = {}) {
    if (!Array.isArray(kayitlar)) throw Error('Açık kayıt listesi geçersiz.');
    const ids = new Set();
    for (const r of kayitlar) {
      if (!r || !/^[a-f0-9-]{36}$/.test(r.id) || ids.has(r.id) || !Number.isSafeInteger(r.revision) || r.revision < 1 || r.encrypted !== false ||
          typeof r.scope !== 'string' || typeof r.values?.title !== 'string' || r.attachment || text.encode(JSON.stringify(r)).byteLength > MAX_RECORD_BYTES) throw Error('Yedekte geçersiz açık kayıt var; hiçbiri yüklenmedi.');
      ids.add(r.id);
    }
    if (yalnizDenetle) return kayitlar.length;
    return transaction('records', 'readwrite', (tx, done) => {
      const records = tx.objectStore('records'), mevcut = records.getAllKeys();
      mevcut.onsuccess = () => {
        const var_ = new Set(mevcut.result);
        let n = 0;
        for (const r of kayitlar) if (!var_.has(r.id)) { records.add({ id: r.id, revision: r.revision, encrypted: false, value: r }); n++; }
        done(n);
      };
    });
  }

  // 2.26: yedek denetimi için kilit gerektirmeyen sayım (içerik okunmaz)
  async function stats() {
    const snapshot = await transaction(['records', 'files'], 'readonly', (tx, done) => {
      const records = tx.objectStore('records').getAll(), files = tx.objectStore('files').count();
      files.onsuccess = () => done({ records: records.result, files: files.result });
    });
    return { kayit: snapshot.records.filter(row => row.encrypted).length, acik: snapshot.records.filter(row => !row.encrypted).length, ek: snapshot.files };
  }

  root.addEventListener?.('pagehide', lock);
  root.TAMGA ||= {};
  root.TAMGA.localArchive = { available, hasProfile, unlock, unlocked, lock, list, save, remove, attachment, exportBackup, restoreBackup, stats, sonGeriYukleme: () => sonGeri,
    disaAktarimOzeti: blob => disaAktarimOzeti.get(blob) || null, acikKayitlar, acikKayitlariYukle, MAX_RECORD_BYTES,
    geriYuklemePlani, planiUygula, MODULLER };
})(globalThis);
