"use client";

/**
 * Small IndexedDB wrapper. One database, several stores.
 * Every call falls back to a rejected promise with a readable error when the
 * browser blocks storage, so callers can show an honest message.
 */

const DB_NAME = "zora-offline";
const DB_VERSION = 1;

export type StoreName = "lessons" | "drafts" | "queue" | "meta" | "conversations";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("This browser does not support offline storage."));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains("lessons")) db.createObjectStore("lessons", { keyPath: "id" });
      if (!db.objectStoreNames.contains("drafts")) db.createObjectStore("drafts", { keyPath: "id" });
      if (!db.objectStoreNames.contains("queue")) db.createObjectStore("queue", { keyPath: "id" });
      if (!db.objectStoreNames.contains("meta")) db.createObjectStore("meta", { keyPath: "key" });
      if (!db.objectStoreNames.contains("conversations")) db.createObjectStore("conversations", { keyPath: "id" });
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("Offline storage did not open."));
    request.onblocked = () => reject(new Error("Close the other Zora tabs, then try again."));
  });
}

function run<T>(name: StoreName, mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
  return openDb().then(
    (db) =>
      new Promise<T | undefined>((resolve, reject) => {
        const tx = db.transaction(name, mode);
        const store = tx.objectStore(name);
        let result: T | undefined;
        const request = work(store);
        if (request) request.onsuccess = () => (result = request.result);
        tx.oncomplete = () => {
          db.close();
          resolve(result);
        };
        tx.onerror = () => {
          db.close();
          reject(tx.error ?? new Error("Offline write failed."));
        };
        tx.onabort = () => {
          db.close();
          reject(tx.error ?? new Error("Offline write was cancelled."));
        };
      }),
  );
}

export async function idbPut<T>(name: StoreName, value: T): Promise<void> {
  await run(name, "readwrite", (store) => store.put(value as unknown as object));
}

export async function idbGet<T>(name: StoreName, key: string): Promise<T | null> {
  const result = await run<T>(name, "readonly", (store) => store.get(key) as IDBRequest<T>);
  return result ?? null;
}

export async function idbAll<T>(name: StoreName): Promise<T[]> {
  const result = await run<T[]>(name, "readonly", (store) => store.getAll() as IDBRequest<T[]>);
  return result ?? [];
}

export async function idbDelete(name: StoreName, key: string): Promise<void> {
  await run(name, "readwrite", (store) => store.delete(key));
}

export async function idbClear(name: StoreName): Promise<void> {
  await run(name, "readwrite", (store) => store.clear());
}

export async function storageEstimate(): Promise<{ usedMb: number; quotaMb: number; supported: boolean }> {
  if (typeof navigator === "undefined" || !navigator.storage?.estimate) return { usedMb: 0, quotaMb: 0, supported: false };
  try {
    const estimate = await navigator.storage.estimate();
    return {
      usedMb: Math.round(((estimate.usage ?? 0) / 1048576) * 10) / 10,
      quotaMb: Math.round((estimate.quota ?? 0) / 1048576),
      supported: true,
    };
  } catch {
    return { usedMb: 0, quotaMb: 0, supported: false };
  }
}

export async function requestPersistence(): Promise<boolean> {
  if (typeof navigator === "undefined" || !navigator.storage?.persist) return false;
  try {
    if (await navigator.storage.persisted()) return true;
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}
