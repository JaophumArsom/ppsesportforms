import { readTransaction, writeTransaction } from '../database/db.js';
import { ALL_STORE_NAMES } from '../database/schema.js';

/**
 * Low-level multi-store snapshot/restore used by BackupService. Kept in the
 * repository layer so business logic never touches IndexedDB directly.
 */
export class BackupRepository {
  async snapshot(storeNames = ALL_STORE_NAMES) {
    return readTransaction(storeNames, async (tx) => {
      const data = {};
      for (const name of storeNames) data[name] = await tx.getAll(name);
      return data;
    });
  }

  async restore(storeMap, { replace = true } = {}) {
    const names = Object.keys(storeMap);
    if (!names.length) return {};
    return writeTransaction(names, async (tx) => {
      const counts = {};
      for (const name of names) {
        if (replace) await tx.clear(name);
        const records = storeMap[name] ?? [];
        await tx.putMany(name, records);
        counts[name] = records.length;
      }
      return counts;
    });
  }

  async clearStores(storeNames) {
    if (!storeNames.length) return;
    await writeTransaction(storeNames, async (tx) => {
      for (const name of storeNames) await tx.clear(name);
    });
  }
}
