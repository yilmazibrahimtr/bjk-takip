/* SEYİR records and photos are committed in the same IndexedDB database. */
(function (root) {
  'use strict';

  const LEGACY_KEY = 'tamga:seyir:trips:v1';
  const DB_NAME = 'tamga-seyir-media';
  const TRIPS = 'trips';
  const PHOTOS = 'photos';

  function request(result) {
    return new Promise((resolve, reject) => {
      result.onsuccess = () => resolve(result.result);
      result.onerror = () => reject(result.error);
    });
  }

  function open() {
    return new Promise((resolve, reject) => {
      const opening = indexedDB.open(DB_NAME, 2);
      let migrationError;
      let blocked = false;
      opening.onupgradeneeded = event => {
        const db = opening.result;
        if (event.oldVersion === 0) {
          db.createObjectStore(PHOTOS, { keyPath: 'id' }).createIndex('tripId', 'tripId');
        }
        const trips = db.createObjectStore(TRIPS, { keyPath: 'id' });
        try {
          const legacy = JSON.parse(localStorage.getItem(LEGACY_KEY) || '[]');
          if (!Array.isArray(legacy)) throw Error();
          for (const trip of legacy) trips.add(trip);
        } catch {
          migrationError = Error('Eski SEYİR kayıtları okunamadı. Cihazdaki kayıtlar korundu.');
          opening.transaction.abort();
        }
      };
      opening.onerror = () => reject(migrationError || opening.error);
      opening.onblocked = () => {
        blocked = true;
        reject(Error('Arşivi açmak için diğer TAMGA pencerelerini kapatıp yeniden deneyin.'));
      };
      opening.onsuccess = () => {
        const db = opening.result;
        db.onversionchange = () => db.close();
        if (blocked) db.close();
        else resolve(db);
      };
    });
  }

  async function transact(names, mode, operation) {
    const db = await open();
    try {
      const tx = db.transaction(names, mode);
      const done = new Promise((resolve, reject) => {
        tx.oncomplete = resolve;
        tx.onabort = () => reject(tx.error || Error('Depolama işlemi iptal edildi.'));
      });
      done.catch(() => {});
      try {
        const result = await operation(...names.map(name => tx.objectStore(name)));
        await done;
        return result;
      } catch (error) {
        try { tx.abort(); } catch { /* already finished */ }
        await done.catch(() => {});
        throw error;
      }
    } finally {
      db.close();
    }
  }

  const listTrips = () => transact([TRIPS], 'readonly', trips => request(trips.getAll()));
  const listPhotos = id => transact([PHOTOS], 'readonly', photos => request(photos.index('tripId').getAll(id)));
  const coverPhoto = id => transact([PHOTOS], 'readonly', photos => request(photos.index('tripId').get(id)));
  const photoTripIds = () => transact([PHOTOS], 'readonly', photos => new Promise((resolve, reject) => {
    const ids = [];
    const cursor = photos.index('tripId').openKeyCursor(null, 'nextunique');
    cursor.onerror = () => reject(cursor.error);
    cursor.onsuccess = () => {
      if (!cursor.result) { resolve(ids); return; }
      ids.push(cursor.result.key);
      cursor.result.continue();
    };
  }));

  function saveTrip(trip, editing, phase = '') {
    return transact([TRIPS], 'readwrite', async trips => {
      const current = editing && await request(trips.get(trip.id));
      if (editing && !current) throw Error('Bu seyahat artık arşivde yok.');
      const dossier = current?.dossier || trip.dossier;
      const row = dossier || phase === 'plan' ? {
        ...trip,
        dossier: root.TAMGA.seyirArchive.dossierData({ ...root.TAMGA.seyirArchive.dossierData(dossier), phase: phase || dossier.phase }),
      } : trip;
      await request(editing ? trips.put(row) : trips.add(row));
    });
  }

  function editDossier(id, update) {
    return transact([TRIPS], 'readwrite', async trips => {
      const trip = await request(trips.get(id));
      if (!trip) throw Error('Bu seyahat artık arşivde yok.');
      const { dossierData } = root.TAMGA.seyirArchive;
      trip.dossier = dossierData(update(dossierData(trip.dossier)));
      await request(trips.put(trip));
      return trip;
    });
  }

  function addPhotos(id, rows) {
    return transact([TRIPS, PHOTOS], 'readwrite', async (trips, photos) => {
      if (!await request(trips.getKey(id))) throw Error('Bu seyahat artık arşivde yok.');
      await Promise.all(rows.map(photo => request(photos.add(photo))));
    });
  }

  function removeTrip(id) {
    return transact([TRIPS, PHOTOS], 'readwrite', async (trips, photos) => {
      const keys = await request(photos.index('tripId').getAllKeys(id));
      await Promise.all([request(trips.delete(id)), ...keys.map(key => request(photos.delete(key)))]);
    });
  }

  const removePhoto = id => transact([PHOTOS], 'readwrite', photos => request(photos.delete(id)));

  function snapshot(id) {
    return transact([TRIPS, PHOTOS], 'readonly', async (trips, photos) => {
      if (id) {
        const [trip, media] = await Promise.all([request(trips.get(id)), request(photos.index('tripId').getAll(id))]);
        if (!trip) throw Error('Bu seyahat artık arşivde yok.');
        return { trips: [trip], photos: media };
      }
      const [records, media] = await Promise.all([request(trips.getAll()), request(photos.getAll())]);
      const ids = new Set(records.map(trip => trip.id));
      return { trips: records, photos: media.filter(photo => ids.has(photo.tripId)) };
    });
  }

  function merge(archive) {
    return transact([TRIPS, PHOTOS], 'readwrite', async (trips, photos) => {
      const result = { trips: 0, photos: 0, kept: 0, skippedPhotos: 0, peopleAdded: 0 };
      const destination = trip => JSON.stringify([trip.country.trim().toLocaleLowerCase('tr'),
        trip.city.trim().toLocaleLowerCase('tr'), trip.start || '', trip.end || '']);
      const listImport = archive.trips.some(trip => trip.id.startsWith('sinir-'));
      const priorVisits = listImport ? new Map((await request(trips.getAll()))
        .filter(trip => trip.dossier?.phase !== 'plan').map(trip => [destination(trip), trip])) : null;
      const photoTrips = new Map();
      for (const trip of archive.trips) {
        const existing = await request(trips.get(trip.id)) ||
          (trip.id.startsWith('sinir-') ? priorVisits?.get(destination(trip)) : null);
        if (existing) {
          result.kept++;
          if (existing.id !== trip.id) photoTrips.set(trip.id, existing.id);
          const format = root.TAMGA.seyirArchive;
          const merged = format.mergePeople(existing, trip);
          if (trip.dossier) merged.trip.dossier = format.mergeDossier(existing.dossier, trip.dossier);
          const addNotes = trip.id.startsWith('sinir-') && !existing.notes && Boolean(trip.notes);
          if (addNotes) merged.trip.notes = trip.notes;
          if (merged.added || trip.dossier || addNotes) {
            await request(trips.put(merged.trip));
            result.peopleAdded += merged.added;
          }
        } else {
          await request(trips.add(trip));
          priorVisits?.set(destination(trip), trip);
          result.trips++;
        }
      }
      for (const photo of archive.photos) {
        if (await request(photos.getKey(photo.id))) result.skippedPhotos++;
        else {
          const target = photoTrips.get(photo.tripId);
          await request(photos.add(target ? { ...photo, tripId: target } : photo));
          result.photos++;
        }
      }
      return result;
    });
  }

  root.TAMGA ||= {};
  root.TAMGA.seyirStore = { listTrips, listPhotos, coverPhoto, photoTripIds, saveTrip, editDossier, addPhotos, removeTrip, removePhoto, snapshot, merge };
})(globalThis);
