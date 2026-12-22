import crypto from 'node:crypto';
import { admin, db } from './_admin.js';

/**
 * Shared server logic for the free Vercel API path.
 * Mirrors the Firebase Functions behaviour without requiring the Blaze plan.
 */

export class ApiError extends Error {
  constructor(message, { status = 400, fields = {} } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.fields = fields;
  }
}

class CodeCollision extends Error {}

const GRADES = ['ม.1', 'ม.2', 'ม.3', 'ม.4', 'ม.5', 'ม.6'];
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const PHONE_RE = /^0\d{8,9}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const STUDENT_ID_RE = /^\d{4,10}$/;

const nowIso = () => new Date().toISOString();

function fail(message, options) {
  throw new ApiError(message, options);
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

function safeEqual(a, b) {
  const left = Buffer.from(String(a ?? ''));
  const right = Buffer.from(String(b ?? ''));
  return left.length === right.length && crypto.timingSafeEqual(left, right);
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

/* ------------------------------ normalisation ------------------------------ */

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
  if (type === 'team') return [data.team.captain, ...data.team.members, ...data.team.substitutes].filter(Boolean);
  return data.applicant ? [data.applicant] : [];
}

/* -------------------------------- validation -------------------------------- */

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

  const empty = value === null || value === undefined || String(value).trim() === '';
  if (required && empty) return `กรุณากรอก${label}`;
  if (empty) return null;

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
    const ids = [team.captain, ...team.members, ...team.substitutes].map((person) => person.studentId).filter(Boolean);
    const duplicates = [...new Set(ids.filter((id, index) => ids.indexOf(id) !== index))];
    if (duplicates.length) errors.studentIds = `เลขประจำตัวซ้ำภายในทีม: ${duplicates.join(', ')}`;
  }
  for (const field of activity.customFields ?? []) {
    const message = validateCustomField(field, data.answers[field.name]);
    if (message) errors[`custom.${field.name}`] = message;
  }
  return errors;
}

/* -------------------------------- operations -------------------------------- */

export async function submitApplication(data = {}, { authUid = null } = {}) {
  if (JSON.stringify(data).length > 200_000) fail('ข้อมูลมีขนาดใหญ่เกินไป');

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
        if (!activitySnap.exists) fail('ไม่พบกิจกรรมนี้', { status: 404 });
        const activity = activitySnap.data();

        if (activity.status !== 'published') fail('กิจกรรมนี้ยังไม่เปิดให้สมัคร', { status: 409 });
        const count = Number(activity.registrationCount) || 0;
        const state = registrationState(activity, count);
        if (state === 'full') fail('ที่นั่งเต็มแล้ว ไม่สามารถส่งใบสมัครได้', { status: 409 });
        if (state === 'upcoming') fail('ยังไม่เปิดรับสมัคร', { status: 409 });
        if (state === 'closed') fail('ปิดรับสมัครแล้ว', { status: 409 });
        if (activity.type !== 'both' && activity.type !== type) fail('กิจกรรมนี้ไม่รองรับประเภทการสมัครนี้', { status: 400 });
        if ((activity.customFields ?? []).length > 100) fail('กิจกรรมมีการตั้งค่ามากเกินไป');

        const applicant = type === 'individual' ? normalizePerson(data.applicant) : null;
        const team = type === 'team' ? normalizeTeam(data.team) : null;
        const answers = normalizeAnswers(activity.customFields, rawAnswers);
        const normalized = { applicant, team, answers };
        const errors = validateSubmission(activity, type, normalized);
        if (Object.keys(errors).length) {
          fail('กรุณาตรวจสอบข้อมูลการสมัคร', { status: 422, fields: errors });
        }

        const people = peopleOf(type, normalized);
        const personKeys = [...new Set(people.map((person) => person.studentId).filter(Boolean))];
        for (const key of personKeys) {
          const dedupeSnap = await tx.get(db.collection('applicationDedupe').doc(`${activityId}__${key}`));
          if (dedupeSnap.exists) {
            fail(`เลขประจำตัวนักเรียน ${key} มีใบสมัครอยู่แล้วในกิจกรรมนี้`, {
              status: 409,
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
          createdByUid: authUid,
        };

        // All reads finished above; writes only from here.
        tx.set(appRef, record);
        tx.set(codeRef, { applicationId: appRef.id, code, createdAt: now });
        for (const key of personKeys) {
          tx.set(db.collection('applicationDedupe').doc(`${activityId}__${key}`), {
            activityId, studentId: key, applicationId: appRef.id, createdAt: now,
          });
        }
        tx.update(activityRef, {
          registrationCount: admin.firestore.FieldValue.increment(1),
          [`${record.status}Count`]: admin.firestore.FieldValue.increment(1),
        });

        return { id: appRef.id, code, activityTitle: activity.title, status: record.status };
      });

      await db.collection('auditLogs').add({
        action: 'application.submitted',
        entityType: 'application',
        entityId: result.id,
        actorId: authUid ?? 'public',
        actorName: 'ผู้สมัคร (ออนไลน์)',
        summary: `มีใบสมัครใหม่: ${result.code} (${result.activityTitle})`,
        createdAt: nowIso(),
      });

      return {
        applicationId: result.id,
        code: result.code,
        secret,
        status: result.status,
        activityTitle: result.activityTitle,
      };
    } catch (error) {
      if (error instanceof CodeCollision) continue;
      throw error;
    }
  }
  fail('ไม่สามารถสร้างรหัสใบสมัครได้ กรุณาลองใหม่', { status: 503 });
}

export async function trackApplication(data = {}) {
  const code = text(data.code, 40).toUpperCase();
  const secret = text(data.secret, 80).toUpperCase();
  if (!code || !secret) fail('กรุณากรอกรหัสใบสมัครและรหัสติดตาม');

  const snapshot = await db.collection('applications').where('code', '==', code).limit(1).get();
  const application = snapshot.empty ? null : snapshot.docs[0].data();
  const supplied = trackingHash(code, secret);

  if (!application || !safeEqual(supplied, application.secretHash ?? '')) {
    fail('ไม่พบใบสมัคร หรือรหัสติดตามไม่ถูกต้อง', { status: 404 });
  }

  let activityTitle = application.activityTitle;
  let gameName = application.gameName;
  if (application.activityId) {
    const activitySnap = await db.collection('activities').doc(application.activityId).get();
    if (activitySnap.exists) {
      activityTitle = activitySnap.data().title ?? activityTitle;
      if (activitySnap.data().gameId) {
        const gameSnap = await db.collection('games').doc(activitySnap.data().gameId).get();
        if (gameSnap.exists) gameName = gameSnap.data().name ?? gameName;
      }
    }
  }

  return {
    code: application.code,
    activityTitle,
    gameName,
    type: application.type,
    status: application.status,
    adminNote: application.adminNote ?? '',
    submittedAt: application.submittedAt ?? application.createdAt ?? null,
    reviewedAt: application.reviewedAt ?? null,
    isDemo: false,
  };
}

export async function getPublicStats() {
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
}

export { isActive };
