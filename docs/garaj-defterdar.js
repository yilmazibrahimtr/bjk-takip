/* TAMGA · ERGENEKON İP-2b · GARAJ–DEFTERDAR bağlantısı (X19, ERG-74)
   Yakıt kaydı ile Harcamalar'daki gideri satır numarasına güvenmeden eşler.

   Eski yol (bugünkü doğrudan yazım, merkezi yazıcı hazır olana kadar):
   - "GARAJ yakıt #N" notu tek başına bağlantı sayılmaz; sıralama, ekleme ya da silme sonrası N başka yakıtı gösterebilir.
   - Gider yalnız tarih, kart ve ekstre tutarı birebir tutan TEK aday varsa yakıtın karşılığıdır.
   - Aday yoksa ama not ya da tarih/kart izi varsa durum "belirsiz"; birden fazla tam aday varsa "coklu".
     İkisinde de silme ve düzenleme durur, yakıt ve gider korunur (koordinatör koşulu).
   - Yazımdan hemen önce hedef satırlar yeniden okunup aynı kayıt olduğu doğrulanır (satirUyar).

   Yeni yol (merkezi yazıcı, karar A2): Kimlik ve Bağlantı sütunlarıyla bagliEkle / bagliGuncelle / bagliSil.
   TAMGA.ERG_MERKEZI_YAZICI açıkça true yapılmadan etkinleşmez; üretimde hiçbir kod bunu açmaz.
   Kişisel veri içermez. */
(function (root) {
  'use strict';

  const Y = root.TAMGA && root.TAMGA.sheetsYazim
    ? root.TAMGA.sheetsYazim
    : (typeof require === 'function' ? require('./sheets-yazim.js') : null);

  const NOT_RE = /^GARAJ yakıt #(\d+)(?:\s|$)/;
  const ENGEL = new Set(['Silindi', 'Reddedildi', 'Onay bekliyor']);
  const metin = v => (v === undefined || v === null ? '' : String(v).trim());
  const notRef = o => { const m = NOT_RE.exec(metin(o && o['Not'])); return m ? m[1] : null; };
  function esit(a, b) {
    if (metin(a) === metin(b)) return true;
    const x = Number(metin(a).replace(',', '.')), y = Number(metin(b).replace(',', '.'));
    return metin(a) !== '' && metin(b) !== '' && Number.isFinite(x) && Number.isFinite(y) && Math.abs(x - y) < 1e-9;
  }

  /**
   * Yakıtın Harcamalar karşılığını bulur.
   * yakit: { satir, gun (gün başı zaman damgası), kart, ekstre, kimlik? }
   * harcamalar: Harcamalar satır nesneleri (_row dahil); basliklar: Harcamalar başlıkları.
   * araclar: { kartAnahtar, gunOf(harcama) → zaman damgası, tutarOf(harcama) → sayı }.
   * digerYakitlar: diğer yakıtlar [{ satir, gun, kart, ekstre }] (verilmezse bilinmiyor sayılır). Başka satırı gösteren not, yalnız o satırdaki
   *   yakıt bu gidere de birebir uyuyorsa (ya da diğer yakıtlar bilinmiyorsa) engeldir; uymuyorsa not eskimiştir ve yok sayılır.
   * Sonuç: { durum: 'tam' | 'yok' | 'coklu' | 'belirsiz', kayit?, adaylar?, neden }.
   */
  function giderEsle({ yakit, harcamalar, basliklar = [], kartAnahtar, gunOf, tutarOf, digerYakitlar = null }) {
    const yakitGiderleri = harcamalar.filter(o => o['Kategori'] === 'Yakıt' && !ENGEL.has(metin(o['Durum'])));
    if (yakit.kimlik && basliklar.includes('Bağlantı')) {
      const bagli = yakitGiderleri.filter(o => metin(o['Bağlantı']) === yakit.kimlik);
      if (bagli.length === 1) return { durum: 'tam', kayit: bagli[0], neden: 'Bağlantı sütunu' };
      if (bagli.length > 1) return { durum: 'coklu', adaylar: bagli, neden: 'Aynı yakıta bağlı birden fazla gider var' };
    }
    const kart = yakit.kart ? kartAnahtar(yakit.kart) : null;
    const izli = yakitGiderleri.filter(o => !metin(o['Bağlantı']) && kart && gunOf(o) === yakit.gun && kartAnahtar(o['Kart / hesap']) === kart);
    const uyar = (d, o) => d.gun === gunOf(o) && d.kart && kartAnahtar(d.kart) === kartAnahtar(o['Kart / hesap']) && d.ekstre === tutarOf(o);
    const notEngel = o => {
      const n = notRef(o);
      if (n === null || n === String(yakit.satir)) return false;
      if (!digerYakitlar) return true;                                   // diğer yakıtlar bilinmiyor: tutucu davran
      return digerYakitlar.some(d => String(d.satir) === n && uyar(d, o));
    };
    const tam = izli.filter(o => tutarOf(o) === yakit.ekstre && !notEngel(o));
    // Aynı tarih, kart ve tutarda başka yakıt da varsa alanlar eşitliği bozmaz; not da bozamaz (eskimiş olabilir) → çoklu.
    if (tam.length === 1 && (digerYakitlar || []).some(d => uyar(d, tam[0]))) return { durum: 'coklu', adaylar: tam, neden: 'Aynı tarih, kart ve tutarda başka yakıt var' };
    if (tam.length === 1) return { durum: 'tam', kayit: tam[0], neden: 'Tarih, kart ve ekstre tutarı birebir' };
    if (tam.length > 1) return { durum: 'coklu', adaylar: tam, neden: 'Tarih, kart ve tutarı tutan birden fazla gider var' };
    const baskasinin = o => (digerYakitlar || []).some(d => uyar(d, o));
    const notlu = yakitGiderleri.filter(o => !metin(o['Bağlantı']) && notRef(o) === String(yakit.satir));
    const adaylar = [...new Set([...notlu, ...izli])].filter(o => !baskasinin(o));
    if (adaylar.length) return { durum: 'belirsiz', adaylar, neden: 'Not ya da tarih/kart izi var ama birebir eşleşme yok; satır numarasına güvenilmez' };
    return { durum: 'yok', neden: 'Harcamalar’da karşılığı yok' };
  }

  /** Eski yolda yakıt silme kararı. */
  function silmePlani(esle) {
    if (esle.durum === 'tam') return { yakit: true, gider: esle.kayit._row };
    if (esle.durum === 'yok') return { yakit: true, gider: null, not: 'Harcamalar’da karşılığı yok; yalnız yakıt silinecek' };
    return { dur: true, neden: `Yakıt ve gider korundu: ${esle.neden}. Harcamalar’ı elle kontrol edin.` };
  }

  /** Eski yolda yakıt düzenleme kararı. giderGuncelle: kullanıcı Harcamalar'ı da güncellemek istiyor. */
  function duzenlemePlani(esle, giderGuncelle) {
    if (!giderGuncelle) return { yakit: true, gider: null };
    if (esle.durum === 'tam') return { yakit: true, gider: esle.kayit._row };
    if (esle.durum === 'yok') return { yakit: true, gider: null, not: 'Harcamalar’da eşleşen kayıt bulunamadı, oraya dokunulmadı' };
    return { dur: true, neden: `Düzenleme yapılmadı, yakıt ve gider korundu: ${esle.neden}. Harcamalar’ı elle kontrol edin.` };
  }

  /** Yazımdan hemen önce yeniden okunan satır hâlâ beklenen kayıt mı? alanlar boşsa beklenen nesnenin bütün alanları. */
  function satirUyar(simdiki, beklenen, alanlar) {
    const anahtarlar = alanlar || Object.keys(beklenen).filter(k => k !== '_row');
    return anahtarlar.every(k => esit(simdiki[k], beklenen[k]));
  }

  // ---------------------------------------------------------------- Eski yol güvenceleri (X20, X21, X22)
  /** Kaydı belirleyen alanlar (X21). Yalnız sayfada var olanlar karşılaştırılır; formül sütunları listede yoktur. */
  const YAKIT_ALANLARI = ['Tarih', 'Tutar (₩)', 'Kart', 'Ekstre tutarı (₩)', 'Diplomatik indirim (₩)', 'İstasyon', 'Km sayacı', 'Litre',
    'Tam depo', 'Kaynak', 'Not', 'Durum', 'Kimlik', 'Bağlantı', 'Sürüm'];
  const GIDER_ALANLARI = ['Tarih', 'Açıklama / işyeri', 'Kategori', 'Kart / hesap', 'Tutar (kart para birimi)', 'Para birimi', 'Kaynak',
    'Not', 'Durum', 'Kimlik', 'Bağlantı', 'Sürüm'];
  const alanlar = (basliklar, liste) => liste.filter(a => (basliklar || []).includes(a));

  /** X20 · Düzenleme ya da silme seçildiği andaki kaydın değişmez kopyası. Onay satır numarasına değil bu kopyaya bağlanır. */
  function secimKopyasi(kayit, basliklar) {
    if (!kayit) return null;
    const a = alanlar(basliklar, YAKIT_ALANLARI);
    return Object.freeze({ satir: kayit._row, alanlar: Object.freeze(a.slice()), deger: Object.freeze(Object.fromEntries(a.map(k => [k, kayit[k] ?? '']))) });
  }

  /** X20 · Güncel yakıt listesinde seçimi doğrular: aynı satırda aynı kayıt olmalı ve aynı içerikte başka kayıt olmamalı. */
  function secimDogrula(secim, yakitlar, basliklar) {
    if (!secim) return { dur: true, neden: 'Seçilen yakıt kaydı doğrulanamadı; hiçbir şey yazılmadı, kaydı yeniden açın' };
    if (alanlar(basliklar, YAKIT_ALANLARI).join('|') !== secim.alanlar.join('|')) return { dur: true, neden: 'Yakıt tablosunun sütunları seçimden sonra değişti; hiçbir şey yazılmadı, Yenile' };
    const ayni = o => satirUyar(o, secim.deger, secim.alanlar);
    const at = yakitlar.find(o => o._row === secim.satir);
    if (!at || !ayni(at)) return { dur: true, neden: 'Seçilen yakıt kaydı seçimden sonra değişti ya da yeri kaydı (sıralama); hiçbir şey yazılmadı, Yenile' };
    if (yakitlar.some(o => o !== at && ayni(o))) return { dur: true, neden: 'Aynı içerikte başka yakıt kaydı var; belirsiz, hiçbir şey yazılmadı' };
    return { kayit: at };
  }

  /** X22 · Satırı boşaltırken formül hücrelerini korur: formül hücresi null (Sheets atlar), diğerleri boş metin.
      formulSatiri: aynı satırın FORMULA görünümüyle okunmuş değerleri. */
  function formulKoruyanBosaltma(sutunSayisi, formulSatiri) {
    return Array.from({ length: sutunSayisi }, (_, i) => (typeof formulSatiri[i] === 'string' && formulSatiri[i].startsWith('=') ? null : ''));
  }

  // ---------------------------------------------------------------- Yeni yol (merkezi yazıcı)
  // operationId = yakıt kaydının kalıcı Kimlik'i. Gider kimliği ondan türetilir (yeni sütun yok):
  //   YK-<zaman>-<rastgele>  →  HR-<zaman>-<rastgele>
  // Gider satırı Bağlantı = yakıt kimliği taşır. Yakıt satırının Bağlantı hücresi "gider istendi" işaretidir ve beklenen gider
  // kimliğini tutar; gider istenmeyen yakıtta boştur. Böylece günlüğü olmayan cihaz eksik gideri yalnız tablodan bulup kurar.
  const yeniYolEtkin = () => !!(root.TAMGA && root.TAMGA.ERG_MERKEZI_YAZICI === true && root.TAMGA.merkeziYazici);
  const kapali = () => { if (!yeniYolEtkin()) throw new Y.YazimHatasi('YENI_YOL_KAPALI', 'Merkezi yazıcı hazır değil; yeni yazım yolu kapalı'); };
  const KIMLIK = 'Kimlik', BAGLANTI = 'Bağlantı', DURUM = 'Durum';

  function giderKimligi(yakitKimlik) {
    const m = /^[A-Z]{1,4}(-[0-9a-z]+-[0-9a-z]+)$/.exec(metin(yakitKimlik));
    if (!m) throw new Y.YazimHatasi('KIMLIK_GECERSIZ', 'Yakıt kimliği geçersiz');
    return 'HR' + m[1];
  }
  const beklenenGider = y => metin(y[BAGLANTI]) || giderKimligi(y[KIMLIK]);

  /** Yakıttan gider kaydı (eski addFuelExpense ile aynı alanlar, satır numarası notu olmadan). basliklar verilirse yalnız var olan sütunlar. */
  function giderOlustur(yakit, basliklar) {
    const g = Number(yakit['Tutar (₩)']), dsc = Number(yakit['Diplomatik indirim (₩)'] || 0);
    const e = yakit['Ekstre tutarı (₩)'] !== undefined && yakit['Ekstre tutarı (₩)'] !== '' ? Number(yakit['Ekstre tutarı (₩)']) : g - dsc;
    const k = {
      [KIMLIK]: beklenenGider(yakit), [BAGLANTI]: yakit[KIMLIK], 'Tarih': yakit['Tarih'],
      'Açıklama / işyeri': metin(yakit['İstasyon']) || 'Yakıt', 'Kategori': 'Yakıt', 'Kart / hesap': yakit['Kart'],
      'Tutar (kart para birimi)': e, 'Para birimi': 'KRW', 'Kaynak': 'Elle',
      'Not': 'GARAJ yakıt' + (dsc ? ` · pompa ${g} ₩, diplomatik indirim ${dsc} ₩ (KDV iadesine girmez)` : ''),
    };
    if (basliklar) for (const a of Object.keys(k)) if (!basliklar.includes(a) && a !== KIMLIK) delete k[a];
    return k;
  }

  /** K12 · Yakıt kaydı doğrulaması (istemcide gönderimden önce, sunucuda doğrudan gelen istekte). Geçerliyse null. */
  function yakitDogrula(y) {
    const sayi = v => (v === '' || v === undefined || v === null ? NaN : Number(v));
    if (!y || !Y.kimlikGecerli(y[KIMLIK])) return 'Yakıt kimliği geçersiz';
    if (!(sayi(y['Tarih']) > 0)) return 'Tarih geçersiz';
    if (!(sayi(y['Tutar (₩)']) > 0)) return 'Tutar sıfırdan büyük olmalı';
    if (y['Litre'] !== undefined && y['Litre'] !== '' && !(sayi(y['Litre']) > 0)) return 'Litre sıfırdan büyük olmalı';
    if (!metin(y['Kart'])) return 'Kart gerekli';
    const e = sayi(y['Ekstre tutarı (₩)']);
    if (y['Ekstre tutarı (₩)'] !== undefined && y['Ekstre tutarı (₩)'] !== '' && !(e >= 0 && e <= sayi(y['Tutar (₩)']))) return 'Ekstre tutarı sıfır ile pompa tutarı arasında olmalı';
    if (metin(y[BAGLANTI]) && !Y.kimlikGecerli(metin(y[BAGLANTI]))) return 'Beklenen gider kimliği geçersiz';
    return null;
  }
  /** Sunucu kancası: merkezi yazıcıya doğrudan gelen yakıt eklemelerini de doğrular. */
  function istekDogrula(g) {
    const yakitlar = [];
    if (g.islem === 'ekle' && g.tablo === 'car' && g.sayfa === 'Yakıt') yakitlar.push(...(g.kayitlar || []));
    if (g.islem === 'bagliEkle' && g.kaynak && g.kaynak.sayfa === 'Yakıt') yakitlar.push(g.kaynak.kayit);
    for (const y of yakitlar) { const n = yakitDogrula(y); if (n) return n; }
    return null;
  }

  /** G (yakıt), D (gider), B (doğrulanmış bağlantı) sayıları. Silindi işaretli kayıtlar sayılmaz. */
  function sayim({ yakitKimlik, yakitlar, harcamalar }) {
    const ys = yakitlar.filter(o => metin(o[KIMLIK]) === yakitKimlik && metin(o[DURUM]) !== 'Silindi');
    const gk = ys.length === 1 ? beklenenGider(ys[0]) : giderKimligi(yakitKimlik);
    const gs = harcamalar.filter(o => metin(o[KIMLIK]) === gk && metin(o[DURUM]) !== 'Silindi');
    const B = ys.length === 1 ? gs.filter(o => metin(o[BAGLANTI]) === yakitKimlik).length : 0;
    return { G: ys.length, D: gs.length, B };
  }

  /** İşlem durum kodu (kabul testleri K01–K18). istendi: bu işlemde gider istendi mi. */
  function islemDurumu({ sayim: { G, D, B }, hata, istendi = true }) {
    const kod = hata && hata.kod;
    if (kod === 'DOGRULAMA_HATASI' || kod === 'ISTEK_GECERSIZ' || kod === 'DEGER_GECERSIZ') return 'FAILED_VALIDATION';
    if (kod === 'KIMLIK_ICERIK_FARKLI') return 'CONFLICT';
    if (G > 1 || D > 1 || B > 1) return 'REQUIRES_ACTION';
    if (G === 1 && D === 1 && B === 1) return 'COMPLETED';
    if (G === 1 && D === 1) return 'RECONCILING';
    if (G === 1 && D === 0) {
      if (!istendi) return 'COMPLETED';
      return !hata || kod === 'CEVRIMDISI' ? 'EXPENSE_PENDING' : 'REQUIRES_ACTION';
    }
    if (G === 0 && D === 0 && kod === 'CEVRIMDISI') return 'PENDING';
    return hata ? 'REQUIRES_ACTION' : 'NOT_STARTED';
  }

  /**
   * Yakıt işlemi katmanı. istemci: merkezi yazıcı istemcisi (deneme: 1 — gizli yeniden gönderim yok).
   * oku(): { yakitlar, harcamalar, yakitBasliklari?, giderBasliklari? } doğrudan tablo okuması. gunluk: giden kutusuyla aynı kalıcı depo.
   * Adımlar ayrı ve kimlikli: önce yakıt (Bağlantı = beklenen gider), sonra gider (Bağlantı = yakıt). Her adım sunucuda kimlikle denetlenir.
   */
  function yakitIslemi({ istemci, oku, gunluk = Y.bellekGunlugu(), sinir = 3, saat = Date.now }) {
    const anahtar = k => `garaj|${k}`;
    const kopya = v => JSON.parse(JSON.stringify(v));
    async function durumOku(op, hata) {
      const t = await oku();
      const sonuc = sayim({ yakitKimlik: op.yakit[KIMLIK], yakitlar: t.yakitlar, harcamalar: t.harcamalar });
      return { sayim: sonuc, durum: islemDurumu({ sayim: sonuc, hata, istendi: !!op.gider }), hata: hata || null };
    }
    async function calistir(op) {
      let hata = null;
      try { await istemci.ekle('car', 'Yakıt', op.yakit); } catch (e) { hata = e; }
      if (!hata && op.gider) { try { await istemci.ekle('fin', 'Harcamalar', op.gider); } catch (e) { hata = e; } }
      const d = await durumOku(op, hata);
      if (d.durum === 'COMPLETED') await gunluk.sil(op.anahtar);
      else {
        const belirsiz = hata && hata.kod !== 'CEVRIMDISI' && Y.belirsizMi(hata);
        await gunluk.koy(op.anahtar, { ...op, durum: d.durum, dogrulama: !!(op.dogrulama || belirsiz), deneme: (op.deneme || 0) + (belirsiz ? 1 : 0), son: hata ? hata.kod || String(hata.message) : null, t: saat() });
      }
      return d;
    }
    return {
      /** Yeni işlem: doğrulama başarısızsa hiçbir şey kuyruğa girmez ve yazılmaz (K12). */
      async baslat({ yakit, giderIste = true, giderBasliklari }) {
        const y = { ...yakit };
        if (giderIste) y[BAGLANTI] = giderKimligi(y[KIMLIK]); else delete y[BAGLANTI];
        const n = yakitDogrula(y);
        if (n) { const hata = new Y.YazimHatasi('DOGRULAMA_HATASI', n); return { ...(await durumOku({ yakit: y, gider: giderIste }, hata)), durum: 'FAILED_VALIDATION' }; }
        const op = { anahtar: anahtar(y[KIMLIK]), tur: 'garaj', yakit: y, gider: giderIste ? giderOlustur(y, giderBasliklari) : null, deneme: 0 };
        const eski = await gunluk.al(op.anahtar);
        if (eski && JSON.stringify([eski.yakit, eski.gider]) !== JSON.stringify([op.yakit, op.gider])) {
          return durumOku(eski, new Y.YazimHatasi('KIMLIK_ICERIK_FARKLI', 'Bu işlem farklı içerikle bekliyor; ilk içerik korundu'));
        }
        return calistir(eski ? { ...eski } : op);
      },
      /** Bekleyen işlemleri sürdürür. Sonucu doğrulanamamış işlem (REQUIRES_ACTION) dogrula: true olmadan gönderilmez (K14);
          deneme sınırı aşıldıysa hiç gönderilmez (K17). */
      async surdur({ dogrula = false } = {}) {
        const sonuc = [];
        for (const op of await gunluk.liste()) {
          if (op.tur !== 'garaj') continue;
          if (op.dogrulama && (!dogrula || (op.deneme || 0) >= sinir)) { sonuc.push({ kimlik: op.yakit[KIMLIK], ...(await durumOku(op, new Y.YazimHatasi('BELIRSIZ', (op.deneme || 0) >= sinir ? 'Deneme sınırı aşıldı' : 'Sonuç doğrulanmadı'))), durum: 'REQUIRES_ACTION' }); continue; }
          sonuc.push({ kimlik: op.yakit[KIMLIK], ...(await calistir(op)) });
        }
        return sonuc;
      },
      /** Günlüksüz kurtarma (yeni cihaz): Bağlantı işaretli ama gideri olmayan yakıtlar için gideri tablodan yeniden kurar ve kuyruğa alır.
          Gider istenmeyen yakıtın Bağlantı hücresi boş olduğundan eksik sayılmaz. */
      async tablodanKurtar() {
        const t = await oku(), bulunan = [];
        const giderler = new Set(t.harcamalar.map(o => metin(o[KIMLIK])));
        for (const y of t.yakitlar) {
          if (!metin(y[BAGLANTI]) || metin(y[DURUM]) === 'Silindi' || giderler.has(metin(y[BAGLANTI]))) continue;
          const op = { anahtar: anahtar(metin(y[KIMLIK])), tur: 'garaj', yakit: kopya(Object.fromEntries(Object.entries(y).filter(([a]) => a !== '_satir' && (!t.yakitBasliklari || t.yakitBasliklari.includes(a))))), deneme: 0 };
          op.gider = giderOlustur(op.yakit, t.giderBasliklari);
          if (!(await gunluk.al(op.anahtar))) await gunluk.koy(op.anahtar, { ...op, durum: 'EXPENSE_PENDING' });
          bulunan.push(metin(y[KIMLIK]));
        }
        return bulunan;
      },
      durumOku: async yakitKimlik => { const op = (await gunluk.al(anahtar(yakitKimlik))) || { yakit: { [KIMLIK]: yakitKimlik }, gider: true }; return durumOku(op, null); },
    };
  }

  /** Bağlı giderleri Bağlantı sütunundan bulur; 0 ya da 1 olmalı. */
  function bagliGider(yakitKimlik, harcamalar) {
    const b = harcamalar.filter(o => metin(o[BAGLANTI]) === yakitKimlik && metin(o[DURUM]) !== 'Silindi');
    if (b.length > 1) throw new Y.YazimHatasi('BAGLANTI_COKLU', 'Aynı yakıta bağlı birden fazla gider var; yakıt ve gider korundu');
    return b[0] || null;
  }

  /** Yakıt silme: bağlı gider varsa iki sürümle birlikte, yoksa yalnız yakıt (sürümle). */
  async function yeniSil(istemci, { yakit, harcamalar }) {
    kapali();
    const g = bagliGider(yakit[Y.KIMLIK], harcamalar);
    if (!g) return istemci.sil('car', 'Yakıt', yakit[Y.KIMLIK], { surum: Number(yakit[Y.SURUM_SUTUNU]) });
    return istemci.bagliSil({
      kaynak: { tablo: 'car', sayfa: 'Yakıt', kimlik: yakit[Y.KIMLIK], surum: Number(yakit[Y.SURUM_SUTUNU]) },
      hedef: { tablo: 'fin', sayfa: 'Harcamalar', kimlik: g[Y.KIMLIK], surum: Number(g[Y.SURUM_SUTUNU]) },
    });
  }

  /** Yakıt düzenleme: gider de güncellenecekse iki sürümle tek bağlı işlem. */
  async function yeniGuncelle(istemci, { yakit, yakitDegisen, harcamalar, giderDegisen }) {
    kapali();
    const g = giderDegisen ? bagliGider(yakit[Y.KIMLIK], harcamalar) : null;
    if (!g) return istemci.guncelle('car', 'Yakıt', yakit[Y.KIMLIK], yakitDegisen, { surum: Number(yakit[Y.SURUM_SUTUNU]) });
    return istemci.bagliGuncelle({
      kaynak: { tablo: 'car', sayfa: 'Yakıt', kimlik: yakit[Y.KIMLIK], surum: Number(yakit[Y.SURUM_SUTUNU]), degisenler: yakitDegisen },
      hedef: { tablo: 'fin', sayfa: 'Harcamalar', kimlik: g[Y.KIMLIK], surum: Number(g[Y.SURUM_SUTUNU]), degisenler: giderDegisen },
    });
  }

  /** Uygulamadaki yeni yol girişi: kapalıyken hata verir; açılışı merkezi yazıcı hazır olunca koordinatör kararıdır. */
  function yeniYakitIslemi(ayar) { kapali(); return yakitIslemi(ayar); }

  const api = { notRef, giderEsle, silmePlani, duzenlemePlani, satirUyar, YAKIT_ALANLARI, GIDER_ALANLARI, alanlar, secimKopyasi, secimDogrula, formulKoruyanBosaltma, yeniYolEtkin, giderKimligi, giderOlustur, yakitDogrula, istekDogrula, sayim, islemDurumu, yakitIslemi, yeniYakitIslemi, yeniSil, yeniGuncelle, bagliGider };
  root.TAMGA = root.TAMGA || {};
  root.TAMGA.garajDefterdar = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
