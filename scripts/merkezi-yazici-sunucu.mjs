// ERGENEKON İP-2a · Merkezi yazıcının sentetik sunucusu (başvuru uygulaması; Apps Script sürümü ChatGPT sorumluluğunda).
// Apps Script yürütme modelini taklit eder:
// - Her istek tek kilit altında (LockService.getScriptLock) işlenir.
// - Her yürütme belleksiz başlar; yalnız tablolar ve sunucu günlüğü kalıcıdır (Apps Script'te "_TAMGA İşlem" sayfası).
// - Yürütme dışarıdan kesilebilir (zaman sınırı, kota); kesilince yanıt dönmez, günlüğe de bir şey yazılmaz.
// - Kilit alınınca önce yarım kalan işlemler tamamlanır, sonra istek uygulanır.
// Kurallar docs/sheets-yazim.js çekirdeğinden gelir (kilitli: true): kimlik, içerik karşılaştırması, Sürüm, bağlantı denetimi.
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const Y = require('../docs/sheets-yazim.js');
const M = require('../docs/merkezi-yazici.js');

/** Yürütmenin dışarıdan sonlandırılması. İstemci bunu yanıtsız kalan istek (belirsiz) olarak görür. */
export class Kesinti extends Error { constructor() { super('Yürütme sonlandırıldı'); this.name = 'Kesinti'; } }

/** LockService benzeri tek kilit; istekler sırayla girer. */
export function mutex() {
  let son = Promise.resolve();
  return { al() { let birak; const once = son; son = new Promise(r => { birak = r; }); return once.then(() => birak); } };
}

const EK_ALANLAR = ['farkli', 'asama', 'yazildi', 'hedefYazildi', 'etkilenen', 'adim', 'tamamlanan', 'kaynak', 'hatalar'];
const ekAlanlar = e => {
  const ek = {};
  for (const a of EK_ALANLAR) if (e[a] !== undefined) ek[a] = e[a];
  if (e.neden && e.neden.kod) ek.neden = e.neden.kod;
  return ek;
};

/**
 * apiler: { car: sheetsApi(IDS.car), fin: sheetsApi(IDS.fin) } — her spreadsheetId için ayrı bağdaştırıcı.
 * sunucuGunlugu: kalıcı sunucu günlüğü (yürütmeler arası paylaşılır).
 * isle(govde, { kesinti }) → sözleşme yanıtı; kesinti: { ad, islem: 'ekle'|'guncelle', zaman: 'once'|'sonra' }.
 */
// formuller: { car: { Yakıt: [...] }, fin: { Harcamalar: [...] } } formül sütunları (T10). dogrula(govde): alan doğrulama kancası.
export function sentetikSunucu({ apiler, sunucuGunlugu = Y.bellekGunlugu(), kilit = mutex(), saat = Date.now, formuller = {}, dogrula = null }) {
  const tablolar = Object.keys(apiler);
  const yanit = (g, ek) => ({ sozlesme: M.SOZLESME, istekNo: g && g.istekNo, ...ek });

  function kesintiKur(k) {
    const durum = { olu: false };
    const oldur = () => { durum.olu = true; throw new Kesinti(); };
    const canli = () => { if (durum.olu) throw new Kesinti(); };
    const api = ad => {
      const a = apiler[ad];
      const sar = (islem, fn) => async (...x) => {
        canli();
        if (k && k.ad === ad && k.islem === islem && !durum.tetik) {
          durum.tetik = true;
          if (k.zaman === 'sonra') await fn(...x);
          oldur();
        }
        return fn(...x);
      };
      const b = { oku: async (...x) => { canli(); return a.oku(...x); }, ekle: sar('ekle', a.ekle.bind(a)), guncelle: sar('guncelle', a.guncelle.bind(a)) };
      if (a.formulAktar) { b.formulAktar = async (...x) => { canli(); return a.formulAktar(...x); }; b.formulDurumu = async (...x) => { canli(); return a.formulDurumu(...x); }; }
      return b;
    };
    const gunluk = {
      al: async x => { canli(); return sunucuGunlugu.al(x); },
      koy: async (x, v) => { canli(); return sunucuGunlugu.koy(x, v); },
      sil: async x => { canli(); return sunucuGunlugu.sil(x); },
      liste: async () => { canli(); return sunucuGunlugu.liste(); },
    };
    return { durum, api, gunluk };
  }

  function uygula(g, kt) {
    const opt = x => ({ beklenen: x.beklenen || undefined, surum: x.surum ?? undefined });
    switch (g.islem) {
      case 'durum': return { durum: 'hazir', sozlesme: M.SOZLESME, tablolar };
      case 'ekle': return kt[g.tablo].ekle(g.sayfa, g.kayitlar);
      case 'guncelle': return kt[g.tablo].guncelle(g.sayfa, g.kimlik, g.degisenler, opt(g));
      case 'sil': return kt[g.tablo].sil(g.sayfa, g.kimlik, opt(g));
      case 'bagliEkle': return kt[g.kaynak.tablo].bagliEkle({
        kaynak: { sayfa: g.kaynak.sayfa, kayit: g.kaynak.kayit },
        hedef: { katman: kt[g.hedef.tablo], sayfa: g.hedef.sayfa, kayit: g.hedef.kayit },
      });
      // E4 · İki sürüm ve (verildiyse) bağlı kaydın kimliği ilk yazımdan önce birlikte doğrulanır; biri tutmazsa sıfır yazım.
      case 'bagliSil': return kt[g.kaynak.tablo].bagliSil({ sayfa: g.kaynak.sayfa, kimlik: g.kaynak.kimlik }, g.hedef.sayfa, {
        hedefKatman: kt[g.hedef.tablo], hedefKimlik: g.hedef.kimlik,
        kaynakBeklenen: { ...(g.kaynak.beklenen || {}), [Y.SURUM_SUTUNU]: g.kaynak.surum },
        hedefBeklenen: { ...(g.hedef.beklenen || {}), [Y.SURUM_SUTUNU]: g.hedef.surum },
      });
      // Bağlı güncelleme: iki sürüm ve (verildiyse) bağlı kaydın kimliği ilk yazımdan önce birlikte doğrulanır.
      case 'bagliGuncelle': return kt[g.kaynak.tablo].bagliIslem({
        kaynak: { sayfa: g.kaynak.sayfa, kimlik: g.kaynak.kimlik, degisenler: g.kaynak.degisenler, beklenen: { ...(g.kaynak.beklenen || {}), [Y.SURUM_SUTUNU]: g.kaynak.surum } },
        hedef: { katman: kt[g.hedef.tablo], sayfa: g.hedef.sayfa, kimlik: g.hedef.kimlik, degisenler: g.hedef.degisenler, beklenen: { ...(g.hedef.beklenen || {}), [Y.SURUM_SUTUNU]: g.hedef.surum } },
      });
      default: throw new Y.YazimHatasi('ISTEK_GECERSIZ', 'Bilinmeyen işlem');
    }
  }

  async function isle(govde, { kesinti } = {}) {
    if (!govde || govde.sozlesme !== M.SOZLESME) return yanit(govde, { ok: false, kod: 'SOZLESME_UYUMSUZ', mesaj: 'Sözleşme sürümü uyumsuz' });
    const yapisal = M.istekDenetle(govde);
    if (yapisal) return yanit(govde, { ok: false, kod: 'ISTEK_GECERSIZ', mesaj: yapisal });
    if (M.istekDenetle(govde, tablolar)) return yanit(govde, { ok: false, kod: 'TABLO_BILINMIYOR', mesaj: 'Sunucuda bu ada bağlı tablo yok' });
    const alan = dogrula && dogrula(govde);
    if (alan) return yanit(govde, { ok: false, kod: 'DOGRULAMA_HATASI', mesaj: alan });
    let birak;
    try { birak = await kilit.al(); } catch (e) { return yanit(govde, { ok: false, kod: 'MESGUL', mesaj: 'Kilit zamanında alınamadı' }); }
    const k = kesintiKur(kesinti);
    try {
      const kt = {};
      for (const ad of tablolar) kt[ad] = Y.olustur({ api: k.api(ad), ad, gunluk: k.gunluk, kilitli: true, bekle: async () => {}, saat, formuller: formuller[ad] || {} });
      for (const ad of tablolar) await kt[ad].bekleyenleriUzlastir({ katmanlar: kt });   // önce yarım kalanlar
      const sonuc = await uygula(govde, kt);
      if (k.durum.olu) throw new Kesinti();
      return yanit(govde, { ok: true, sonuc: JSON.parse(JSON.stringify(sonuc)) });
    } catch (e) {
      if (k.durum.olu || e instanceof Kesinti) throw new Kesinti();
      if (e instanceof Y.YazimHatasi) return yanit(govde, { ok: false, kod: e.kod, mesaj: e.message, ek: ekAlanlar(e) });
      return yanit(govde, { ok: false, kod: 'SUNUCU_HATASI', mesaj: String(e && e.message || e) });
    } finally { birak(); }
  }

  return { isle, tablolar, sunucuGunlugu };
}
