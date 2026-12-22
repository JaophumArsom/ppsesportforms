import { matchesSearch, sortBy } from '../repositories/base-repository.js';
import { getFirebase } from './client.js';

/**
 * Firestore implementations of the local repository interfaces.
 * They are only installed when BACKEND_MODE === 'firebase'.
 */

function toRecord(snapshot) {
  return snapshot.exists() ? { id: snapshot.id, ...snapshot.data() } : null;
}

function toRecords(snapshot) {
  return snapshot.docs.map((doc) => ({ id: doc.id, ...doc.data() }));
}

function clean(value) {
  if (value === undefined) return null;
  if (Array.isArray(value)) return value.map(clean);
  if (value && typeof value === 'object') {
    const out = {};
    for (const [key, item] of Object.entries(value)) {
      if (item !== undefined) out[key] = clean(item);
    }
    return out;
  }
  return value;
}

const nowIso = () => new Date().toISOString();

function isActiveStatus(status) {
  return status !== 'rejected';
}

const STATUSES = Object.freeze({
  pending: true, approved: true, reviewing: true, waitlisted: true, rejected: true,
});

class FirestoreRepository {
  constructor(collectionName) {
    this.collectionName = collectionName;
  }

  async ctx() {
    const firebase = await getFirebase();
    return { ...firebase, f: firebase.firestoreMod };
  }

  async get(id) {
    const { db, f } = await this.ctx();
    return toRecord(await f.getDoc(f.doc(db, this.collectionName, id)));
  }

  async getAll() {
    const { db, f } = await this.ctx();
    const snapshot = await f.getDocs(f.collection(db, this.collectionName));
    return toRecords(snapshot);
  }

  async count() {
    return (await this.getAll()).length;
  }

  async exists(id) {
    return Boolean(await this.get(id));
  }

  async create(data) {
    const { db, f } = await this.ctx();
    const id = data.id || f.doc(f.collection(db, this.collectionName)).id;
    const record = clean({
      ...data,
      id,
      createdAt: data.createdAt || nowIso(),
      updatedAt: nowIso(),
    });
    await f.setDoc(f.doc(db, this.collectionName, id), record);
    return record;
  }

  async put(record) {
    return this.create(record);
  }

  async update(id, patch) {
    const { db, f } = await this.ctx();
    const ref = f.doc(db, this.collectionName, id);
    const snapshot = await f.getDoc(ref);
    if (!snapshot.exists()) throw new Error('ไม่พบข้อมูล');
    const current = { id: snapshot.id, ...snapshot.data() };
    const changes = typeof patch === 'function' ? await patch(current) : patch;
    const next = clean({ ...current, ...changes, id, updatedAt: nowIso() });
    await f.setDoc(ref, next);
    return next;
  }

  async delete(id) {
    const { db, f } = await this.ctx();
    await f.deleteDoc(f.doc(db, this.collectionName, id));
    return true;
  }

  async deleteMany(ids) {
    const { db, f } = await this.ctx();
    const batch = f.writeBatch(db);
    for (const id of ids) batch.delete(f.doc(db, this.collectionName, id));
    await batch.commit();
    return ids.length;
  }

  async bulkPut(records) {
    const { db, f } = await this.ctx();
    const batch = f.writeBatch(db);
    for (const record of records) {
      const id = record.id ?? record.key;
      batch.set(f.doc(db, this.collectionName, id), clean(record));
    }
    await batch.commit();
    return records.length;
  }

  async clear() {
    const { db, f } = await this.ctx();
    const snapshot = await f.getDocs(f.collection(db, this.collectionName));
    const batch = f.writeBatch(db);
    snapshot.docs.forEach((doc) => batch.delete(doc.ref));
    await batch.commit();
  }
}

/* ------------------------------------------------------------------ */
/* Activities                                                          */
/* ------------------------------------------------------------------ */

export class FirebaseActivityRepository extends FirestoreRepository {
  constructor() {
    super('activities');
  }

  async getPublished() {
    return this.query({ status: 'published' });
  }

  async getFeatured() {
    return (await this.getPublished()).filter((activity) => activity.featured);
  }

  async getByGame(gameId) {
    return this.query({ gameId });
  }

  async query(filters = {}) {
    const { db, f } = await this.ctx();
    let ref = f.collection(db, 'activities');
    // Only one server-side filter keeps the query free of composite-index
    // requirements; the rest is filtered locally (small school dataset).
    if (filters.status) ref = f.query(ref, f.where('status', '==', filters.status));
    else if (filters.gameId) ref = f.query(ref, f.where('gameId', '==', filters.gameId));
    const snapshot = await f.getDocs(ref);

    const {
      search = '', gameId = '', category = '', status = '', featured, type = '', sort = 'newest',
    } = filters;
    let items = toRecords(snapshot).filter((activity) => {
      if (gameId && activity.gameId !== gameId) return false;
      if (category && activity.category !== category) return false;
      if (status && activity.status !== status) return false;
      if (type && activity.type !== type && activity.type !== 'both') return false;
      if (featured !== undefined && Boolean(activity.featured) !== Boolean(featured)) return false;
      if (!matchesSearch([activity.title, activity.summary, activity.description, activity.venue, ...(activity.tags ?? [])], search)) return false;
      return true;
    });

    switch (sort) {
      case 'oldest': return sortBy(items, (a) => a.createdAt, 'asc');
      case 'title': return sortBy(items, (a) => a.title, 'asc');
      case 'closing': return sortBy(items, (a) => a.registrationCloseAt || '9999', 'asc');
      case 'updated': return sortBy(items, (a) => a.updatedAt, 'desc');
      default: return sortBy(items, (a) => a.createdAt, 'desc');
    }
  }

  async create(data) {
    return super.create({
      registrationCount: 0,
      approvedCount: 0,
      pendingCount: 0,
      reviewingCount: 0,
      waitlistedCount: 0,
      rejectedCount: 0,
      ...data,
    });
  }

  async findDemo() {
    return (await this.getAll()).filter((activity) => activity.isDemo);
  }
}

/* ------------------------------------------------------------------ */
/* Applications (admin read/update · public submit goes via function)  */
/* ------------------------------------------------------------------ */

export class FirebaseApplicationRepository extends FirestoreRepository {
  constructor() {
    super('applications');
  }

  async where(field, operator, value) {
    const { db, f } = await this.ctx();
    const snapshot = await f.getDocs(f.query(f.collection(db, 'applications'), f.where(field, operator, value)));
    return toRecords(snapshot);
  }

  async findByActivity(activityId) {
    return this.where('activityId', '==', activityId);
  }

  async findActiveByActivity(activityId) {
    return (await this.findByActivity(activityId)).filter((application) => application.status !== 'rejected');
  }

  async findByPersonKey(personKey) {
    return this.where('personKeys', 'array-contains', String(personKey));
  }

  async findByDedupeKey(dedupeKey) {
    return this.where('dedupeKey', '==', dedupeKey);
  }

  async findByCode(code) {
    const items = await this.where('code', '==', String(code ?? '').trim().toUpperCase());
    return items[0] ?? null;
  }

  async findByVerifyCode(code) {
    const clean = String(code ?? '').trim();
    if (!/^\d{4}$/.test(clean)) return null;
    const items = await this.where('verifyCode', '==', clean);
    return items[0] ?? null;
  }

  async getByStatus(status) {
    return this.where('status', '==', status);
  }

  async query(filters = {}) {
    const { db, f } = await this.ctx();
    let ref = f.collection(db, 'applications');
    if (filters.activityId) ref = f.query(ref, f.where('activityId', '==', filters.activityId));
    else if (filters.status) ref = f.query(ref, f.where('status', '==', filters.status));
    else if (filters.gameId) ref = f.query(ref, f.where('gameId', '==', filters.gameId));
    else if (filters.type) ref = f.query(ref, f.where('type', '==', filters.type));
    const snapshot = await f.getDocs(ref);

    const {
      search = '', activityId = '', gameId = '', type = '', status = '',
      grade = '', room = '', demo, from = '', to = '',
    } = filters;

    const items = toRecords(snapshot).filter((application) => {
      if (activityId && application.activityId !== activityId) return false;
      if (gameId && application.gameId !== gameId) return false;
      if (type && application.type !== type) return false;
      if (status && application.status !== status) return false;
      if (demo !== undefined && Boolean(application.isDemo) !== Boolean(demo)) return false;
      if (from && application.createdAt < from) return false;
      if (to && application.createdAt > to) return false;

      const people = [];
      if (application.type === 'team') {
        people.push(application.team?.captain, ...(application.team?.members ?? []), ...(application.team?.substitutes ?? []));
      } else if (application.applicant) {
        people.push(application.applicant);
      }
      const validPeople = people.filter(Boolean);
      if (grade && !validPeople.some((person) => person.grade === grade)) return false;
      if (room && !validPeople.some((person) => String(person.room ?? '') === String(room))) return false;

      if (search) {
        const haystack = [
          application.code,
          application.verifyCode,
          application.activityTitle,
          application.gameName,
          application.type === 'team' ? application.team?.name : `${application.applicant?.firstName ?? ''} ${application.applicant?.lastName ?? ''}`,
          ...validPeople.map((person) => person.studentId),
          ...validPeople.map((person) => person.phone),
        ];
        if (!matchesSearch(haystack, search)) return false;
      }
      return true;
    });

    return sortBy(items, (application) => application.createdAt, 'desc');
  }

  async countsForActivity(activityId) {
    const items = await this.findByActivity(activityId);
    const result = { total: items.length, active: 0, approved: 0, pending: 0, rejected: 0, waitlisted: 0 };
    for (const application of items) {
      if (application.status !== 'rejected') result.active += 1;
      if (application.status === 'approved') result.approved += 1;
      if (application.status === 'pending') result.pending += 1;
      if (application.status === 'rejected') result.rejected += 1;
      if (application.status === 'waitlisted') result.waitlisted += 1;
    }
    return result;
  }

  async create() {
    throw new Error('โหมดออนไลน์: การสมัครสาธารณะต้องผ่าน gateway');
  }

  trackingProjection(application) {
    return clean({
      code: application.code,
      verifyCode: application.verifyCode ?? '',
      activityTitle: application.activityTitle,
      gameName: application.gameName,
      type: application.type,
      status: application.status,
      adminNote: application.adminNote ?? '',
      submittedAt: application.submittedAt ?? application.createdAt ?? nowIso(),
      reviewedAt: application.reviewedAt ?? null,
      isDemo: false,
    });
  }

  /** Keeps the tracking projection and public counters in sync with admin edits. */
  syncAdminChanges(batch, db, f, current, next) {
    if (current.code) {
      batch.set(f.doc(db, 'tracking', current.code), this.trackingProjection(next));
    }

    const statusChanged = next.status && next.status !== current.status;
    if (!statusChanged) return;

    const statsUpdates = {};
    if (current.status && Object.prototype.hasOwnProperty.call(STATUSES, current.status)) {
      statsUpdates[current.status] = f.increment(-1);
    }
    if (next.status && Object.prototype.hasOwnProperty.call(STATUSES, next.status)) {
      statsUpdates[next.status] = f.increment(1);
    }
    if (Object.keys(statsUpdates).length) {
      batch.set(f.doc(db, 'stats', 'public'), statsUpdates, { merge: true });
    }

    if (current.activityId) {
      const activityRef = f.doc(db, 'activities', current.activityId);
      const updates = {};
      if (current.status) updates[`${current.status}Count`] = f.increment(-1);
      if (next.status) updates[`${next.status}Count`] = f.increment(1);
      if (isActiveStatus(current.status) !== isActiveStatus(next.status)) {
        updates.registrationCount = f.increment(isActiveStatus(next.status) ? 1 : -1);
      }
      batch.update(activityRef, updates);
    }
  }

  async update(id, patch) {
    const { db, f } = await this.ctx();
    const appRef = f.doc(db, 'applications', id);
    const snapshot = await f.getDoc(appRef);
    if (!snapshot.exists()) throw new Error('ไม่พบข้อมูล');
    const current = { id: snapshot.id, ...snapshot.data() };
    const changes = typeof patch === 'function' ? await patch(current) : patch;
    const next = clean({ ...current, ...changes, id, updatedAt: nowIso() });

    const batch = f.writeBatch(db);
    batch.set(appRef, next);
    this.syncAdminChanges(batch, db, f, current, next);
    await batch.commit();
    return next;
  }

  async delete(id) {
    const { db, f } = await this.ctx();
    const appRef = f.doc(db, 'applications', id);
    const snapshot = await f.getDoc(appRef);
    if (!snapshot.exists()) return false;
    const current = { id: snapshot.id, ...snapshot.data() };
    const batch = f.writeBatch(db);
    batch.delete(appRef);

    if (current.code) batch.delete(f.doc(db, 'tracking', current.code));

    const statsUpdates = { total: f.increment(-1) };
    if (current.status && Object.prototype.hasOwnProperty.call(STATUSES, current.status)) {
      statsUpdates[current.status] = f.increment(-1);
    }
    if (current.type === 'team') statsUpdates.teams = f.increment(-1);
    else statsUpdates.individuals = f.increment(-1);
    statsUpdates.applicants = f.increment(-(current.personKeys?.length ?? 1));
    batch.set(f.doc(db, 'stats', 'public'), statsUpdates, { merge: true });

    if (current.activityId) {
      const activityRef = f.doc(db, 'activities', current.activityId);
      const activitySnap = await f.getDoc(activityRef);
      if (activitySnap.exists()) {
        const updates = {};
        if (isActiveStatus(current.status)) updates.registrationCount = f.increment(-1);
        if (current.status) updates[`${current.status}Count`] = f.increment(-1);
        batch.update(activityRef, updates);
      }
      if (current.code) batch.delete(f.doc(db, 'applicationCodes', current.code));
      if (current.verifyCode) batch.delete(f.doc(db, 'applicationVerifyCodes', current.verifyCode));
      for (const key of current.personKeys ?? []) {
        batch.delete(f.doc(db, 'applicationDedupe', `${current.activityId}__${key}`));
      }
    }

    await batch.commit();
    return true;
  }

  async findDemo() {
    return (await this.getAll()).filter((application) => application.isDemo);
  }

  async findNonDemoByActivity(activityId) {
    return (await this.findByActivity(activityId)).filter((application) => !application.isDemo);
  }
}

/* ------------------------------------------------------------------ */
/* Games                                                               */
/* ------------------------------------------------------------------ */

export class FirebaseGameRepository extends FirestoreRepository {
  constructor() {
    super('games');
  }

  async getEnabled() {
    return sortBy((await this.getAll()).filter((game) => game.enabled !== false), (game) => game.name, 'asc');
  }

  async findByName(name) {
    const normalized = String(name ?? '').trim().toLowerCase();
    if (!normalized) return null;
    return (await this.getAll()).find((game) => String(game.name ?? '').trim().toLowerCase() === normalized) ?? null;
  }

  async query({ search = '', enabled, sort = 'name' } = {}) {
    const items = (await this.getAll()).filter((game) => {
      if (enabled !== undefined && Boolean(game.enabled) !== Boolean(enabled)) return false;
      return matchesSearch([game.name, game.category, game.description], search);
    });
    return sortBy(items, (game) => (sort === 'newest' ? game.createdAt : game.name), sort === 'newest' ? 'desc' : 'asc');
  }
}

/* ------------------------------------------------------------------ */
/* Announcements                                                       */
/* ------------------------------------------------------------------ */

export class FirebaseAnnouncementRepository extends FirestoreRepository {
  constructor() {
    super('announcements');
  }

  async getPublished(now = new Date().toISOString()) {
    const { db, f } = await this.ctx();
    const snapshot = await f.getDocs(f.query(f.collection(db, 'announcements'), f.where('status', '==', 'published')));
    return sortBy(
      toRecords(snapshot).filter((item) => !item.publishAt || item.publishAt <= now),
      (item) => item.publishAt || item.createdAt,
      'desc',
    );
  }

  async query({ search = '', type = '', status = '', sort = 'newest' } = {}) {
    const items = (await this.getAll()).filter((item) => {
      if (type && item.type !== type) return false;
      if (status && item.status !== status) return false;
      return matchesSearch([item.title, item.excerpt, item.content], search);
    });
    return sortBy(items, (item) => item.publishAt || item.createdAt, sort === 'oldest' ? 'asc' : 'desc');
  }
}

/* ------------------------------------------------------------------ */
/* Settings                                                            */
/* ------------------------------------------------------------------ */

export class FirebaseSettingsRepository {
  constructor() {
    this.collectionName = 'settings';
  }

  async ctx() {
    const firebase = await getFirebase();
    return { ...firebase, f: firebase.firestoreMod };
  }

  async get(key) {
    const { db, f } = await this.ctx();
    const snapshot = await f.getDoc(f.doc(db, 'settings', key));
    return snapshot.exists() ? { key: snapshot.id, ...snapshot.data() } : null;
  }

  async getAll() {
    const { db, f } = await this.ctx();
    const snapshot = await f.getDocs(f.collection(db, 'settings'));
    return snapshot.docs.map((doc) => ({ key: doc.id, ...doc.data() }));
  }

  async set(key, value) {
    const { db, f } = await this.ctx();
    const record = { key, value, updatedAt: nowIso() };
    await f.setDoc(f.doc(db, 'settings', key), clean(record));
    return record;
  }

  async setMany(entries) {
    const { db, f } = await this.ctx();
    const batch = f.writeBatch(db);
    const records = Object.entries(entries).map(([key, value]) => ({ key, value, updatedAt: nowIso() }));
    for (const record of records) batch.set(f.doc(db, 'settings', record.key), clean(record));
    await batch.commit();
    return records.length;
  }

  async delete(key) {
    const { db, f } = await this.ctx();
    await f.deleteDoc(f.doc(db, 'settings', key));
  }

  async clear() {
    const { db, f } = await this.ctx();
    const snapshot = await f.getDocs(f.collection(db, 'settings'));
    const batch = f.writeBatch(db);
    snapshot.docs.forEach((doc) => batch.delete(doc.ref));
    await batch.commit();
  }
}

/* ------------------------------------------------------------------ */
/* Admin profile stub (Firebase Auth is the source of truth)           */
/* ------------------------------------------------------------------ */

export class FirebaseAdminRepository {
  async count() { return 0; }
  async get() { return null; }
  async getAll() { return []; }
  async findByUsername() { return null; }
  async getPrimaryAdmin() { return null; }
  async create() { throw new Error('โหมดออนไลน์ใช้ Firebase Authentication'); }
  async update() { throw new Error('โหมดออนไลน์ใช้ Firebase Authentication'); }
}

/* ------------------------------------------------------------------ */
/* Audit logs                                                          */
/* ------------------------------------------------------------------ */

export class FirebaseAuditLogRepository extends FirestoreRepository {
  constructor() {
    super('auditLogs');
  }

  async recent(limit = 50) {
    return sortBy(await this.getAll(), (entry) => entry.createdAt, 'desc').slice(0, limit);
  }

  async getForEntity(entityType, entityId) {
    return sortBy(
      (await this.getAll()).filter((entry) => entry.entityType === entityType && entry.entityId === entityId),
      (entry) => entry.createdAt,
      'desc',
    );
  }

  async query({ search = '', action = '', entityType = '', limit = 200 } = {}) {
    const items = (await this.getAll()).filter((entry) => {
      if (action && entry.action !== action) return false;
      if (entityType && entry.entityType !== entityType) return false;
      return matchesSearch([entry.action, entry.actorName, entry.entityType, entry.entityId, entry.summary], search);
    });
    return sortBy(items, (entry) => entry.createdAt, 'desc').slice(0, limit);
  }
}

export const firebaseRepositories = {
  activities: new FirebaseActivityRepository(),
  applications: new FirebaseApplicationRepository(),
  announcements: new FirebaseAnnouncementRepository(),
  games: new FirebaseGameRepository(),
  settings: new FirebaseSettingsRepository(),
  admin: new FirebaseAdminRepository(),
  auditLogs: new FirebaseAuditLogRepository(),
};
