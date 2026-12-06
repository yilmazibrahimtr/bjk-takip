/* AHVAL › Tarihte bugün
   Kaynak: Wikipedia "On this day" akışı (Türkçe + İngilizce). Olaylar, seçilmiş olaylar, doğumlar,
   ölümler ve özel günler; Türkiye, Kore, spor, bilim, siyaset, sanat süzgeçleriyle. */
(function (root) {
  'use strict';
  const S = { off: 0, dil: 'tr', tur: 'secilmis', suz: 'hepsi', cache: {}, hata: '' };
  try { const o = JSON.parse(localStorage.getItem('tamga:tb') || '{}'); if (o.dil) S.dil = o.dil; if (o.tur) S.tur = o.tur; } catch (e) { }
  const kaydet = () => { try { localStorage.setItem('tamga:tb', JSON.stringify({ dil: S.dil, tur: S.tur })); } catch (e) { } };
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const TUR = [['secilmis', 'Öne çıkanlar'], ['events', 'Olaylar'], ['births', 'Doğumlar'], ['deaths', 'Ölümler'], ['holidays', 'Özel günler']];
  const SUZ = [
    ['hepsi', 'Tümü', null],
    ['turkiye', 'Türkiye', /türk|turk|osmanlı|ottoman|istanbul|ankara|atatürk|anatolia|anadolu|izmir|konya|seljuk|selçuk/i],
    ['kore', 'Kore', /kore|korea|seoul|seul|pyongyang|joseon|goryeo|silla|baekje|busan|kim il|incheon/i],
    ['spor', 'Spor', /futbol|football|soccer|olimpi|olympi|basketbol|basketball|şampiyon|champion|kupa|cup|lig|league|beşiktaş|besiktas|fenerbahçe|galatasaray|tenis|tennis|boks|boxing|maç|match|stadyum|stadium|fifa|uefa|nba|formula/i],
    ['bilim', 'Bilim ve teknoloji', /bilim|science|uzay|space|nasa|uydu|satellite|keşf|discover|icat|invent|fizik|physic|kimya|chemi|tıp|medic|aşı|vaccin|bilgisayar|computer|internet|nobel|roket|rocket|teleskop|telescope|apollo|patent|matemat/i],
    ['siyaset', 'Siyaset ve savaş', /savaş|war|battle|muharebe|antlaşma|treaty|devlet|state|cumhur|president|başbakan|prime minister|seçim|election|darbe|coup|bağımsız|independen|imparator|emperor|kral|king|parlamento|parliament|anayasa|constitution|işgal|invasion|devrim|revolution/i],
    ['sanat', 'Sanat ve kültür', /film|sinema|cinema|roman|novel|şair|poet|yazar|writer|besteci|composer|müzik|music|şarkı|song|ressam|painter|tiyatro|theat|opera|albüm|album|oyuncu|actor|actress|heykel|sculpt/i],
    ['afet', 'Afet ve kaza', /deprem|earthquake|yangın|fire|sel |flood|kaza|crash|accident|kasırga|hurricane|tsunami|patlama|explosion|salgın|epidemic|pandemi|batt|sank|volkan|volcan/i],
  ];
  const gun = () => { const d = new Date(); d.setDate(d.getDate() + S.off); return d; };
  const anahtar = (d, dil) => dil + ':' + (d.getMonth() + 1) + '-' + d.getDate();

  async function getir(d, dil) {
    const k = anahtar(d, dil); if (S.cache[k]) return S.cache[k];
    try { const c = JSON.parse(sessionStorage.getItem('tamga:tb:' + k) || 'null'); if (c) return (S.cache[k] = c); } catch (e) { }
    const mm = String(d.getMonth() + 1).padStart(2, '0'), dd = String(d.getDate()).padStart(2, '0');
    const urls = [`https://${dil}.wikipedia.org/api/rest_v1/feed/onthisday/all/${mm}/${dd}`, `https://api.wikimedia.org/feed/v1/wikipedia/${dil}/onthisday/all/${mm}/${dd}`];
    let son;
    for (const u of urls) {
      try { const r = await fetch(u, { headers: { Accept: 'application/json' } }); if (!r.ok) throw new Error('HTTP ' + r.status); const j = await r.json();
        const o = { selected: j.selected || [], events: j.events || [], births: j.births || [], deaths: j.deaths || [], holidays: j.holidays || [] };
        try { sessionStorage.setItem('tamga:tb:' + k, JSON.stringify(o)); } catch (e) { }
        return (S.cache[k] = o);
      } catch (e) { son = e; }
    }
    throw son || new Error('Bağlantı kurulamadı');
  }

  function kalem(x, tur) {
    const p = (x.pages || [])[0] || {}, th = p.thumbnail && p.thumbnail.source, url = p.content_urls && p.content_urls.mobile && p.content_urls.mobile.page;
    const yil = x.year != null ? x.year : '', fark = yil !== '' ? new Date().getFullYear() - yil : null;
    const rozet = tur === 'holidays' ? '◆' : (yil < 0 ? 'MÖ ' + (-yil) : yil);
    const ic = `<span class="tb-yil">${esc(rozet)}${fark != null && fark > 0 && tur !== 'holidays' ? `<small>${fark} yıl önce</small>` : ''}</span><span class="tb-m"><span>${esc(x.text)}</span>${p.normalizedtitle || p.title ? `<small>${esc((p.normalizedtitle || p.title).replace(/_/g, ' '))}${p.description ? ' · ' + esc(p.description) : ''}</small>` : ''}</span>${th ? `<img class="tb-res" src="${esc(th)}" alt="" loading="lazy" referrerpolicy="no-referrer">` : ''}`;
    return url ? `<a class="tb-k" href="${esc(url)}" target="_blank" rel="noopener noreferrer">${ic}</a>` : `<div class="tb-k">${ic}</div>`;
  }

  function liste(o) {
    const tur = S.tur === 'secilmis' ? 'selected' : S.tur;
    let L = (o[tur] || []).slice();
    const f = SUZ.find(s => s[0] === S.suz);
    if (f && f[2]) L = L.filter(x => f[2].test(x.text + ' ' + (x.pages || []).map(p => (p.title || '') + ' ' + (p.description || '') + ' ' + (p.extract || '')).join(' ')));
    if (tur !== 'holidays') L.sort((a, b) => (b.year || 0) - (a.year || 0));
    const say = {}; ['selected', 'events', 'births', 'deaths', 'holidays'].forEach(t => { say[t] = (o[t] || []).length; });
    return { L, say, tur };
  }

  async function ciz() {
    const el = document.getElementById('tb-kok'); if (!el) return;
    const d = gun();
    el.innerHTML = ust(d, null) + '<div class="card"><p class="small mute">Wikipedia’dan yükleniyor…</p></div>';
    let o;
    try { o = await getir(d, S.dil); S.hata = ''; } catch (e) {
      el.innerHTML = ust(d, null) + `<div class="card"><b>Yüklenemedi</b><p class="small mute">${esc(e.message)}. İnternet bağlantını kontrol edip ↻ ile yeniden dene.</p></div>`; return;
    }
    if (document.getElementById('tb-kok') !== el) return;
    const { L, say, tur } = liste(o);
    el.innerHTML = ust(d, say) + (L.length ? `<div class="tb-liste">${L.map(x => kalem(x, tur)).join('')}</div>` :
      `<div class="empty">Bu süzgeçte kayıt yok.${S.dil === 'tr' ? ' İngilizce kaynağa geçersen yelpaze genişler.' : ''}</div>`) +
      `<p class="small mute">Kaynak: Wikipedia (${S.dil === 'tr' ? 'Türkçe' : 'İngilizce'}) “Tarihte bugün” akışı, CC BY-SA. Kayıtlar gönüllülerce derlenir; resmî kaynakla doğrulamadan alıntılama.</p>`;
  }
  function ust(d, say) {
    const bugun = S.off === 0;
    return `<div class="tb-ust"><button class="chip" data-tb="geri" aria-label="Önceki gün">‹</button><div class="tb-tarih"><b>${esc(d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'long' }))}</b><small>${bugun ? 'Bugün' : esc(d.toLocaleDateString('tr-TR', { weekday: 'long' }))}</small></div><button class="chip" data-tb="ileri" aria-label="Sonraki gün">›</button>${bugun ? '' : '<button class="chip" data-tb="bugun">Bugün</button>'}</div>
      <div class="chips tb-dil"><button class="chip${S.dil === 'tr' ? ' on' : ''}" data-tb="dil" data-v="tr">Türkçe kaynak</button><button class="chip${S.dil === 'en' ? ' on' : ''}" data-tb="dil" data-v="en">İngilizce kaynak (daha geniş)</button><button class="chip" data-tb="yenile">↻</button></div>
      <div class="tb-tur">${TUR.map(([k, ad]) => { const n = say ? say[k === 'secilmis' ? 'selected' : k] : null; return `<button class="${S.tur === k ? 'on' : ''}" data-tb="tur" data-v="${k}">${ad}${n != null ? `<small>${n}</small>` : ''}</button>`; }).join('')}</div>
      <div class="chips tb-suz">${SUZ.map(([k, ad]) => `<button class="chip${S.suz === k ? ' on' : ''}" data-tb="suz" data-v="${k}">${ad}</button>`).join('')}</div>`;
  }

  document.addEventListener('click', e => {
    const b = e.target.closest('[data-tb]'); if (!b) return; const k = b.dataset.tb;
    if (k === 'geri') S.off--; else if (k === 'ileri') S.off++; else if (k === 'bugun') S.off = 0;
    else if (k === 'dil') { S.dil = b.dataset.v; kaydet(); } else if (k === 'tur') { S.tur = b.dataset.v; kaydet(); } else if (k === 'suz') S.suz = b.dataset.v;
    else if (k === 'yenile') { const a = anahtar(gun(), S.dil); delete S.cache[a]; try { sessionStorage.removeItem('tamga:tb:' + a); } catch (x) { } }
    ciz();
  });

  root.TAMGA = root.TAMGA || {};
  root.TAMGA.tarihteBugun = function () { S.off = 0; setTimeout(ciz, 0); return '<div id="tb-kok"></div>'; };
})(typeof window !== 'undefined' ? window : globalThis);
