// Saved settings (localStorage) and the saved picture (IndexedDB). Every key starts with the project
// name because all projects on one github.io address share storage. If storage is blocked, full or
// cleared, reads return null and writes do nothing.
// the app's first name, kept so nobody loses saved work
const PREFIX = 'gridcraft-';
const DB = `${PREFIX}pictures`;
const TABLE = 'pictures';
const KEY = 'current';

export const readText = (key) => {
  try {
    return localStorage.getItem(PREFIX + key);
  } catch {
    return null;
  }
};

export const writeText = (key, value) => {
  try {
    localStorage.setItem(PREFIX + key, value);
  } catch {
    // the app works without saving
  }
};

const withTable = (mode, action) =>
  new Promise((resolve, reject) => {
    const open = indexedDB.open(DB, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(TABLE);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const tx = db.transaction(TABLE, mode);
      const request = action(tx.objectStore(TABLE));
      tx.oncomplete = () => {
        db.close();
        resolve(request.result);
      };
      tx.onabort = tx.onerror = () => {
        db.close();
        reject(tx.error);
      };
    };
  });

// one at a time, so a delete can never be overtaken by an earlier save
let last = Promise.resolve();
const queued = (mode, action) => (last = last.then(() => withTable(mode, action)).catch(() => null));

/** Stops waiting after two seconds, so a stuck database cannot hold up the app. */
const orGiveUp = (work) => Promise.race([work, new Promise((resolve) => setTimeout(resolve, 2000, null))]);

/** Saves bare pixels, so no location or camera data can come along. */
export const savePicture = ({ width, height, data }) => queued('readwrite', (t) => t.put({ width, height, data }, KEY));
export const deletePicture = () => orGiveUp(queued('readwrite', (t) => t.delete(KEY)));

export const loadPicture = async () => {
  const saved = await orGiveUp(queued('readonly', (t) => t.get(KEY)));
  const ok = saved?.width > 0 && saved.height > 0 && saved.data?.length === saved.width * saved.height * 4;
  return ok ? saved : null;
};
