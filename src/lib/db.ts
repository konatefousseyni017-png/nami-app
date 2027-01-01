/** Mini-couche IndexedDB : cache du catalogue et vidéos (importées ou téléchargées). */
export interface LocalVideo {
  id: string; kind: 'import' | 'download'; title: string; poster?: string; size: number; mime: string;
  addedAt: number; titleId?: string; s?: number; e?: number; blob: Blob;
}
type Store = 'http' | 'videos';
let opening: Promise<IDBDatabase> | undefined;
const open = () => opening ??= new Promise((ok, ko) => {
  const r = indexedDB.open('nami', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('http'); r.result.createObjectStore('videos'); };
  r.onsuccess = () => ok(r.result);
  r.onerror = () => { opening = undefined; ko(r.error); };
});
async function run<T>(store: Store, mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  return new Promise((ok, ko) => {
    const tx = db.transaction(store, mode), req = f(tx.objectStore(store));
    tx.oncomplete = () => ok(req.result);
    tx.onerror = tx.onabort = () => ko(tx.error ?? req.error);
  });
}
export const db = {
  get: <T,>(s: Store, k: string) => run<T | undefined>(s, 'readonly', x => x.get(k)),
  all: <T,>(s: Store) => run<T[]>(s, 'readonly', x => x.getAll()),
  put: (s: Store, k: string, v: unknown) => run(s, 'readwrite', x => x.put(v, k)),
  del: (s: Store, k: string) => run(s, 'readwrite', x => x.delete(k)),
  clear: (s: Store) => run(s, 'readwrite', x => x.clear()),
};
