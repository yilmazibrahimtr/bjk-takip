(function (root) {
  'use strict';

  const tamga = root.TAMGA;
  const esc = value => String(value ?? '').replace(/[&<>"']/g, character =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
  const exactTrip = id => 'seyahat/ziyaretler?ziyaret=' + encodeURIComponent(id);
  const exactRecord = item => item.scope + '?kayit=' + encodeURIComponent(item.id);
  const formatDate = value => tamga.seyirDates.format(value);
  const isPlan = trip => trip.dossier?.phase === 'plan';
  const phaseLabel = trip => isPlan(trip) ? 'Hazırlık' : 'Ziyaret';

  async function searchEntries() {
    const trips = await tamga.seyirStore.listTrips();
    return trips.map(trip => ({
      title: [trip.city, trip.country].filter(Boolean).join(', '),
      subtitle: [phaseLabel(trip), formatDate(trip.start || trip.end), trip.event].filter(Boolean).join(' · '),
      route: exactTrip(trip.id),
      recordId: trip.id,
      date: trip.start || trip.end || '',
      kind: 'seyahat',
    }));
  }

  async function addPhotos(tripId, files) {
    const rows = [];
    const given = Array.from(files || []);
    for (const file of given) {
      const name = String(file?.name || 'Gezi fotoğrafı').slice(0, 1024);
      const type = tamga.seyirArchive.photoType(file?.type || '', name);
      if (!type || !file.size || file.size > tamga.seyirArchive.MAX_PHOTO) continue;
      rows.push({ id: 'photo-' + root.crypto.randomUUID(), tripId, name, blob: file.slice(0, file.size, type), added: Date.now() });
    }
    if (rows.length) await tamga.seyirStore.addPhotos(tripId, rows);
    return { added: rows.length, skipped: given.length - rows.length };
  }

  function renderPanel(trip) {
    return '<section class="seyir-dossier" data-seyir-dossier aria-label="Seyahat dosyası">' +
      renderBody(trip, null, null) + '</section>';
  }

  function control(id, label, title, rows, empty) {
    return `<form class="seyir-dossier-form" data-dosya-form="${id}">
      <label><span>${label}</span><select name="id" required ${rows.length ? '' : 'disabled'}>
        <option value="">${esc(rows.length ? title : empty)}</option>
        ${rows.map(item => `<option value="${esc(item.id)}">${esc(item.title)}</option>`).join('')}
      </select></label>
      <button ${rows.length ? '' : 'disabled'}>Bağla</button>
    </form>`;
  }

  function refButton(item) {
    return `<button type="button" data-go="${esc(exactRecord(item))}">${esc(item.title)}</button>`;
  }

  function unlink(kind, id, label) {
    return `<button data-dosya="${kind}-remove" data-id="${esc(id)}" type="button" aria-label="${esc(label)}">×</button>`;
  }

  function renderBody(trip, local, finance) {
    const dossier = tamga.seyirArchive.dossierData(trip.dossier);
    const tasks = dossier.tasks;
    const documents = local?.documents || [];
    const plans = local?.plans || [];
    const approved = finance?.rows || [];
    const plan = plans.find(item => item.id === dossier.plan);
    const expenseLabel = item => [item.title, formatDate(item.date),
      `${new Intl.NumberFormat('tr-TR').format(item.amount)} ${item.currency}`].join(' · ');
    const knownDocs = new Map(documents.map(item => [item.id, item]));
    const knownExpenses = new Map(approved.map(item => [item.id, item]));
    const currencyTotals = new Map();
    for (const id of dossier.expenses) {
      const row = knownExpenses.get(id);
      if (row) currencyTotals.set(row.currency, (currencyTotals.get(row.currency) || 0) + row.amount);
    }
    return `<div class="seyir-dossier-top">
      <div><p class="seyir-dossier-kicker">SEYAHAT DOSYASI</p><h2>${isPlan(trip) ? 'Yola çıkmadan önce' : 'Hazırlık ve kayıtlar'}</h2></div>
      ${isPlan(trip) ? '<button type="button" class="seyir-dossier-action" data-dosya="finish">Ziyaret olarak kaydet</button>' : ''}
    </div>
    <div class="seyir-dossier-grid">
      <section class="seyir-dossier-card">
        <h3>Hazırlık listesi${tasks.length ? ` <span>${tasks.filter(task => task.checked).length}/${tasks.length}</span>` : ''}</h3>
        ${tasks.length ? `<ul class="seyir-dossier-rows">${tasks.map(task => `<li>
          <label><input type="checkbox" data-dosya-check="${esc(task.id)}" ${task.checked ? 'checked' : ''}><span>${esc(task.title)}</span></label>
          ${unlink('task', task.id, 'Hazırlığı kaldır: ' + task.title)}</li>`).join('')}</ul>` : ''}
        <form class="seyir-dossier-form" data-dosya-form="task">
          <label><span>Hazırlık maddesi</span><input name="title" maxlength="180" required placeholder="Örn. Bileti kontrol et"></label><button>Ekle</button>
        </form>
        <details class="seyir-dossier-source"><summary>Seyahat planı</summary>
          ${plan ? `<div class="seyir-dossier-current">${refButton(plan)}${unlink('plan', plan.id, 'Plan bağlantısını kaldır')}</div>` : ''}
          ${plan?.description ? `<p class="seyir-muted">${esc(plan.description)}</p>` : ''}
          ${dossier.plan && !plan && local?.unlocked ? '<p class="seyir-muted">Bağlı plan yerel arşivde bulunamadı.</p>' : ''}
          ${local?.unlocked ? control('plan', 'Mevcut plan', 'Plan seç', plans.filter(item => item.id !== dossier.plan), 'Bağlanabilecek plan yok') :
            '<p class="seyir-muted">Plan seçmek için yerel arşivin kilidini aç.</p>'}
          <button type="button" data-go="seyahat/planlar">Seyahat planlarını aç</button>
        </details>
      </section>
      <section class="seyir-dossier-card">
        <h3>KASA belgeleri${dossier.documents.length ? ` <span>${dossier.documents.length}</span>` : ''}</h3>
        ${local?.unlocked && dossier.documents.length ? `<ul class="seyir-dossier-rows">${dossier.documents.map(id => `<li>
          ${knownDocs.has(id) ? refButton(knownDocs.get(id)) : '<span class="seyir-muted">Belge bu cihazda bulunamadı.</span>'}
          ${unlink('document', id, 'Belge bağlantısını kaldır')}</li>`).join('')}</ul>` : ''}
        ${local?.unlocked ? control('document', 'Mevcut belge', 'Belge seç', documents.filter(item => !dossier.documents.includes(item.id)), 'Bağlanabilecek belge yok') :
          '<p class="seyir-muted">Belgeleri seçmek ve görmek için KASA’nın kilidini aç.</p>'}
        <button type="button" data-go="kasa/belgeler">KASA’yı aç</button>
      </section>
      <section class="seyir-dossier-card">
        <h3>DEFTERDAR harcamaları${dossier.expenses.length ? ` <span>${dossier.expenses.length}</span>` : ''}</h3>
        ${currencyTotals.size ? `<p class="seyir-dossier-total">${[...currencyTotals].map(([currency, amount]) =>
          `<b>${esc(new Intl.NumberFormat('tr-TR').format(amount))} ${esc(currency)}</b>`).join('')}</p>` : ''}
        ${finance?.ready && dossier.expenses.length ? `<ul class="seyir-dossier-rows">${dossier.expenses.map(id => {
          const item = knownExpenses.get(id);
          return `<li>${item ? `<button type="button" data-dosya-expense="${esc(id)}">${esc(expenseLabel(item))}</button>` :
            '<span class="seyir-muted">Harcama yüklenen kayıtlarda bulunamadı.</span>'}
            ${unlink('expense', id, 'Harcama bağlantısını kaldır')}</li>`;
        }).join('')}</ul>` : ''}
        ${finance?.ready ? control('expense', 'Onaylı harcama', 'Harcama seç', approved.filter(item => !dossier.expenses.includes(item.id))
          .slice(0, 200).map(item => ({ id: item.id, title: expenseLabel(item) })), 'Bağlanabilecek onaylı harcama yok') :
          '<button type="button" class="seyir-dossier-action" data-dosya="finance">Onaylı harcamaları göster</button>'}
        ${finance?.error ? `<p class="seyir-muted">${esc(finance.error)}</p>` : ''}
        <button type="button" data-go="finans/harcamalar">DEFTERDAR’ı aç</button>
      </section>
    </div><p class="seyir-dossier-message" data-dosya-status role="status"></p>`;
  }

  function localTitle(record) {
    return String(record.values?.title || '').trim();
  }

  async function readLocal() {
    const source = tamga.localArchive;
    if (!source?.unlocked()) return { unlocked: false };
    const rows = (await source.list(true)).filter(row => localTitle(row));
    return {
      unlocked: true,
      plans: rows.filter(row => row.scope === 'seyahat/planlar').map(row => ({
        id: row.id, title: localTitle(row), scope: row.scope,
        description: [row.values.date && formatDate(row.values.date), row.values.transport, row.values.stay].filter(Boolean).join(' · '),
      })),
      documents: rows.filter(row => ['kasa/belgeler', 'kasa/sureler', 'kasa/tarayici'].includes(row.scope))
        .map(row => ({ id: row.id, title: localTitle(row), scope: row.scope })),
    };
  }

  function bindPanel(trip, changed) {
    const panel = root.document.querySelector('[data-seyir-dossier]');
    if (!panel) return;
    let local, finance, saving = false;
    let selected = trip;
    function status(message) {
      if (panel.isConnected) panel.querySelector('[data-dosya-status]').textContent = message;
    }
    function paint() {
      if (!panel.isConnected) return;
      const opened = panel.querySelector('.seyir-dossier-source')?.open;
      panel.innerHTML = renderBody(selected, local, finance);
      if (opened) panel.querySelector('.seyir-dossier-source').open = true;
    }
    async function update(change, keepsFocus = '') {
      if (saving) return;
      saving = true;
      try {
        selected = await tamga.seyirStore.editDossier(selected.id, change);
        const phaseChanged = isPlan(trip) !== isPlan(selected);
        changed(selected, phaseChanged);
        if (!phaseChanged) {
          paint();
          if (keepsFocus) panel.querySelector(keepsFocus)?.focus();
          status('Seyahat dosyası kaydedildi.');
        }
      } catch (error) {
        paint();
        status(error.message || 'Değişiklik kaydedilemedi.');
      } finally {
        saving = false;
      }
    }
    readLocal().then(value => {
      local = value;
      if (local.unlocked && !panel.contains(root.document.activeElement)) paint();
    }).catch(() => status('KASA ve plan kayıtları okunamadı.'));

    panel.onsubmit = event => {
      const form = event.target.closest('[data-dosya-form]');
      if (!form) return;
      event.preventDefault();
      const data = new FormData(form);
      const id = String(data.get('id') || '');
      if (form.dataset.dosyaForm === 'task') {
        const title = String(data.get('title') || '').trim();
        if (title) update(value => ({ ...value, tasks: [...value.tasks, { id: root.crypto.randomUUID(), title, checked: false }] }),
          '[data-dosya-form="task"] input');
      } else if (form.dataset.dosyaForm === 'document' && local?.documents.some(row => row.id === id)) {
        update(value => ({ ...value, documents: [...new Set([...value.documents, id])] }));
      } else if (form.dataset.dosyaForm === 'plan' && local?.plans.some(row => row.id === id)) {
        update(value => ({ ...value, plan: id }));
      } else if (form.dataset.dosyaForm === 'expense' && finance?.rows.some(row => row.id === id)) {
        update(value => ({ ...value, expenses: [...new Set([...value.expenses, id])] }));
      }
    };
    panel.onchange = event => {
      const id = event.target.dataset.dosyaCheck;
      if (!id) return;
      if (saving) { event.target.checked = !event.target.checked; return; }
      const checked = event.target.checked;
      update(value => ({ ...value, tasks: value.tasks.map(task => task.id === id ? { ...task, checked } : task) }),
        '[data-dosya-check="' + root.CSS.escape(id) + '"]');
    };
    panel.onclick = async event => {
      const reference = event.target.closest('[data-dosya-expense]');
      if (reference) {
        if (!root.BJKP?.openExpense?.(reference.dataset.dosyaExpense)) root.bjkNavigate?.('finans/harcamalar');
        return;
      }
      const button = event.target.closest('[data-dosya]');
      if (!button || saving) return;
      const { dosya: action, id } = button.dataset;
      if (action === 'finish') update(value => ({ ...value, phase: 'visit' }));
      if (action === 'task-remove') update(value => ({ ...value, tasks: value.tasks.filter(task => task.id !== id) }));
      if (action === 'plan-remove') update(value => ({ ...value, plan: '' }));
      if (action === 'document-remove') update(value => ({ ...value, documents: value.documents.filter(item => item !== id) }));
      if (action === 'expense-remove') update(value => ({ ...value, expenses: value.expenses.filter(item => item !== id) }));
      if (action === 'finance') {
        button.disabled = true;
        status('Onaylı harcamalar açılıyor…');
        try {
          if (!root.BJKP?.approvedExpenses) throw Error('DEFTERDAR bu görünümde kullanılamıyor.');
          const rows = await root.BJKP.approvedExpenses();
          finance = { ready: true, rows: rows.slice().sort((a, b) => {
            const year = (selected.start || selected.end || '').slice(0, 4);
            return Number(Boolean(year && b.date?.startsWith(year))) - Number(Boolean(year && a.date?.startsWith(year))) ||
              String(b.date).localeCompare(String(a.date));
          }) };
        } catch (error) {
          finance = { error: error.message || 'Onaylı harcamalar açılamadı.' };
        }
        paint();
      }
    };
  }

  tamga.seyir20 = { exactTrip, recordRoute: exactTrip, isPlan, phaseLabel, searchEntries, addPhotos, renderPanel, bindPanel };
})(globalThis);
