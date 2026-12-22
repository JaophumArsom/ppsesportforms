import { DB_NAME, DB_VERSION, STORES } from './schema.js';

export class DatabaseError extends Error {
  constructor(message, cause) {
    super(message, cause ? { cause } : undefined);
    this.name = 'DatabaseError';
  }
}

let dbPromise = null;

function isIndexedDbAvailable() {
  try {
    return typeof indexedDB !== 'undefined' && indexedDB !== null;
  } catch {
    return false;
  }
}

/**
 * Open (or reuse) the IndexedDB connection. Runs schema upgrades through
 * `onupgradeneeded`, creating missing stores and indexes.
 */
export function openDatabase() {
  if (dbPromise) return dbPromise;
  if (!isIndexedDbAvailable()) {
    return Promise.reject(new DatabaseError('เบราว์เซอร์นี้ไม่รองรับ IndexedDB'));
  }
  dbPromise = new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = () => {
      const db = request.result;
      const tx = request.transaction;
      for (const [storeName, definition] of Object.entries(STORES)) {
        let store;
        if (!db.objectStoreNames.contains(storeName)) {
          store = db.createObjectStore(storeName, {
            keyPath: definition.keyPath,
            autoIncrement: Boolean(definition.autoIncrement),
          });
        } else {
          store = tx.objectStore(storeName);
        }
        for (const index of definition.indexes ?? []) {
          if (!store.indexNames.contains(index.name)) {
            store.createIndex(index.name, index.keyPath, index.options ?? {});
          }
        }
      }
    };

    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => {
        db.close();
        dbPromise = null;
      };
      resolve(db);
    };

    request.onerror = () => {
      dbPromise = null;
      reject(new DatabaseError('ไม่สามารถเปิดฐานข้อมูลภายในเครื่องได้', request.error));
    };

    request.onblocked = () => {
      console.warn('[PPS] IndexedDB upgrade is blocked by another open tab.');
    };
  });
  return dbPromise;
}

function requestPromise(request) {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/**
 * Thin wrapper around an IDBTransaction. Every method returns a promise that
 * resolves from an IDBRequest, which keeps the transaction alive while the
 * executor awaits it.
 */
export class StoreSession {
  constructor(transaction) {
    this.transaction = transaction;
  }

  store(name) {
    return this.transaction.objectStore(name);
  }

  get(storeName, key) {
    return requestPromise(this.store(storeName).get(key));
  }

  getAll(storeName) {
    return requestPromise(this.store(storeName).getAll());
  }

  getAllKeys(storeName) {
    return requestPromise(this.store(storeName).getAllKeys());
  }

  count(storeName) {
    return requestPromise(this.store(storeName).count());
  }

  put(storeName, value) {
    return requestPromise(this.store(storeName).put(value));
  }

  add(storeName, value) {
    return requestPromise(this.store(storeName).add(value));
  }

  delete(storeName, key) {
    return requestPromise(this.store(storeName).delete(key));
  }

  clear(storeName) {
    return requestPromise(this.store(storeName).clear());
  }

  getByIndex(storeName, indexName, key) {
    return requestPromise(this.store(storeName).index(indexName).get(key));
  }

  getAllByIndex(storeName, indexName, key) {
    const index = this.store(storeName).index(indexName);
    if (key === undefined) return requestPromise(index.getAll());
    return requestPromise(index.getAll(key));
  }

  countByIndex(storeName, indexName, key) {
    const index = this.store(storeName).index(indexName);
    if (key === undefined) return requestPromise(index.count());
    return requestPromise(index.count(key));
  }

  async putMany(storeName, records) {
    for (const record of records) {
      await this.put(storeName, record);
    }
    return records.length;
  }

  async deleteMany(storeName, keys) {
    for (const key of keys) {
      await this.delete(storeName, key);
    }
    return keys.length;
  }
}

/**
 * Run an executor inside an IndexedDB transaction.
 *
 * IMPORTANT: only await IndexedDB work inside the executor. Awaiting external
 * async work (network, crypto, timers) can let the transaction auto-commit
 * before the next request.
 */
export async function runTransaction(storeNames, mode, executor) {
  const db = await openDatabase();
  const names = Array.isArray(storeNames) ? storeNames : [storeNames];
  let transaction;
  try {
    transaction = db.transaction(names, mode);
  } catch (error) {
    throw new DatabaseError('ไม่สามารถเริ่มธุรกรรมฐานข้อมูลได้', error);
  }

  const completion = new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(new DatabaseError('ธุรกรรมฐานข้อมูลผิดพลาด', transaction.error));
    transaction.onabort = () => reject(new DatabaseError('ธุรกรรมฐานข้อมูลถูกยกเลิก', transaction.error));
  });

  const session = new StoreSession(transaction);
  let result;
  try {
    result = await executor(session);
  } catch (error) {
    try {
      transaction.abort();
    } catch {
      // transaction may already be finished
    }
    await completion.catch(() => {});
    throw error;
  }
  await completion;
  return result;
}

export function readTransaction(storeNames, executor) {
  return runTransaction(storeNames, 'readonly', executor);
}

export function writeTransaction(storeNames, executor) {
  return runTransaction(storeNames, 'readwrite', executor);
}

export async function closeDatabase() {
  if (!dbPromise) return;
  try {
    const db = await dbPromise;
    db.close();
  } finally {
    dbPromise = null;
  }
}

/**
 * DANGER: deletes the entire local database. Used by backup/settings actions
 * after explicit confirmation.
 */
export async function deleteDatabase() {
  await closeDatabase();
  if (!isIndexedDbAvailable()) return;
  await new Promise((resolve, reject) => {
    const request = indexedDB.deleteDatabase(DB_NAME);
    request.onsuccess = () => resolve();
    request.onerror = () => reject(new DatabaseError('ไม่สามารถลบฐานข้อมูลได้', request.error));
    request.onblocked = () => {
      console.warn('[PPS] deleteDatabase blocked: another tab still holds a connection.');
    };
  });
}

export async function estimateStorage() {
  if (!navigator.storage?.estimate) return null;
  try {
    const { usage = 0, quota = 0 } = await navigator.storage.estimate();
    return { usage, quota };
  } catch {
    return null;
  }
}

export async function persistStorage() {
  if (!navigator.storage?.persist) return false;
  try {
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}
