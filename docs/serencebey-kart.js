/* SERENCEBEY istatistik kartları (2.70): mevki + turnuva bazlı, alan alan gruplu.
   Hesap kuralları: gol/asist toplam; sayımlar "90 dk başı" (toplam süre/90);
   koşu verisi olan maçların süresiyle; yüzdeler isabetli/toplam;
   bitiricilik = gol/toplam şut, xG verimi = gol/xG. Eksik veride "–". */
(function (root) {
  'use strict';
  const n1 = (v, d = 1) => v == null || !isFinite(v) ? '–' : (+v).toLocaleString('tr-TR', { minimumFractionDigits: d, maximumFractionDigits: d });
  const n0 = v => v == null || !isFinite(v) ? '–' : Math.round(v).toLocaleString('tr-TR');
  const pc = v => v == null || !isFinite(v) ? '–' : '%' + Math.round(v * 100);
  const ratio = (a, b) => b ? a / b : null;

  function mevkiF(pos) {
    const p = String(pos || '').trim().toUpperCase();
    if (/^GK/.test(p)) return 'Kaleci';
    if (/^(LB|RB|LWB|RWB)/.test(p)) return 'Bek';
    if (/^(RCB|LCB|CB)/.test(p)) return 'Stoper';
    if (/^(LW|RW|LM|RM)/.test(p)) return 'Kanat';
    if (/^(ST|CF|FW)/.test(p)) return 'Forvet';
    return 'Orta saha';
  }
  function mevkiB(pos) {
    const m = /\(([1-5])\)/.exec(String(pos || ''));
    if (m) return m[1] + ' numara';
    const p = String(pos || '').toLowerCase();
    if (/point|guard \(1\)/.test(p)) return '1 numara';
    if (/shooting/.test(p)) return '2 numara';
    if (/small/.test(p)) return '3 numara';
    if (/power/.test(p)) return '4 numara';
    if (/center|centre/.test(p)) return '5 numara';
    return null;
  }
  const MEVKI_B_AD = { '1 numara': 'Oyun Kurucu', '2 numara': 'Şutör Gard', '3 numara': 'Kısa Forvet', '4 numara': 'Uzun Forvet', '5 numara': 'Pivot' };
  function mevkiBAd(pos) { const m = mevkiB(pos); return m ? MEVKI_B_AD[m] : null; }
  // 2.74: mevki kısaltmaları (filtre çipleri ve başlık rozeti).
  function mevkiFKisaltma(pos) {
    const p = String(pos || '').trim().toUpperCase();
    if (/^GK/.test(p)) return 'GK';
    if (/^(RCB|LCB|CB)/.test(p)) return 'CB';
    if (/^(LB|LWB)/.test(p)) return 'LB';
    if (/^(RB|RWB)/.test(p)) return 'RB';
    if (/^(DMD|DM|CDM|CMD|CM)/.test(p)) return 'CMD';
    if (/^(AMD|CAM|AM)/.test(p)) return 'AMD';
    if (/^(LW|LM)/.test(p)) return 'LW';
    if (/^(RW|RM)/.test(p)) return 'RW';
    if (/^(ST|CF|FW)/.test(p)) return 'ST';
    return 'CMD';
  }
  const MEVKI_B_KISALTMA = { '1 numara': 'PG', '2 numara': 'SG', '3 numara': 'SF', '4 numara': 'PF', '5 numara': 'C' };
  function mevkiBKisaltma(pos) { const m = mevkiB(pos); return m ? MEVKI_B_KISALTMA[m] : null; }

  // 2.75: mevki bazlı istatistik sıralaması. Etiketler uygulama/widget arasında
  // küçük farklarla yazılabildiği için anahtar sadeleştirilir (parantez eki atılır,
  // 2P/3P/FT basketbol yazımları widget etiketleriyle eşlenir).
  function siraAnahtar(etiket) {
    return String(etiket || '').toLocaleLowerCase('tr')
      .replace(/\s*\([^)]*\)\s*$/, '')
      .replace(/^2p /, '2 sayı ').replace(/^3p /, '3 sayı ')
      .replace(/^ft /, 'serbest atış ').trim();
  }
  // groups: [[başlık, [[değer, etiket], ...]], ...]; sira: etiket listesi.
  // Sıralı alanlar öne gelir (grup başlığı ardışık aynı grupta bir kez), bilinmeyenler sonda.
  function sirala(groups, sira) {
    if (!Array.isArray(sira) || !sira.length) return groups;
    const duz = groups.flatMap(([title, stats]) => stats.map(([v, l]) => ({ title, v, l })));
    const yer = new Map(sira.map((l, i) => [siraAnahtar(l), i]));
    const sirali = duz.map((x, i) => ({ ...x, i }))
      .sort((a, b) => (yer.get(siraAnahtar(a.l)) ?? 1e6 + a.i) - (yer.get(siraAnahtar(b.l)) ?? 1e6 + b.i));
    const sonuc = [];
    for (const x of sirali) {
      const son = sonuc[sonuc.length - 1];
      if (son && son[0] === x.title) son[1].push([x.v, x.l]);
      else sonuc.push([x.title, [[x.v, x.l]]]);
    }
    return sonuc;
  }

  // rows: [{org, status, s:{...}, conceded}] yalnız süre alanlar
  function futbolOyuncu(rows, mevki) {
    const played = rows.filter(r => (+r.s['Dakika'] || 0) > 0);
    const sum = k => played.reduce((t, r) => t + (+r.s[k] || 0), 0);
    const has = k => played.some(r => r.s[k] != null);
    const mins = sum('Dakika'), eq = mins / 90;
    const per90 = k => eq && has(k) ? sum(k) / eq : null;
    const rated = played.filter(r => r.s['Maç puanı (kaynağa göre)'] != null);
    const rating = rated.length ? rated.reduce((t, r) => t + r.s['Maç puanı (kaynağa göre)'], 0) / rated.length : null;
    const starts = played.filter(r => /ilk 11/i.test(String(r.status || '').toLocaleLowerCase('tr'))).length;
    const cards = k => played.filter(r => r.s[k] != null && String(r.s[k]).trim() !== '').length;
    const runRows = played.filter(r => r.s['Koşu Mesafesi (km)'] != null);
    const runKm = runRows.reduce((t, r) => t + (+r.s['Koşu Mesafesi (km)'] || 0), 0);
    const runMins = runRows.reduce((t, r) => t + (+r.s['Dakika'] || 0), 0);
    const run = runMins ? runKm / (runMins / 90) : null;
    const speed = has('Maksimum Hız (km/sa)') ? Math.max(...played.map(r => +r.s['Maksimum Hız (km/sa)'] || 0)) : null;
    const genel = [[n0(played.length), 'Maç sayısı'], [n0(starts), 'İlk 11'], [n0(mins), 'Dakika'], [n1(rating, 2), 'Maç başı puan']];
    const golAsist = [[n0(sum('Gol')), 'Gol'], [n0(sum('Asist')), 'Asist']];
    const pas = [
      [pc(ratio(sum('İsabetli Pas'), sum('Toplam pas'))), 'Pas isabeti'],
      [pc(ratio(sum('İsabetli uzun pas'), sum('Uzun pas sayısı'))), 'Uzun pas isabeti'],
    ];
    const savunma = [
      [n1(per90('Top çalma müdahalesi'), 2), '90 dk başı top çalma'],
      [n1(per90('Pas Arası'), 2), '90 dk başı pas arası'],
      [n1(per90('Top kazanma'), 2), '90 dk başı top kazanma'],
      [n1(per90('Savunmada engellenen şut'), 2), '90 dk başı engellenen şut'],
    ];
    const mucadele = [
      [pc(ratio(sum('Kazanılan hava topu'), sum('Toplam hava mücadelesi'))), 'Hava topu kazanma'],
      [pc(ratio(sum('Kazanılan zemin mücadelesi'), sum('Toplam zemin mücadelesi'))), 'Zemin mücadelesi'],
    ];
    const fiziksel = [
      [run == null ? '–' : n1(run, 2) + ' km', '90 dk başı koşu'],
      [speed == null ? '–' : n1(speed) + ' km/sa', 'Maks. hız'],
    ];
    const disiplin = [[n0(cards('Sarı kart (dk)')), 'Sarı kart'], [n0(cards('Kırmızı kart (dk)')), 'Kırmızı kart']];
    if (mevki === 'Kaleci') {
      const saves = sum('Kurtarış sayısı'), box = sum('Ceza sahası içinden şut kurtarışı');
      const conceded = played.reduce((t, r) => t + (+r.conceded || 0), 0);
      const clean = played.filter(r => r.conceded === 0).length;
      return [
        ['Genel', genel],
        ['Kaleci', [
          [pc(ratio(saves, saves + conceded)), 'Kurtarış yüzdesi'],
          [pc(ratio(box, saves)), 'Ceza sahası içi kurtarış (kurtarışların payı)'],
          [has('Karşılaşılan x GOT') ? n1(sum('Karşılaşılan x GOT'), 2) : '–', 'Karşılaşılan xGOT'],
          [has('Engellenen Gol') ? n1(sum('Engellenen Gol'), 2) : '–', 'Engellenen gol'],
          [n0(clean), 'Gol yemediği maç'],
        ]],
        ['Pas', pas],
      ];
    }
    if (mevki === 'Stoper' || mevki === 'Bek') {
      const groups = [
        ['Genel', genel],
        ['Hücum', golAsist],
        ['Pas', mevki === 'Bek' ? [...pas, [pc(ratio(sum('İsabetli orta'), sum('Orta sayısı'))), 'Orta isabeti']] : pas],
        ['Savunma', savunma],
        ['Mücadele', mucadele],
        ['Fiziksel', fiziksel],
        ['Disiplin', disiplin],
      ];
      return groups;
    }
    const hucum = [
      ...golAsist,
      [n1(per90('Gol Beklentisi (xG)'), 2), '90 dk başı xG'],
      [n1(per90('Asist Beklentisi (xA)'), 2), '90 dk başı xA'],
      [pc(ratio(sum('Gol'), sum('Toplam Şut'))), 'Bitiricilik (gol / toplam şut)'],
      [pc(ratio(sum('Gol'), sum('Gol Beklentisi (xG)'))), 'xG verimi (gol / xG)'],
      [pc(ratio(sum('İsabetli Şut'), sum('Toplam Şut'))), 'Şut isabeti'],
    ];
    if (mevki === 'Kanat' || mevki === 'Forvet') hucum.push([n1(per90('Toplam Şut'), 2), '90 dk başı toplam şut']);
    if (mevki === 'Forvet') hucum.push([n1(per90('İsabetli Şut'), 2), '90 dk başı isabetli şut']);
    const pasGrup = [
      [pc(ratio(sum('İsabetli Pas'), sum('Toplam pas'))), 'Pas isabeti'],
      [n1(per90('İsabetli Pas')), '90 dk başı isabetli pas'],
      [n1(per90('Topla Buluşma')), '90 dk başı topla buluşma'],
      [pc(ratio(sum('İsabetli uzun pas'), sum('Uzun pas sayısı'))), 'Uzun pas isabeti'],
      [n1(per90('İsabetli uzun pas'), 2), '90 dk başı isabetli uzun pas'],
      [pc(ratio(sum('İsabetli orta'), sum('Orta sayısı'))), 'Orta isabeti'],
      [n1(per90('İsabetli orta'), 2), '90 dk başı isabetli orta'],
    ];
    if (mevki === 'Forvet') pasGrup.splice(1, 0, [n1(per90('Toplam pas')), '90 dk başı toplam pas']);
    return [
      ['Genel', genel],
      ['Hücum', hucum],
      ['Pas', pasGrup],
      ['Savunma', [
        [n1(per90('Top çalma müdahalesi'), 2), '90 dk başı top çalma'],
        [n1(per90('Pas Arası'), 2), '90 dk başı pas arası'],
        [n1(per90('Top kazanma'), 2), '90 dk başı top kazanma'],
        [n1(per90('Maruz kalınan faul'), 2), '90 dk başı maruz kalınan faul'],
      ]],
      ['Mücadele', mucadele],
      ['Fiziksel', fiziksel],
      ['Disiplin', disiplin],
    ];
  }

  // games: basketbol oyuncu maç satırları (Dakika "22:07")
  function basketOyuncu(games) {
    const min2 = s => { const m = /^(\d+):(\d+)/.exec(String(s || '')); return m ? +m[1] + m[2] / 60 : 0; };
    const gs = games.filter(g => min2(g['Dakika']) > 0);
    const n = gs.length, s = k => gs.reduce((t, g) => t + (+g[k] || 0), 0);
    const avg = k => n ? s(k) / n : null;
    return [
      ['Genel', [
        [n0(n), 'Maç sayısı'],
        [n0(gs.filter(g => g['İLK 5'] === 'Y').length), 'İlk 5 sayısı'],
        [n1(n ? gs.reduce((t, g) => t + min2(g['Dakika']), 0) / n : null), 'Maç başı dakika'],
      ]],
      ['Hücum', [
        [n1(avg('Sayı')), 'Maç başı sayı'],
        [n1(avg('2P İsabet')), 'Maç başı 2P isabet'],
        [pc(ratio(s('2P İsabet'), s('2P Deneme'))), '2P isabet yüzdesi'],
        [n1(avg('3P İsabet')), 'Maç başı 3P isabet'],
        [pc(ratio(s('3P İsabet'), s('3P Deneme'))), '3P isabet yüzdesi'],
        [n1(avg('FT İsabet')), 'Maç başı FT isabet'],
        [pc(ratio(s('FT İsabet'), s('FT Deneme'))), 'FT isabet yüzdesi'],
        [n1(avg('AST')), 'Maç başı asist'],
        [n1(avg('TO')), 'Maç başı top kaybı'],
      ]],
      ['Ribaund ve savunma', [
        [n1(avg('O.R.')), 'Maç başı hücum ribaundu'],
        [n1(avg('D.R.')), 'Maç başı savunma ribaundu'],
        [n1(avg('Total')), 'Maç başı toplam ribaund'],
        [n1(avg('STL')), 'Maç başı top çalma'],
        [n1(avg('Blocks F')), 'Maç başı blok'],
        [n1(avg('PIR')), 'Maç başı PIR'],
      ]],
    ];
  }

  // sum: lig-futbol teams[].sum birleşimi, m: maç sayısı
  function futbolTakim(sum, m) {
    const g = k => sum && sum[k] != null ? +sum[k] : null;
    const per = k => m && g(k) != null ? g(k) / m : null;
    const tot = (k, d = 0) => g(k) == null ? '–' : n1(g(k), d);
    return [
      ['Sonuç', [
        [tot('Atılan'), 'Atılan'], [tot('Yenilen'), 'Yenilen'], [tot('Puan'), 'Puan'],
        [tot('İY atılan'), 'İY atılan'], [tot('İY yenilen'), 'İY yenilen'],
        [tot('Gol yemedi'), 'Gol yemediği maç'], [tot('xPuan', 2), 'xPuan'],
      ]],
      ['Hücum', [
        [tot('xG', 2), 'xG'],
        [pc(ratio(g('Atılan'), g('xG'))), 'xG verimi (gol / xG)'],
        [n1(per('Şut')), '90 dk başı şut'],
        [n1(per('İsabetli şut')), '90 dk başı isabetli şut'],
        [pc(ratio(g('İsabetli şut'), g('Şut'))), 'Şut isabeti'],
        [n1(per('Ceza sahası içi şut')), '90 dk başı ceza sahası içi şut'],
        [n1(per('Ceza sahası dışı şut')), '90 dk başı ceza sahası dışı şut'],
        [n1(per('Net fırsat'), 2), '90 dk başı net fırsat'],
        [n1(per('Kaçan net fırsat'), 2), '90 dk başı kaçan net fırsat'],
        [tot('Direkten dönen'), 'Direkten dönen'],
        [n1(per('Korner')), '90 dk başı korner'],
        [n1(per('Ofsayt')), '90 dk başı ofsayt'],
        [n1(per('Rakip ceza sahasında topla buluşma')), '90 dk başı rakip ceza sahasında topla buluşma'],
      ]],
      ['Rakip hücumu', [
        [tot('xGA', 2), 'xGA'],
        [n1(per('Rakip şut')), '90 dk başı rakip şut'],
        [n1(per('Rakip isabetli')), '90 dk başı rakip isabetli şut'],
      ]],
      ['Pas ve orta', [
        [per('Topa sahip %') == null ? '–' : pc(per('Topa sahip %') / 100), 'Topa sahip olma'],
        [n1(per('Pas')), '90 dk başı pas'],
        [n1(per('İsabetli pas')), '90 dk başı isabetli pas'],
        [pc(ratio(g('İsabetli pas'), g('Pas'))), 'Pas isabeti'],
        [n1(per('Uzun top (toplam)')), '90 dk başı uzun top (toplam)'],
        [n1(per('Uzun top (isabetli)')), '90 dk başı isabetli uzun top'],
        [pc(ratio(g('Uzun top (isabetli)'), g('Uzun top (toplam)'))), 'Uzun pas isabeti'],
        [n1(per('Orta (toplam)')), '90 dk başı orta (toplam)'],
        [n1(per('Orta (isabetli)')), '90 dk başı isabetli orta'],
        [pc(ratio(g('Orta (isabetli)'), g('Orta (toplam)'))), 'Orta isabeti'],
        [n1(per('Top kaybı')), '90 dk başı top kaybı'],
      ]],
      ['Savunma', [
        [n1(per('Top kapma')), '90 dk başı top kapma'],
        [n1(per('Pas arası')), '90 dk başı pas arası'],
        [n1(per('Top kazanma')), '90 dk başı top kazanma'],
        [n1(per('Uzaklaştırma')), '90 dk başı uzaklaştırma'],
      ]],
      ['Mücadele', [
        [per('İkili mücadele %') == null ? '–' : pc(per('İkili mücadele %') / 100), 'İkili mücadele kazanma'],
        [n1(per('Hava topu (toplam)')), '90 dk başı hava topu (toplam)'],
        [n1(per('Kazanılan hava topu') ?? per('Hava topu (kazanılan)')), '90 dk başı kazanılan hava topu'],
        [n1(per('Zemin (toplam)')), '90 dk başı zemin (toplam)'],
        [n1(per('Zemin (kazanılan)')), '90 dk başı kazanılan zemin mücadelesi'],
        [n1(per('Çalım (başarılı)')), '90 dk başı başarılı çalım'],
      ]],
      ['Fiziksel (oyuncu başı)', [
        [per('Koşu (km)') == null ? '–' : n1(per('Koşu (km)') / 11, 2) + ' km', '90 dk başı koşu (oyuncu başı)'],
        [per('Sprint') == null ? '–' : n1(per('Sprint') / 11), '90 dk başı sprint (oyuncu başı)'],
      ]],
      ['Disiplin', [
        [n1(per('Faul')), '90 dk başı faul'],
        [tot('Sarı kart'), 'Sarı kart'],
        [tot('Kırmızı kart'), 'Kırmızı kart'],
      ]],
    ];
  }

  // t: lig-basketbol teamStats satırı; rib: {oreb, dreb} maç başı (oyuncu verisinden)
  function basketTakim(t, rib) {
    if (!t) return [];
    const v = (k, d = 1) => t[k] == null ? '–' : n1(t[k], d);
    return [
      ['Sonuç', [
        [v('Maç', 0), 'Maç sayısı'], [v('G', 0), 'Galibiyet'], [v('M', 0), 'Mağlubiyet'],
        [v('Attığı / maç'), 'Maç başı attığı'], [v('Yediği / maç'), 'Maç başı yediği'], [v('Fark / maç'), 'Maç başı fark'],
      ]],
      ['Hücum', [
        [pc(t['2S %']), '2 sayı isabet yüzdesi'],
        [pc(t['3S %']), '3 sayı isabet yüzdesi'],
        [pc(t['SA %']), 'Serbest atış isabet yüzdesi'],
        [v('Asist'), 'Maç başı asist'],
        [v('Top kaybı'), 'Maç başı top kaybı'],
      ]],
      ['Ribaund ve savunma', [
        [rib ? n1(rib.oreb) : '–', 'Maç başı hücum ribaundu'],
        [rib ? n1(rib.dreb) : '–', 'Maç başı savunma ribaundu'],
        [v('Ribaund'), 'Maç başı toplam ribaund'],
        [v('Top çalma'), 'Maç başı top çalma'],
        [v('Blok'), 'Maç başı blok'],
        [v('PIR'), 'Maç başı PIR'],
      ]],
    ];
  }

  root.TAMGA = root.TAMGA || {};
  root.TAMGA.kart = { mevkiF, mevkiB, mevkiBAd, mevkiFKisaltma, mevkiBKisaltma, siraAnahtar, sirala, futbolOyuncu, basketOyuncu, futbolTakim, basketTakim };
})(typeof window !== 'undefined' ? window : globalThis);
