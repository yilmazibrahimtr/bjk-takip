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

  // Belirli tarihteki rütbe (o tarihte ya da önce alınan son rütbe)
  function rutbeTarihte(date, rutbeler) {
    const t = sk(date); if (!t) return '';
    const once = (rutbeler || []).filter(r => r.title && sk(r.date) && sk(r.date) <= t).sort((a, b) => sk(b.date) - sk(a.date));
    return once[0]?.title || '';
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
      map.set(k + map.size, { k, yer, kurum: v.institution || '', unvanlar: unvan ? [unvan] : [], date: v.date || '', end: v.end || '', acik: !v.end, yurtDisi: yurtDisiMi(v), not: v.note || '' });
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
    (D.verdigim || []).forEach(v => out.push({ tur: 'Eğitim verdim', renk: 'egitim', title: v.title, yer: v.place, kurum: v.kapsam || v.org, kime: v.audience, date: v.date, end: v.end }));
    (D.koordinator || []).forEach(v => out.push({ tur: 'Koordinatörlük', renk: 'koord', title: v.title, yer: v.place, kurum: v.org, kime: v.audience, date: v.date, end: v.end }));
    const gor = new Set();
    return out.filter(x => { const k = norm(x.title) + sk(x.date); if (gor.has(k)) return false; gor.add(k); return true; }).sort((a, b) => sk(b.date) - sk(a.date));
  }

  // Kayıt kartının özet satırı (recordList başlığında)
  function ozet(id, v, D) {
    const sat = (...a) => a.filter(([, x]) => x).map(([e, x]) => e ? `<span><em>${esc(e)}</em> ${esc(x)}</span>` : `<span>${esc(x)}</span>`).join('');
    if (id === 'rutbe') return { gorsel: apolet(v.title), b: v.title, alt: sat(['Terfi', tarihYaz(v.date)]) };
    if (id === 'meslek') {
      const rutbe = rutbeTarihte(v.date, D?.rutbe);
      return { gorsel: rutbe ? apolet(rutbe, 'kg-apolet kg-apolet-kucuk') : '', b: v.title, alt: sat(['Rütbe', rutbe], ['Görev yeri', [v.institution, v.unit, v.place].filter(Boolean).join(' · ')], ['', donem(v)]) };
    }
    if (id === 'yerler') return { b: v.title, alt: sat(['', v.institution], ['Unvan', v.role], ['', donem(v)]) };
    if (id === 'gorevler') return { b: v.title, alt: sat(['Nerede', v.place], ['Kapsam', v.org], ['', v.kind], ['', donem(v, true)]) };
    if (id === 'egitimler') return { b: v.title, alt: sat(['Kimden', v.org], ['Kapsam', v.kapsam], ['Nerede', v.place], ['', donem(v, true)]) };
    if (id === 'verdigim') return { b: v.title, alt: sat(['Kime', v.audience], ['Nerede', v.place], ['Kapsam', v.kapsam || v.org], ['', donem(v, true)]) };
    if (id === 'koordinator') return { b: v.title, alt: sat(['Kime', v.audience], ['Nerede', v.place], ['Kapsam', v.org], ['', donem(v, true)]) };
    if (id === 'ogrenim') return { b: v.title, alt: sat(['', [v.level, v.dept].filter(Boolean).join(' · ')], ['Nerede', v.place], ['', donem(v)]) };
    return null;
  }

  // Bölüm üstü görünümler
  function rutbeMerdiveni(D) {
    const list = [...(D.rutbe || [])].filter(v => v.title).sort((a, b) => sk(a.date) - sk(b.date));
    if (!list.length) return '';
    return `<div class="kg-merdiven" role="list">${list.map((v, i) => `<div class="kg-basamak${i === list.length - 1 ? ' kg-simdi' : ''}" role="listitem">${apolet(v.title)}<b>${esc(v.title)}</b><small>${esc(tarihYaz(v.date))}</small>${i === list.length - 1 ? '<i>Bugün</i>' : ''}</div>`).join('')}</div>`;
  }
  function yerlerGorunumu(D) {
    const yerler = gorevYerleri(D);
    if (!yerler.length) return '';
    return `<div class="kg-yerler">${yerler.map(y => `<div class="card kg-yer${y.yurtDisi ? ' kg-yd' : ''}${y.acik ? ' kg-acik' : ''}">
      <div><b>${esc(y.yer)}</b>${y.kurum && norm(y.kurum) !== norm(y.yer) ? `<small>${esc(y.kurum)}</small>` : ''}</div>
      ${y.unvanlar.length ? `<span class="kg-unvan">${y.unvanlar.map(esc).join(' · ')}</span>` : ''}
      <small class="mute">${esc(donem(y))}${sure(y) ? ' · ' + esc(sure(y)) : ''}${y.yurtDisi ? ' · yurt dışı' : ''}</small></div>`).join('')}</div>`;
  }
  function yurtDisiGorunumu(D) {
    const list = yurtDisiGorevler(D);
    if (!list.length) return '';
    return `<div class="kg-yd-liste">${list.map(x => `<div class="kg-yd-satir kg-${x.renk}"><span class="kg-tur">${esc(x.tur)}</span><b>${esc(x.title)}</b>
      <small>${[x.yer && `📍 ${esc(x.yer)}`, x.kime && `Kime: ${esc(x.kime)}`, x.kurum && esc(x.kurum), esc(donem(x, x.tur !== 'Yurt dışı görev'))].filter(Boolean).join(' · ')}</small></div>`).join('')}</div>`;
  }
  function ust(id, D) {
    if (id === 'rutbe') return rutbeMerdiveni(D);
    if (id === 'yerler') return yerlerGorunumu(D);
    if (id === 'gorevler') return yurtDisiGorunumu(D);
    return '';
  }

  // Yaşam akışı satırı için ek ayrıntı
  function akisAyrinti(scope, v, D) {
    const id = String(scope || '').replace('kunye/', ''), e = (l, x) => x ? (l ? `${l}: ${x}` : x) : '';
    const yer = [v.institution, v.unit, v.place].filter(Boolean).join(', ');
    const p = id === 'meslek' ? [e('Rütbe', rutbeTarihte(v.date, D?.rutbe)), e('Görev yeri', yer)]
      : id === 'yerler' ? [e('', v.institution), e('Unvan', v.role)]
      : id === 'egitimler' ? [e('Kimden', v.org), e('Kapsam', v.kapsam), e('Nerede', v.place)]
      : id === 'verdigim' ? [e('Kime', v.audience), e('Nerede', v.place), e('Kapsam', v.kapsam || v.org)]
      : id === 'koordinator' ? [e('Kime', v.audience), e('Nerede', v.place), e('Kapsam', v.org)]
      : id === 'gorevler' ? [e('Nerede', v.place), e('Kapsam', v.org), e('', v.kind)] : [];
    return p.filter(Boolean).join(' · ');
  }

  const api = { sk, tarihYaz, donem, sure, rutbeGorsel, apolet, rutbeTarihte, yurtDisiMi, gorevYerleri, yurtDisiGorevler, ozet, ust, akisAyrinti };
  root.TAMGA ||= {};
  root.TAMGA.kunyeGorunum = api;
  if (typeof module === 'object' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
