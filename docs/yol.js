/* GARAJ · Yol tarifi: hedefi Naver Map, Kakao Map ya da Google Haritalar'da açar.
   Kayıtlı yerler yalnız bu cihazda (localStorage) durur; depoya ya da Drive'a yazılmaz. */
(function (root) {
  'use strict';
  const KEY = 'tamga:yerler:v1';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const load = () => { try { const v = JSON.parse(root.localStorage.getItem(KEY) || '[]'); return Array.isArray(v) ? v : []; } catch (e) { return []; } };
  const store = list => { try { root.localStorage.setItem(KEY, JSON.stringify(list.slice(0, 30))); } catch (e) { } };
  let last = '';

  function links(q) {
    const e = encodeURIComponent(q);
    const naver = 'https://map.naver.com/p/search/' + e;
    const kakao = 'https://map.kakao.com/link/search/' + e;
    return {
      naver: root.Android ? `intent://search?query=${e}&appname=com.tamga.otag#Intent;scheme=nmap;package=com.nhn.android.nmap;S.browser_fallback_url=${encodeURIComponent(naver)};end` : naver,
      kakao: root.Android ? `intent://search?q=${e}#Intent;scheme=kakaomap;package=net.daum.android.map;S.browser_fallback_url=${encodeURIComponent(kakao)};end` : kakao,
      google: `https://www.google.com/maps/dir/?api=1&destination=${e}&travelmode=driving`,
    };
  }
  function prepare(value) { last = String(value).trim().replace(/\s+/g, ' ').slice(0, 160); }
  function buttons(q) {
    const L = links(q);
    return `<div class="yol-app">
      <a class="yol-btn yol-naver" href="${esc(L.naver)}" target="_blank" rel="noopener noreferrer"><i>N</i><span>Naver Map</span></a>
      <a class="yol-btn yol-kakao" href="${esc(L.kakao)}" target="_blank" rel="noopener noreferrer"><i>K</i><span>Kakao Map</span></a>
      <a class="yol-btn yol-google" href="${esc(L.google)}" target="_blank" rel="noopener noreferrer"><i>G</i><span>Google Haritalar</span></a></div>`;
  }
  function render() {
    const places = load();
    return `<form class="card yol-form" data-yol-form>
        <label class="small mute" for="yol-q">Gidilecek yer ya da adres (Korece, İngilizce ya da Türkçe)</label>
        <div class="yol-q"><input id="yol-q" name="q" type="search" required maxlength="160" placeholder="ör. 서울역, Lotte World Tower" value="${esc(last)}" enterkeyhint="go" autocomplete="off">
        <button class="btn" type="submit">Hazırla</button></div>
        <div data-yol-out>${last ? buttons(last) : ''}</div>
        ${last ? `<div class="yol-q yol-kaydet"><input name="ad" maxlength="60" placeholder="Ad ver (ör. Ev, Büyükelçilik)" autocomplete="off"><button type="button" class="btn ghost" data-yol-save>Kaydet</button></div>` : ''}
      </form>
      <h2>Kayıtlı yerler</h2>
      ${places.length ? `<div class="yol-list">${places.map((p, i) => `<div class="card yol-place"><div class="yol-head"><b>${esc(p.name)}</b>${p.name !== p.q ? `<small>${esc(p.q)}</small>` : ''}
        <button type="button" class="yol-del" data-yol-del="${i}" aria-label="${esc(p.name)} kaydını sil">×</button></div>${buttons(p.q)}</div>`).join('')}</div>`
      : '<p class="small mute">Sık gittiğin yerleri (ev, Büyükelçilik, hastane) bir kez ekle; sonra tek dokunuşla haritada açılır.</p>'}
      <p class="note">Naver ve Kakao yüklü değilse web sürümleri açılır. Kayıtlı yerler yalnız bu telefonda saklanır.</p>`;
  }
  const rerender = () => { const sec = root.document.querySelector('[data-yol-root]'); if (sec) sec.innerHTML = render(); };
  root.document?.addEventListener('submit', e => {
    const f = e.target.closest && e.target.closest('[data-yol-form]'); if (!f) return;
    e.preventDefault(); prepare(f.q.value); if (last) rerender();
  });
  root.document?.addEventListener('click', e => {
    const s = e.target.closest && e.target.closest('[data-yol-save]');
    if (s && last) {
      const ad = s.closest('form')?.querySelector('[name=ad]'); const name = (ad && ad.value.trim()) || last;
      const list = load().filter(p => p.q !== last); list.unshift({ name: name.trim().slice(0, 60), q: last }); store(list); rerender(); return;
    }
    const d = e.target.closest && e.target.closest('[data-yol-del]');
    if (d) { const list = load(); list.splice(+d.dataset.yolDel, 1); store(list); rerender(); }
  });
  root.TAMGA = root.TAMGA || {};
  root.TAMGA.yol = { render: () => `<div data-yol-root>${render()}</div>`, links, prepare };
})(typeof window !== 'undefined' ? window : globalThis);
