(function (root) {
  'use strict';

  const limit = 5;
  const nameKey = value => String(value ?? '').trim().toLocaleLowerCase('tr').normalize('NFKD')
    .replace(/\p{Diacritic}/gu, '').replace(/ı/g, 'i').replace(/\s+/g, ' ');
  const queryKey = (query, filter) => `${filter}:${nameKey(query)}`;
  const sameEntity = (a, b) => Boolean(a.id && a.id === b.id && a.kind === b.kind);
  const visible = (items, key) => items.find(item => item.key === key);

  function create(storage, legacy = () => [], sport = 'f') {
    const storageKey = sport === 'b' ? 'tamga:radar:gecmis:basketbol:v1' : 'tamga:radar:gecmis:v1';
    function read() {
      const saved = storage.getItem(storageKey);
      if (saved === null) {
        const initial = legacy().map(record => ({
          key: `archive:${record.id}`, query: record.title, filter: 'player', kind: 'player',
          name: record.title, id: record.radarEntityId, archiveId: record.id, links: record.radarLinks || {},
          starred: true, recent: false,
        }));
        return write(initial);
      }
      const items = JSON.parse(saved);
      if (!Array.isArray(items)) throw Error('Takip listesi okunamadı.');
      return items;
    }

    function write(items) {
      let count = 0;
      const kept = items.map(item => item.recent && ++count > limit ? { ...item, recent: false } : item)
        .filter(item => item.recent || item.starred);
      storage.setItem(storageKey, JSON.stringify(kept));
      return kept;
    }

    function remember(query, filter, fromKey) {
      const items = read();
      const key = fromKey || queryKey(query, filter);
      const existing = visible(items, key) || items.find(item => !item.recent && item.starred &&
        item.filter === filter && nameKey(item.query) === nameKey(query));
      const entry = { ...existing, key: existing?.key || key, query, filter, recent: true };
      write([entry, ...items.filter(item => item.key !== entry.key)]);
      return entry;
    }

    function resolve(key, found) {
      const items = read();
      const current = visible(items, key);
      if (!current) return;
      const resolved = { ...current, id: found.id, name: found.name, kind: found.kind, links: found.links };
      const duplicates = items.filter(item => item.key !== key && sameEntity(item, resolved));
      const sameIdentity = sameEntity(current, resolved);
      const matches = [...duplicates, ...(sameIdentity ? [current] : [])];
      const updated = {
        ...resolved,
        starred: current.starred || matches.some(item => item.starred),
        archiveId: current.archiveId || matches.find(item => item.archiveId)?.archiveId,
        links: Object.assign({}, ...matches.map(item => item.links), resolved.links),
      };
      write(items.flatMap(item => item.key === key ? [updated] : duplicates.includes(item) ? [] : [item]));
    }

    function toggle(key) {
      const items = read();
      const entry = visible(items, key);
      if (!entry) return false;
      const starred = !entry.starred;
      write(items.map(item => item.key === key ? { ...item, starred } : item));
      return starred;
    }

    return { list: read, remember, resolve, toggle };
  }

  root.TAMGA ||= {};
  root.TAMGA.radarHistory = { create };
})(globalThis);
