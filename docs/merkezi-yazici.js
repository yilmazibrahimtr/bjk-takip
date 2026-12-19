/* TAMGA · ERGENEKON İP-2a · Merkezi yazıcı istemcisi ve sözleşmesi (karar A2)
   Yazımlar Apps Script üzerindeki merkezi yazıcıya gider; yazıcı her isteği LockService kilidi altında, kurallar için
   docs/sheets-yazim.js çekirdeğini (kilitli:true) kullanarak uygular. Okumalar bugünkü gibi doğrudan Sheets'ten yapılır.

   Neden yeniden göndermek körlemesine değil: sunucu her isteği kimlikle uygular. Ekleme kilit altında "kimlik var mı,
   içerik aynı mı" denetiminden geçer; geç ulaşan ilk istek de aynı kilitten geçtiği için mükerrer satır oluşmaz (D2).
   Güncelleme sürümle (Sürüm sütunu) ve beklenen değerlerle denetlenir; değer zaten uygulanmışsa yazım yapılmaz.
   Sunucuya ulaşıp ulaşmadığı belirsiz istekler giden kutusunda kalır ve şifreli yedeğe girer (karar C).

   Ulaşım katmanı (web uygulaması adresi ya da Apps Script API) bu dosyada değildir: gonder(govde) işlevi dışarıdan verilir.
   gonder, sunucunun JSON yanıtını döndürür ya da { durum: HTTP kodu } taşıyan hata fırlatır. Kişisel veri içermez. */
(function (root) {
  'use strict';

  const Y = root.TAMGA && root.TAMGA.sheetsYazim
    ? root.TAMGA.sheetsYazim
    : (typeof require === 'function' ? require('./sheets-yazim.js') : null);
  if (!Y) throw new Error('sheets-yazim.js önce yüklenmeli');

  const SOZLESME = 1;
  const ISLEMLER = ['durum', 'ekle', 'guncelle', 'sil', 'bagliEkle', 'bagliSil'];
  /** Sunucunun döndürebileceği hata kodları ve istemcideki anlamı. surdur: istek güvenle yeniden gönderilebilir. */
  const KODLAR = {
    MESGUL: { surdur: true, anlam: 'Kilit zamanında alınamadı; hiçbir şey yazılmadı' },
    SUNUCU_HATASI: { surdur: true, anlam: 'Yürütme beklenmedik biçimde bitti; kimlikle yeniden gönderim güvenli' },
    BELIRSIZ: { surdur: true, anlam: 'Sunucu tablodan yanıt alamadı; kimlikle yeniden gönderim güvenli' },
    YARIM: { surdur: true, anlam: 'Bağlı işlemin bir adımı sunucu günlüğünde bekliyor; sunucu tamamlayacak' },
    BEKLEMEDE: { surdur: true, anlam: 'Aynı kayıt başka yürütmede yazılıyor' },
    SOZLESME_UYUMSUZ: { surdur: false, anlam: 'İstemci ve sunucu sözleşme sürümü farklı' },
    ISTEK_GECERSIZ: { surdur: false, anlam: 'İstek alanları eksik ya da hatalı' },
    TABLO_BILINMIYOR: { surdur: false, anlam: 'Sunucuda bu ada bağlı tablo yok' },
    KIMLIK_ICERIK_FARKLI: { surdur: false, anlam: 'Aynı kimlikte farklı içerik var' },
    CAKISMA: { surdur: false, anlam: 'Kayıt başka yerde değişti (sürüm ya da beklenen değer)' },
    BULUNAMADI: { surdur: false }, COKLU_ESLESME: { surdur: false }, KAYMA: { surdur: false },
    BAGLANTI_YOK: { surdur: false }, BAGLANTI_COKLU: { surdur: false }, HEDEF_KIMLIK_YOK: { surdur: false },
    HEDEF_KIMLIK_COKLU: { surdur: false }, KESIN_HATA: { surdur: false }, KISMI: { surdur: false },
  };

  const hata = (kod, mesaj, ek) => new Y.YazimHatasi(kod, mesaj, ek);
  const surdurulur = e => (e instanceof Y.YazimHatasi ? !!(KODLAR[e.kod] && KODLAR[e.kod].surdur) : Y.belirsizMi(e));
  const ozetle = v => Y.ozetMetin(JSON.stringify(v));

  /** İstek gövdesini denetler; sunucu da aynı işlevi kullanır. Geçerliyse null, değilse hata iletisi döndürür. */
  function istekDenetle(g, tablolar) {
    if (!g || typeof g !== 'object') return 'Gövde yok';
    if (g.sozlesme !== SOZLESME) return 'Sözleşme sürümü uyumsuz';
    if (!ISLEMLER.includes(g.islem)) return 'Bilinmeyen işlem';
    if (typeof g.istekNo !== 'string' || !g.istekNo) return 'istekNo gerekli';
    if (g.islem === 'durum') return null;
    const tabloVar = t => typeof t === 'string' && (!tablolar || tablolar.includes(t));
    const sayfaVar = s => typeof s === 'string' && s.trim() !== '';
    if (g.islem === 'bagliEkle' || g.islem === 'bagliSil') {
      if (!g.kaynak || !g.hedef || !tabloVar(g.kaynak.tablo) || !tabloVar(g.hedef.tablo) || !sayfaVar(g.kaynak.sayfa) || !sayfaVar(g.hedef.sayfa)) return 'kaynak ve hedef tablo/sayfa gerekli';
      if (g.islem === 'bagliEkle' && (!g.kaynak.kayit || !g.hedef.kayit)) return 'kaynak.kayit ve hedef.kayit gerekli';
      if (g.islem === 'bagliSil' && !Y.kimlikGecerli(g.kaynak.kimlik)) return 'kaynak.kimlik gerekli';
      return null;
    }
    if (!tabloVar(g.tablo) || !sayfaVar(g.sayfa)) return 'tablo ve sayfa gerekli';
    if (g.islem === 'ekle' && !(Array.isArray(g.kayitlar) && g.kayitlar.length)) return 'kayitlar gerekli';
    if ((g.islem === 'guncelle' || g.islem === 'sil') && !Y.kimlikGecerli(g.kimlik)) return 'kimlik gerekli';
    if (g.islem === 'guncelle' && !(g.degisenler && Object.keys(g.degisenler).length)) return 'degisenler gerekli';
    return null;
  }

  /** İşlemin kararlı anahtarı: aynı işlem her yeniden gönderimde aynı istekNo'yu taşır. */
  function istekNo(g) {
    switch (g.islem) {
      case 'ekle': return `ekle|${g.tablo}|${g.sayfa}|${g.kayitlar.map(k => k[Y.KIMLIK]).join(',')}`;
      case 'guncelle': case 'sil': return `${g.islem}|${g.tablo}|${g.sayfa}|${g.kimlik}|${g.surum ?? ''}|${ozetle([g.degisenler || null, g.beklenen || null])}`;
      case 'bagliEkle': return `bagliEkle|${g.kaynak.tablo}|${g.kaynak.kayit[Y.KIMLIK]}|${g.hedef.tablo}|${g.hedef.kayit[Y.KIMLIK]}`;
      case 'bagliSil': return `bagliSil|${g.kaynak.tablo}|${g.kaynak.kimlik}|${g.hedef.tablo}|${g.hedef.sayfa}`;
      default: return `durum|${Date.now()}`;
    }
  }

  /** Merkezi yazıcı istemcisi. gunluk: giden kutusu (IndexedDB 'tamga-islem' ya da bellek); bekleyenler şifreli yedeğe girer. */
  function istemci({ gonder, gunluk = Y.bellekGunlugu(), deneme = 3, bekle = ms => new Promise(r => setTimeout(r, ms)), saat = Date.now } = {}) {
    if (typeof gonder !== 'function') throw hata('API_EKSIK', 'gonder işlevi gerekli');
    const yolda = new Map();

    async function calistir(kayit, { sessiz = false } = {}) {
      const koy = ek => { kayit = { ...kayit, ...ek }; return gunluk.koy(kayit.anahtar, kayit); };
      for (let n = 1; ; n++) {
        let yanit;
        try {
          yanit = await gonder(JSON.parse(JSON.stringify(kayit.govde)));
        } catch (e) {
          if (!Y.belirsizMi(e)) { await koy({ durum: 'reddedildi', son: String(e && e.message || e), t: saat() }); throw hata('KESIN_HATA', 'Merkezi yazıcı isteği reddetti', { neden: e }); }
          await koy({ durum: 'bekliyor', deneme: (kayit.deneme || 0) + 1, t: saat() });
          if (n >= deneme) throw hata('BELIRSIZ', 'Merkezi yazıcıdan yanıt alınamadı; istek giden kutusunda, aynı kimlikle yeniden gönderilecek', { anahtar: kayit.anahtar });
          await bekle(500 * 2 ** (n - 1));
          continue;
        }
        if (!yanit || yanit.sozlesme !== SOZLESME || yanit.istekNo !== kayit.govde.istekNo) {
          await koy({ durum: 'bekliyor', t: saat() });
          throw hata('SOZLESME_UYUMSUZ', 'Merkezi yazıcının yanıtı sözleşmeye uymuyor; istek giden kutusunda');
        }
        if (yanit.ok) { await gunluk.sil(kayit.anahtar); return yanit.sonuc; }
        const e = hata(yanit.kod || 'SUNUCU_HATASI', yanit.mesaj || 'Merkezi yazıcı hatası', yanit.ek || {});
        if (!surdurulur(e)) { await koy({ durum: 'reddedildi', son: e.kod, t: saat() }); throw e; }
        await koy({ durum: 'bekliyor', son: e.kod, deneme: (kayit.deneme || 0) + 1, t: saat() });
        if (n >= deneme || sessiz) throw e;
        await bekle(500 * 2 ** (n - 1));
      }
    }

    function gonderIslem(govde) {
      const g = { sozlesme: SOZLESME, ...govde };
      g.istekNo = istekNo(g);
      const neden = istekDenetle(g);
      if (neden) return Promise.reject(hata('ISTEK_GECERSIZ', neden));
      if (yolda.has(g.istekNo)) return yolda.get(g.istekNo);
      const p = (async () => {
        const eski = await gunluk.al(g.istekNo);
        const kayit = eski && eski.tur === 'merkezi' ? { ...eski, govde: g } : { anahtar: g.istekNo, tur: 'merkezi', govde: g, durum: 'bekliyor', deneme: 0, t: saat() };
        await gunluk.koy(kayit.anahtar, kayit);
        return calistir(kayit);
      })().finally(() => yolda.delete(g.istekNo));
      yolda.set(g.istekNo, p);
      return p;
    }

    return {
      ekle: (tablo, sayfa, kayitlar) => gonderIslem({ islem: 'ekle', tablo, sayfa, kayitlar: Array.isArray(kayitlar) ? kayitlar : [kayitlar] }),
      guncelle: (tablo, sayfa, kimlik, degisenler, { surum, beklenen } = {}) => gonderIslem({ islem: 'guncelle', tablo, sayfa, kimlik, degisenler, surum, beklenen }),
      sil: (tablo, sayfa, kimlik, { surum, beklenen } = {}) => gonderIslem({ islem: 'sil', tablo, sayfa, kimlik, surum, beklenen }),
      bagliEkle: ({ kaynak, hedef }) => gonderIslem({ islem: 'bagliEkle', kaynak, hedef }),
      bagliSil: ({ kaynak, hedef }) => gonderIslem({ islem: 'bagliSil', kaynak, hedef }),
      durum: () => gonderIslem({ islem: 'durum' }),
      /** Giden kutusundaki istekleri aynı istekNo ile yeniden gönderir (açılışta ve bağlantı dönünce). */
      async bekleyenleriGonder() {
        const rapor = { gonderildi: 0, bekliyor: 0, reddedildi: 0 };
        for (const k of await gunluk.liste()) {
          if (k.tur !== 'merkezi') continue;
          if (k.durum === 'reddedildi') { rapor.reddedildi++; continue; }
          try { await calistir(k, { sessiz: true }); rapor.gonderildi++; }
          catch (e) { if (surdurulur(e) || e.kod === 'SOZLESME_UYUMSUZ') rapor.bekliyor++; else rapor.reddedildi++; }
        }
        return rapor;
      },
      /** Karar C: şifreli yedeğe girecek bekleyen istekler (sunucuya ulaşıp ulaşmadığı belirsiz olanlar dahil). */
      async yedekVerisi() {
        return { tur: 'tamga-giden-kutusu', surum: 1, istekler: (await gunluk.liste()).filter(k => k.tur === 'merkezi') };
      },
      /** Yedekten geri yükleme: zaten olan istek ezilmez. Yeniden gönderim sunucuda kimlikle denetlendiği için güvenlidir. */
      async yedektenYukle(veri) {
        if (!veri || veri.tur !== 'tamga-giden-kutusu' || !Array.isArray(veri.istekler)) throw hata('YEDEK_GECERSIZ', 'Giden kutusu yedeği tanınmadı');
        let n = 0;
        for (const k of veri.istekler) {
          if (k.tur !== 'merkezi' || !k.govde || istekDenetle(k.govde)) continue;
          if (await gunluk.al(k.anahtar)) continue;
          await gunluk.koy(k.anahtar, { ...k, durum: k.durum === 'reddedildi' ? 'reddedildi' : 'bekliyor' }); n++;
        }
        return n;
      },
    };
  }

  const api = { SOZLESME, ISLEMLER, KODLAR, istekDenetle, istekNo, istemci };
  root.TAMGA = root.TAMGA || {};
  root.TAMGA.merkeziYazici = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
