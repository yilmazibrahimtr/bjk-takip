/* TAMGA · YURT kariyer görünümü
   Rütbe apoletleri, o tarihteki rütbe, görev yerleri ve yurt dışı / özel görevlerin
   birleşik listesi. Kişisel veri içermez; kayıtlar şifreli arşivden gelir. */
(function (root) {
  'use strict';
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const norm = v => String(v || '').toLocaleLowerCase('tr').normalize('NFD').replace(/\p{Diacritic}/gu, '').replace(/ı/g, 'i').replace(/\s+/g, ' ').trim();

  // Tarih sıralama anahtarı: 2024, 2024-07, 2024-07-15, 15.07.2024
  function sk(v) {
    const t = String(v || '').trim();
    let m = /^(\d{4})(?:-(\d{1,2}))?(?:-(\d{1,2}))?/.exec(t);
    if (m) return +m[1] * 10000 + (+m[2] || 1) * 100 + (+m[3] || 1);
    m = /^(\d{1,2})[./](\d{1,2})[./](\d{4})$/.exec(t);
    if (m) return +m[3] * 10000 + +m[2] * 100 + +m[1];
    m = /^(\d{1,2})[./](\d{4})$/.exec(t);
    return m ? +m[2] * 10000 + +m[1] * 100 + 1 : 0;
  }
  const AY = ['Oca', 'Şub', 'Mar', 'Nis', 'May', 'Haz', 'Tem', 'Ağu', 'Eyl', 'Eki', 'Kas', 'Ara'];
  function tarihYaz(v) {
    const n = sk(v); if (!n) return '';
    const y = Math.floor(n / 10000), a = Math.floor(n / 100) % 100, g = n % 100;
    const s = String(v);
    if (/^\d{4}$/.test(s.trim())) return String(y);
    if (/^\d{4}-\d{1,2}$/.test(s.trim()) || /^\d{1,2}[./]\d{4}$/.test(s.trim())) return `${AY[a - 1]} ${y}`;
    return `${g} ${AY[a - 1]} ${y}`;
  }
  // Atamalarda bitiş yoksa “devam”; program, toplantı ve eğitimlerde yalnız başlangıç
  const donem = (v, tek) => { const a = tarihYaz(v.date), b = v.end ? tarihYaz(v.end) : ''; return !a ? b : b === a || (tek && !b) ? a : `${a} – ${b || 'devam'}`; };
  function sure(v) {
    const a = sk(v.date); if (!a) return '';
    const now = new Date(), b = v.end ? sk(v.end) : now.getFullYear() * 10000 + (now.getMonth() + 1) * 100 + now.getDate();
    const ay = (Math.floor(b / 10000) - Math.floor(a / 10000)) * 12 + (Math.floor(b / 100) % 100 - Math.floor(a / 100) % 100) - (b % 100 < a % 100 ? 1 : 0);
    if (ay < 1) return '';
    const y = Math.floor(ay / 12), k = ay % 12;
    return [y ? `${y} yıl` : '', k ? `${k} ay` : ''].filter(Boolean).join(' ');
  }

  // Rütbe → apolet görseli (img/rutbe/*.png, şeffaf zemin)
  const RUTBE = [['komiser yardimcisi', 'komiser-yardimcisi'], ['baskomiser', 'baskomiser'], ['emniyet amiri', 'emniyet-amiri'], ['komiser', 'komiser']];
  function rutbeGorsel(title) {
    const t = norm(title).replace(/\./g, '');
    const hit = RUTBE.find(([k]) => t.includes(k) || t.replace(/\s/g, '').includes(k.replace(/\s/g, '')));
    return hit ? `img/rutbe/${hit[1]}.png` : '';
  }
  const apolet = (title, cls = 'kg-apolet') => {
    const src = rutbeGorsel(title);
    return src ? `<img class="${cls}" src="${src}" alt="${esc(title)} apoleti" width="60" height="112" loading="lazy" decoding="async">`
      : `<span class="${cls} kg-apolet-bos" aria-hidden="true">★</span>`;
  };

  // Okul logoları: kullanıcının atadığı (şifreli arşiv) ya da bilinen kurum logosu; yoksa genel kep simgesi
  const OKUL = [[/hacettepe/i, 'img/okul/hacettepe.png'], [/polis akademi|police academy|emniyet akademi/i, 'img/okul/polis-akademisi.png']];
  function okulLogo(title) {
    const ozel = root.TAMGA?.logoSecim?.al(title, 'e');
    return ozel || (OKUL.find(([re]) => re.test(String(title || ''))) || [])[1] || 'img/yurt/ogrenim.webp';
  }
  const okulImg = (title, cls = 'kg-okul') => `<img class="${cls}" src="${esc(okulLogo(title))}" alt="" width="44" height="44" loading="lazy" decoding="async">`;

  // Belirli tarihteki rütbe (o tarihte ya da önce alınan son rütbe)
  function rutbeTarihte(date, rutbeler) {
    const t = sk(date); if (!t) return '';
    const once = (rutbeler || []).filter(r => r.title && sk(r.date) && sk(r.date) <= t).sort((a, b) => sk(b.date) - sk(a.date));
    return once[0]?.title || '';
  }

  // Görev süresince taşınan rütbeler: başlangıçtaki rütbe + görev bitmeden alınan terfiler (eskiden yeniye)
  function rutbelerDonemde(v, rutbeler) {
    const bas = sk(v.date); if (!bas) return [];
    const bit = v.end ? sk(v.end) : 99999999;
    const list = (rutbeler || []).filter(r => r.title && sk(r.date)).sort((a, b) => sk(a.date) - sk(b.date));
    const ilk = rutbeTarihte(v.date, list);
    const out = ilk ? [list.filter(r => r.title === ilk).slice(-1)[0]] : [];
    list.filter(r => sk(r.date) > bas && sk(r.date) <= bit).forEach(r => { if (!out.some(x => x.title === r.title)) out.push(r); });
    return out;
  }
  const rutbeSerisi = (v, rutbeler) => rutbelerDonemde(v, rutbeler).map(r => r.title).join(' → ');
  function apoletSerisi(v, rutbeler, cls = 'kg-apolet kg-apolet-kucuk') {
    const r = rutbelerDonemde(v, rutbeler);
    return r.length ? `<span class="kg-apoletler">${r.map(x => apolet(x.title, cls)).join('')}</span>` : '';
  }

  const YURT_DISI = /yurt ?d[iı][sş][iı]|b[uü]y[uü]kel[cç]ilik|ata[sş]e|irtibat|konsolos|misyon|embassy|attach[eé]|liaison/i;
  const TR_SEHIR = /(t[uü]rkiye|ankara|[iİ]stanbul|izmir|[iİ]zmir|sakarya|i[gğ]d[iı]r|konya|ak[sş]ehir|antalya|bursa|erzurum|trabzon|adana|gaziantep|diyarbak[iı]r|samsun|kocaeli|eski[sş]ehir|kayseri|mersin|van)/i;
  const yurtDisiMi = v => /yurt dışı/i.test(v.kind || '') || YURT_DISI.test([v.title, v.institution, v.unit].join(' ')) || (v.place && !TR_SEHIR.test(v.place) && /,|\b(seul|seoul|zagreb|sofya|sofia|tiran|saraybosna|belgrad|bükreş|priştine|podgorica|viyana|brüksel|lahey)\b/i.test(v.place));

  // Görev yerleri: Görev yerleri kayıtları + görev/atama kayıtlarından türetilen yerler (aynı yer tek kart)
  function gorevYerleri(D) {
    const map = new Map();
    const anahtar = v => norm(v.place || v.title || '') + '|' + norm(v.institution || '').split(' ').slice(0, 3).join(' ');
    const ekle = (v, kaynak) => {
      const yer = kaynak === 'yerler' ? v.title : (v.place || v.institution || '');
      if (!yer) return;
      const k = kaynak === 'yerler' ? norm(v.title) + '|' + norm(v.institution || '').split(' ').slice(0, 3).join(' ') : anahtar(v);
      const var_ = [...map.values()].find(x => x.k === k || (norm(x.yer) === norm(yer) && (!x.kurum || !v.institution || norm(x.kurum).includes(norm(v.institution).split(' ')[0]) || norm(v.institution).includes(norm(x.kurum).split(' ')[0]))));
      const unvan = kaynak === 'yerler' ? v.role : v.title;
      if (var_) {
        if (unvan && !var_.unvanlar.includes(unvan)) var_.unvanlar.push(unvan);
        if (!var_.kurum && v.institution) var_.kurum = v.institution;
        if (sk(v.date) && (!sk(var_.date) || sk(v.date) < sk(var_.date))) var_.date = v.date;
        if (!v.end) var_.acik = true; else if (!var_.acik && sk(v.end) > sk(var_.end)) var_.end = v.end;
        return;
      }
      map.set(k + map.size, { k, yer, kurum: v.institution || '', unvanlar: unvan ? [unvan] : [], date: v.date || '', end: v.end || '', acik: !v.end, yurtDisi: yurtDisiMi(v), not: v.note || '', birim: v.unit || '' });
    };
    (D.yerler || []).forEach(v => ekle(v, 'yerler'));
    (D.meslek || []).filter(v => !/terfi/i.test(v.kind || '')).forEach(v => ekle(v, 'meslek'));
    return [...map.values()].map(x => ({ ...x, end: x.acik ? '' : x.end })).sort((a, b) => sk(b.date) - sk(a.date));
  }

  // Yurt dışı ve özel görevler: yurt dışı atamalar + program/toplantı + verdiğim eğitimler + koordinatörlük
  function yurtDisiGorevler(D) {
    const out = [];
    (D.meslek || []).filter(yurtDisiMi).forEach(v => out.push({ tur: 'Yurt dışı görev', renk: 'gorev', title: v.title, yer: v.place || v.institution, kurum: v.institution, date: v.date, end: v.end }));
    (D.gorevler || []).forEach(v => out.push({ tur: /toplant|konferans|seminer/i.test(v.kind || '') ? 'Toplantı' : v.kind || 'Özel görev', renk: /toplant|konferans|seminer/i.test(v.kind || '') ? 'toplanti' : 'ozel', title: v.title, yer: v.place, kurum: v.org, date: v.date, end: v.end }));
    (D.toplantilar || []).filter(v => v.seyirId || yurtDisiMi(v)).forEach(v => out.push({ tur: /konferans|seminer/i.test(v.kind || '') ? 'Konferans' : 'Toplantı', renk: 'toplanti', title: v.title, yer: v.place, kurum: v.org || v.kapsam, date: v.date, end: v.end }));
    (D.egitimler || []).filter(v => v.seyirId).forEach(v => out.push({ tur: 'Eğitim aldım', renk: 'egitim', title: v.title, yer: v.place, kurum: v.org || v.kapsam, date: v.date, end: v.end }));
    (D.verdigim || []).forEach(v => out.push({ tur: 'Eğitim verdim', renk: 'egitim', title: v.title, yer: v.place, kurum: v.kapsam || v.org, kime: v.audience, date: v.date, end: v.end }));
    (D.koordinator || []).forEach(v => out.push({ tur: 'Koordinatörlük', renk: 'koord', title: v.title, yer: v.place, kurum: v.org, kime: v.audience, date: v.date, end: v.end }));
    const gor = new Set();
    return out.filter(x => { const k = norm(x.title) + sk(x.date); if (gor.has(k)) return false; gor.add(k); return true; }).sort((a, b) => sk(b.date) - sk(a.date));
  }

  // Kayıt kartının özet satırı (recordList başlığında)
  function ozet(id, v, D) {
    const sat = (...a) => a.filter(([, x]) => x).map(([e, x]) => e ? `<span><em>${esc(e)}</em> ${esc(x)}</span>` : `<span>${esc(x)}</span>`).join('');
    // 2.22: mesleğe başlangıç rütbesi (en eski kayıt) terfi değil, ilk atamadır
    if (id === 'rutbe') return { gorsel: apolet(v.title), b: v.title, alt: sat([ilkAtama(v, D) ? 'İlk atama' : 'Terfi', tarihYaz(v.date)]) };
    if (id === 'meslek') {
      const seri = rutbeSerisi(v, D?.rutbe);
      return { gorsel: apoletSerisi(v, D?.rutbe), b: v.title, alt: sat([seri.includes('→') ? 'Rütbeler' : 'Rütbe', seri], ['Görev yeri', [v.institution, v.unit, v.place].filter(Boolean).join(' · ')], ['', donem(v)]) };
    }
    if (id === 'yerler') return { b: v.title, alt: sat(['', v.institution], ['Unvan', v.role], ['', donem(v)]) };
    if (id === 'gorevler') return { b: v.title, alt: sat(['Nerede', v.place], ['Kapsam', v.org], ['', v.kind], ['', donem(v, true)]) };
    if (id === 'egitimler') return { b: v.title, alt: sat(['Kimden', v.org], ['Kapsam', v.kapsam], ['Nerede', v.place], ['', donem(v, true)]) };
    if (id === 'verdigim') return { b: v.title, alt: sat(['Kime', v.audience], ['Nerede', v.place], ['Kapsam', v.kapsam || v.org], ['', donem(v, true)]) };
    if (id === 'toplantilar') return { b: v.title, alt: sat(['Düzenleyen', v.org], ['Nerede', v.place], ['Kapsam', v.kapsam], ['Rol', v.rol], ['', donem(v, true)]) };
    if (id === 'koordinator') return { b: v.title, alt: sat(['Kime', v.audience], ['Nerede', v.place], ['Kapsam', v.org], ['', donem(v, true)]) };
    if (id === 'ogrenim') return { gorsel: okulImg(v.title), b: v.title, alt: sat(['', [v.level, v.dept].filter(Boolean).join(' · ')], ['Nerede', v.place], ['', donem(v)]) };
    return null;
  }

  // Bölüm üstü görünümler
  function ilkAtama(v, D) {
    const list = (D?.rutbe || []).filter(r => r.title && r.date);
    return list.length > 0 && list.every(r => sk(r.date) >= sk(v.date));
  }
  function rutbeMerdiveni(D) {
    const list = [...(D.rutbe || [])].filter(v => v.title).sort((a, b) => sk(a.date) - sk(b.date));
    if (!list.length) return '';
    return `<div class="kg-merdiven" role="list">${list.map((v, i) => `<div class="kg-basamak${i === list.length - 1 ? ' kg-simdi' : ''}" role="listitem">${apolet(v.title)}<b>${esc(v.title)}</b><small>${i === 0 ? 'İlk atama · ' : ''}${esc(tarihYaz(v.date))}</small>${i === list.length - 1 ? '<i>Bugün</i>' : ''}</div>`).join('')}</div>`;
  }
  function yerlerGorunumu(D) {
    const yerler = gorevYerleri(D);
    if (!yerler.length) return '';
    return `<div class="kg-yerler">${yerler.map(y => {
      const seri = rutbelerDonemde(y, D.rutbe), [sehir, ulke] = String(y.yer).split(/,\s*/);
      return `<article class="kg-yer${y.yurtDisi ? ' kg-yd' : ''}${y.acik ? ' kg-acik' : ''}">
      <header><span class="kg-yer-rozet">${y.acik ? 'Görevde' : y.yurtDisi ? 'Yurt dışı' : 'Yurt içi'}</span>${seri.length ? `<span class="kg-apoletler">${seri.map(r => apolet(r.title, 'kg-apolet kg-apolet-mini')).join('')}</span>` : ''}</header>
      <h4>${esc(sehir)}${ulke ? `<small>${esc(ulke)}</small>` : ''}</h4>
      ${y.kurum && norm(y.kurum) !== norm(y.yer) ? `<p class="kg-yer-kurum">${esc(y.kurum)}${y.birim ? ' · ' + esc(y.birim) : ''}</p>` : ''}
      ${y.unvanlar.length ? `<p class="kg-unvan">${y.unvanlar.map(esc).join('<br>')}</p>` : ''}
      ${seri.length ? `<p class="kg-yer-rutbe">${seri.map(r => esc(r.title)).join(' → ')}</p>` : ''}
      <footer><span>${esc(donem(y))}</span>${sure(y) ? `<b>${esc(sure(y))}</b>` : ''}</footer></article>`;
    }).join('')}</div>`;
  }
  function yurtDisiGorunumu(D) {
    const list = yurtDisiGorevler(D);
    if (!list.length) return '';
    return `<div class="kg-yd-liste">${list.map(x => `<div class="kg-yd-satir kg-${x.renk}"><span class="kg-tur">${esc(x.tur)}</span><b>${esc(x.title)}</b>
      <small>${[x.yer && `📍 ${esc(x.yer)}`, x.kime && `Kime: ${esc(x.kime)}`, x.kurum && esc(x.kurum), esc(donem(x, x.tur !== 'Yurt dışı görev'))].filter(Boolean).join(' · ')}</small></div>`).join('')}</div>`;
  }
  // Katıldığım toplantılar: kendi kayıtları + Yurt dışı ve özel görevlerdeki toplantı/konferans türleri
  function toplantilar(D) {
    const list = [...(D.toplantilar || []).map(v => ({ ...v, kaynak: v.seyirId ? 'SEYİR' : '' })),
      ...(D.gorevler || []).filter(v => /toplant|konferans|seminer/i.test(v.kind || '')).map(v => ({ ...v, kaynak: 'Yurt dışı görevler' }))];
    const gor = new Set();
    return list.filter(v => { const k = norm(v.title) + sk(v.date); if (gor.has(k)) return false; gor.add(k); return true; }).sort((a, b) => sk(b.date) - sk(a.date));
  }
  function toplantiGorunumu(D) {
    const list = toplantilar(D);
    if (!list.length) return '';
    return `<div class="kg-yd-liste">${list.map(v => `<div class="kg-yd-satir kg-toplanti"><span class="kg-tur">${esc(/konferans|seminer/i.test(v.kind || '') ? 'Konferans' : 'Toplantı')}${v.rol ? ' · ' + esc(v.rol) : ''}</span><b>${esc(v.title)}</b>
      <small>${[v.place && `📍 ${esc(v.place)}`, v.org && esc(v.org), v.kapsam && esc(v.kapsam), esc(donem(v, true)), v.kaynak && esc(v.kaynak)].filter(Boolean).join(' · ')}</small></div>`).join('')}</div>`;
  }
  function ogrenimGorunumu(D) {
    const list = (D.ogrenim || []).filter(v => v.title);
    if (!list.length || !root.TAMGA?.logoSecim) return '';
    return `<details class="card kg-okul-ayar"><summary>Okul logolarını düzenle</summary><p class="small mute">Logosu olmayan okula kendi şeffaf PNG’ni ata; Öğrenim kartlarında ve kariyer çizelgesinde görünür.</p>
      ${[...new Set(list.map(v => v.title))].map(t => root.TAMGA.logoSecim.satir(t, 'e', okulLogo(t))).join('')}</details>`;
  }
  function ust(id, D) {
    if (id === 'ogrenim') return ogrenimGorunumu(D);
    if (id === 'toplantilar') return toplantiGorunumu(D);
    if (id === 'rutbe') return rutbeMerdiveni(D);
    if (id === 'yerler') return yerlerGorunumu(D);
    if (id === 'gorevler') return yurtDisiGorunumu(D);
    return '';
  }

  // Yaşam akışı satırı için ek ayrıntı
  function akisAyrinti(scope, v, D) {
    const id = String(scope || '').replace('kunye/', ''), e = (l, x) => x ? (l ? `${l}: ${x}` : x) : '';
    const yer = [v.institution, v.unit, v.place].filter(Boolean).join(', ');
    const seri = id === 'meslek' ? rutbeSerisi(v, D?.rutbe) : '';
    const p = id === 'meslek' ? [e(seri.includes('→') ? 'Rütbeler' : 'Rütbe', seri), e('Görev yeri', yer)]
      : id === 'yerler' ? [e('', v.institution), e('Unvan', v.role)]
      : id === 'egitimler' ? [e('Kimden', v.org), e('Kapsam', v.kapsam), e('Nerede', v.place)]
      : id === 'verdigim' ? [e('Kime', v.audience), e('Nerede', v.place), e('Kapsam', v.kapsam || v.org)]
      : id === 'toplantilar' ? [e('Düzenleyen', v.org), e('Nerede', v.place), e('Kapsam', v.kapsam), e('Rol', v.rol)]
      : id === 'koordinator' ? [e('Kime', v.audience), e('Nerede', v.place), e('Kapsam', v.org)]
      : id === 'gorevler' ? [e('Nerede', v.place), e('Kapsam', v.org), e('', v.kind)] : [];
    return p.filter(Boolean).join(' · ');
  }

  const api = { okulLogo, toplantilar, rutbelerDonemde, rutbeSerisi, sk, tarihYaz, donem, sure, rutbeGorsel, apolet, rutbeTarihte, yurtDisiMi, gorevYerleri, yurtDisiGorevler, ozet, ust, akisAyrinti };
  root.TAMGA ||= {};
  root.TAMGA.kunyeGorunum = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
