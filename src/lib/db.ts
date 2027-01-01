import type { Lang, Title } from '../types';

/** Mini-couche IndexedDB : cache du catalogue, vidéos importées ou téléchargées, morceaux des téléchargements. */
export interface LocalVideo {
  id: string; kind: 'import' | 'download'; title: string; poster?: string; size: number; mime: string; addedAt: number;
  titleId?: string; s?: number; e?: number; lang?: Lang; quality?: string; t?: Title;
  /** Vidéo entière, ou nombre de morceaux rangés dans `parts`. */
  blob?: Blob; parts?: number;
}
type Store = 'http' | 'videos' | 'parts' | 'jobs';
const STORES: Store[] = ['http', 'videos', 'parts', 'jobs'];
let opening: Promise<IDBDatabase> | undefined;
const open = () => opening ??= new Promise((ok, ko) => {
  const r = indexedDB.open('nami', 2);
  r.onupgradeneeded = () => { for (const s of STORES) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s); };
  r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); opening = undefined; }; ok(r.result); };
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
const range = (id: string) => IDBKeyRange.bound(`${id}|`, `${id}|\uffff`);
export const db = {
  get: <T,>(s: Store, k: string) => run<T | undefined>(s, 'readonly', x => x.get(k)),
  all: <T,>(s: Store) => run<T[]>(s, 'readonly', x => x.getAll()),
  put: (s: Store, k: string, v: unknown) => run(s, 'readwrite', x => x.put(v, k)),
  del: (s: Store, k: string) => run(s, 'readwrite', x => x.delete(k)),
  clear: (s: Store) => run(s, 'readwrite', x => x.clear()),
  parts: (id: string) => run<Blob[]>('parts', 'readonly', x => x.getAll(range(id))),
  delParts: (id: string) => run('parts', 'readwrite', x => x.delete(range(id))),
};
/** Retire du cache les réponses de plus de 30 jours. */
export async function prune() {
  const d = await open(), old = Date.now() - 30 * 864e5, r = d.transaction('http', 'readwrite').objectStore('http').openCursor();
  r.onsuccess = () => { const c = r.result; if (!c) return; if (!(c.value?.at > old)) c.delete(); c.continue(); };
}
