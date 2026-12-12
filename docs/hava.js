/* OTAĞ hava şeridi: Seul için anlık hava, günün en düşük/en yüksek sıcaklığı, yağış olasılığı, PM2.5 ve 6 saatlik tahmin.
   Kaynak: Open-Meteo (API anahtarı gerektirmez). Yalnız Seul şehir merkezinin koordinatı gönderilir; kişisel konum gönderilmez.
   30 dakika önbellek; veri alınamazsa son veri, güncelleme saatiyle gösterilir. Şerit hiçbir koşulda gizlenmez. */
(function (root) {
  'use strict';
  const KONUM = { lat: 37.5665, lon: 126.978, ad: 'Seul' }; // şehir merkezi (Jung-gu), kişisel adres değil
  const ANAHTAR = 'tamga:hava:v1';
  const TAZE = 30 * 60e3, ESKI = 3 * 3600e3;
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  // WMO hava kodu → simge ve Türkçe ad
  function durum(kod, gece = false) {
    const k = +kod;
    if (k === 0) return [gece ? '☾' : '☀', 'Açık'];
    if (k === 1 || k === 2) return [gece ? '☾' : '⛅', 'Parçalı bulutlu'];
    if (k === 3) return ['☁', 'Kapalı'];
    if (k === 45 || k === 48) return ['〰', 'Sisli'];
    if (k >= 51 && k <= 57) return ['☂', 'Çisenti'];
    if ((k >= 61 && k <= 67) || (k >= 80 && k <= 82)) return ['☔', 'Yağmurlu'];
    if ((k >= 71 && k <= 77) || k === 85 || k === 86) return ['❄', 'Karlı'];
    if (k >= 95) return ['⚡', 'Gök gürültülü'];
    return ['·', 'Bilinmiyor'];
  }
  // Görsel sahne: güneş, ay ve yıldızlar, bulut, yağmur, kar, şimşek, sis (CSS ile çizilir ve canlandırılır)
  function tip(kod, gece = false) {
    const k = +kod;
    if (k === 0) return gece ? 'gece' : 'gunes';
    if (k === 1 || k === 2) return gece ? 'gece-bulut' : 'parcali';
    if (k === 3) return 'bulut';
    if (k === 45 || k === 48) return 'sis';
    if ((k >= 51 && k <= 67) || (k >= 80 && k <= 82)) return 'yagmur';
    if ((k >= 71 && k <= 77) || k === 85 || k === 86) return 'kar';
    if (k >= 95) return 'firtina';
    return 'bulut';
  }
  function sahne(kod, gece = false, mini = false) {
    const t = tip(kod, gece);
    const tane = (sinif, n) => Array.from({ length: n }, (_, i) => `<i class="${sinif}" style="--i:${i}"></i>`).join('');
    return `<span class="hs hs-t-${t}${mini ? ' hs-mini' : ''}" aria-hidden="true">${['gunes', 'parcali'].includes(t) ? '<i class="hs-gunes"></i>' : ''}${t.startsWith('gece') ? '<i class="hs-ay"></i>' + (mini ? '' : tane('hs-yildiz', 4)) : ''}${['parcali', 'gece-bulut', 'bulut', 'yagmur', 'kar', 'firtina', 'sis'].includes(t) ? '<i class="hs-bulut"></i>' : ''}${['bulut', 'yagmur', 'firtina'].includes(t) && !mini ? '<i class="hs-bulut hs-bulut2"></i>' : ''}${t === 'yagmur' || t === 'firtina' ? tane('hs-damla', mini ? 3 : 6) : ''}${t === 'kar' ? tane('hs-kar', mini ? 3 : 7) : ''}${t === 'firtina' ? '<i class="hs-simsek"></i>' : ''}${t === 'sis' ? tane('hs-sis', 3) : ''}</span>`;
  }

  // Kore PM2.5 ölçeği (µg/m³): 0–15 iyi, 16–35 orta, 36–75 kötü, 76+ çok kötü
  function toz(pm) {
    if (!Number.isFinite(pm)) return null;
    if (pm <= 15) return { ad: 'İyi', sinif: 'iyi', maske: false };
    if (pm <= 35) return { ad: 'Orta', sinif: 'orta', maske: false };
    if (pm <= 75) return { ad: 'Kötü', sinif: 'kotu', maske: true };
    return { ad: 'Çok kötü', sinif: 'cokkotu', maske: true };
  }

  function coz(h, a) {
    const c = h.current || {}, d = h.daily || {}, s = h.hourly || {};
    const simdi = String(c.time || '');
    const bas = Math.max(0, (s.time || []).findIndex(t => t >= simdi.slice(0, 13)));
    const saatlik = (s.time || []).slice(bas + 1, bas + 7).map((t, i) => ({
      saat: t.slice(11, 16), derece: Math.round(s.temperature_2m[bas + 1 + i]), yagis: s.precipitation_probability?.[bas + 1 + i] ?? null, kod: s.weather_code?.[bas + 1 + i],
      gece: s.is_day ? !s.is_day[bas + 1 + i] : false,
    }));
    return {
      derece: Math.round(c.temperature_2m), hissedilen: Math.round(c.apparent_temperature), kod: c.weather_code, gece: c.is_day === 0,
      enDusuk: Math.round(d.temperature_2m_min?.[0]), enYuksek: Math.round(d.temperature_2m_max?.[0]), yagis: d.precipitation_probability_max?.[0] ?? null,
      pm25: Number.isFinite(a?.current?.pm2_5) ? Math.round(a.current.pm2_5) : null, saatlik,
    };
  }

  function oku() { try { return JSON.parse(root.localStorage.getItem(ANAHTAR) || 'null'); } catch { return null; } }
  function yaz(kayit) { try { root.localStorage.setItem(ANAHTAR, JSON.stringify(kayit)); } catch { /* önbellek isteğe bağlı */ } }
  let yukleniyor = null;
  async function getir(zorla = false) {
    const onceki = oku();
    if (!zorla && onceki && Date.now() - onceki.t < TAZE) return onceki;
    if (yukleniyor) return yukleniyor;
    yukleniyor = (async () => {
      const q = `latitude=${KONUM.lat}&longitude=${KONUM.lon}&timezone=Asia%2FSeoul`;
      const hava = root.fetch(`https://api.open-meteo.com/v1/forecast?${q}&current=temperature_2m,apparent_temperature,weather_code,is_day&hourly=temperature_2m,precipitation_probability,weather_code,is_day&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max&forecast_days=2`).then(r => r.ok ? r.json() : Promise.reject(Error('hava')));
      const hava2 = root.fetch(`https://air-quality-api.open-meteo.com/v1/air-quality?${q}&current=pm2_5`).then(r => r.ok ? r.json() : null).catch(() => null);
      try {
        const [h, a] = await Promise.all([hava, hava2]);
        const kayit = { t: Date.now(), veri: coz(h, a) };
        yaz(kayit);
        return kayit;
      } catch { return onceki ? { ...onceki, hata: true } : { t: 0, veri: null, hata: true }; }
      finally { yukleniyor = null; }
    })();
    return yukleniyor;
  }

  const saatBicim = new Intl.DateTimeFormat('tr-TR', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Seoul' });
  function serit(kayit, acik = false) {
    const v = kayit?.veri;
    const eski = !kayit?.t || Date.now() - kayit.t > ESKI || kayit?.hata;
    const guncel = kayit?.t ? 'Güncelleme ' + saatBicim.format(kayit.t) : 'Hava verisi bekleniyor';
    if (!v) return `<button type="button" class="hava-serit hava-bos" data-hava-ac aria-expanded="false"><span class="hava-simge" aria-hidden="true">·</span><span class="hava-ana"><b>${KONUM.ad}</b><small>${esc(guncel)}${kayit?.hata ? ' · bağlantı yok' : ''}</small></span></button>`;
    const [simge, ad] = durum(v.kod, v.gece), t = toz(v.pm25);
    const saatlik = v.saatlik.map(x => `<li><small>${esc(x.saat)}</small>${sahne(x.kod, x.gece, true)}<b>${x.derece}°</b>${x.yagis != null ? `<small class="hava-yagis">%${x.yagis}</small>` : ''}</li>`).join('');
    void simge;
    return `<div class="hava hava-t-${tip(v.kod, v.gece)}${acik ? ' hava-acik' : ''}">
      <button type="button" class="hava-serit${eski ? ' hava-eski' : ''}" data-hava-ac aria-expanded="${acik}" aria-label="${esc(`${KONUM.ad} ${v.derece} derece, ${ad}. Saatlik tahmini ${acik ? 'kapat' : 'aç'}`)}">
        ${sahne(v.kod, v.gece)}
        <span class="hava-ana"><b>${v.derece}°</b><small>${esc(ad)} · hissedilen ${v.hissedilen}°</small></span>
        <span class="hava-gun"><small>${KONUM.ad}</small><b>${v.enDusuk}° / ${v.enYuksek}°</b>${v.yagis != null ? `<small>yağış %${v.yagis}</small>` : ''}</span>
        ${t ? `<span class="hava-toz hava-toz-${t.sinif}"><small>PM2.5</small><b>${v.pm25}</b><small>${t.maske ? 'maske tak' : esc(t.ad)}</small></span>` : ''}
      </button>
      ${acik ? `<ol class="hava-saatlik" aria-label="Önümüzdeki 6 saat">${saatlik}</ol>` : ''}
      ${eski ? `<p class="hava-not">${esc(guncel)}${kayit?.hata ? ' · yenilenemedi' : ''}</p>` : ''}
    </div>`;
  }

  root.TAMGA = root.TAMGA || {};
  root.TAMGA.hava = { getir, serit, durum, tip, sahne, toz, coz, oku, KONUM };
  if (typeof module === 'object') module.exports = { durum, tip, sahne, toz, coz, serit };
})(typeof window === 'undefined' ? globalThis : window);
