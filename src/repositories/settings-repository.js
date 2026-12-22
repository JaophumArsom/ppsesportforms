import { readTransaction, writeTransaction } from '../database/db.js';

/** Settings use a `{ key, value, updatedAt }` record shape. */
export class SettingsRepository {
  constructor() {
    this.storeName = 'settings';
  }

  async get(key) {
    return readTransaction(this.storeName, (tx) => tx.get(this.storeName, key));
  }

  async getAll() {
    return readTransaction(this.storeName, (tx) => tx.getAll(this.storeName));
  }

  async set(key, value) {
    const record = { key, value, updatedAt: new Date().toISOString() };
    await writeTransaction(this.storeName, (tx) => tx.put(this.storeName, record));
    return record;
  }

  async setMany(entries) {
    const now = new Date().toISOString();
    const records = Object.entries(entries).map(([key, value]) => ({ key, value, updatedAt: now }));
    if (!records.length) return 0;
    await writeTransaction(this.storeName, (tx) => tx.putMany(this.storeName, records));
    return records.length;
  }

  async delete(key) {
    await writeTransaction(this.storeName, (tx) => tx.delete(this.storeName, key));
  }

  async clear() {
    await writeTransaction(this.storeName, (tx) => tx.clear(this.storeName));
  }
}
