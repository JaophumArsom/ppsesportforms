/**
 * IndexedDB schema definition.
 *
 * Bump DB_VERSION and add an upgrade step in database/db.js when stores or
 * indexes change. IndexedDB key paths cannot index booleans, so boolean flags
 * (isDemo, enabled) are filtered in the repository layer instead.
 */

export const DB_NAME = 'pps_esports_local';
export const DB_VERSION = 2;

export const STORES = Object.freeze({
  activities: {
    keyPath: 'id',
    indexes: [
      { name: 'by_status', keyPath: 'status' },
      { name: 'by_game', keyPath: 'gameId' },
      { name: 'by_updated', keyPath: 'updatedAt' },
    ],
  },
  games: {
    keyPath: 'id',
    indexes: [
      { name: 'by_name', keyPath: 'name' },
    ],
  },
  applications: {
    keyPath: 'id',
    indexes: [
      { name: 'by_activity', keyPath: 'activityId' },
      { name: 'by_status', keyPath: 'status' },
      { name: 'by_game', keyPath: 'gameId' },
      { name: 'by_type', keyPath: 'type' },
      { name: 'by_created', keyPath: 'createdAt' },
      { name: 'by_dedupe', keyPath: 'dedupeKey' },
      { name: 'by_code', keyPath: 'code', options: { unique: true } },
      { name: 'by_verifyCode', keyPath: 'verifyCode', options: { unique: true } },
      { name: 'by_person', keyPath: 'personKeys', options: { multiEntry: true } },
    ],
  },
  announcements: {
    keyPath: 'id',
    indexes: [
      { name: 'by_status', keyPath: 'status' },
      { name: 'by_type', keyPath: 'type' },
      { name: 'by_publish', keyPath: 'publishAt' },
    ],
  },
  settings: {
    keyPath: 'key',
    indexes: [],
  },
  admin: {
    keyPath: 'id',
    indexes: [
      { name: 'by_username', keyPath: 'username', options: { unique: true } },
    ],
  },
  auditLogs: {
    keyPath: 'id',
    indexes: [
      { name: 'by_created', keyPath: 'createdAt' },
      { name: 'by_entity', keyPath: 'entityType' },
    ],
  },
});

export const ALL_STORE_NAMES = Object.freeze(Object.keys(STORES));
