import { fromBase64 } from "../lib/bytes.ts";

export interface Cache {
  get(key: string): Promise<Uint8Array<ArrayBuffer> | null>;
  put(key: string, bytes: Uint8Array<ArrayBuffer>): Promise<void>;
  delete(key: string): Promise<void>;
}

const DATABASE = "memories-cache", STORE = "entries";

const done = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

/** Keeps downloaded files in IndexedDB, encrypted with a key that is stored with the token and deleted with it. */
export async function openCache(cacheKey: string): Promise<Cache> {
  const key = await crypto.subtle.importKey("raw", fromBase64(cacheKey), "AES-GCM", false, ["encrypt", "decrypt"]);
  let database: Promise<IDBDatabase> | undefined;
  const store = async (mode: IDBTransactionMode) => {
    database ??= (() => {
      const request = indexedDB.open(DATABASE, 1);
      request.onupgradeneeded = () => request.result.createObjectStore(STORE);
      return done(request).then((db) => {
        db.onversionchange = () => db.close(); // lets another tab delete the cache
        return db;
      });
    })();
    return (await database).transaction(STORE, mode).objectStore(STORE);
  };
  // The cache only saves time: any failure in it must not stop the app.
  return {
    async get(name) {
      try {
        const entry: { iv: Uint8Array<ArrayBuffer>; data: ArrayBuffer } | undefined = await done((await store("readonly")).get(name));
        return entry ? new Uint8Array(await crypto.subtle.decrypt({ name: "AES-GCM", iv: entry.iv }, key, entry.data)) : null;
      } catch {
        return null;
      }
    },
    async put(name, bytes) {
      try {
        const iv = crypto.getRandomValues(new Uint8Array(12));
        const data = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, bytes);
        await done((await store("readwrite")).put({ iv, data }, name));
      } catch { /* full disk or private window */ }
    },
    async delete(name) {
      try {
        await done((await store("readwrite")).delete(name));
      } catch { /* nothing kept, nothing to delete */ }
    },
  };
}

export const deleteCache = () =>
  new Promise<void>((resolve) => {
    const request = indexedDB.deleteDatabase(DATABASE);
    request.onsuccess = request.onerror = request.onblocked = () => resolve();
  });

export function memoryCache(): Cache {
  const entries = new Map<string, Uint8Array<ArrayBuffer>>();
  return { get: async (k) => entries.get(k) ?? null, put: async (k, v) => void entries.set(k, v), delete: async (k) => void entries.delete(k) };
}
