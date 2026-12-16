/* TAMGA · VAKANÜVİS randevu kategorileri (2.8)
   Kağıt programdan (sekreter listesi / fotoğraf) gelenler büyükelçinin programıdır;
   elle girilenler kişinin kendi işleri. 3B simgeler img/takvim/*.png (Fluent Emoji, MIT). */
(function (root) {
  'use strict';
  const KATEGORILER = [
    { ad: 'Büyükelçi / Dış Program', renk: '#c9a24d', simge: 'buyukelci', aciklama: 'Büyükelçinin elçilik dışında kendi katılacağı program' },
    { ad: 'Yakın Koruma Görevi', renk: '#e8590c', simge: 'birlikte', aciklama: 'Büyükelçiyle senin de katılacağın program' },
    { ad: 'Elçilik Ziyareti', renk: '#e03131', simge: 'elcilik', aciklama: 'Büyükelçiliğe (ya da rezidansa) gelen ziyaretçi' },
    { ad: 'Ataşe Unvanıyla Katılım', renk: '#339af0', simge: 'atase', aciklama: 'Görevin kapsamında katılacağın etkinlik' },
    { ad: 'Kişisel Plan', renk: '#20c997', simge: 'sahsi', aciklama: 'Kendi planladığın iş' },
    { ad: 'Doktor Randevusu', renk: '#2f9e44', simge: 'doktor', aciklama: 'Şahsi doktor randevusu' },
    { ad: 'Gebelik Kontrolü', renk: '#e64980', simge: 'gebelik', aciklama: 'Gebelik süreci kapsamındaki randevu' },
    { ad: 'Sosyal Aktivite', renk: '#8e7bd4', simge: 'sahsi', aciklama: 'Arkadaş, aile ve sosyal etkinlikler' },
    { ad: 'Milli Gün', renk: '#d45447', simge: 'buyukelci', aciklama: 'Milli günler, kutlama ve anmalar' },
    { ad: 'Resepsiyon', renk: '#c29b55', simge: 'birlikte', aciklama: 'Resepsiyon ve resmi kabul programları' },
  ];
  // Geçmiş kayıtlardaki eski adlar okunurken çevrilir; kaynak E-Tablodaki satırlar yeniden yazılmaz.
  const YENI_ADLAR = Object.freeze({
      "Büyükelçi · dış program": "Büyükelçi / Dış Program",
      "Büyükelçiyle birlikte": "Yakın Koruma Görevi",
      "Elçiliğe ziyaretçi": "Elçilik Ziyareti",
      "Ataşelik görevi": "Ataşe Unvanıyla Katılım",
      "Şahsi plan": "Kişisel Plan",
      "Doktor randevusu": "Doktor Randevusu",
      "Gebelik · doktor": "Gebelik Kontrolü"
  });
  const ADLAR = KATEGORILER.map(k => k.ad);
  const norm = v => String(v || '').toLocaleLowerCase('tr-TR').normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/ı/g, 'i').trim();
  const kanonik = ad => Object.entries(YENI_ADLAR).find(([eski]) => norm(eski) === norm(ad))?.[1] || ad;
  const bul = ad => KATEGORILER.find(k => norm(k.ad) === norm(kanonik(ad)));

  const GEBELIK = /산부인과|임신|초음파|gebelik|hamile|kadın doğum|kadin dogum|jinekolog|ultrason|NIPT|prenatal|obstetri/i;
  const DOKTOR = /병원|의원|치과|약국|hastane|hospital|doktor|doctor|diş|dis hekim|dental|klinik|clinic|muayene|tahlil|check-?up/i;
  // Bizim büyükelçilik ya da rezidans (başka ülkenin "Lebanon Residence"ı değil)
  const ELCILIK_YER = /^(be|t\.?\s?c\.?\s?(seul\s)?b[uü]y[uü]kel[cç]ili[gğ]i|b[uü]y[uü]kel[cç]ilik|el[cç]ilik|embassy|turkish embassy|embassy of t[uü]rk|t[uü]rkiye b[uü]y[uü]kel[cç]ili[gğ]i|주한\s?튀르키예|튀르키예\s?대사관|대사관|residence|rezidans|konut)(\b|$)/i;
  const GOREV = /ataşe|atase|attach[eé]|knpa|smpa|polis|police|güvenlik|guvenlik|security|irtibat|liaison|emniyet|interpol|konsolosluk/i;
  const BUYUKELCI = /büyükelçi|buyukelci|ambassador|hanımefendi|hanimefendi/i;

  // Kaynağa ve metne göre kategori. kagit: sekreter listesi / program fotoğrafı (büyükelçinin programı)
  function sinifla({ title = '', place = '', who = '', note = '', kagit = false } = {}) {
    const metin = [title, place, who, note].join(' ');
    if (GEBELIK.test(metin)) return 'Gebelik Kontrolü';
    if (/resepsiyon|reception|cocktail reception/i.test(metin)) return 'Resepsiyon';
    if (/milli gün|millî gün|national day|ulusal gün/i.test(metin)) return 'Milli Gün';
    if (kagit) {
      // Hastane/klinik randevu kâğıdı (büyükelçi adı geçmiyorsa) kişinin kendi doktor randevusudur
      if (DOKTOR.test(metin) && !BUYUKELCI.test(metin) && /예약|진료|접수|randevu|appointment/i.test(metin)) return 'Doktor Randevusu';
      if (ELCILIK_YER.test(String(place).trim())) return 'Elçilik Ziyareti';
      return 'Büyükelçi / Dış Program';
    }
    if (DOKTOR.test(metin) && !BUYUKELCI.test(metin)) return 'Doktor Randevusu';
    if (GOREV.test(metin) || BUYUKELCI.test(metin) || ELCILIK_YER.test(String(place).trim())) return 'Ataşe Unvanıyla Katılım';
    return 'Kişisel Plan';
  }
  const kagitKaynak = kaynak => /sekreter|program|kağıt|kagit|fotoğraf|fotograf|ocr|belge/i.test(String(kaynak || '')) && !/elle/i.test(String(kaynak || ''));

  // Tabloda eski adla duran satırı yeni kategoriye çevir (yalnız görüntü; kullanıcı eklediği kategoriler korunur)
  const ESKI = new Set(['makam ziyareti', 'gorusme / toplanti', 'resepsiyon / ulusal gun', 'yemek', 'toren / etkinlik', 'saglik', 'ev / ozel', 'seyahat', 'diger',
    'kisisel', 'buyukelcilik', 'gebelik / bebek', 'aile', 'resmi islem', 'arac', 'egitim / kurs', 'spor / mac', 'ozel gun', '']);
  function guncelle(cat, satir = {}) {
    if (bul(cat)) return bul(cat).ad;
    if (!ESKI.has(norm(cat))) return cat;
    const n = norm(cat);
    if (n === 'gebelik / bebek') return 'Gebelik Kontrolü';
    return sinifla({ ...satir, kagit: kagitKaynak(satir.source) });
  }

  function hash(k) { let h = 0; for (const c of k) h = (h * 31 + c.charCodeAt(0)) % 360; return h; }
  function renk(cat) {
    const k = bul(cat); if (k) return k.renk;
    const n = norm(cat); return n ? `hsl(${hash(n)} 62% 58%)` : '#8d99a6';
  }
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  // Maçın organizasyonu → lig logosu (img/lig/*.png, şeffaf). Kullanıcı kendi logosunu atadıysa o.
  const ORGLAR = [
    { ad: 'Trendyol Süper Lig', spor: 'f', logo: 'img/lig/superlig.png' },
    { ad: 'UEFA Avrupa Ligi', spor: 'f', logo: 'img/lig/uel.png' },
    { ad: 'Türkiye Sigorta Basketbol Süper Ligi', spor: 'b', logo: 'img/lig/tbf.png' },
    { ad: 'EuroLeague', spor: 'b', logo: 'img/lig/euroleague.png' },
  ];
  function orgBul(org, sport) {
    const o = norm(org);
    if (/avrupa ligi|europa/.test(o)) return ORGLAR[1];
    if (/euroleague|euro league/.test(o)) return ORGLAR[3];
    if (sport === 'b' && (/super|bsl|sigorta|lig/.test(o) || !o)) return ORGLAR[2];
    if (/super ?lig|trendyol/.test(o)) return ORGLAR[0];
    return null;
  }
  function orgLogo(org, sport) {
    const k = orgBul(org, sport);
    return (k && root.TAMGA?.logoSecim?.al(k.ad, 'o')) || k?.logo || '';
  }
  // 3B simge; kullanıcı kategoriye kendi simgesini atadıysa o
  function simge(cat, { boyut = 30, sinif = 'takvim-simge', logo = '' } = {}) {
    const k = bul(cat);
    const src = logo || root.TAMGA?.logoSecim?.al(cat, 'k') || (k ? `img/takvim/${k.simge}.png` : '');
    if (!src) return `<span class="takvim-kat-nokta" style="--kat:${renk(cat)}" aria-hidden="true"></span>`;
    return `<img class="${sinif}" src="${esc(src)}" width="${boyut}" height="${boyut}" alt="" loading="lazy" decoding="async" title="${esc(cat)}">`;
  }

  const api = { orgLogo, orgBul, ORGLAR, KATEGORILER, ADLAR, YENI_ADLAR, kanonik, sinifla, kagitKaynak, guncelle, renk, simge, bul, norm };
  root.TAMGA ||= {};
  root.TAMGA.takvimKat = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
