import assert from 'node:assert/strict';
import test from 'node:test';
import '../docs/boru-belge.js';
import '../docs/xlsx-mini.js';
import motor from '../docs/boru-motor.js';

const FIS = `예제마트 서울점
사업자번호 123-45-67890
2026.12.10 14:22:05
우유 1 3,200
세제 1 58,800
과세물품가액 56,364
부가세 5,636
합계 62,000
카드번호 1234-5678-9012-3456`;

test('Kore fişinden satıcı, tarih, toplam, KDV ve kayıt numarası çıkar; kart numarasını atar', () => {
  const f = motor.fisCoz(motor.temizle(FIS));
  assert.equal(f.satici, '예제마트 서울점');
  assert.equal(f.kayitNo, '123-45-67890');
  assert.equal(f.tarih, '2026-12-10');
  assert.equal(f.saat, '14:22');
  assert.equal(f.toplam, 62000);
  assert.equal(f.kdv, 5636);
  assert.equal(f.paraBirimi, 'KRW');
  assert.equal(f.kategori, 'Market / gıda');
  assert.ok(!motor.temizle(FIS).includes('9012'));
  assert.equal(motor.siniflandir(FIS).tur, 'fis');
});

test('vergi iadesi kuralları: alt sınır, restoran ve 2026 sınırı', () => {
  const f = motor.fisCoz(FIS);
  assert.deepEqual(motor.vergiDegerlendir(f), { uygun: true, neden: '', donem: '2026-Ç4', durum: 'Sınır doldu' });
  assert.equal(motor.vergiDegerlendir({ ...f, tarih: '2027-02-01' }).durum, 'Toplanıyor');
  assert.equal(motor.vergiDegerlendir({ ...f, toplam: 40000 }).uygun, false);
  assert.match(motor.vergiDegerlendir(motor.fisCoz(FIS.replace('세제', '소주'))).neden, /alkol/);
});

test('yakıt fişini fişten ayırır ve litreyi okur', () => {
  const t = `알뜰주유소 예제점\n2026-12-05 08:10\n휘발유\n단가 1,650\n주유량 30.30 L\n합계 49,995원\n부가세 4,545`;
  assert.equal(motor.siniflandir(t).tur, 'yakit');
  const y = motor.yakitCoz(t);
  assert.equal(y.litre, 30.3); assert.equal(y.tutar, 49995); assert.equal(y.tarih, '2026-12-05'); assert.equal(y.birimFiyat, 1650);
});

test('tahlil satırlarını referans aralığı ve durumla çıkarır', () => {
  const t = `예제병원 진단검사의학과\n검사일 2026-11-18\nHemoglobin 13.5 g/dL 12.0-16.0\nVitamin D 12.4 ng/mL 30-100 L\nTSH 2.1 uIU/mL 0.4~4.0\nGlucose 159 mg/dL 70-99 H`;
  assert.equal(motor.siniflandir(t).tur, 'tahlil');
  const r = motor.tahlilCoz(t);
  assert.equal(r.tarih, '2026-11-18');
  assert.equal(r.kurum, '예제병원 진단검사의학과');
  assert.deepEqual(r.satirlar.map(x => [x.test, x.deger, x.birim, x.alt, x.ust, x.durum]), [
    ['Hemoglobin', '13.5', 'g/dL', 12, 16, 'Normal'], ['Vitamin D', '12.4', 'ng/mL', 30, 100, 'Düşük'],
    ['TSH', '2.1', 'uIU/mL', 0.4, 4, 'Normal'], ['Glucose', '159', 'mg/dL', 70, 99, 'Yüksek']]);
});

test('gebelik muayene belgesini haftasıyla tanır', () => {
  const t = `예제산부인과의원\n진료일 2026-12-09\n임신 12주 3일\n초음파 검사\n분만 예정일 2027-06-20\n합계 85,000원`;
  assert.equal(motor.siniflandir(t).tur, 'gebelik');
  const g = motor.gebelikCoz(t);
  assert.equal(g.hafta, 12); assert.equal(g.tur, 'Ultrason'); assert.equal(g.tutar, 85000); assert.equal(g.tarih, '2026-12-09');
  assert.match(g.sonuc, /2027-06-20/);
});

test('modelin belgede geçmeyen tutarını ve tarihini kabul etmez', () => {
  const b = motor.birlestir('fis', 'Örnek Market\n합계 24,800원', { tur: 'fis', satici: 'Örnek Market', toplam: 99999, tarih: '2026-01-01' });
  assert.equal(b.alanlar.toplam, 24800);
  assert.equal(b.alanlar.tarih, '');
  const c = motor.birlestir('fis', 'Örnek Market\n2026.12.10\n24,800원', { tur: 'fis', toplam: 24800 });
  assert.equal(c.alanlar.toplam, 24800); assert.equal(c.kaynak.toplam, 'belge');
});

test('sayıları TR ve Kore biçimlerinde okur', () => {
  assert.equal(motor.sayi('52,000'), 52000); assert.equal(motor.sayi('1.234,50'), 1234.5); assert.equal(motor.sayi('13,5'), 13.5);
  assert.equal(motor.sayi('13.5'), 13.5); assert.equal(motor.sayi('1.650.000'), 1650000);
  assert.deepEqual(motor.tarihler('2026년 12월 5일, 05.12.2026'), ['2026-12-05']);
});

test('kart ekstresi Excel dosyasını harcama tablosu olarak tanır', async () => {
  const blob = globalThis.TAMGA.xlsx([{ name: 'Ekstre', rows: [['이용일자', '가맹점명', '이용금액'], ['2026-12-01', '예제마트', 52000], ['2026-12-02', '예제카페', '4,500'], ['2026-12-03', '취소', -4500], ['', '합계', 52000]] }]);
  const sayfalar = await motor.xlsxOku(await blob.arrayBuffer());
  const t = motor.tabloTani(sayfalar);
  assert.equal(t.tur, 'tablo-harcama');
  assert.deepEqual(t.satirlar.map(r => [r.tarih, r.aciklama, r.tutar]), [['2026-12-01', '예제마트', 52000], ['2026-12-02', '예제카페', 4500]]);
  assert.equal(t.atlanan.length, 1);
});

test('CSV tahlil tablosunu okur', () => {
  const t = motor.tabloTani(motor.csvOku('Test;Değer;Birim;Referans\nKolesterol;249;mg/dL;0-200\nHDL;45;mg/dL;40-60\n'));
  assert.equal(t.tur, 'tablo-tahlil');
  assert.deepEqual(t.satirlar.map(r => [r.test, r.deger, r.durum]), [['Kolesterol', '249', 'Yüksek'], ['HDL', '45', 'Normal']]);
});

test('elle düzeltilen tahlil satırlarını doğrular', () => {
  assert.deepEqual(motor.tahlilSatirOku('CRP | <0.5 | mg/L | | 5')[0], { test: 'CRP', deger: '<0.5', birim: 'mg/L', alt: '', ust: 5, metin: '5', durum: 'Normal' });
  assert.throws(() => motor.tahlilSatirOku('HbA1c'));
});

test('satıcıdan öğrenme şirket eklerini ve şubeyi tolere eder', () => {
  const liste = [['코스트코코리아 (Costco Korea)', { kategori: 'Market / gıda', kart: 'Hyundai Card' }], ['GS25 Yongsan', { kategori: 'Market / gıda', kart: 'Samsung Card' }]];
  assert.deepEqual(motor.saticiOgren('(주)코스트코 코리아 양재점', liste), { kategori: 'Market / gıda', kart: 'Hyundai Card' });
  assert.equal(motor.saticiOgren('예제카페', liste), null);
});

test('tek kutuluk hızlı giriş harcamayı ve randevuyu ayırır', () => {
  const gun = new Date(2026, 11, 12), kartlar = ['Hyundai Card', 'Samsung Card'];
  assert.deepEqual(motor.hizliCoz('Paul Bassett 15.900 Hyundai', kartlar, gun).alanlar, { satici: 'Paul Bassett', tarih: '2026-12-12', toplam: 15900, paraBirimi: 'KRW', kart: 'Hyundai Card', kdv: '', kayitNo: '', saat: '', taksit: 1 });
  assert.deepEqual(motor.hizliCoz('Pazartesi 10:30 산부인과 kontrol', kartlar, gun), { tur: 'randevu', alanlar: { baslik: '산부인과 kontrol', tarih: '2026-12-14', baslangic: '10:30', bitis: '', yer: '', kategori: 'Gebelik Kontrolü' } });
  assert.equal(motor.hizliCoz('Costco 120 bin Samsung', kartlar, gun).alanlar.toplam, 120000);
  assert.equal(motor.hizliCoz('dün taksi 12,300', kartlar, gun).alanlar.tarih, '2026-12-11');
  assert.equal(motor.hizliCoz('14 Aralık 09:00 büyükelçilik toplantısı', kartlar, gun).alanlar.kategori, 'Ataşe Unvanıyla Katılım');
  assert.equal(motor.hizliCoz('Eşime çiçek al', kartlar, gun), null);
});

test('randevu kategorisi metinden çıkarılır', () => {
  assert.equal(motor.randevuKategori('Yonsei kadın doğum ultrason'), 'Gebelik Kontrolü');
  assert.equal(motor.randevuKategori('Diş hekimi kontrol'), 'Doktor Randevusu');
  assert.equal(motor.randevuKategori('Büyükelçilik toplantısı'), 'Ataşe Unvanıyla Katılım');
  assert.equal(motor.randevuKategori('Akşam yemeği'), 'Kişisel Plan');
  // Kâğıt program (fotoğraf) büyükelçinin programıdır
  assert.equal(motor.randevuKategori('Pakistan BE Welcome Dinner Pakistan House', true), 'Büyükelçi / Dış Program');
});

test('gebelik tarama testi raporu analiz edilir', () => {
  const metin = 'NIPT 검사 결과 보고서\n검사일: 2026-12-01\nTrisomy 21 (다운증후군) 저위험 1/10000\nTrisomy 18 (에드워드증후군) 저위험\nTrisomy 13 (파타우증후군) Low risk\n태아 분획 FF: 9.8%';
  const a = motor.gebelikTestAnaliz(metin);
  assert.equal(a.tur, 'NIPT');
  assert.deepEqual(a.bulgular.map(b => b.sonuc), ['Düşük risk', 'Düşük risk', 'Düşük risk']);
  assert.equal(a.bulgular[0].oran, '1/10000');
  assert.equal(a.ff, '9.8');
  assert.equal(a.yuksek, false);
  assert.equal(motor.gebelikCoz(metin).baslik, 'NIPT sonucu');
  assert.equal(motor.gebelikTestAnaliz('Quad test\nDown syndrome: High risk 1:120').yuksek, true);
});

test('kart dökümü: uzun özetin altındaki başlık ve işyeri sütunu bulunur', () => {
  const ozet = Array.from({ length: 14 }, (_, i) => [i === 2 ? '결제일' : '', i === 2 ? '2026-12-15' : '', i === 3 ? '결제금액' : '', i === 3 ? '1,514,100' : '']);
  const rows = [...ozet, ['이용일자', '이용카드', '이용가맹점', '이용금액', '할부'],
    ['2026.12.12', '본인 123', '스타벅스 이촌점', '10,530', '일시불'], ['2026.12.13', '본인 123', '이마트24 서빙고', '18,000', '일시불']];
  const t = motor.tabloTani([{ ad: 'Sayfa1', rows }]);
  assert.equal(t.tur, 'tablo-harcama');
  assert.deepEqual(t.satirlar.map(r => r.aciklama), ['스타벅스 이촌점', '이마트24 서빙고']);
  // İşyeri başlığı tanınmasa bile metin sütunundan alınır
  const t2 = motor.tabloTani([{ ad: 'S', rows: [['거래일시', '거래처명칭', '거래금액'], ['2026-12-12', '쿠팡이츠', '27,000']] }]);
  assert.equal(t2.satirlar[0].aciklama, '쿠팡이츠');
});

test('TAMGA biçimli kart CSV’si: İşletme, Saat ve kategori eşleşir', () => {
  const csv = 'Tarih,Saat,Tutar,İşletme,İşletme Numarası,Kategori,Kart\n2026-12-12,19:59,57000,아노브 이태원,551-85-01601,Restoran,Lotte Card\n2026-12-12,18:57,220000,블링크안경원,113-22-32794,Gözlük / Sağlık,Lotte Card\n';
  const t = motor.tabloTani(motor.csvOku(csv));
  assert.equal(t.tur, 'tablo-harcama');
  assert.deepEqual(t.satirlar.map(r => [r.aciklama, r.saat]), [['아노브 이태원', '19:59'], ['블링크안경원', '18:57']]);
  const kat = ['Restoran / kafe', 'Market / gıda', 'Sağlık', 'Diğer'];
  assert.equal(motor.kategoriEsle('Restoran', kat), 'Restoran / kafe');
  assert.equal(motor.kategoriEsle('Gözlük / Sağlık', kat), 'Sağlık');
  assert.equal(motor.kategoriEsle('Online Alışveriş', kat), '');
});

test('taksit (할부): CSV’de isteğe bağlı Taksit sütunu; yoksa her satır tek çekim', () => {
  const eski = 'Tarih,Saat,Tutar,İşletme,İşletme Numarası,Kategori,Kart\n2026-12-12,19:59,57000,아노브 이태원,551-85-01601,Restoran,Lotte Card\n';
  const t0 = motor.tabloTani(motor.csvOku(eski));
  assert.equal(t0.tur, 'tablo-harcama');
  assert.deepEqual(t0.satirlar.map(r => [r.aciklama, r.tutar, r.taksit]), [['아노브 이태원', 57000, 1]]);
  const yeni = 'Tarih,Saat,Tutar,İşletme,İşletme Numarası,Kategori,Kart,Taksit\n' +
    '2026-12-15,03:14,82250,쿠팡(쿠페이),113-85-21083,Online Alışveriş,Lotte Card,1\n' +
    '2026-12-14,14:54,299000,쿠팡(쿠페이),113-85-21083,Online Alışveriş,Lotte Card,3\n' +
    '2026-12-14,12:10,19000,쿠팡이츠,116-81-19948,Yemek Siparişi / Restoran,Lotte Card,일시불\n' +
    '2026-12-13,10:00,120000,예제마트,123-45-67890,Market,Lotte Card,할부(6개월)\n';
  const t = motor.tabloTani(motor.csvOku(yeni));
  assert.equal(t.tur, 'tablo-harcama');
  assert.deepEqual(t.satirlar.map(r => [r.aciklama, r.tutar, r.saat, r.kart, r.taksit]), [
    ['쿠팡(쿠페이)', 82250, '03:14', 'Lotte Card', 1],
    ['쿠팡(쿠페이)', 299000, '14:54', 'Lotte Card', 3],
    ['쿠팡이츠', 19000, '12:10', 'Lotte Card', 1],
    ['예제마트', 120000, '10:00', 'Lotte Card', 6],
  ]);
});

test('taksit (할부): kart dökümündeki 할부 sütunu ve satır içi ifade okunur', () => {
  const kore = '이용일자,가맹점명,이용금액,할부\n2026.12.14,쿠팡,299000,03\n2026.12.14,쿠팡이츠,19000,일시불\n';
  assert.deepEqual(motor.tabloTani(motor.csvOku(kore)).satirlar.map(r => r.taksit), [3, 1]);
  const sutunsuz = '이용일자,가맹점명,이용금액,구분\n2026.12.14,쿠팡,299000,할부(3개월)\n2026.12.14,쿠팡이츠,19000,일시불\n';
  assert.deepEqual(motor.tabloTani(motor.csvOku(sutunsuz)).satirlar.map(r => r.taksit), [3, 1]);
});

test('taksit (할부): fiş ve hızlı giriş metninden taksit sayısı çıkar', () => {
  const fis = '쿠팡(쿠페이)\n2026.12.14 14:54\n결제방법 신용카드 할부(3개월)\n합계 299,000원';
  assert.equal(motor.fisCoz(fis).taksit, 3);
  assert.equal(motor.fisCoz(fis).toplam, 299000);
  assert.equal(motor.fisCoz('예제점\n2026.12.14\n일시불\n합계 19,000원').taksit, 1);
  assert.equal(motor.fisCoz('예제점\n2026.12.14\n3개월 할부\n합계 90,000원').taksit, 3);
  const gun = new Date(2026, 11, 14), kartlar = ['Lotte Card', 'Hyundai Card'];
  const h = motor.hizliCoz('Coupang 299.000 Lotte 3 taksit', kartlar, gun).alanlar;
  assert.deepEqual([h.satici, h.toplam, h.kart, h.taksit], ['Coupang', 299000, 'Lotte Card', 3]);
  assert.equal(motor.hizliCoz('Coupang 299000 할부(3개월)', kartlar, gun).alanlar.taksit, 3);
  assert.equal(motor.hizliCoz('Coupang 82.250 Lotte', kartlar, gun).alanlar.taksit, 1);
});
