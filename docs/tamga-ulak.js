(function (root) {
  'use strict';

  const tamga = root.TAMGA ||= {};
  const doc = root.document;
  const tabs = {
    gelen: 'Gelen kutusunu aç',
    aramalar: 'Aramaları aç',
    ayarlar: 'ULAK ayarlarını aç',
  };
  const androidOnly = 'ULAK, Android’deki TAMGA uygulamasında açılır.';
  let bridge;
  let unread = 0;

  function available() {
    return typeof root.TamgaUlak?.postMessage === 'function';
  }

  function showCount(value) {
    unread = value;
    for (const shortcut of doc?.querySelectorAll('[data-ulak-shortcut]') || []) shortcut.hidden = !value;
    for (const node of doc?.querySelectorAll('[data-ulak-unread]') || []) {
      node.textContent = value ? String(value) : '';
      node.hidden = !value;
      if (value) node.setAttribute('aria-label', value + ' okunmamış');
      else node.removeAttribute('aria-label');
    }
  }

  function attach() {
    if (!available()) return null;
    if (bridge !== root.TamgaUlak) {
      if (bridge) bridge.onmessage = null;
      bridge = root.TamgaUlak;
      bridge.onmessage = ({ data }) => {
        if (typeof data !== 'string' || !/^\d{1,4}$/.test(data)) return;
        const count = Number(data);
        if (count <= 1750) showCount(count);
      };
    }
    return bridge;
  }

  function send(payload) {
    try {
      const target = attach();
      if (!target) return false;
      target.postMessage(JSON.stringify(payload));
      return true;
    } catch { return false; }
  }

  function refresh() {
    if (!send({ action: 'unread' })) showCount(0);
  }

  function open(tab, query = '') {
    if (!Object.hasOwn(tabs, tab)) return false;
    const text = tab === 'aramalar' && typeof query === 'string' ? query.trim().slice(0, 100) : '';
    const dark = doc?.documentElement.dataset.theme !== 'light';
    return send({ action: 'open', tab, dark, ...(text ? { query: text } : {}) });
  }

  function openRoute(route) {
    if (typeof route !== 'string') return false;
    const match = /^ulak(?:\/(gelen|aramalar|ayarlar))?$/.exec(route);
    return match ? open(match[1] || 'gelen') : false;
  }

  function badge() {
    return `<span class="ulak-badge" data-ulak-unread${unread ? ` aria-label="${unread} okunmamış"` : ' hidden'}>${unread || ''}</span>`;
  }

  function shortcut() {
    return `<button type="button" class="otag30-ulak" data-ulak-shortcut data-go="ulak"${unread ? '' : ' hidden'}>
      ${tamga.hub.art('ulak')}<strong>ULAK</strong>${badge()}
    </button>`;
  }

  function view(tab) {
    if (!available()) return `<div class="card ulak-launch"><p>${androidOnly}</p></div>`;
    return `<div class="card ulak-launch">
      <button type="button" class="btn" data-ulak-open="${tab}">${tabs[tab]}</button>
      <p data-ulak-status role="status"></p>
    </div>`;
  }

  function peopleSearch() {
    return available()
      ? `<form class="divan30-kisi-ara" data-ulak-people>
        <div class="divan20-field"><label for="divan30-kisi">ULAK’ta kişi ara</label>
          <input type="search" id="divan30-kisi" name="person" placeholder="Ad veya soyad" autocomplete="off"
            enterkeyhint="search" spellcheck="false" minlength="2" maxlength="100" required>
        </div>
        <button type="submit" class="btn">Kişilerde ara</button>
        <p data-ulak-status role="status"></p>
      </form>`
      : '<p class="divan30-kisi-ara">Telefondaki kişileri Android’deki ULAK’ta arayabilirsin.</p>';
  }

  function updateStatus(node, text) {
    const status = node?.querySelector('[data-ulak-status]');
    if (status) status.textContent = text;
  }

  doc?.addEventListener('click', event => {
    const target = event.target.closest('[data-ulak-open]');
    if (!target || open(target.dataset.ulakOpen)) return;
    updateStatus(target.closest('.ulak-launch'), androidOnly);
  });
  doc?.addEventListener('submit', event => {
    const form = event.target;
    if (!form.hasAttribute('data-ulak-people')) return;
    event.preventDefault();
    const field = form.elements.person;
    if (field.value.trim().length < 2) return updateStatus(form, 'En az iki harf gir.');
    if (!open('aramalar', field.value)) return updateStatus(form, androidOnly);
    field.value = '';
    updateStatus(form, '');
  });
  doc?.addEventListener('visibilitychange', () => { if (!doc.hidden) refresh(); });
  root.addEventListener?.('focus', refresh);

  tamga.ulak = { badge, openRoute, peopleSearch, refresh, shortcut, view, okunmamis: () => unread };
})(globalThis);
