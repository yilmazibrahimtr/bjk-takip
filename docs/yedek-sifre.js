/* TAMGA · Şifreli yedek kabı (2.26)
   SEYİR yedeği (.tamgaseyir, TAMGASY2) Drive'a yüklenmeden önce bu kaba konur.
   - Her yedek için rastgele bir AES-256-GCM anahtarı üretilir; içerik 4 MiB'lık parçalar hâlinde şifrelenir.
     Her parçanın ek doğrulama verisi (AAD) başlığın tamamı + parça sırası + son parça işaretidir:
     parça silme, sıra değiştirme, kesme ve başlıkla oynama çözme sırasında yakalanır.
   - AES anahtarı RSA-OAEP-3072 (SHA-256) açık anahtarıyla sarılır. Açık anahtar cihazda durur; böylece
     otomatik yedek arşiv kilitliyken de şifreli alınabilir.
   - Özel anahtar şifreli yerel arşivde 'sistem/yedek-anahtari' kaydı olarak tutulur (arşiv parolasıyla korunur ve
     .tamgayerel yedeğine girer). Çözmek için arşivin açık olması gerekir.
   - Şifresiz başlıkta kişisel veri yoktur: biçim, sürüm, tarih, boyut, anahtar kimliği. */
(function (root) {
  'use strict';
  const MAGIC = 'TAMGAYK1', PARCA = 4 * 1024 * 1024, SCOPE = 'sistem/yedek-anahtari', LS = 'tamga:yedek:anahtar:v1';
  const MAX_BASLIK = 16 * 1024;
  const enc = new TextEncoder(), dec = new TextDecoder();
  const subtle = () => root.crypto.subtle;
  const b64 = u => { let s = ''; const a = new Uint8Array(u); for (let i = 0; i < a.length; i += 16384) s += String.fromCharCode(...a.subarray(i, i + 16384)); return btoa(s); };
  const ub64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
  const RSA = { name: 'RSA-OAEP', hash: 'SHA-256' };
  const bozuk = (ek = '') => Error('Şifreli yedek bozuk ya da değiştirilmiş' + (ek ? ' (' + ek + ')' : '') + '. Başka bir yedeği deneyin.');

  function aad(baslik, i, son) {
    const a = new Uint8Array(baslik.length + 5);
    a.set(baslik); new DataView(a.buffer).setUint32(baslik.length, i); a[baslik.length + 4] = son ? 1 : 0;
    return a;
  }
  function iv(nonce, i) { const v = new Uint8Array(12); v.set(nonce); new DataView(v.buffer).setUint32(8, i); return v; }
  const parcaSayisi = boyut => Math.max(1, Math.ceil(boyut / PARCA));

  /** Düz Blob'u şifreli kaba koyar. acik: RSA-OAEP açık anahtarı (CryptoKey), kid: anahtar kimliği. */
  async function sifrele(blob, acik, kid, meta = {}) {
    const anahtar = await subtle().generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']);
    const sarili = await subtle().wrapKey('raw', anahtar, acik, RSA);
    const nonce = root.crypto.getRandomValues(new Uint8Array(8));
    const n = parcaSayisi(blob.size);
    const baslik = enc.encode(JSON.stringify({ format: 'tamga-yedek-sifreli', v: 1, tur: String(meta.tur || ''), icerik: String(meta.icerik || ''),
      uygulama: String(meta.uygulama || ''), olusturma: new Date().toISOString(), kid, alg: 'RSA-OAEP-3072-SHA256/AES-256-GCM',
      anahtar: b64(sarili), nonce: b64(nonce), parca: PARCA, boyut: blob.size, parcaSayisi: n }));
    if (baslik.length > MAX_BASLIK) throw Error('Yedek başlığı çok büyük.');
    const bas = new Uint8Array(12); bas.set(enc.encode(MAGIC)); new DataView(bas.buffer).setUint32(8, baslik.length);
    const parcalar = [bas, baslik];
    for (let i = 0; i < n; i++) {
      const duz = await blob.slice(i * PARCA, Math.min(blob.size, (i + 1) * PARCA)).arrayBuffer();
      parcalar.push(new Uint8Array(await subtle().encrypt({ name: 'AES-GCM', iv: iv(nonce, i), additionalData: aad(baslik, i, i === n - 1) }, anahtar, duz)));
    }
    return new Blob(parcalar, { type: 'application/octet-stream' });
  }

  async function sifreliMi(blob) {
    if (!blob?.size || blob.size < 12) return false;
    return dec.decode(await blob.slice(0, 8).arrayBuffer()) === MAGIC;
  }

  /** Başlığı okur (anahtar gerekmez). */
  async function baslikOku(blob) {
    if (!(await sifreliMi(blob))) throw Error('Bu dosya şifreli TAMGA yedeği değil.');
    const uzunluk = new DataView(await blob.slice(8, 12).arrayBuffer()).getUint32(0);
    if (!uzunluk || uzunluk > MAX_BASLIK || 12 + uzunluk > blob.size) throw bozuk('başlık');
    const ham = new Uint8Array(await blob.slice(12, 12 + uzunluk).arrayBuffer());
    let b; try { b = JSON.parse(dec.decode(ham)); } catch (e) { throw bozuk('başlık'); }
    if (b?.format !== 'tamga-yedek-sifreli' || b.v !== 1 || b.parca !== PARCA || !Number.isSafeInteger(b.boyut) || b.boyut < 0 ||
        b.parcaSayisi !== parcaSayisi(b.boyut) || typeof b.kid !== 'string' || typeof b.anahtar !== 'string' || typeof b.nonce !== 'string') throw bozuk('başlık');
    if (blob.size !== 12 + uzunluk + b.boyut + 16 * b.parcaSayisi) throw bozuk('dosya eksik ya da fazla');
    return { baslik: b, ham, ofset: 12 + uzunluk };
  }

  /** Şifreli kabı çözer. ozelBul(kid) → RSA-OAEP özel anahtarı (CryptoKey) ya da null. */
  async function coz(blob, ozelBul) {
    const { baslik: b, ham, ofset } = await baslikOku(blob);
    const ozel = await ozelBul(b.kid);
    if (!ozel) throw Error('Bu yedeğin anahtarı arşivde bulunamadı. Önce aynı arşivi (parolasıyla) açın ya da geri yükleyin.');
    let anahtar;
    try { anahtar = await subtle().unwrapKey('raw', ub64(b.anahtar), ozel, RSA, { name: 'AES-GCM', length: 256 }, false, ['decrypt']); }
    catch (e) { throw Error('Yedek anahtarı açılamadı: bu yedek başka bir arşive ait olabilir.'); }
    const nonce = ub64(b.nonce); if (nonce.length !== 8) throw bozuk('başlık');
    const cikti = [];
    let yer = ofset;
    for (let i = 0; i < b.parcaSayisi; i++) {
      const duzBoyut = i === b.parcaSayisi - 1 ? b.boyut - i * PARCA : PARCA;
      const parca = await blob.slice(yer, yer + duzBoyut + 16).arrayBuffer(); yer += duzBoyut + 16;
      try { cikti.push(new Uint8Array(await subtle().decrypt({ name: 'AES-GCM', iv: iv(nonce, i), additionalData: aad(ham, i, i === b.parcaSayisi - 1) }, anahtar, parca))); }
      catch (e) { throw bozuk('parça ' + (i + 1) + '/' + b.parcaSayisi); }
    }
    return { blob: new Blob(cikti, { type: 'application/octet-stream' }), baslik: b };
  }

  // ---------- Anahtar yönetimi (yerel arşivle) ----------
  async function yeniCift() {
    const cift = await subtle().generateKey({ ...RSA, modulusLength: 3072, publicExponent: new Uint8Array([1, 0, 1]) }, true, ['wrapKey', 'unwrapKey']);
    const ozel = await subtle().exportKey('jwk', cift.privateKey), acik = await subtle().exportKey('jwk', cift.publicKey);
    const kid = b64(new Uint8Array(await subtle().digest('SHA-256', enc.encode(acik.n)))).slice(0, 16);
    return { kid, ozel, acik };
  }
  const acikJwk = ozel => ({ kty: 'RSA', n: ozel.n, e: ozel.e, alg: 'RSA-OAEP-256', ext: true, key_ops: ['wrapKey'] });
  const disla = jwk => { const { key_ops, ...j } = jwk; return { ...j, alg: 'RSA-OAEP-256' }; };
  const kayitliAcik = () => { try { const o = JSON.parse(root.localStorage.getItem(LS) || 'null'); return o?.kid && o?.jwk?.n ? o : null; } catch (e) { return null; } };
  const acikKaydet = o => { try { root.localStorage.setItem(LS, JSON.stringify(o)); } catch (e) { } };

  /** Arşiv açıksa anahtar çiftini hazırlar (yoksa üretir, arşive kaydeder). Açık anahtar bilgisini döndürür. */
  let hazirlaniyor = null;
  async function anahtarHazirla(arsiv = root.TAMGA?.localArchive) {
    if (hazirlaniyor) return hazirlaniyor;
    hazirlaniyor = (async () => {
      if (!arsiv?.unlocked?.()) return kayitliAcik();
      const kayitlar = (await arsiv.list(true)).filter(r => r.scope === SCOPE && r.values?.jwk?.n).sort((a, b) => (b.updated || 0) - (a.updated || 0));
      const mevcut = kayitliAcik();
      if (mevcut && kayitlar.some(r => r.values.kid === mevcut.kid)) return mevcut;
      if (kayitlar.length) { const o = { kid: kayitlar[0].values.kid, jwk: acikJwk(kayitlar[0].values.jwk) }; acikKaydet(o); return o; }
      const c = await yeniCift();
      await arsiv.save({ scope: SCOPE, values: { title: 'SEYİR yedek anahtarı', kid: c.kid, jwk: c.ozel, date: new Date().toISOString().slice(0, 10) } }, null, { encrypted: true });
      const o = { kid: c.kid, jwk: acikJwk(c.ozel) }; acikKaydet(o); return o;
    })().finally(() => { hazirlaniyor = null; });
    return hazirlaniyor;
  }
  async function acikAnahtar() {
    const o = kayitliAcik(); if (!o) return null;
    return { kid: o.kid, key: await subtle().importKey('jwk', disla(o.jwk), RSA, false, ['wrapKey']) };
  }
  async function ozelBulArsiv(kid, arsiv = root.TAMGA?.localArchive) {
    if (!arsiv?.unlocked?.()) throw Error('Şifreli SEYİR yedeğini açmak için önce arşivin kilidini açın (arşivi yeni kurduysanız önce arşiv yedeğini geri yükleyin).');
    const r = (await arsiv.list(true)).find(x => x.scope === SCOPE && x.values?.kid === kid);
    return r ? subtle().importKey('jwk', disla(r.values.jwk), RSA, false, ['unwrapKey']) : null;
  }

  /** SEYİR yedeğini (şifreli ya da eski şifresiz) açar ve doğrulanmış SEYİR verisi döndürür. */
  async function seyirAc(dosya) {
    const SA = root.TAMGA.seyirArchive;
    if (!(await sifreliMi(dosya))) return SA.unpack(dosya);
    const { blob, baslik } = await coz(dosya, kid => ozelBulArsiv(kid));
    if (baslik.tur !== 'seyir') throw Error('Bu şifreli yedek SEYİR yedeği değil.');
    return SA.unpack(blob);
  }

  // Arşiv açıldığında anahtarı sessizce hazırla (SEYİR yedeği bir sonraki seferde şifreli alınır)
  root.addEventListener?.('tamga:archive-unlocked', () => { anahtarHazirla().catch(() => { }); });

  const api = { MAGIC, PARCA, SCOPE, sifrele, coz, seyirAc, sifreliMi, baslikOku, yeniCift, anahtarHazirla, acikAnahtar, ozelBulArsiv };
  root.TAMGA ||= {};
  root.TAMGA.yedekSifre = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
