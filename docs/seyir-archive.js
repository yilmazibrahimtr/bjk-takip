/* Version 2 stores a UTF-8 manifest followed by original photo bytes. */
(function (root) {
  'use strict';

  const MIME = 'application/octet-stream';
  const MAGIC = 'TAMGASY2';
  const HEADER_SIZE = 12;
  const MIB = 1024 * 1024;
  const MAX_FILE = 512 * MIB;
  const MAX_MANIFEST = 8 * MIB;
  const MAX_LEGACY = 64 * MIB;
  const MAX_PHOTO = 15 * MIB;
  const MAX_DOSSIER_ITEMS = 120;
  const PURPOSES = ['gorev', 'turistik', 'festival', 'diger'];
  const PEOPLE_FIELDS = ['companions', 'visitedPeople'];
  const dates = root.TAMGA.seyirDates;
  const IMAGES = {
    jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif',
    heic: 'image/heic', heif: 'image/heif', avif: 'image/avif', bmp: 'image/bmp',
    tif: 'image/tiff', tiff: 'image/tiff', svg: 'image/svg+xml', ico: 'image/x-icon'
  };

  function photoType(type, name) {
    if (/^image\/[a-z0-9.+-]+$/i.test(type)) return type.toLowerCase();
    const extension = /\.([a-z0-9]+)$/i.exec(name)?.[1].toLowerCase();
    return Object.prototype.hasOwnProperty.call(IMAGES, extension) ? IMAGES[extension] : '';
  }

  function invalid() {
    return Error('SEYİR yedeği geçersiz, eksik veya desteklenmeyen bir biçimde.');
  }

  function string(value, max, required = false) {
    if (typeof value !== 'string' || value.length > max || (required && !value.trim())) throw invalid();
    return value;
  }

  function peopleList(names) {
    if (!Array.isArray(names)) throw invalid();
    const seen = new Set();
    const people = [];
    for (const name of names) {
      if (typeof name !== 'string' || /[\r\n]/.test(name)) throw invalid();
      const display = name.trim();
      if (!display) continue;
      const key = display.normalize('NFC').toLocaleLowerCase('tr-TR');
      if (seen.has(key)) continue;
      seen.add(key);
      people.push(display);
    }
    return people;
  }

  const parsePeople = text => peopleList(text.split(/\r\n?|\n/));

  function mergePeople(existing, incoming) {
    const trip = { ...existing };
    let added = 0;
    for (const field of PEOPLE_FIELDS) {
      if (!incoming[field]?.length) continue;
      const previous = existing[field] || [];
      const people = peopleList([...previous, ...incoming[field]]);
      if (people.length > previous.length) {
        trip[field] = people;
        added += people.length - previous.length;
      }
    }
    return { trip, added };
  }

  function dossierData(value) {
    if (value == null) return { phase: 'visit', tasks: [], documents: [], expenses: [], plan: '' };
    if (typeof value !== 'object' || !['visit', 'plan'].includes(value.phase)) throw invalid();
    const list = (rows, convert) => {
      if (!Array.isArray(rows) || rows.length > MAX_DOSSIER_ITEMS) throw invalid();
      return rows.map(convert);
    };
    const reference = id => string(id, 128, true);
    const tasks = list(value.tasks, row => {
      if (!row || typeof row.checked !== 'boolean') throw invalid();
      return { id: reference(row.id), title: string(row.title, 180, true), checked: row.checked };
    });
    return {
      phase: value.phase,
      tasks: [...new Map(tasks.map(task => [task.id, task])).values()],
      documents: [...new Set(list(value.documents, reference))],
      expenses: [...new Set(list(value.expenses, reference))],
      plan: value.plan ? reference(value.plan) : '',
    };
  }

  function mergeDossier(existing, incoming) {
    if (!incoming) return existing;
    if (!existing) return dossierData(incoming);
    const current = dossierData(existing);
    const other = dossierData(incoming);
    const union = (a, b) => [...new Set([...a, ...b])].slice(0, MAX_DOSSIER_ITEMS);
    const ids = new Set(current.tasks.map(row => row.id));
    return {
      phase: current.phase,
      tasks: [...current.tasks, ...other.tasks.filter(row => !ids.has(row.id))].slice(0, MAX_DOSSIER_ITEMS),
      documents: union(current.documents, other.documents),
      expenses: union(current.expenses, other.expenses),
      plan: current.plan || other.plan,
    };
  }

  function tripData(row) {
    if (!row || !['yurtici', 'yurtdisi'].includes(row.scope) ||
        !Array.isArray(row.purposes) || row.purposes.length > PURPOSES.length ||
        !row.purposes.every(purpose => PURPOSES.includes(purpose))) throw invalid();
    const start = string(row.start, 16);
    const end = string(row.end, 16);
    for (const date of [start, end]) {
      if (date && !dates.parse(date)) throw invalid();
    }
    const trip = {
      id: string(row.id, 128, true), country: string(row.country, 90, true), city: string(row.city, 110, true),
      scope: row.scope, start, end, purposes: row.purposes, event: string(row.event, 180), notes: string(row.notes, 5000)
    };
    if (row.mapRegion != null) {
      if (typeof row.mapRegion !== 'string' || !/^(?:\d{2}|[A-Z0-9]{3})$/.test(row.mapRegion)) throw invalid();
      trip.mapRegion = row.mapRegion;
    }
    for (const field of PEOPLE_FIELDS) {
      if (!Object.prototype.hasOwnProperty.call(row, field)) continue;
      const people = peopleList(row[field]);
      if (people.length) trip[field] = people;
    }
    if (row.dossier != null) trip.dossier = dossierData(row.dossier);
    return trip;
  }

  function photoData(row, size) {
    if (!row || !Number.isInteger(size) || size < 1 || size > MAX_PHOTO) throw invalid();
    const name = string(row.name, 1024, true);
    return {
      id: string(row.id, 128, true), tripId: string(row.tripId, 128, true), name, size,
      type: photoType(string(row.type ?? '', 128), name),
      added: Number.isSafeInteger(row.added) && row.added >= 0 ? row.added : 0
    };
  }

  function checked(trips, photos) {
    const ids = new Set(trips.map(trip => trip.id));
    const photoIds = new Set(photos.map(photo => photo.id));
    if (ids.size !== trips.length || photoIds.size !== photos.length || photos.some(photo => !ids.has(photo.tripId))) {
      throw invalid();
    }
    return { trips, photos };
  }

  function pack(archive) {
    const trips = archive.trips.map(tripData);
    const photos = archive.photos.map(row => photoData({ ...row, type: row.blob.type }, row.blob.size));
    checked(trips, photos);
    const manifest = new TextEncoder().encode(JSON.stringify({ trips, photos }));
    if (manifest.byteLength > MAX_MANIFEST ||
        HEADER_SIZE + manifest.byteLength + photos.reduce((sum, photo) => sum + photo.size, 0) > MAX_FILE) {
      throw Error('Yedek çok büyük. Seyahatlerin yedeklerini ayrı ayrı alın (dosya başına en çok 512 MB).');
    }
    const header = new Uint8Array(HEADER_SIZE);
    header.set(new TextEncoder().encode(MAGIC));
    new DataView(header.buffer).setUint32(8, manifest.byteLength);
    return new Blob([header, manifest, ...archive.photos.map(row => row.blob)], { type: MIME });
  }

  async function unpack(file) {
    if (!file.size || file.size > MAX_FILE) throw Error('Yedek dosyası boş veya 512 MB sınırını aşıyor.');
    try {
      const header = await file.slice(0, HEADER_SIZE).arrayBuffer();
      const magic = new TextDecoder().decode(header.slice(0, 8));
      if (magic === 'TAMGAYK1') throw Error('Bu SEYİR yedeği şifreli. TAMGA uygulamasında arşiv kilidi açıkken içe aktarın.');
      if (magic !== MAGIC) return await unpackLegacy(file);
      if (header.byteLength !== HEADER_SIZE) throw invalid();
      const size = new DataView(header).getUint32(8);
      let offset = HEADER_SIZE + size;
      if (!size || size > MAX_MANIFEST || offset > file.size) throw invalid();
      const manifest = JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(
        await file.slice(HEADER_SIZE, offset).arrayBuffer()
      ));
      if (!Array.isArray(manifest?.trips) || !Array.isArray(manifest.photos)) throw invalid();
      const trips = manifest.trips.map(tripData);
      const photos = manifest.photos.map(row => {
        const info = photoData(row, row?.size);
        const end = offset + info.size;
        if (end > file.size) throw invalid();
        const blob = file.slice(offset, end, info.type || MIME);
        offset = end;
        return { id: info.id, tripId: info.tripId, name: info.name, added: info.added, blob };
      });
      if (offset !== file.size) throw invalid();
      return checked(trips, photos);
    } catch (error) {
      if (error instanceof SyntaxError || error instanceof TypeError || error.name === 'InvalidCharacterError') {
        throw invalid();
      }
      throw error;
    }
  }

  async function unpackLegacy(file) {
    if (file.size > MAX_LEGACY) throw Error('Eski JSON yedeği 64 MB sınırını aşıyor.');
    const data = JSON.parse(await file.text());
    if (data?.format !== 'tamga-seyir-backup-v1' || !Array.isArray(data.photos)) throw invalid();
    const trip = tripData(data.trip);
    const photos = data.photos.map(row => {
      const match = /^data:([^;,]*);base64,([a-z0-9+/]+={0,2})$/i.exec(row?.data);
      if (!match || match[2].length > Math.ceil(MAX_PHOTO / 3) * 4) throw invalid();
      const bytes = Uint8Array.from(atob(match[2]), char => char.charCodeAt(0));
      const info = photoData({ ...row, tripId: trip.id, type: row.type || match[1] }, bytes.byteLength);
      return { id: info.id, tripId: info.tripId, name: info.name, added: info.added, blob: new Blob([bytes], { type: info.type || MIME }) };
    });
    return checked([trip], photos);
  }

  root.TAMGA ||= {};
  root.TAMGA.seyirArchive = { MIME, MAX_PHOTO, MAX_DOSSIER_ITEMS, pack, unpack, photoType, parsePeople, mergePeople, dossierData, mergeDossier };
})(globalThis);
