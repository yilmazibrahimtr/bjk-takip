(function (root) {
  'use strict';

  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const sports = [
    ['Futbol', 'Futbol'],
    ['Basketbol', 'Basketbol'],
    ['Spor / Diğer', 'Diğer sporlar'],
  ];
  let catalogue;

  function load() {
    if (!catalogue) {
      catalogue = root.fetch('data/x-takibi.json').then(async response => {
        if (!response.ok) throw new Error('X takip listesi yüklenemedi.');
        const rows = await response.json();
        if (!Array.isArray(rows)) throw new Error('X takip listesi okunamadı.');
        return rows.filter(row => typeof row?.handle === 'string' && /^[a-z0-9_]{1,15}$/i.test(row.handle));
      }).catch(error => {
        catalogue = undefined;
        throw error;
      });
    }
    return catalogue;
  }

  function initials(name) {
    return name.trim().split(/\s+/u).slice(0, 2).map(word => Array.from(word)[0]).join('').toLocaleUpperCase('tr');
  }

  function card(profile, detail) {
    const { handle, photo } = profile;
    const name = typeof profile.name === 'string' && profile.name.trim() ? profile.name : handle;
    const image = photo === true
      ? `<img src="img/x-takibi/${handle.toLowerCase()}.webp" alt="" width="40" height="40" loading="lazy" decoding="async" data-image-error="remove">`
      : '';
    const club = (profile.team === true && root.TAMGA.sports?.teamName?.(name, profile.category === 'Basketbol' ? 'b' : 'f')) || esc(name);
    return `<li><a class="x-profile" href="https://x.com/${handle}" target="_blank" rel="noopener noreferrer">
      <span class="x-profile-avatar" aria-hidden="true">${esc(initials(name))}${image}</span>
      <span class="x-profile-info"><strong>${club}</strong><span>@${handle}</span>${detail ? `<small>${esc(detail)}</small>` : ''}</span>
      <span class="x-profile-arrow" aria-hidden="true">↗</span>
    </a></li>`;
  }

  function list(rows, detail) {
    return rows.length ? `<ul class="x-profile-list" role="list">${rows.map(row => card(row, row[detail])).join('')}</ul>` : '';
  }

  function group(title, rows, detail) {
    return rows.length ? `<section class="x-profile-group"><h2>${title}</h2>${list(rows, detail)}</section>` : '';
  }

  async function render(section) {
    const newsHeading = section === 'haberler' ? '<h2>X’teki spor kaynakları</h2>' : '';
    try {
      const all = await load();
      const rows = all.filter(row => row.section === section);
      const html = section === 'spor'
        ? sports.map(([category, title]) => group(title, rows.filter(row => row.category === category), 'type')).join('') +
          group('Sekmesi seçilmemiş', all.filter(row => row.section === 'belirtilmemis'), 'category')
        : list(rows, section === 'ahval' ? 'category' : 'type');
      return newsHeading + (html || '<p class="empty">Bu bölümde henüz bir X hesabı yok.</p>');
    } catch {
      return newsHeading + '<p class="empty" role="status">X hesapları yüklenemedi. Sayfayı yeniden açarak tekrar deneyebilirsin.</p>';
    }
  }

  root.TAMGA = root.TAMGA || {};
  root.TAMGA.xFollow = { render };
})(window);
