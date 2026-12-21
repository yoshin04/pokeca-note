import type { DraftStore } from "../application/ports";
// IndexedDB accommodates image drafts without the small synchronous localStorage quota.
function database(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("pokeca-device-drafts", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("drafts");
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
    request.onblocked = () =>
      reject(Error("端末の下書き保存が別の画面で使用中です"));
  });
}
async function transaction<T>(
  mode: IDBTransactionMode,
  action: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction("drafts", mode);
    const request = action(tx.objectStore("drafts"));
    tx.oncomplete = () => {
      db.close();
      resolve(request.result);
    };
    tx.onabort = () => {
      db.close();
      reject(tx.error);
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error);
    };
  });
}
let tail: Promise<unknown> = Promise.resolve();
function serial<T>(operation: () => Promise<T>): Promise<T> {
  const next = tail.then(operation, operation);
  tail = next.catch(() => undefined);
  return next;
}
/** Account-scoped, device-local drafts never enter shared records or Storage. */
export const drafts: DraftStore = {
  read(key) {
    return serial(() => transaction("readonly", (store) => store.get(key)));
  },
  async write(key, value) {
    await serial(() =>
      transaction("readwrite", (store) => store.put(value, key)),
    );
  },
  async clear(key) {
    await serial(() => transaction("readwrite", (store) => store.delete(key)));
  },
};
