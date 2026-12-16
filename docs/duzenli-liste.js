// DEFTERDAR › Düzenli ödemeler › Düzenli ödeme listesi (2.19)
// Abonelikler, kira, faturalar, sigorta ve kart borcu ödemeleri: hangi hesap/kartla, ayın hangi günü.
// Kayıt yalnız telefonun şifreli arşivinde (scope finans/duzenli-liste) durur ve günlük Drive yedeğine girer.
// Dışarıdan ekleme: "tamga-duzenli-odemeler-v1" biçimli .json dosyası. Kart/hesap numarası kabul edilmez.
(function (root) {
  'use strict';

  const scope = 'finans/duzenli-liste';
  const FORMAT = 'tamga-duzenli-odemeler-v1';
  const TURLER = { abonelik: 'Abonelikler', ev: 'Ev ve faturalar', sigorta: 'Sigorta', kart: 'Kart borcu ödemeleri', diger: 'Diğer' };
  // 2.28: ekranda ve widget'ta üç ödeme sınıfı (kayıttaki `tur` değişmez, sınıf ondan türetilir)
  const SINIF = { ev: 'Ev ve faturalar', kart: 'Kart ödemeleri', dijital: 'Dijital hizmetler' };
  const SINIF_NOT = { ev: 'Kira, aidat, enerji, iletişim ve sigortalar', kart: 'Kredi kartı borçlarının son ödeme günleri', dijital: 'Kartlardan her ay kendiliğinden kesilen abonelikler' };
  const sinifOf = i => i.tur === 'kart' ? 'kart' : i.tur === 'abonelik' ? 'dijital' : 'ev';
  const gunSira = i => i.gun === 'son' ? 31 : Number.isInteger(i.gun) ? i.gun : 32;
  const DURUM = { aktif: 'Düzenli', kontrol: 'Kontrol et', iptal: 'İptal edildi' };
  // Uygulaması olmayan kalemler için TAMGA'nın kendi 3B simgeleri (img/odeme)
  const GENEL = ['ev', 'apartman', 'gaz', 'internet', 'sigorta', 'kart', 'abonelik'];
  const VARSAYILAN_SIMGE = { abonelik: 'abonelik', ev: 'ev', sigorta: 'sigorta', kart: 'kart', diger: 'abonelik' };
  const fmt = new Intl.NumberFormat('tr-TR');
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const seoul = () => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Seoul' }).format(new Date());
  const AYLAR = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
  // Hassas numara (8+ rakam) ve denetim karakteri içeren metin reddedilir.
  const metin = (v, max) => v === undefined || v === null || v === '' || (typeof v === 'string' && v.length <= max && !/(?:\d[\s*.-]*){8}|[\x00-\x1f]/.test(v));
  const tarih = v => v === undefined || v === null || v === '' || (typeof v === 'string' && /^\d{4}-\d\d-\d\d$/.test(v) && !Number.isNaN(Date.parse(v + 'T00:00:00Z')));
  const tutarOk = v => v === undefined || v === null || (Number.isSafeInteger(v) && v >= 0 && v <= 1e10);

  function dogrula(row) {
    if (!row || typeof row !== 'object' || typeof row.id !== 'string' || !/^[a-z0-9-]{1,40}$/.test(row.id)) return 'kimlik';
    if (!metin(row.ad, 80) || !row.ad) return 'ad';
    if (!Object.hasOwn(TURLER, row.tur)) return 'tür';
    if (![row.tutar, row.tutarMin, row.tutarMax].every(tutarOk)) return 'tutar';
    if (!metin(row.kaynak, 120) || !metin(row.gunNot, 80) || !metin(row.not, 240)) return 'metin';
    if (!(row.gun === 'son' || (Number.isInteger(row.gun) && row.gun >= 1 && row.gun <= 31))) return 'gün';
    if (row.paket !== undefined && !(Array.isArray(row.paket) && row.paket.length <= 4 && row.paket.every(p => typeof p === 'string' && /^[A-Za-z][\w.]{2,100}$/.test(p)))) return 'uygulama';
    if (row.simge && !GENEL.includes(row.simge)) return 'simge';
    if (row.durum && !Object.hasOwn(DURUM, row.durum)) return 'durum';
    if (!tarih(row.ilk) || !tarih(row.bitis)) return 'tarih';
    // 2.19 fatura ayrıntısı (telefon faturası gibi): tarife, aylık geçmiş, fatura içi kalemler, cihaz taksiti
    const ay = v => typeof v === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(v);
    if (!metin(row.tarife, 60)) return 'tarife';
    // Ekstredeki işyeri adı (ör. MICROSOFT*STORE): harcamalar bu kayıtla eşleştirilir
    if (row.isyeri !== undefined && !(Array.isArray(row.isyeri) && row.isyeri.length <= 4 && row.isyeri.every(v => typeof v === 'string' && v.trim().length >= 3 && metin(v, 60)))) return 'işyeri';
    if (!metin(row.kategori, 40)) return 'kategori';
    if (!metin(row.kart, 60)) return 'kart';          // Kartlar sayfasındaki ad (tahmini ekstre için)
    if (!metin(row.oneri, 200)) return 'öneri';
    if (row.icinde !== undefined && !(typeof row.icinde === 'string' && /^[a-z0-9-]{1,40}$/.test(row.icinde))) return 'içinde';
    if (row.gecmis !== undefined && !(Array.isArray(row.gecmis) && row.gecmis.length <= 36 && row.gecmis.every(g => g && ay(g.ay) && tutarOk(g.tutar) && Number.isSafeInteger(g.tutar)))) return 'geçmiş';
    if (row.icerik !== undefined && !(Array.isArray(row.icerik) && row.icerik.length <= 12 && row.icerik.every(k => k && metin(k.ad, 60) && k.ad && Number.isSafeInteger(k.tutar) && tutarOk(k.tutar) && (k.ay === undefined || ay(k.ay)) && (k.son === undefined || ay(k.son))))) return 'içerik';
    // Taahhüt / cihaz taksiti: bitiş ayı şart; aylık tutar ve başlangıç ayı isteğe bağlı
    if (row.taksit !== undefined && row.taksit !== null && !((row.taksit.aylik === undefined || row.taksit.aylik === null || (Number.isSafeInteger(row.taksit.aylik) && tutarOk(row.taksit.aylik))) &&
      ay(row.taksit.bitis) && (row.taksit.baslangic === undefined || (ay(row.taksit.baslangic) && row.taksit.baslangic <= row.taksit.bitis)) && metin(row.taksit.ad, 40))) return 'taksit';
    return '';
  }
  function temiz(row) {
    const out = { id: row.id, ad: row.ad, tur: row.tur, gun: row.gun, durum: row.durum || 'aktif' };
    for (const k of ['tutar', 'tutarMin', 'tutarMax']) if (Number.isSafeInteger(row[k])) out[k] = row[k];
    for (const k of ['kaynak', 'gunNot', 'not', 'simge', 'ilk', 'bitis']) if (row[k]) out[k] = row[k];
    if (row.paket?.length) out.paket = [...row.paket];
    if (row.tarife) out.tarife = row.tarife;
    if (row.isyeri?.length) out.isyeri = row.isyeri.map(v => v.trim());
    if (row.kategori) out.kategori = row.kategori;
    if (row.kart) out.kart = row.kart;
    if (row.oneri) out.oneri = row.oneri;
    if (row.icinde) out.icinde = row.icinde;
    if (row.gecmis?.length) out.gecmis = row.gecmis.map(g => ({ ay: g.ay, tutar: g.tutar })).sort((a, b) => a.ay.localeCompare(b.ay)).filter((g, i, a) => i === a.length - 1 || a[i + 1].ay !== g.ay);
    if (row.icerik?.length) out.icerik = row.icerik.map(k => ({ ad: k.ad, tutar: k.tutar, ...(k.ay ? { ay: k.ay } : {}), ...(k.son ? { son: k.son } : {}) }));
    if (row.taksit) out.taksit = { ...(Number.isSafeInteger(row.taksit.aylik) && row.taksit.aylik > 0 ? { aylik: row.taksit.aylik } : {}), bitis: row.taksit.bitis,
      ...(row.taksit.baslangic ? { baslangic: row.taksit.baslangic } : {}), ...(row.taksit.ad ? { ad: row.taksit.ad } : {}) };
    return out;
  }
  function normalize(input) {
    if (input?.format !== FORMAT || !Array.isArray(input.items) || input.items.length > 300) throw Error('Geçerli bir TAMGA düzenli ödeme dosyası seç.');
    if (input.sil !== undefined && !(Array.isArray(input.sil) && input.sil.length <= 50 && input.sil.every(v => typeof v === 'string' && /^[a-z0-9-]{1,40}$/.test(v)))) throw Error('Silinecek kayıt listesi geçersiz.');
    const ids = new Set();
    return input.items.map((row, i) => {
      const hata = dogrula(row);
      if (hata || ids.has(row.id)) throw Error(`${i + 1}. kayıt geçersiz (${hata || 'yinelenen kimlik'}).`);
      ids.add(row.id);
      return temiz(row);
    });
  }

  /** Bir sonraki ödeme günü (YYYY-MM-DD). İptal edilenlerde yok. "son" = ayın son günü; kısa aylarda gün sona kayar. */
  function sonraki(item, bugun = seoul()) {
    if (!item || item.durum === 'iptal') return '';
    const gunu = (y, m) => { const son = new Date(Date.UTC(y, m + 1, 0)).getUTCDate(); return item.gun === 'son' ? son : Math.min(item.gun, son); };
    const ymd = (y, m, d) => `${y}-${String(m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const baz = item.ilk && item.ilk > bugun ? item.ilk : bugun;
    let [y, m] = baz.split('-').map(Number); m -= 1;
    let aday = ymd(y, m, gunu(y, m));
    if (aday < baz) { m += 1; if (m > 11) { m = 0; y += 1; } aday = ymd(y, m, gunu(y, m)); }
    if (item.ilk && aday < item.ilk) aday = item.ilk;
    return aday;
  }
  const tutarYaz = i => Number.isSafeInteger(i.tutar) ? fmt.format(i.tutar) + ' ₩'
    : Number.isSafeInteger(i.tutarMin) ? `${fmt.format(i.tutarMin)}–${fmt.format(i.tutarMax ?? i.tutarMin)} ₩` : '—';
  const ortalama = i => i.gecmis?.length ? Math.round(i.gecmis.reduce((t, g) => t + g.tutar, 0) / i.gecmis.length) : Number.isSafeInteger(i.tutar) ? i.tutar : Number.isSafeInteger(i.tutarMin) ? Math.round((i.tutarMin + (i.tutarMax ?? i.tutarMin)) / 2) : 0;
  const gunYaz = i => (i.gun === 'son' ? 'ayın son günü' : `her ayın ${i.gun}'${['1', '5', '8', '11', '15', '18', '21', '25', '28', '31'].includes(String(i.gun)) ? 'i' : ['2', '7', '12', '17', '20', '22', '27', '30'].includes(String(i.gun)) ? 'si' : ['3', '4', '13', '14', '23', '24'].includes(String(i.gun)) ? 'ü' : ['6', '16', '26'].includes(String(i.gun)) ? 'sı' : ['9', '10', '19', '29'].includes(String(i.gun)) ? 'u' : ''}`) + (i.gunNot ? ` (${i.gunNot})` : '');
  const kisaTarih = d => d ? `${+d.slice(8)} ${AYLAR[+d.slice(5, 7) - 1]}` : '';
  const kalanGun = (d, bugun = seoul()) => Math.round((Date.parse(d + 'T00:00:00Z') - Date.parse(bugun + 'T00:00:00Z')) / 864e5);

  const archive = () => root.TAMGA?.localArchive;
  async function kayit() {
    const a = archive(); if (!a?.unlocked?.()) return null;
    return (await a.list(true)).find(r => r.scope === scope) || null;
  }
  let onbellek = [];
  async function liste() { onbellek = (await kayit())?.values?.items || []; return onbellek; }
  const isyeriKey = v => String(v || '').toUpperCase().normalize('NFKC').replace(/[^\p{L}\p{N}]/gu, '');
  /** Ekstre/fiş işyeri adı bir düzenli ödemenin işyeri adıyla eşleşiyor mu (ör. "MICROSOFT*STORE  SEATTLE" → Microsoft 365). */
  function eslesen(isyeri, items = onbellek) {
    const k = isyeriKey(isyeri); if (k.length < 3) return null;
    return items.find(i => i.durum !== 'iptal' && (i.isyeri || []).some(p => { const q = isyeriKey(p); return q.length >= 3 && k.includes(q); })) || null;
  }
  async function kaydet(items, onceki) {
    items = items.map(temiz).sort((a, b) => a.ad.localeCompare(b.ad, 'tr'));
    if (items.length > 300) throw Error('Liste en fazla 300 kayıt alır.');
    const prev = onceki === undefined ? await kayit() : onceki;
    await archive().save({ scope, values: { title: 'Düzenli ödeme listesi', items } }, prev || undefined, { encrypted: true });
    root.TAMGA.widget?.gonder?.(true);
  }

  // ---- uygulama simgeleri: telefonda kurulu uygulamanın kendi simgesi (Android köprüsü), yoksa TAMGA simgesi ----
  const simgeOnbellek = new Map();
  function uygulamaSimgesi(paketler) {
    for (const p of paketler || []) {
      if (!simgeOnbellek.has(p)) { let d = ''; try { d = root.Android?.appIcon?.(p) || ''; } catch { /* yok */ } simgeOnbellek.set(p, d); }
      if (simgeOnbellek.get(p)) return simgeOnbellek.get(p);
    }
    return '';
  }
  const simgeHtml = i => {
    const app = uygulamaSimgesi(i.paket);
    const src = app || `img/odeme/${i.simge || VARSAYILAN_SIMGE[i.tur]}.webp`;
    return `<img class="dl-simge${app ? ' app' : ''}" src="${esc(src)}" alt="" loading="lazy">`;
  };
  let uygulamaListesi = null;
  function kuruluUygulamalar() {
    if (uygulamaListesi) return uygulamaListesi;
    try { uygulamaListesi = JSON.parse(root.Android?.launcherApps?.() || '[]'); } catch { uygulamaListesi = []; }
    return uygulamaListesi;
  }

  const durumUI = { sinif: 'ev', duzenle: '', ekle: false };
  let liste_son = [];
  let sonCekim = new Map();
  // Kart dönemleri (DEFTERDAR Kartlar + Harcamalar + Ödemeler); Google girişi yoksa boş kalır.
  let kartlar = new Map(), kartZaman = 0;
  async function kartDonemleri() {
    if (Date.now() - kartZaman < 60_000) return kartlar;
    try { const l = await root.BJKP?.kartDonemleri?.(); if (l) { kartlar = new Map(l.map(k => [k.kart, k])); kartZaman = Date.now(); } } catch { /* çevrimdışı */ }
    return kartlar;
  }
  const tarihKisa = d => d ? `${+d.slice(8)} ${AYLAR[+d.slice(5, 7) - 1]}` : '';
  /** Kart borcu kaydı için sıradaki ekstre: kesinleşmişse o, değilse dönem harcaması + taksit payı. */
  function ekstre(i) {
    if (!i.kart) return null;
    const api = root.BJKP;
    const key = api?.kartAnahtar?.(i.kart);
    const aliases = key ? [...kartlar.values()].filter(k => api.kartAnahtar(k.kart) === key) : [];
    const k = kartlar.get(i.kart) || (aliases.length === 1 ? aliases[0] : null);
    if (!k) return null;
    const tahmini = k.donem ? k.donem.tutar + (k.taksit || 0) : null;
    const kesin = Number.isFinite(k.kesin);
    return { k, tutar: kesin ? k.kesin : tahmini, kesin };
  }
  function kartTutar(i, e = ekstre(i)) {
    if (Number.isFinite(e?.tutar)) return (e.kesin ? '' : '~') + fmt.format(e.tutar) + ' ₩';
    return i.kart ? 'Tutar bekleniyor' : tutarYaz(i);
  }
  function ekstreHtml(i) {
    const e = ekstre(i);
    if (!e) return i.kart ? `<small class="mute">${kartZaman ? 'Kart, Kartlar listesindeki bir kayıtla eşleşmedi.' : 'Kart hareketleri yüklenemedi.'}</small>` : '';
    const { k } = e;
    if (!Number.isFinite(e.tutar)) return `<small class="mute">${esc(k.sorun || 'Ekstre tutarı alınamadı.')}</small>`;
    const donem = k.donem ? ` · dönem ${tarihKisa(k.donem.start)}–${tarihKisa(k.donem.end)}${k.donem.kapandi ? ' (kapandı)' : ' (sürüyor)'}` : ' · kesim günü bilinmiyor';
    return `<small class="dl-ekstre"><b>${e.kesin ? 'Kesinleşen ekstre' : 'Tahmini ekstre'} ${tarihKisa(k.vade)}: ${fmt.format(e.tutar)} ₩</b>${donem}${!e.kesin && k.taksit ? ` · taksit payı ${fmt.format(k.taksit)} ₩ dahil` : ''}</small>
      ${k.acik ? `<small class="mute">Açık dönem harcaması (${tarihKisa(k.acik.start)}–${tarihKisa(k.acik.end)}): ${fmt.format(k.acik.tutar)} ₩</small>` : ''}`;
  }
  function taksitPlani(i, bugun = seoul()) {
    const plan = i?.taksit;
    if (!plan?.bitis || i.durum === 'iptal') return null;
    const baslangic = plan.baslangic ? plan.baslangic + '-01' : '';
    const sonrakiTarih = sonraki(i, baslangic > bugun ? baslangic : bugun);
    const kalan = Math.max(0, ayFark(sonrakiTarih.slice(0, 7), plan.bitis) + 1);
    return { kalan, sonraki: kalan ? sonrakiTarih : '' };
  }
  function taksitHtml(i) {
    if (i.gecmis?.length) return '';
    const plan = taksitPlani(i);
    if (!plan) return '';
    return `<small>${esc(i.taksit.ad || 'Taksit')} · ${plan.kalan ? 'plana göre ' + plan.kalan + ' taksit kaldı' : 'plan tamamlandı'} · son ${esc(ayAdi(i.taksit.bitis))}</small>`;
  }
  const ayAdi = a => `${AYLAR[+a.slice(5, 7) - 1]} ${a.slice(0, 4)}`;
  /** Fatura: son ay, ortalama, fark, taksitte kalan ay (widget ile aynı hesap). */
  const ayEkle = (a, n) => { const t = +a.slice(0, 4) * 12 + +a.slice(5, 7) - 1 + n; return `${Math.floor(t / 12)}-${String(t % 12 + 1).padStart(2, '0')}`; };
  const ayFark = (a, b) => (+b.slice(0, 4) - +a.slice(0, 4)) * 12 + (+b.slice(5, 7) - +a.slice(5, 7));
  /** Fatura özeti (widget'taki FaturaWidget.hesapla ile aynı). pencere: son N ay (0 = tümü); aboneHaric: fatura içi abonelikler düşülür. */
  function fatura(i, bugun = seoul(), { pencere = 0, aboneHaric = false } = {}) {
    if (!i?.gecmis?.length) return null;
    const icerik = i.icerik || [];
    // 2.23: kalemin `son` ayı (faturadan çıkıp başka karta taşınan abonelik) sonrasında sayılmaz
    const aboneAy = a => icerik.filter(k => (!k.ay || k.ay <= a) && (!k.son || a <= k.son)).reduce((t, k) => t + k.tutar, 0);
    const tum = i.gecmis.map(g => ({ ay: g.ay, tutar: aboneHaric ? Math.max(0, g.tutar - aboneAy(g.ay)) : g.tutar }));
    const gecmis = pencere > 0 ? tum.slice(-pencere) : tum;
    const son = gecmis.at(-1), ort = Math.round(gecmis.reduce((t, g) => t + g.tutar, 0) / gecmis.length);
    const gun = i.gun === 'son' ? 31 : +i.gun || 31, gelecek = +bugun.slice(8, 10) > gun ? ayEkle(bugun.slice(0, 7), 1) : bugun.slice(0, 7);
    const abone = aboneHaric ? 0 : aboneAy(gelecek);
    const sondaAbone = aboneHaric ? 0 : aboneAy(son.ay);
    const taksit = i.taksit?.aylik || 0;
    const baz = Math.max(0, son.tutar - sondaAbone);
    const bu = bugun.slice(0, 7);
    const kalan = i.taksit ? Math.max(0, ayFark(bu, i.taksit.bitis) + 1) : null;
    const toplamAy = i.taksit?.baslangic ? ayFark(i.taksit.baslangic, i.taksit.bitis) + 1 : null;
    return { son, ort, fark: son.tutar - ort, abone, taksit, tarife: Math.max(0, baz - taksit), tahmin: baz + abone, kalan, toplamAy,
      gecen: toplamAy !== null ? Math.min(toplamAy, toplamAy - kalan) : null, gecmis };
  }
  const taksitYaz = (i, f) => !i.taksit ? 'Taahhüt / cihaz taksiti girilmedi (Düzenle’den ekleyin)'
    : `${i.taksit.ad || (i.taksit.aylik ? 'Cihaz taksiti' : 'Taahhüt')}${i.taksit.aylik ? ' ' + fmt.format(i.taksit.aylik) + ' ₩/ay' : ''}${f.toplamAy ? ` · ${f.toplamAy} ay, ${f.gecen}/${f.toplamAy} tamam` : ''} · ${f.kalan ? f.kalan + ' ay kaldı' : 'bitti'} · bitiş ${ayAdi(i.taksit.bitis)}`;
  function faturaOzet(i) {
    const f = fatura(i); if (!f) return '';
    const isaret = f.fark > 0 ? '+' : '−';
    return `<small>${esc(i.tarife ? i.tarife + ' · ' : '')}son fatura ${esc(ayAdi(f.son.ay))}: <b>${fmt.format(f.son.tutar)} ₩</b> · ${i.gecmis.length} ay ort. ${fmt.format(f.ort)} ₩ (${isaret}${fmt.format(Math.abs(f.fark))})</small>
      ${f.abone ? `<small>İçindeki abonelikler ${fmt.format(f.abone)} ₩/ay · sonraki fatura tahmini ~${fmt.format(f.tahmin)} ₩</small>` : ''}
      <small>${esc(taksitYaz(i, f))}</small>`;
  }
  // Satır: ayın günü (sol rozet) · ad · kanal/kart · tutar ve sıradaki tarih. Ayrıntılar katlanır.
  function satir(i, bugun) {
    const n = i.durum === 'iptal' ? null : sonraki(i, bugun), k = n ? kalanGun(n, bugun) : null;
    const yakin = k !== null && k <= 3;
    const son = i.gun === 'son';
    const tutar = i.tur === 'kart' ? kartTutar(i) : tutarYaz(i);
    const ayrinti = [
      i.gunNot ? `<small>Gün notu: ${esc(i.gunNot)}</small>` : '',
      i.not ? `<small>${esc(i.not)}</small>` : '',
      i.icinde ? `<small>Ödeme ${esc((liste_son || []).find(x => x.id === i.icinde)?.ad || 'başka bir faturanın')} içinde; toplama ayrıca eklenmez</small>` : '',
      faturaOzet(i), taksitHtml(i), i.tur === 'kart' ? ekstreHtml(i) : '',
      i.oneri ? `<small class="dl-oneri">Öneri: ${esc(i.oneri)}</small>` : '',
      i.isyeri?.length ? `<small>Ekstrede: ${esc(i.isyeri.join(', '))}${sonCekim.get(i.id) ? ` · son çekim ${esc(kisaTarih(sonCekim.get(i.id).at.slice(0, 10)))} ${fmt.format(sonCekim.get(i.id).debit)} ₩` : ''}</small>` : '',
      i.durum === 'iptal' ? `<small>İptal edildi${i.bitis ? ' · erişim ' + esc(kisaTarih(i.bitis)) + ' ' + i.bitis.slice(0, 4) + '’e kadar' : ''}</small>` : '',
    ].filter(x => x && x.trim()).join('');
    const duzenle = `<button type="button" class="chip" data-dl="duzenle" data-v="${esc(i.id)}">Düzenle</button>`;
    return `<article class="dl-satir${i.durum === 'iptal' ? ' iptal' : ''}${yakin ? ' yakin' : ''}">
      <div class="dl-gun" aria-label="${son ? 'Ayın son günü' : 'Ayın ' + esc(i.gun) + '. günü'}"><b>${son ? 'Son' : esc(i.gun)}</b><small>${son ? 'gün' : 'ayın'}</small></div>
      ${simgeHtml(i)}
      <div class="dl-govde"><b>${esc(i.ad)}</b>
        <span class="dl-kanal">${esc(i.kaynak || 'Kanal belirtilmedi')}</span>
        ${i.durum === 'kontrol' ? '<small class="dl-uyari">Kontrol et</small>' : ''}
        ${ayrinti ? `<details class="dl-ayrinti"><summary>Ayrıntı</summary>${ayrinti}${duzenle}</details>` : `<span class="dl-duzenle">${duzenle}</span>`}
      </div>
      <div class="dl-sag"><b>${esc(tutar)}</b>${n ? `<small>${esc(kisaTarih(n))}${k === 0 ? ' · bugün' : k === 1 ? ' · yarın' : k <= 7 ? ` · ${k} gün` : ''}</small>` : ''}</div>
    </article>`;
  }
  function form(i) {
    const apps = kuruluUygulamalar();
    return `<form class="dl-form" data-dl-form="${esc(i?.id || '')}">
      <label>Ad <input name="ad" required maxlength="80" value="${esc(i?.ad)}"></label>
      <div class="sel2"><label>Tür <select name="tur">${Object.entries(TURLER).map(([k, v]) => `<option value="${k}"${(i?.tur || { ev: 'ev', kart: 'kart', dijital: 'abonelik' }[durumUI.sinif]) === k ? ' selected' : ''}>${v}</option>`).join('')}</select></label>
        <label>Durum <select name="durum">${Object.entries(DURUM).map(([k, v]) => `<option value="${k}"${(i?.durum || 'aktif') === k ? ' selected' : ''}>${v}</option>`).join('')}</select></label></div>
      <div class="sel2"><label>Tutar (₩) <input name="tutar" inputmode="numeric" maxlength="12" value="${Number.isSafeInteger(i?.tutar) ? i.tutar : ''}" placeholder="${Number.isSafeInteger(i?.tutarMin) ? 'değişken: ' + esc(tutarYaz(i)) : ''}"></label>
        <label>Ayın günü <input name="gun" maxlength="3" required value="${esc(i?.gun ?? '')}" placeholder="1–31 ya da son"></label></div>
      <label>Hesap / kart (numara yazmayın) <input name="kaynak" maxlength="120" value="${esc(i?.kaynak)}" placeholder="Ör. Woori hesabı · otomatik tahsilat"></label>
      <label>Ekstredeki işyeri adı <input name="isyeri" maxlength="60" value="${esc((i?.isyeri || []).join(', '))}" placeholder="Ör. MICROSOFT*STORE"></label>
      <label>Gün notu <input name="gunNot" maxlength="80" value="${esc(i?.gunNot)}" placeholder="Ör. hafta sonuysa 11–12'si"></label>
      <label>Not <input name="not" maxlength="240" value="${esc(i?.not)}"></label>
      ${i?.gecmis || i?.tur === 'ev' ? `<fieldset class="dl-fatura"><legend>Fatura ayrıntısı (isteğe bağlı)</legend>
        <label>Tarife <input name="tarife" maxlength="60" value="${esc(i?.tarife)}"></label>
        <div class="sel2"><label>Yeni fatura ayı <input name="yeniAy" type="month" value=""></label>
          <label>Tutar (₩) <input name="yeniTutar" inputmode="numeric" maxlength="12"></label></div>
        <div class="sel2"><label>Taahhüt başlangıcı (ilk fatura) <input name="taksitBaslangic" type="month" value="${esc(i?.taksit?.baslangic || '')}"></label>
          <label>Süre (ay) <input name="taksitSure" inputmode="numeric" maxlength="2" value="${i?.taksit?.baslangic ? ayFark(i.taksit.baslangic, i.taksit.bitis) + 1 : ''}"></label></div>
        <div class="sel2"><label>Cihaz taksiti (₩/ay, isteğe bağlı) <input name="taksitAylik" inputmode="numeric" maxlength="10" value="${i?.taksit?.aylik || ''}"></label>
          <label>ya da bitiş ayı <input name="taksitBitis" type="month" value="${esc(i?.taksit?.bitis || '')}"></label></div>
        ${i?.gecmis?.length ? `<small class="mute">Kayıtlı ${i.gecmis.length} ay: ${i.gecmis.map(g => esc(ayAdi(g.ay)) + ' ' + fmt.format(g.tutar)).join(' · ')}</small>` : ''}
      </fieldset>` : ''}
      <label>Simge: telefondaki uygulama <input name="paket" list="dl-uygulamalar" maxlength="100" value="${esc(i?.paket?.[0] || '')}" placeholder="Uygulama adı ya da boş"></label>
      <datalist id="dl-uygulamalar">${apps.map(a => `<option value="${esc(a.p)}">${esc(a.l)}</option>`).join('')}</datalist>
      <div class="inline"><button class="btn" type="submit">${i ? 'Kaydet' : 'Ekle'}</button>
        <button class="btn ghost" type="button" data-dl="vazgec">Vazgeç</button>
        ${i ? `<button class="btn ghost" type="button" data-dl="sil" data-v="${esc(i.id)}">Sil</button>` : ''}</div>
    </form>`;
  }

  async function icerik() {
    const a = archive();
    if (!a?.available?.()) return '<p class="small mute">Şifreli arşiv bu bağlantıda kullanılamıyor.</p>';
    if (!a.unlocked()) return '<p class="small">Liste şifreli arşivde; görmek için arşivin kilidini açın.</p>' + (await root.TAMGA.content?.unlockCard?.() || '');
    const items = await liste(), bugun = seoul();
    liste_son = items;
    if (items.some(i => i.kart)) await kartDonemleri();
    sonCekim = new Map();
    if (items.some(i => i.isyeri?.length)) {
      try {
        const ekstre = (await archive().list(true)).find(r => r.scope === 'finans/banka-ekstresi');
        for (const t of ekstre?.values?.transactions || []) {
          if (!(t.debit > 0)) continue;
          const i = eslesen(t.payee, items); if (!i) continue;
          const eski = sonCekim.get(i.id); if (!eski || t.at > eski.at) sonCekim.set(i.id, t);
        }
      } catch { /* ekstre yoksa eşleşme gösterilmez */ }
    }
    const toplam = c => items.filter(i => sinifOf(i) === c && i.durum !== 'iptal' && !i.icinde)
      .reduce((t, i) => t + (i.tur === 'kart' ? (ekstre(i)?.tutar || 0) : ortalama(i)), 0);
    const sayi = c => items.filter(i => sinifOf(i) === c && i.durum !== 'iptal').length;
    const c = durumUI.sinif;
    const sinifta = items.filter(i => sinifOf(i) === c).sort((x, y) => gunSira(x) - gunSira(y) || x.ad.localeCompare(y.ad, 'tr'));
    const etkin = sinifta.filter(i => i.durum !== 'iptal'), iptal = sinifta.filter(i => i.durum === 'iptal');
    const duzenlenen = items.find(i => i.id === durumUI.duzenle);
    const sabit = toplam('ev') + toplam('dijital');
    return `${items.length ? `<p class="dl-ozet"><b>${fmt.format(sabit)} ₩</b> aylık sabit gider <small class="mute">(ev ve faturalar ${fmt.format(toplam('ev'))} ₩ · dijital ${fmt.format(toplam('dijital'))} ₩ · kart borçları hariç)</small></p>` : ''}
      <div class="dl-siniflar" role="tablist" aria-label="Ödeme türü">${Object.entries(SINIF).map(([k, ad]) =>
        `<button type="button" role="tab" aria-selected="${k === c}" class="dl-sinif${k === c ? ' on' : ''}" data-dl="sinif" data-v="${k}"><b>${esc(ad)}</b><small>${sayi(k)} ödeme${toplam(k) ? ` · ${k === 'kart' ? '~' : ''}${fmt.format(toplam(k))} ₩` : ''}</small></button>`).join('')}</div>
      <p class="small mute dl-sinif-not">${esc(SINIF_NOT[c])} · ayın gününe göre sıralı</p>
      ${duzenlenen ? form(duzenlenen) : durumUI.ekle ? form(null) : ''}
      ${etkin.length ? `<div class="dl-liste">${etkin.map(i => satir(i, bugun)).join('')}</div>` : items.length ? '<p class="small mute">Bu sınıfta ödeme yok.</p>' : ''}
      ${iptal.length ? `<details class="dl-iptaller"><summary>İptal edilenler (${iptal.length})</summary><div class="dl-liste">${iptal.map(i => satir(i, bugun)).join('')}</div></details>` : ''}
      ${items.length ? '' : '<p class="small mute">Henüz kayıt yok. Bir liste dosyası aktarın ya da elle ekleyin.</p>'}
      <div class="inline"><button type="button" class="btn ghost" data-dl="ekle">Elle ekle</button></div>
      <details class="dl-aktar"><summary>Liste dosyası aktar (.json)</summary>
        <form data-dl-aktar><input type="file" name="dosya" accept="application/json,.json" required>
        <button class="btn" type="submit">Aktar</button></form>
        <p class="small mute">Aynı kimlikli kayıtlar güncellenir, diğerleri korunur.</p></details>`;
  }

  async function ciz() {
    const kutu = root.document.querySelector('[data-duzenli-liste]'); if (!kutu) return;
    try { kutu.querySelector('[data-dl-icerik]').innerHTML = await icerik(); }
    catch (e) { kutu.querySelector('[data-dl-icerik]').innerHTML = `<p class="small">Liste açılamadı: ${esc(e.message || e)}</p>`; }
  }
  const durumYaz = m => { const s = root.document.querySelector('[data-dl-durum]'); if (s) s.textContent = m; };

  function panel() {
    return `<details class="card dl-panel" data-duzenli-liste open><summary>Düzenli ödeme listesi</summary>
      <div data-dl-icerik><p class="small mute">Yükleniyor…</p></div><p class="small" role="status" data-dl-durum></p></details>`;
  }

  if (root.document) {
  root.document.addEventListener('click', async e => {
    const b = e.target.closest('[data-dl]'); if (!b) return;
    const ne = b.dataset.dl;
    if (ne === 'sinif' && Object.hasOwn(SINIF, b.dataset.v)) durumUI.sinif = b.dataset.v;
    else if (ne === 'duzenle') { durumUI.duzenle = b.dataset.v; durumUI.ekle = false; }
    else if (ne === 'ekle') { durumUI.ekle = true; durumUI.duzenle = ''; }
    else if (ne === 'vazgec') { durumUI.ekle = false; durumUI.duzenle = ''; }
    else if (ne === 'sil') {
      if (!root.confirm('Bu düzenli ödeme listeden silinsin mi?')) return;
      const k = await kayit(); await kaydet((k?.values?.items || []).filter(i => i.id !== b.dataset.v), k);
      durumUI.duzenle = ''; durumYaz('Silindi.');
    }
    await ciz();
  });
  root.document.addEventListener('submit', async e => {
    const f = e.target;
    if (f.matches?.('[data-ekstre-unlock]')) { setTimeout(ciz, 900); return; }
    if (!f.matches?.('[data-dl-form], [data-dl-aktar]')) return;
    e.preventDefault();
    try {
      const k = await kayit(), mevcut = k?.values?.items || [];
      if (f.hasAttribute('data-dl-aktar')) {
        const file = new FormData(f).get('dosya');
        if (!file?.size || file.size > 1_000_000) throw Error('En fazla 1 MB boyutunda bir .json dosyası seç.');
        let json; try { json = JSON.parse(await file.text()); } catch { throw Error('Dosya okunamadı.'); }
        const gelen = normalize(json);
        const birlesik = new Map(mevcut.map(i => [i.id, i])); let yeni = 0, silinen = 0;
        gelen.forEach(i => { if (!birlesik.has(i.id)) yeni++; birlesik.set(i.id, i); });
        for (const id of json.sil || []) if (birlesik.delete(id)) silinen++;
        await kaydet([...birlesik.values()], k);
        durumYaz(`${gelen.length} kayıt aktarıldı (${yeni} yeni, ${gelen.length - yeni} güncellendi${silinen ? `, ${silinen} eski kayıt kaldırıldı` : ''}).`);
      } else {
        const d = new FormData(f), eski = mevcut.find(i => i.id === f.dataset.dlForm);
        const gunHam = String(d.get('gun') || '').trim().toLocaleLowerCase('tr-TR');
        const tutarHam = String(d.get('tutar') || '').replace(/[^\d]/g, '');
        const paket = String(d.get('paket') || '').trim();
        const row = { ...(eski || {}), id: eski?.id || 'el-' + Date.now().toString(36), ad: String(d.get('ad') || '').trim(), tur: d.get('tur'), durum: d.get('durum'),
          gun: gunHam === 'son' ? 'son' : Number(gunHam), kaynak: String(d.get('kaynak') || '').trim(), gunNot: String(d.get('gunNot') || '').trim(),
          not: String(d.get('not') || '').trim(), paket: paket ? [paket, ...(eski?.paket || []).filter(p => p !== paket)].slice(0, 4) : (eski?.paket || []) };
        if (tutarHam) { row.tutar = Number(tutarHam); delete row.tutarMin; delete row.tutarMax; }
        const isy = String(d.get('isyeri') || '').split(',').map(v => v.trim()).filter(v => v.length >= 3).slice(0, 4);
        if (isy.length) row.isyeri = isy; else delete row.isyeri;
        if (d.has('tarife')) {
          const tarife = String(d.get('tarife') || '').trim(); if (tarife) row.tarife = tarife; else delete row.tarife;
          const yAy = String(d.get('yeniAy') || ''), yT = String(d.get('yeniTutar') || '').replace(/[^\d]/g, '');
          if (yAy && yT) { row.gecmis = [...(row.gecmis || []).filter(g => g.ay !== yAy), { ay: yAy, tutar: Number(yT) }]; row.tutar = Number(yT); }
          const tA = String(d.get('taksitAylik') || '').replace(/[^\d]/g, ''), tBas = String(d.get('taksitBaslangic') || '');
          const tSure = Number(String(d.get('taksitSure') || '').replace(/[^\d]/g, ''));
          let tB = String(d.get('taksitBitis') || '');
          if (tBas && tSure >= 1 && tSure <= 60) { const n = +tBas.slice(0, 4) * 12 + (+tBas.slice(5, 7) - 1) + tSure - 1; tB = `${Math.floor(n / 12)}-${String(n % 12 + 1).padStart(2, '0')}`; }
          if (tB) row.taksit = { ad: row.taksit?.ad, bitis: tB, ...(tBas ? { baslangic: tBas } : {}), ...(tA ? { aylik: Number(tA) } : {}) };
          else if (!tA && !tBas) delete row.taksit;
          if (row.taksit && !row.taksit.ad) delete row.taksit.ad;
        }
        const hata = dogrula(row); if (hata) throw Error('Geçersiz alan: ' + hata + '. Kart/hesap numarası yazmayın.');
        await kaydet([...mevcut.filter(i => i.id !== row.id), row], k);
        durumUI.ekle = false; durumUI.duzenle = ''; durumYaz(eski ? 'Kaydedildi.' : 'Eklendi.');
      }
      await ciz();
    } catch (err) { durumYaz(err.message || 'İşlem tamamlanamadı.'); }
  });

  }

  function afterRoute(view) { if (view === 'finans') setTimeout(ciz, 0); }

  /** Takvim gündemi: önümüzdeki günlerdeki ödemeler (ya da tek bir gün). */
  async function gundem({ day, gun = 30 } = {}) {
    let items; try { items = await liste(); } catch { return []; }
    if (items.some(i => i.kart)) await kartDonemleri();
    const bugun = seoul();
    return items.filter(i => i.durum !== 'iptal').map(i => ({ i, on: sonraki(i, day || bugun) }))
      .filter(x => x.on && (day ? x.on === day : kalanGun(x.on, bugun) <= gun))
      .sort((a, b) => a.on.localeCompare(b.on))
      .map(({ i, on }) => ({ id: 'dl:' + i.id, on, name: i.ad, amount: i.tur === 'kart' ? (ekstre(i)?.tutar ?? null) : Number.isSafeInteger(i.tutar) ? i.tutar : null, status: 'upcoming' }));
  }

  /** Widget'a gidecek özet: hassas numara içermez; tutar ve gün bilgisi. */
  async function widgetVeri() {
    const a = archive(); if (!a?.unlocked?.()) return null;
    const items = await liste();
    if (items.some(i => i.kart)) await kartDonemleri();
    return items.map(i => ({ id: i.id, ad: i.ad, tur: i.tur, tutar: i.tur === 'kart' ? kartTutar(i) : tutarYaz(i), ort: i.tur === 'kart' ? (ekstre(i)?.tutar || 0) : ortalama(i), kaynak: i.kaynak || '', gun: i.gun,
      gunNot: i.gunNot || '', ilk: i.ilk || '', durum: i.durum, paket: i.paket || [], simge: i.simge || VARSAYILAN_SIMGE[i.tur], sinif: sinifOf(i),
      icinde: i.icinde || '', tarife: i.tarife || '', gecmis: i.gecmis || [], icerik: i.icerik || [], taksit: i.taksit || null }));
  }

  root.TAMGA = root.TAMGA || {};
  root.TAMGA.duzenliListe = { panel, afterRoute, gundem, widgetVeri, sonraki, taksitPlani, normalize, eslesen,
    yukle: () => liste().catch(() => []) };
  if (typeof module === 'object' && module.exports) module.exports = { sonraki, taksitPlani, normalize, dogrula, fatura, eslesen, sinifOf, gunSira, SINIF, FORMAT };
})(typeof window !== 'undefined' ? window : globalThis);
