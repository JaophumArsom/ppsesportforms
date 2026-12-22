import { readTransaction, writeTransaction } from '../database/db.js';
import { uuid } from '../utilities/crypto.js';

export class RepositoryError extends Error {
  constructor(message, cause) {
    super(message, cause ? { cause } : undefined);
    this.name = 'RepositoryError';
  }
}

export class NotFoundError extends RepositoryError {
  constructor(entity = 'ข้อมูล') {
    super(`ไม่พบ${entity}`);
    this.name = 'NotFoundError';
  }
}

/**
 * Generic CRUD repository backed by IndexedDB.
 *
 * Every repository is an interface: UI and business logic only know these
 * methods. To migrate to Firebase later, a Firebase-backed implementation of
 * the same interface can be swapped in repositories/index.js without touching
 * pages or services.
 */
export class BaseRepository {
  constructor(storeName) {
    this.storeName = storeName;
  }

  async get(id) {
    return readTransaction(this.storeName, (tx) => tx.get(this.storeName, id));
  }

  async getAll() {
    return readTransaction(this.storeName, (tx) => tx.getAll(this.storeName));
  }

  async getAllByIndex(indexName, key) {
    return readTransaction(this.storeName, (tx) => tx.getAllByIndex(this.storeName, indexName, key));
  }

  async getByIndex(indexName, key) {
    return readTransaction(this.storeName, (tx) => tx.getByIndex(this.storeName, indexName, key));
  }

  async count() {
    return readTransaction(this.storeName, (tx) => tx.count(this.storeName));
  }

  async exists(id) {
    return (await this.get(id)) !== undefined;
  }

  async create(data) {
    const now = new Date().toISOString();
    const record = {
      ...data,
      id: data.id ?? uuid(),
      createdAt: data.createdAt ?? now,
      updatedAt: now,
    };
    await writeTransaction(this.storeName, (tx) => tx.put(this.storeName, record));
    return record;
  }

  async put(record) {
    const now = new Date().toISOString();
    const next = { ...record, updatedAt: now };
    await writeTransaction(this.storeName, (tx) => tx.put(this.storeName, next));
    return next;
  }

  async bulkPut(records) {
    if (!records.length) return 0;
    return writeTransaction(this.storeName, (tx) => tx.putMany(this.storeName, records));
  }

  /**
   * @param {string} id
   * @param {object|Function} patch object or (current) => object
   */
  async update(id, patch) {
    return writeTransaction(this.storeName, async (tx) => {
      const current = await tx.get(this.storeName, id);
      if (current === undefined) throw new NotFoundError();
      const changes = typeof patch === 'function' ? await patch(current) : patch;
      const next = { ...current, ...changes, id, updatedAt: new Date().toISOString() };
      await tx.put(this.storeName, next);
      return next;
    });
  }

  async delete(id) {
    return writeTransaction(this.storeName, async (tx) => {
      const current = await tx.get(this.storeName, id);
      if (current === undefined) return false;
      await tx.delete(this.storeName, id);
      return true;
    });
  }

  async deleteMany(ids) {
    if (!ids.length) return 0;
    return writeTransaction(this.storeName, (tx) => tx.deleteMany(this.storeName, ids));
  }

  async clear() {
    return writeTransaction(this.storeName, (tx) => tx.clear(this.storeName));
  }
}

export function sortBy(items, selector, direction = 'asc') {
  const factor = direction === 'desc' ? -1 : 1;
  return [...items].sort((a, b) => {
    const left = selector(a);
    const right = selector(b);
    if (left === right) return 0;
    if (left === null || left === undefined) return 1;
    if (right === null || right === undefined) return -1;
    return left > right ? factor : -factor;
  });
}

export function matchesSearch(haystack, needle) {
  const query = String(needle ?? '').trim().toLowerCase();
  if (!query) return true;
  const text = Array.isArray(haystack) ? haystack.filter(Boolean).join(' ') : String(haystack ?? '');
  return text.toLowerCase().includes(query);
}
