/**
 * PPS ESPORTS · Firebase Cloud Functions (online edition)
 * ------------------------------------------------------
 * These functions are the server-side boundary for the online deployment:
 *
 *   submitApplication   public callable · validate + dedupe + capacity
 *   trackApplication    public callable · code + tracking secret only
 *   syncApplicationUpdate  trigger · status/count changes
 *   cleanupApplicationDelete trigger · remove dedupe/tracking/code locks
 *   recountActivity     admin callable · rebuild registrationCount
 *   setAdminClaim       admin callable · grant/revoke admin custom claim
 *
 * Deploy:  firebase deploy --only functions
 * Runtime: Node 22 (adjust to a runtime currently supported by Firebase)
 *
 * This backend is prepared for deployment but must be tested against your
 * own Firebase project. The local-first app keeps working without it.
 */
const { setGlobalOptions } = require('firebase-functions/v2');
const { onCall, HttpsError } = require('firebase-functions/v2/https');
const { onDocumentUpdated, onDocumentDeleted } = require('firebase-functions/v2/firestore');
const admin = require('firebase-admin');
const crypto = require('node:crypto');

admin.initializeApp();
const db = admin.firestore();
const { FieldValue } = admin.firestore;

setGlobalOptions({ region: 'asia-southeast1', maxInstances: 10 });

/* ------------------------------------------------------------------ */
/* Constants & small helpers                                           */
/* ------------------------------------------------------------------ */

const GRADES = ['ม.1', 'ม.2', 'ม.3', 'ม.4', 'ม.5', 'ม.6'];
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const PHONE_RE = /^0\d{8,9}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const STUDENT_ID_RE = /^\d{4,10}$/;
const ACTIVE_STATUSES = new Set(['pending', 'reviewing', 'approved', 'waitlisted']);

class CodeCollision extends Error {}

const nowIso = () => new Date().toISOString();

function fail(message, code = 'invalid-argument', details) {
  throw new HttpsError(code, message, details);
}

function text(value, max = 200) {
  return String(value ?? '').trim().slice(0, max);
}

function isActive(status) {
  return status !== 'rejected';
}

function sha256(value) {
  return crypto.createHash('sha256').update(value).digest('hex');
}

function trackingHash(code, secret) {
  return sha256(`${String(code).trim().toUpperCase()}:${String(secret).trim().toUpperCase()}`);
}

function randomCode(length = 4) {
  return Array.from(crypto.randomBytes(length), (byte) => ALPHABET[byte % ALPHABET.length]).join('');
}

function makeApplicationCode(date = new Date()) {
  const yy = String(date.getFullYear() % 100).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  return `PPS-${yy}${mm}-${randomCode(4)}`;
}

function makeSecret() {
  return `TRK-${randomCode(4)}-${randomCode(4)}-${randomCode(4)}-${randomCode(4)}`;
}

function registrationState(activity, count, now = Date.now()) {
  if (activity.registrationMode === 'force-closed') return 'closed';
  const limit = Number(activity.registrationLimit) || 0;
  if (limit > 0 && count >= limit) return 'full';
  if (activity.registrationMode === 'force-open') return 'open';
  const open = activity.registrationOpenAt ? new Date(activity.registrationOpenAt).getTime() : null;
  const close = activity.registrationCloseAt ? new Date(activity.registrationCloseAt).getTime() : null;
  if (close && now > close) return 'closed';
  if (open && now < open) return 'upcoming';
  return 'open';
}

/* ------------------------------------------------------------------ */
/* Normalisation                                                       */
/* ------------------------------------------------------------------ */

function normalizePerson(input = {}) {
  return {
    firstName: text(input.firstName, 80),
    lastName: text(input.lastName, 80),
    grade: text(input.grade, 20),
    room: text(input.room, 20),
    studentId: text(input.studentId, 20),
    phone: text(input.phone, 20),
    inGameName: text(input.inGameName, 80),
    inGameId: text(input.inGameId, 80),
    rank: text(input.rank, 60),
  };
}

function normalizeTeam(input = {}) {
  return {
    name: text(input.name, 100),
    tag: text(input.tag, 20),
    captain: normalizePerson(input.captain),
    members: Array.isArray(input.members) ? input.members.slice(0, 20).map(normalizePerson) : [],
    substitutes: Array.isArray(input.substitutes) ? input.substitutes.slice(0, 10).map(normalizePerson) : [],
  };
}

function normalizeAnswers(fields, rawAnswers = {}) {
  const out = {};
  for (const field of fields ?? []) {
    const value = rawAnswers?.[field.name];
    if (field.type === 'checkbox') out[field.name] = Boolean(value);
    else if (field.type === 'multiselect') out[field.name] = Array.isArray(value) ? value.map((item) => text(item, 80)).filter(Boolean) : [];
    else out[field.name] = text(value, 2000);
  }
  return out;
}

function peopleOf(type, data) {
  if (type === 'team') {
    return [data.team.captain, ...data.team.members, ...data.team.substitutes].filter(Boolean);
  }
  return data.applicant ? [data.applicant] : [];
}

/* ------------------------------------------------------------------ */
/* Validation (mirrors the browser rules, enforced again server-side) */
/* ------------------------------------------------------------------ */

function validatePerson(person, prefix, errors, activity) {
  if (!person.firstName) errors[`${prefix}.firstName`] = 'กรุณากรอกชื่อ';
  if (!person.lastName) errors[`${prefix}.lastName`] = 'กรุณากรอกนามสกุล';
  if (!person.grade) errors[`${prefix}.grade`] = 'กรุณาเลือกระดับชั้น';
  else if (!GRADES.includes(person.grade)) errors[`${prefix}.grade`] = 'ระดับชั้นไม่ถูกต้อง';
  else if (activity.eligibleGrades?.length && !activity.eligibleGrades.includes(person.grade)) {
    errors[`${prefix}.grade`] = `กิจกรรมนี้รับเฉพาะ ${activity.eligibleGrades.join(', ')}`;
  }
  if (!person.room) errors[`${prefix}.room`] = 'กรุณากรอกห้อง';
  if (!STUDENT_ID_RE.test(person.studentId)) errors[`${prefix}.studentId`] = 'เลขประจำตัวนักเรียนไม่ถูกต้อง';
  if (!PHONE_RE.test(person.phone)) errors[`${prefix}.phone`] = 'เบอร์โทรศัพท์ไม่ถูกต้อง';
  if (!person.inGameName) errors[`${prefix}.inGameName`] = 'กรุณากรอกชื่อในเกม';
  if (!person.inGameId) errors[`${prefix}.inGameId`] = 'กรุณากรอกไอดีในเกม';
}

function validateCustomField(field, value) {
  const required = Boolean(field.required);
  const type = field.type || 'text';
  const rules = field.validation || {};
  const label = field.label || 'ข้อมูลนี้';

  if (type === 'checkbox') return required && !value ? `กรุณายืนยัน${label}` : null;

  if (type === 'multiselect') {
    const selected = Array.isArray(value) ? value.filter(Boolean) : [];
    if (required && !selected.length) return `กรุณาเลือก${label}อย่างน้อย 1 ข้อ`;
    if (!selected.length) return null;
    if (field.options?.length && selected.some((item) => !field.options.includes(item))) return 'มีตัวเลือกที่ไม่ถูกต้อง';
    if (rules.minSelections !== '' && rules.minSelections != null && selected.length < Number(rules.minSelections)) return `เลือกอย่างน้อย ${rules.minSelections} ข้อ`;
    if (rules.maxSelections !== '' && rules.maxSelections != null && selected.length > Number(rules.maxSelections)) return `เลือกได้ไม่เกิน ${rules.maxSelections} ข้อ`;
    return null;
  }

  const isEmpty = value === null || value === undefined || String(value).trim() === '';
  if (required && isEmpty) return `กรุณากรอก${label}`;
  if (isEmpty) return null;

  if (type === 'number') {
    const num = Number(value);
    if (!Number.isFinite(num)) return 'กรุณากรอกเป็นตัวเลข';
    if (rules.min !== '' && rules.min != null && num < Number(rules.min)) return `ค่าต้องไม่น้อยกว่า ${rules.min}`;
    if (rules.max !== '' && rules.max != null && num > Number(rules.max)) return `ค่าต้องไม่เกิน ${rules.max}`;
  }
  if (type === 'phone' && !PHONE_RE.test(String(value))) return 'เบอร์โทรศัพท์ไม่ถูกต้อง';
  if (type === 'email' && !EMAIL_RE.test(String(value))) return 'อีเมลไม่ถูกต้อง';
  if (type === 'url') {
    try {
      const url = new URL(String(value));
      if (!['http:', 'https:'].includes(url.protocol)) return 'ลิงก์ต้องขึ้นต้นด้วย http:// หรือ https://';
    } catch {
      return 'ลิงก์ไม่ถูกต้อง';
    }
  }
  if (type === 'date') {
    const date = String(value);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(new Date(`${date}T00:00:00`).getTime())) return 'วันที่ไม่ถูกต้อง';
    if (rules.min && date < String(rules.min)) return `วันที่ต้องไม่ก่อน ${rules.min}`;
    if (rules.max && date > String(rules.max)) return `วันที่ต้องไม่หลัง ${rules.max}`;
  }
  if (type === 'time' && !/^([01]\d|2[0-3]):[0-5]\d$/.test(String(value))) return 'เวลาไม่ถูกต้อง';
  if (['select', 'radio'].includes(type) && field.options?.length && !field.options.includes(String(value))) return 'ตัวเลือกไม่ถูกต้อง';
  if (['text', 'textarea', 'phone', 'email', 'url'].includes(type)) {
    if (rules.minLength && String(value).length < Number(rules.minLength)) return `ต้องมีอย่างน้อย ${rules.minLength} ตัวอักษร`;
    if (rules.maxLength && String(value).length > Number(rules.maxLength)) return `ต้องไม่เกิน ${rules.maxLength} ตัวอักษร`;
  }
  if (rules.pattern) {
    try {
      if (!new RegExp(rules.pattern).test(String(value))) return rules.patternMessage || 'รูปแบบข้อมูลไม่ถูกต้อง';
    } catch {
      /* invalid admin pattern is ignored */
    }
  }
  return null;
}

function validateSubmission(activity, type, data) {
  const errors = {};
  if (type === 'individual') {
    validatePerson(data.applicant, 'applicant', errors, activity);
  } else {
    const team = data.team;
    if (!team.name) errors['team.name'] = 'กรุณากรอกชื่อทีม';
    validatePerson(team.captain, 'team.captain', errors, activity);
    const total = 1 + team.members.length;
    const min = Math.max(1, Number(activity.teamMin) || 1);
    const max = Math.max(min, Number(activity.teamMax) || 1);
    const maxSubs = Math.max(0, Number(activity.substitutesMax) || 0);
    if (total < min) errors.teamSize = `ทีมต้องมีสมาชิกอย่างน้อย ${min} คน (รวมหัวหน้าทีม)`;
    if (total > max) errors.teamSize = `ทีมรับได้สูงสุด ${max} คน (รวมหัวหน้าทีม)`;
    if (team.substitutes.length > maxSubs) errors.teamSize = `ทีมสำรองรับได้สูงสุด ${maxSubs} คน`;
    team.members.forEach((member, index) => validatePerson(member, `team.members.${index}`, errors, activity));
    team.substitutes.forEach((member, index) => validatePerson(member, `team.substitutes.${index}`, errors, activity));
    const ids = [team.captain, ...team.members, ...team.substitutes].map((p) => p.studentId).filter(Boolean);
    const duplicates = [...new Set(ids.filter((id, index) => ids.indexOf(id) !== index))];
    if (duplicates.length) errors.studentIds = `เลขประจำตัวซ้ำภายในทีม: ${duplicates.join(', ')}`;
  }
  for (const field of activity.customFields ?? []) {
    const message = validateCustomField(field, data.answers[field.name]);
    if (message) errors[`custom.${field.name}`] = message;
  }
  return errors;
}

/* ------------------------------------------------------------------ */
/* Public callables                                                    */
/* ------------------------------------------------------------------ */

/**
 * Public application submission. All capacity, duplicate and schema checks
 * happen inside one Firestore transaction.
 */
exports.submitApplication = onCall({ enforceAppCheck: false }, async (request) => {
  const data = request.data ?? {};
  if (JSON.stringify(data).length > 200000) fail('ข้อมูลมีขนาดใหญ่เกินไป');

  const activityId = text(data.activityId, 120);
  const type = data.type === 'team' || data.type === 'individual' ? data.type : '';
  if (!activityId || !type) fail('ข้อมูลการสมัครไม่ครบถ้วน');
  if (data.consent !== true) fail('กรุณายืนยันความถูกต้องของข้อมูลก่อนส่งใบสมัคร');

  const rawAnswers = data.answers && typeof data.answers === 'object' && !Array.isArray(data.answers) ? data.answers : {};

  for (let attempt = 0; attempt < 4; attempt += 1) {
    const code = makeApplicationCode();
    const secret = makeSecret();
    const secretHash = trackingHash(code, secret);
    try {
      const result = await db.runTransaction(async (tx) => {
        const activityRef = db.collection('activities').doc(activityId);
        const activitySnap = await tx.get(activityRef);
        if (!activitySnap.exists) fail('ไม่พบกิจกรรมนี้', 'not-found');
        const activity = activitySnap.data();

        if (activity.status !== 'published') fail('กิจกรรมนี้ยังไม่เปิดให้สมัคร', 'failed-precondition');
        const count = Number(activity.registrationCount) || 0;
        const state = registrationState(activity, count);
        if (state === 'full') fail('ที่นั่งเต็มแล้ว ไม่สามารถส่งใบสมัครได้', 'failed-precondition');
        if (state === 'upcoming') fail('ยังไม่เปิดรับสมัคร', 'failed-precondition');
        if (state === 'closed') fail('ปิดรับสมัครแล้ว', 'failed-precondition');
        if (activity.type !== 'both' && activity.type !== type) fail('กิจกรรมนี้ไม่รองรับประเภทการสมัครนี้');
        if ((activity.customFields ?? []).length > 100) fail('กิจกรรมมีการตั้งค่ามากเกินไป');

        const applicant = type === 'individual' ? normalizePerson(data.applicant) : null;
        const team = type === 'team' ? normalizeTeam(data.team) : null;
        const answers = normalizeAnswers(activity.customFields, rawAnswers);
        const normalized = { applicant, team, answers };
        const errors = validateSubmission(activity, type, normalized);
        if (Object.keys(errors).length) {
          throw new HttpsError('invalid-argument', 'กรุณาตรวจสอบข้อมูลการสมัคร', { fields: errors });
        }

        const people = peopleOf(type, normalized);
        const personKeys = [...new Set(people.map((person) => person.studentId).filter(Boolean))];
        for (const key of personKeys) {
          const dedupeSnap = await tx.get(db.collection('applicationDedupe').doc(`${activityId}__${key}`));
          if (dedupeSnap.exists) {
            throw new HttpsError('already-exists', `เลขประจำตัวนักเรียน ${key} มีใบสมัครอยู่แล้วในกิจกรรมนี้`, {
              fields: { studentIds: `เลขประจำตัว ${key} มีใบสมัครอยู่แล้วในกิจกรรมนี้` },
            });
          }
        }

        const codeRef = db.collection('applicationCodes').doc(code);
        const codeSnap = await tx.get(codeRef);
        if (codeSnap.exists) throw new CodeCollision();

        const gameSnap = activity.gameId ? await tx.get(db.collection('games').doc(activity.gameId)) : null;
        const gameName = gameSnap?.exists ? gameSnap.data().name : 'ไม่ระบุเกม';
        const appRef = db.collection('applications').doc();
        const now = nowIso();
        const autoApprove = Boolean(activity.autoApprove);
        const record = {
          code,
          activityId,
          activityTitle: activity.title,
          gameId: activity.gameId ?? '',
          gameName,
          type,
          applicant,
          team,
          answers,
          answerLabels: Object.fromEntries((activity.customFields ?? []).map((field) => [field.name, field.label])),
          personKeys,
          dedupeKey: `${activityId}::${type}::${personKeys[0] ?? ''}`,
          secretHash,
          status: autoApprove ? 'approved' : 'pending',
          adminNote: autoApprove ? 'อนุมัติอัตโนมัติตามการตั้งค่ากิจกรรม' : '',
          reviewedAt: autoApprove ? now : null,
          reviewedBy: autoApprove ? 'auto' : null,
          source: 'online',
          isDemo: false,
          submittedAt: now,
          createdAt: now,
          updatedAt: now,
          createdByUid: request.auth?.uid ?? null,
        };

        // reads finished above; writes only from here on
        tx.set(appRef, record);
        tx.set(codeRef, { applicationId: appRef.id, code, createdAt: now });
        for (const key of personKeys) {
          tx.set(db.collection('applicationDedupe').doc(`${activityId}__${key}`), {
            activityId, studentId: key, applicationId: appRef.id, createdAt: now,
          });
        }
        tx.set(db.collection('tracking').doc(secretHash), {
          code,
          activityId,
          activityTitle: activity.title,
          gameName,
          type,
          status: record.status,
          adminNote: record.adminNote,
          submittedAt: now,
          reviewedAt: record.reviewedAt,
          updatedAt: now,
        });
        tx.update(activityRef, {
          registrationCount: FieldValue.increment(1),
          [`${record.status}Count`]: FieldValue.increment(1),
        });

        return { id: appRef.id, code, activityTitle: activity.title, status: record.status };
      });

      await db.collection('auditLogs').add({
        action: 'application.submitted',
        entityType: 'application',
        entityId: result.id,
        actorId: request.auth?.uid ?? 'public',
        actorName: 'ผู้สมัคร (ออนไลน์)',
        summary: `มีใบสมัครใหม่: ${result.code} (${result.activityTitle})`,
        createdAt: nowIso(),
      });

      return { applicationId: result.id, code: result.code, secret, status: result.status, activityTitle: result.activityTitle };
    } catch (error) {
      if (error instanceof CodeCollision) continue;
      throw error;
    }
  }
  throw new HttpsError('aborted', 'ไม่สามารถสร้างรหัสใบสมัครได้ กรุณาลองใหม่');
});

/**
 * Public tracking. Reads only a non-personal projection keyed by the hash of
 * code + secret. The client never gets Firestore read access to applications.
 */
exports.trackApplication = onCall({ enforceAppCheck: false }, async (request) => {
  const code = text(request.data?.code, 40).toUpperCase();
  const secret = text(request.data?.secret, 80).toUpperCase();
  if (!code || !secret) fail('กรุณากรอกรหัสใบสมัครและรหัสติดตาม');

  const snap = await db.collection('tracking').doc(trackingHash(code, secret)).get();
  if (!snap.exists || String(snap.data().code).toUpperCase() !== code) {
    fail('ไม่พบใบสมัคร หรือรหัสติดตามไม่ถูกต้อง', 'not-found');
  }
  const data = snap.data();
  return {
    code: data.code,
    activityTitle: data.activityTitle,
    gameName: data.gameName,
    type: data.type,
    status: data.status,
    adminNote: data.adminNote ?? '',
    submittedAt: data.submittedAt ?? null,
    reviewedAt: data.reviewedAt ?? null,
    isDemo: false,
  };
});

/**
 * Aggregate counters safe for the public home page. Returns numbers only,
 * never application rows or personal data.
 */
exports.getPublicStats = onCall(async () => {
  const snapshot = await db.collection('applications').get();
  const applicants = new Set();
  const stats = {
    total: 0, teams: 0, individuals: 0,
    approved: 0, pending: 0, reviewing: 0, waitlisted: 0, rejected: 0,
    applicants: 0,
  };
  for (const doc of snapshot.docs) {
    const data = doc.data();
    stats.total += 1;
    if (data.type === 'team') stats.teams += 1;
    else stats.individuals += 1;
    if (Object.prototype.hasOwnProperty.call(stats, data.status)) stats[data.status] += 1;
    const keys = Array.isArray(data.personKeys) && data.personKeys.length
      ? data.personKeys
      : [data.applicant?.studentId, data.team?.captain?.studentId, doc.id];
    for (const key of keys) if (key) applicants.add(String(key));
  }
  stats.applicants = applicants.size;
  return stats;
});

/* ------------------------------------------------------------------ */
/* Firestore triggers                                                  */
/* ------------------------------------------------------------------ */

/** Keeps capacity counter and the public tracking projection in sync. */
exports.syncApplicationUpdate = onDocumentUpdated('applications/{applicationId}', async (event) => {
  const before = event.data.before.data();
  const after = event.data.after.data();
  const tasks = [];

  const activityUpdates = {};
  if (before.status !== after.status) {
    if (before.status) activityUpdates[`${before.status}Count`] = FieldValue.increment(-1);
    if (after.status) activityUpdates[`${after.status}Count`] = FieldValue.increment(1);
  }
  if (isActive(before.status) !== isActive(after.status)) {
    activityUpdates.registrationCount = FieldValue.increment(isActive(after.status) ? 1 : -1);
  }
  if (after.activityId && Object.keys(activityUpdates).length) {
    tasks.push(
      db.collection('activities').doc(after.activityId)
        .update(activityUpdates)
        .catch(() => null),
    );
  }

  if (after.secretHash) {
    tasks.push(db.collection('tracking').doc(after.secretHash).set({
      code: after.code,
      activityId: after.activityId,
      activityTitle: after.activityTitle,
      gameName: after.gameName,
      type: after.type,
      status: after.status,
      adminNote: after.adminNote ?? '',
      submittedAt: after.submittedAt ?? after.createdAt ?? null,
      reviewedAt: after.reviewedAt ?? null,
      updatedAt: nowIso(),
    }, { merge: true }));
  }

  await Promise.all(tasks);
});

/** Releases dedupe locks, code lock and public projection on deletion. */
exports.cleanupApplicationDelete = onDocumentDeleted('applications/{applicationId}', async (event) => {
  const data = event.data.data();
  const tasks = [];
  if (data.activityId) {
    const activityUpdates = {};
    if (isActive(data.status)) activityUpdates.registrationCount = FieldValue.increment(-1);
    if (data.status) activityUpdates[`${data.status}Count`] = FieldValue.increment(-1);
    if (Object.keys(activityUpdates).length) {
      tasks.push(
        db.collection('activities').doc(data.activityId)
          .update(activityUpdates)
          .catch(() => null),
      );
    }
  }
  for (const key of data.personKeys ?? []) {
    tasks.push(db.collection('applicationDedupe').doc(`${data.activityId}__${key}`).delete());
  }
  if (data.secretHash) tasks.push(db.collection('tracking').doc(data.secretHash).delete());
  if (data.code) tasks.push(db.collection('applicationCodes').doc(data.code).delete());
  await Promise.allSettled(tasks);
});

/* ------------------------------------------------------------------ */
/* Admin callables                                                    */
/* ------------------------------------------------------------------ */

function requireAdmin(request) {
  if (!request.auth?.token?.admin) fail('ต้องเป็นผู้ดูแลระบบเท่านั้น', 'permission-denied');
}

exports.recountActivity = onCall(async (request) => {
  requireAdmin(request);
  const activityId = text(request.data?.activityId, 120);
  if (!activityId) fail('กรุณาระบุ activityId');
  const snap = await db.collection('applications').where('activityId', '==', activityId).get();
  const counters = {
    registrationCount: 0,
    pendingCount: 0,
    reviewingCount: 0,
    approvedCount: 0,
    waitlistedCount: 0,
    rejectedCount: 0,
  };
  for (const doc of snap.docs) {
    const status = doc.data().status;
    if (Object.prototype.hasOwnProperty.call(counters, `${status}Count`)) counters[`${status}Count`] += 1;
    if (ACTIVE_STATUSES.has(status)) counters.registrationCount += 1;
  }
  await db.collection('activities').doc(activityId).update(counters);
  return { activityId, count: counters.registrationCount, counters };
});

exports.setAdminClaim = onCall(async (request) => {
  requireAdmin(request);
  const uid = text(request.data?.uid, 128);
  if (!uid) fail('กรุณาระบุ uid ของผู้ใช้');
  const user = await admin.auth().getUser(uid);
  const claims = { ...(user.customClaims ?? {}), admin: request.data?.admin === true };
  await admin.auth().setCustomUserClaims(uid, claims);
  return { uid, admin: claims.admin };
});
