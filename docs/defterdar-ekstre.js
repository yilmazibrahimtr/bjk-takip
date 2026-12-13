(function (root) {
  'use strict';

  const archive = root.TAMGA.localArchive;
  const scope = 'finans/banka-ekstresi';
  const recordId = '69c77b83-fc8a-4213-927d-e01523705224';
  const fmt = new Intl.NumberFormat('tr-TR');
  const money = value => fmt.format(value) + ' ₩';
  const esc = value => String(value).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch]);
  const date = value => value.slice(0, 10).split('-').reverse().join('.');
  const paymentName = { automatic: 'Otomatik tahsilat', card: 'Kart borcu ödemesi', recurring: 'Düzenli ödeme adayı' };
  const kinds = { bank: 'Banka hareketi', card: 'Kart hareketi', bill: 'Fatura alt kalemi' };
  const scheduleStatus = { upcoming: 'Bir sonraki ödeme', ending: 'İptal edildi · erişim bitişi' };
  const financeRoute = 'finans/duzenli?abonelik=';
  const seoulDate = new Intl.DateTimeFormat('sv-SE', { dateStyle: 'short', timeZone: 'Asia/Seoul' });
  const text = value => typeof value === 'string' && value.length <= 120 && !/(?:\d[\s*.-]*){8}|[\x00-\x1f]/.test(value);
  const amount = value => Number.isSafeInteger(value) && Math.abs(value) <= 1e12;
  const idValid = id => typeof id === 'string' && /^[a-f0-9]{64}$/.test(id);
  const dateTimeValid = value => typeof value === 'string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(value) &&
    Number.isFinite(Date.parse(value + 'Z')) && new Date(value + 'Z').toISOString().slice(0, 16) === value;

  function normalize(input) {
    const extended = input?.format === 'tamga-banka-ekstresi-v2';
    if ((!extended && input?.format !== 'tamga-banka-ekstresi-v1') || input.currency !== 'KRW' ||
      !Array.isArray(input.transactions) || input.transactions.length > 12000 ||
      (!input.transactions.length && !(extended && input.subscriptions?.length))) {
      throw Error('Geçerli bir TAMGA banka ekstresi dosyası seç.');
    }
    const ids = new Set();
    const transactions = input.transactions.map(row => {
      const kind = extended ? row?.kind : 'bank';
      const source = extended ? row?.source : 'Banka hesabı';
      const status = extended ? row?.status : '';
      if (!row || !idValid(row.id) || ids.has(row.id) || !dateTimeValid(row.at) ||
        !text(row.channel) || !text(row.payee) || !text(row.category) || !row.category ||
        !Object.hasOwn(kinds, kind) || !text(source) || !source || !text(status) ||
        ![row.debit, row.credit].every(amount) || (kind === 'bank' ? !amount(row.balance) : row.balance !== null) ||
        row.debit < 0 || row.credit < 0 ||
        (row.debit > 0 && row.credit > 0) ||
        !(row.payment === '' || (row.debit > 0 && row.payee && Object.hasOwn(paymentName, row.payment)))) {
        throw Error('Ekstrede geçersiz, yinelenen veya hassas bilgi içeren satır var.');
      }
      ids.add(row.id);
      const { id, at, channel, payee, category, debit, credit, balance, payment } = row;
      return { id, at, channel, payee, category, debit, credit, balance, payment, kind, source, status };
    });
    const entries = extended ? input.subscriptions ?? [] : [];
    if (!Array.isArray(entries) || entries.length > 1000) throw Error('Abonelik listesi geçersiz.');
    const subscriptions = entries.map(row => {
      if (!row || !idValid(row.id) || ids.has(row.id) || typeof row.on !== 'string' || row.on.length !== 10 ||
        !dateTimeValid(row.on + 'T00:00') || !text(row.name) || !row.name || !text(row.source) || !row.source ||
        !Object.hasOwn(scheduleStatus, row.status) ||
        (row.status === 'upcoming' ? !amount(row.amount) || row.amount <= 0 : row.amount !== null)) {
        throw Error('Abonelik listesinde geçersiz veya yinelenen kayıt var.');
      }
      ids.add(row.id);
      const { id, on, name, source, status, amount: price } = row;
      return { id, on, name, source, status, amount: price };
    });
    return { transactions, subscriptions, extended };
  }

  const existing = async () => (await archive.list(true)).find(row => row.id === recordId && row.scope === scope);

  function rowList(rows, payments) {
    if (!rows.length) return '<p class="small mute">Bu dönemde kayıt yok.</p>';
    return '<div class="list">' + rows.map(row => `<div class="crow fin-ekstre-row"><span><strong>${esc(row.payee || row.category)}</strong>
      <small>${date(row.at)} · ${esc(payments ? paymentName[row.payment] : row.category)} · ${esc(row.source || 'Banka hesabı')}${row.status ? ' · ' + esc(row.status) : ''}</small></span>
      <b>${row.debit ? '−' + money(row.debit) : row.credit ? '+' + money(row.credit) : money(0)}</b></div>`).join('') + '</div>';
  }

  function subscriptionList(rows, selected) {
    return '<div class="list">' + rows.map(row => `<div class="crow fin-ekstre-row" data-abonelik="${esc(row.id)}"${row.id === selected ? ' tabindex="-1"' : ''}><span><strong>${esc(row.name)}</strong>
      <small>${date(row.on)} · ${esc(scheduleStatus[row.status])} · ${esc(row.source)}</small></span>
      ${row.amount === null ? '' : '<b>' + money(row.amount) + '</b>'}</div>`).join('') + '</div>';
  }

  async function widgetNext() {
    if (!archive.unlocked()) return null;
    const rows = (await existing())?.values?.subscriptions || [];
    if (!archive.unlocked()) return null;
    const today = seoulDate.format();
    const next = rows.filter(row => row.on >= today).sort((a,b) => a.on.localeCompare(b.on))[0];
    return next ? { id: next.id, title: next.name, date: next.on, status: next.status } : null;
  }

  function agendaLocked() {
    return `<button type="button" class="btn ghost" data-go="${financeRoute}takvim">Abonelik takvimini aç</button>`;
  }

  async function agendaPanel({ compact = false, day } = {}) {
    if (!archive.available()) return '';
    let rows;
    try {
      if (!archive.unlocked()) return !day && await archive.hasProfile() ? agendaLocked() : '';
      rows = (await existing())?.values?.subscriptions || [];
    } catch { return ''; }
    if (!archive.unlocked()) return day ? '' : agendaLocked();
    const today = seoulDate.format();
    // 2.19: Düzenli ödeme listesindeki (kira, fatura, sigorta, abonelik) yaklaşan ödemeler de gündeme girer.
    const liste = await root.TAMGA.duzenliListe?.gundem({ day }).catch(() => []) || [];
    const ayni = (a, b) => a.on === b.on && a.name.toLocaleLowerCase('tr-TR').replace(/\s+/g, '') === b.name.toLocaleLowerCase('tr-TR').replace(/\s+/g, '');
    const merged = [...rows, ...liste.filter(x => !rows.some(r => ayni(r, x)))];
    const upcoming = merged.filter(row => day ? row.on === day : row.on >= today).sort((a, b) => a.on.localeCompare(b.on));
    if (!upcoming.length) return '';
    const masked = root.TAMGA.hub?.preferences().privatePreview === true;
    const groups = [
      [day ? 'Düzenli ödemeler' : 'Yaklaşan düzenli ödemeler', 'upcoming', 5, 'Düzenli ödeme'],
      [day ? 'Erişim bitişleri' : 'Yaklaşan erişim bitişleri', 'ending', 2, 'Erişim bitişi'],
    ];
    return groups.map(([label, status, limit, privateLabel]) => {
      const group = upcoming.filter(row => row.status === status);
      if (!group.length) return '';
      const items = (compact ? group.slice(0, limit) : group).map(row => `<li><button type="button" data-go="${String(row.id).startsWith('dl:') ? 'finans/duzenli' : financeRoute + esc(row.id)}">
        <span><strong>${esc(masked ? 'Finans hatırlatması' : row.name)}</strong><small>${date(row.on)} · ${privateLabel}</small></span>
        ${!masked && row.amount !== null ? `<b>${money(row.amount)}</b>` : '<span aria-hidden="true">↗</span>'}
      </button></li>`).join('');
      return `<div><h3>${label}</h3><ul class="fin-abonelik-list">${items}</ul></div>`;
    }).join('');
  }

  async function render(panel, month, source, focus = false) {
    const output = panel.querySelector('[data-ekstre-view]');
    const selected = panel.dataset.ekstreSelection;
    if (!archive.available()) {
      output.textContent = 'Banka ekstresi için şifreli yerel arşiv gerekir.';
      return;
    }
    if (!archive.unlocked()) {
      const create = !await archive.hasProfile();
      output.innerHTML = `<form class="content-form" data-ekstre-unlock="${create}">
        <label>Yerel arşiv parolası <input type="password" name="password" required autocomplete="${create ? 'new-password' : 'current-password'}"></label>
        ${create ? '<label>Parolayı tekrar gir <input type="password" name="confirmation" required autocomplete="new-password"></label>' : ''}
        <button class="btn" type="submit">${create ? 'Şifreli arşiv oluştur' : 'Arşivin kilidini aç'}</button></form>`;
      if (selected && focus && panel.open && panel.isConnected) output.querySelector('[name=password]')?.focus();
      return;
    }
    const saved = await existing();
    if (!panel.open || !panel.isConnected || !archive.unlocked()) return;
    const rows = saved?.values?.transactions || [];
    const subscriptions = saved?.values?.subscriptions || [];
    const months = [...new Set(rows.map(row => row.at.slice(0, 7)))];
    const sources = [...new Set(rows.map(row => row.source || 'Banka hesabı'))].sort((a, b) => a.localeCompare(b, 'tr'));
    const active = months.includes(month) ? month : months[0];
    const period = rows.filter(row => row.at.startsWith(active) && (!source || (row.source || 'Banka hesabı') === source));
    const payments = period.filter(row => row.payment && row.kind !== 'bill');
    const bills = period.filter(row => row.kind === 'bill');
    const movements = period.filter(row => row.kind !== 'bill');
    const paymentView = panel.dataset.ekstre === 'payments';
    const today = seoulDate.format();
    const schedules = [
      ['Yaklaşan ödemeler', subscriptions.filter(row => row.status === 'upcoming' && row.on >= today)],
      ['İptal edilen abonelikler · erişim bitişi', subscriptions.filter(row => row.status === 'ending')],
      ['Geçmiş planlı ödemeler', subscriptions.filter(row => row.status === 'upcoming' && row.on < today)],
    ];
    const calendar = '<h3 data-abonelik-takvim tabindex="-1">Abonelik takvimi</h3>' +
      (subscriptions.length ? schedules.map(([title, group]) => group.length ? '<h4>' + title + '</h4>' + subscriptionList(group, selected) : '').join('') :
        '<p class="small mute">Henüz abonelik aktarılmadı.</p>');
    const importForm = `<form class="content-form" data-ekstre-import>
      <label>TAMGA ekstre dosyası <input type="file" name="statement" accept=".json,application/json" required></label>
      <div class="inline"><button class="btn" type="submit">İçe aktar</button><button type="button" class="btn ghost" data-ekstre-lock>Kilitle</button></div>
      </form>`;
    output.innerHTML = (paymentView ? calendar + '<details><summary>Ekstre veya abonelik dosyası aktar</summary>' + importForm + '</details>' : importForm + '<button type="button" class="btn ghost" data-go="finans/duzenli">Düzenli ödemeleri aç</button>') + `${rows.length ? `<p>${fmt.format(rows.length)} işlem · ${date(rows.at(-1).at)} – ${date(rows[0].at)}</p>
      <label>Dönem <select data-ekstre-month>${months.map(key => `<option value="${key}" ${key === active ? 'selected' : ''}>${new Intl.DateTimeFormat('tr-TR', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(key + '-01T00:00:00Z'))}</option>`).join('')}</select></label>
      ${sources.length > 1 ? `<label>Kaynak <select data-ekstre-source><option value="">Tüm kaynaklar</option>${sources.map(value => `<option ${value === source ? 'selected' : ''}>${esc(value)}</option>`).join('')}</select></label>` : ''}
      ${paymentView ? '' : `<details><summary>Banka ve kart hareketleri · ${movements.length}</summary>${rowList(movements, false)}</details>`}` : '<p class="small mute">Henüz ekstre aktarılmadı.</p>'}
      ${paymentView && rows.length ? `<details><summary>Ekstreden gelen ödemeler</summary>
        ${rows.length ? `<h4>Seçilen dönemin ekstre ödemeleri · ${payments.length}</h4>${rowList(payments, true)}` : ''}
        ${bills.length ? `<h4>Seçilen dönemin operatör fatura ayrıntıları · ${bills.length}</h4>${rowList(bills, false)}` : ''}
      </details>` : ''}`;
    if (selected && focus) {
      const target = idValid(selected) ? output.querySelector(`[data-abonelik="${selected}"]`) : output.querySelector('[data-abonelik-takvim]');
      if (target) target.focus();
      else if (idValid(selected)) report(panel, 'Seçilen abonelik kaydı bu arşivde bulunamadı.');
    }
  }

  function selectedSubscriptionRoute() {
    const selection = new URLSearchParams(root.location.hash.split('?')[1]).get('abonelik');
    return selection === 'takvim' || idValid(selection) ? selection : '';
  }

  function panel(mode = 'statement') {
    const selection = mode === 'payments' ? selectedSubscriptionRoute() : '';
    const target = selection ? ` data-ekstre-selection="${selection}"` : '';
    return `<details class="card fin-ekstre" data-ekstre="${mode}"${mode === 'payments' ? ' open' : ''}${target}><summary>${mode === 'payments' ? 'Abonelikler ve ekstre ödemeleri' : 'Banka ve kart ekstresi'}</summary>
      <p class="small mute">İşlemler bu cihazın şifreli arşivine kaydedilir. Harcama ve gelir toplamların ekstre aktarımından etkilenmez.</p>
      <div data-ekstre-view></div><p class="small" role="status" data-ekstre-status></p></details>`;
  }

  function report(panel, message) {
    panel.querySelector('[data-ekstre-status]').textContent = message;
  }

  const opening = new WeakSet();
  function open(panel) {
    if (opening.has(panel) || panel.querySelector('[data-ekstre-view]').hasChildNodes()) return;
    opening.add(panel);
    render(panel, undefined, undefined, true).catch(() => report(panel, 'Şifreli ekstre okunamadı.')).finally(() => opening.delete(panel));
  }

  root.document.addEventListener('toggle', event => {
    const panel = event.target;
    if (!panel.matches?.('[data-ekstre]')) return;
    if (panel.open) open(panel);
    else panel.querySelector('[data-ekstre-view]').replaceChildren();
  }, true);

  root.document.addEventListener('change', event => {
    const input = event.target;
    if (!input.matches('[data-ekstre-month], [data-ekstre-source]')) return;
    const panel = input.closest('[data-ekstre]');
    render(panel, panel.querySelector('[data-ekstre-month]')?.value, panel.querySelector('[data-ekstre-source]')?.value)
      .catch(() => report(panel, 'Ekstre görünümü açılamadı.'));
  });

  root.document.addEventListener('click', event => {
    const button = event.target.closest('[data-ekstre-lock]');
    if (!button) return;
    archive.lock();
    const panel = button.closest('[data-ekstre]');
    panel.querySelector('[data-ekstre-view]').replaceChildren();
    report(panel, 'Ekstre kilitlendi.');
    render(panel).catch(() => report(panel, 'Arşiv açılamadı.'));
  });

  root.document.addEventListener('submit', async event => {
    const form = event.target;
    if (!form.matches('[data-ekstre-unlock], [data-ekstre-import]')) return;
    event.preventDefault();
    const panel = form.closest('[data-ekstre]');
    const button = form.querySelector('button[type=submit]');
    if (button.disabled) return;
    button.disabled = true;
    try {
      const data = new FormData(form);
      if (form.hasAttribute('data-ekstre-unlock')) {
        const create = form.dataset.ekstreUnlock === 'true';
        const password = data.get('password');
        if (create && password !== data.get('confirmation')) throw Error('Parolalar eşleşmiyor.');
        await archive.unlock(password, create);
        report(panel, 'Arşivin kilidi açıldı.');
      } else {
        const file = data.get('statement');
        if (!file?.size || file.size > 5_000_000) throw Error('En fazla 5 MB boyutunda bir TAMGA ekstre dosyası seç.');
        let input;
        try { input = JSON.parse(await file.text()); } catch { throw Error('Ekstre dosyası okunamadı.'); }
        const incoming = normalize(input);
        const old = await existing();
        const merged = new Map((old?.values.transactions || []).map(row => [row.id, row]));
        const before = merged.size;
        incoming.transactions.forEach(row => {
          if (incoming.extended || !merged.has(row.id)) merged.set(row.id, row);
        });
        const transactions = [...merged.values()].sort((a, b) => b.at.localeCompare(a.at));
        if (transactions.length > 12000) throw Error('Yerel ekstre arşivi 12.000 işlemle sınırlıdır.');
        const calendar = new Map((old?.values.subscriptions || []).map(row => [row.id, row]));
        incoming.subscriptions.forEach(row => calendar.set(row.id, row));
        const subscriptions = [...calendar.values()].sort((a, b) => a.on.localeCompare(b.on));
        if (subscriptions.length > 1000) throw Error('Abonelik takvimi 1.000 kayıtla sınırlıdır.');
        await archive.save({ scope, values: { title: 'Banka ekstresi', transactions, subscriptions } }, old || { id: recordId, revision: 0 }, { encrypted: true });
        report(panel, `${fmt.format(merged.size - before)} yeni işlem eklendi. ${fmt.format(incoming.transactions.length - (merged.size - before))} işlem arşivde vardı.${incoming.subscriptions.length ? ' Abonelik takvimi güncellendi.' : ''}`);
      }
      root.TAMGA.widget?.gonder(true);
      if (panel.open) await render(panel, undefined, undefined, true);
    } catch (error) {
      form.querySelector('input[type=password]')?.select();
      report(panel, error.message || 'Ekstre işlemi tamamlanamadı.');
    } finally {
      button.disabled = false;
    }
  });

  root.addEventListener('pagehide', () => {
    root.document.querySelectorAll('[data-ekstre][open]').forEach(panel => { panel.open = false; });
    root.document.querySelectorAll('[data-subscription-agenda]').forEach(panel => {
      if (panel.firstElementChild) panel.innerHTML = agendaLocked();
    });
  });
  function afterRoute(view) {
    if (view !== 'finans') return;
    const panel = root.document.querySelector('[data-ekstre="payments"][open]');
    if (panel) open(panel);
  }

  root.TAMGA.bankStatement = { panel, agendaPanel, selectedSubscriptionRoute, afterRoute, widgetNext };
})(window);
