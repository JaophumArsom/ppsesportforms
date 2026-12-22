import { Repositories } from '../repositories/index.js';
import { BackupRepository } from '../repositories/backup-repository.js';
import { APP } from '../config/constants.js';
import { estimateStorage, persistStorage } from '../database/db.js';
import { SettingsService } from './settings-service.js';
import { AuditService } from './audit-service.js';

export const BACKUP_MARKER = 'pps-esports-backup';
const backupRepository = new BackupRepository();
const DATA_STORES = ['activities', 'games', 'applications', 'announcements', 'settings', 'auditLogs'];
const KNOWN_STORES = new Set([...DATA_STORES, 'admin']);
const MAX_RECORDS = 20000;

export class BackupError extends Error {
  constructor(message, details) {
    super(message);
    this.name = 'BackupError';
    this.details = details;
  }
}

function keyPathFor(storeName) {
  return storeName === 'settings' ? 'key' : 'id';
}

export const BackupService = {
  DATA_STORES,

  async exportData({ includeDemo = true, includeAdmin = false } = {}) {
    const snapshot = await backupRepository.snapshot(DATA_STORES);
    const data = {};
    for (const [name, records] of Object.entries(snapshot)) {
      data[name] = includeDemo ? records : records.filter((record) => !record.isDemo);
    }
    if (includeAdmin) data.admin = await Repositories.admin.getAll();

    const counts = Object.fromEntries(Object.entries(data).map(([name, records]) => [name, records.length]));
    const payload = {
      app: BACKUP_MARKER,
      schemaVersion: APP.schemaVersion,
      appVersion: APP.version,
      generator: 'PPS ESPORTS LOCAL',
      exportedAt: new Date().toISOString(),
      counts,
      data,
    };
    await AuditService.log('backup.exported', {
      entityType: 'system',
      summary: `ส่งออกข้อมูลสำรอง (${Object.entries(counts).map(([name, count]) => `${name}: ${count}`).join(', ')})`,
      details: { includeDemo, includeAdmin },
    });
    return payload;
  },

  /**
   * Structural validation before any write. Never trust an imported file.
   */
  validateBackup(payload) {
    const errors = [];
    const warnings = [];
    const counts = {};
    let meta = null;
    let stores = [];

    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      return { ok: false, errors: ['ไฟล์ไม่ใช่ข้อมูลสำรองของระบบ'], warnings, counts, stores, meta };
    }
    if (payload.app !== BACKUP_MARKER) errors.push('ไม่ใช่ไฟล์สำรองข้อมูลของ PPS ESPORTS');

    const schemaVersion = Number(payload.schemaVersion);
    if (!Number.isFinite(schemaVersion)) errors.push('ไม่พบเวอร์ชันโครงสร้างข้อมูลในไฟล์');
    else if (schemaVersion > APP.schemaVersion) errors.push(`ไฟล์มีเวอร์ชัน (${schemaVersion}) สูงกว่าระบบปัจจุบัน (${APP.schemaVersion})`);
    else if (schemaVersion < APP.schemaVersion) warnings.push('ไฟล์สำรองเป็นเวอร์ชันเก่า อาจมีข้อมูลบางส่วนไม่ครบ');

    if (!payload.data || typeof payload.data !== 'object' || Array.isArray(payload.data)) {
      errors.push('ไม่พบส่วนข้อมูล (data) ในไฟล์');
    } else {
      let total = 0;
      for (const [name, records] of Object.entries(payload.data)) {
        if (!KNOWN_STORES.has(name)) {
          warnings.push(`ข้ามข้อมูลที่ไม่รู้จัก: ${name}`);
          continue;
        }
        if (!Array.isArray(records)) {
          errors.push(`ข้อมูล "${name}" ต้องอยู่ในรูปแบบรายการ`);
          continue;
        }
        if (records.length > MAX_RECORDS) {
          errors.push(`ข้อมูล "${name}" มีจำนวนมากเกินกำหนด`);
          continue;
        }
        total += records.length;
        counts[name] = records.length;
        stores.push(name);
        const keyPath = keyPathFor(name);
        const seen = new Set();
        records.forEach((record, index) => {
          if (!record || typeof record !== 'object' || Array.isArray(record)) {
            errors.push(`${name}[${index}] ไม่ใช่ข้อมูลที่ถูกต้อง`);
            return;
          }
          const key = record[keyPath];
          if (typeof key !== 'string' || !key.trim()) errors.push(`${name}[${index}] ไม่มีฟิลด์ "${keyPath}"`);
          else if (seen.has(key)) errors.push(`${name}: พบ key ซ้ำ (${key})`);
          else seen.add(key);
        });
      }
      if (!stores.length) errors.push('ไฟล์ไม่มีข้อมูลที่ระบบรู้จัก');
      if (total > MAX_RECORDS) errors.push('จำนวนรายการรวมในไฟล์มากเกินกำหนด');

      if (payload.data.applications?.length && Array.isArray(payload.data.activities)) {
        const ids = new Set(payload.data.activities.map((activity) => activity?.id));
        const orphans = payload.data.applications.filter((application) => !ids.has(application?.activityId)).length;
        if (orphans) warnings.push(`มีใบสมัคร ${orphans} รายการที่อ้างอิงกิจกรรมซึ่งไม่มีอยู่ในไฟล์`);
      }
    }

    if (payload.data?.admin !== undefined) {
      if (!Array.isArray(payload.data.admin)) errors.push('ข้อมูลบัญชีผู้ดูแลไม่ถูกต้อง');
      else {
        for (const admin of payload.data.admin) {
          if (!admin?.id || !admin?.username || !admin?.passwordHash) errors.push('บัญชีผู้ดูแลในไฟล์ข้อมูลไม่สมบูรณ์');
        }
        warnings.push('ไฟล์นี้มีบัญชีผู้ดูแล การนำเข้าอาจทำให้ต้องเข้าสู่ระบบใหม่');
      }
    }

    meta = {
      appVersion: payload.appVersion ?? null,
      schemaVersion: Number.isFinite(schemaVersion) ? schemaVersion : null,
      exportedAt: payload.exportedAt ?? null,
      generator: payload.generator ?? null,
    };

    return { ok: errors.length === 0, errors: [...new Set(errors)].slice(0, 25), warnings: [...new Set(warnings)], counts, stores, meta };
  },

  async importData(payload, { mode = 'replace' } = {}) {
    const validation = this.validateBackup(payload);
    if (!validation.ok) {
      throw new BackupError('ไฟล์สำรองข้อมูลไม่ผ่านการตรวจสอบ', validation);
    }
    const storeMap = {};
    for (const name of validation.stores) {
      storeMap[name] = payload.data[name];
    }
    const counts = await backupRepository.restore(storeMap, { replace: mode === 'replace' });
    await SettingsService.preload();
    await AuditService.log('backup.imported', {
      entityType: 'system',
      summary: `นำเข้าข้อมูลสำรอง (${Object.entries(counts).map(([k, v]) => `${k}: ${v}`).join(', ')})`,
      details: { mode, counts },
    });
    return counts;
  },

  /**
   * Full local wipe while keeping the admin account so the user is never
   * locked out. Settings are re-created with defaults afterwards.
   */
  async clearAllData() {
    await backupRepository.clearStores([...DATA_STORES]);
    await SettingsService.preload();
    await SettingsService.ensureDefaults();
    await SettingsService.update('system', { initialized: true, installedAt: new Date().toISOString() });
    await AuditService.log('system.data_cleared', {
      entityType: 'system',
      summary: 'ล้างข้อมูลทั้งหมด (เก็บบัญชีผู้ดูแล)',
    });
    return true;
  },

  getStorageEstimate() {
    return estimateStorage();
  },

  requestPersistence() {
    return persistStorage();
  },
};
