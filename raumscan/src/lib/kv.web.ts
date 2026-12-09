/**
 * Schlüssel-Wert-Speicher im Browser (IndexedDB). localStorage wäre für Projekte mit
 * eingebetteten Grundriss-Bildern zu klein (≈ 5 MB).
 */
const DB_NAME = 'raumscan';
const STORE = 'kv';

let dbPromise: Promise<IDBDatabase> | null = null;

function db(): Promise<IDBDatabase> {
  if (!dbPromise) {
    dbPromise = new Promise((resolve, reject) => {
      const req = indexedDB.open(DB_NAME, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  }
  return dbPromise;
}

function run<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T> {
  return db().then(
    (d) =>
      new Promise<T>((resolve, reject) => {
        const tx = d.transaction(STORE, mode);
        const req = fn(tx.objectStore(STORE));
        req.onsuccess = () => resolve(req.result as T);
        req.onerror = () => reject(req.error);
      }),
  );
}

export async function kvGet<T>(key: string): Promise<T | null> {
  if (typeof indexedDB === 'undefined') return null; // statisches Rendering
  const v = await run<T | undefined>('readonly', (s) => s.get(key));
  return v ?? null;
}

export async function kvSet(key: string, value: unknown): Promise<void> {
  await run('readwrite', (s) => s.put(value, key));
}

export async function kvDelete(key: string): Promise<void> {
  await run('readwrite', (s) => s.delete(key));
}
