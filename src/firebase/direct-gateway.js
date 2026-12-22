import { getFirebase } from './client.js';
import { ApplicationError } from '../services/application-service.js';
import {
  normalizeAnswers, normalizeSubmission, peopleOfSubmission,
  uniqueStudentIds, validateSubmission,
} from '../services/application-model.js';
import { applicationCode, verifyCode } from '../utilities/crypto.js';
import { checkTrackingLimit, recordTrackingFailure, resetTrackingLimit } from '../services/tracking-rate-limit.js';

/**
 * Direct Firestore gateway for the free Spark plan.
 *
 * A single client transaction writes the application, dedupe locks, 4-digit
 * verification code, tracking projection and aggregate counters. Firestore
 * rules enforce the structural invariants (published activity, capacity,
 * counter increments, no PII in the tracking projection). No Cloud Functions,
 * Blaze plan or Vercel env vars.
 */
function withTimeout(promise, ms, message = 'การเชื่อมต่อใช้เวลานานเกินไป กรุณาลองใหม่') {
  let timer;
  return Promise.race([
    promise.finally(() => clearTimeout(timer)),
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new ApplicationError(message, { code: 'TIMEOUT' })), ms);
    }),
  ]);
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

function closedMessage(state) {
  switch (state) {
    case 'upcoming': return 'ยังไม่เปิดรับสมัคร กรุณารอตามกำหนดการของกิจกรรม';
    case 'full': return 'ที่นั่งเต็มแล้ว ไม่สามารถส่งใบสมัครได้';
    default: return 'ปิดรับสมัครแล้ว';
  }
}

function toGatewayError(error) {
  if (error instanceof ApplicationError) return error;
  const code = String(error?.code ?? '');
  if (code.includes('permission-denied')) {
    return new ApplicationError('ไม่มีสิทธิ์ดำเนินการ โปรดตรวจสอบการตั้งค่ากฎ Firestore', { code: 'PERMISSION_DENIED' });
  }
  if (code.includes('unavailable') || code.includes('network') || code.includes('deadline-exceeded')) {
    return new ApplicationError('เชื่อมต่ออินเทอร์เน็ตไม่สำเร็จ กรุณาลองใหม่', { code: 'NETWORK' });
  }
  const wrapped = new ApplicationError(error?.message || 'เกิดข้อผิดพลาดจากเซิร์ฟเวอร์');
  wrapped.name = 'OnlineGatewayError';
  return wrapped;
}

export const directGateway = {
  async submit({ activityId, type, payload = {}, consent = true }) {
    if (consent !== true) {
      throw new ApplicationError('กรุณายืนยันความถูกต้องของข้อมูลก่อนส่งใบสมัคร', { code: 'CONSENT' });
    }
    if (!['individual', 'team'].includes(type)) {
      throw new ApplicationError('ประเภทการสมัครไม่ถูกต้อง', { code: 'TYPE_NOT_ALLOWED' });
    }

    try {
      const { db, firestoreMod: f } = await getFirebase();
      return await withTimeout(f.runTransaction(db, async (tx) => {
        const activityRef = f.doc(db, 'activities', String(activityId));
        const activitySnap = await tx.get(activityRef);
        if (!activitySnap.exists()) {
          throw new ApplicationError('ไม่พบกิจกรรมนี้', { code: 'NOT_FOUND' });
        }
        const activity = { id: activitySnap.id, ...activitySnap.data() };
        const gameSnap = activity.gameId ? await tx.get(f.doc(db, 'games', activity.gameId)) : null;
        const gameName = gameSnap?.exists ? (gameSnap.data().name || 'ไม่ระบุเกม') : 'ไม่ระบุเกม';
        const count = Number(activity.registrationCount) || 0;
        const state = registrationState(activity, count);

        if (activity.status !== 'published' || state !== 'open') {
          throw new ApplicationError(closedMessage(state), { code: 'REGISTRATION_CLOSED' });
        }
        if (activity.type !== 'both' && activity.type !== type) {
          throw new ApplicationError('กิจกรรมนี้ไม่รองรับประเภทการสมัครนี้', { code: 'TYPE_NOT_ALLOWED' });
        }

        const normalized = normalizeSubmission(type, payload);
        normalized.answers = normalizeAnswers(activity.customFields ?? [], payload.answers ?? {});
        const errors = validateSubmission(activity, type, normalized);
        if (Object.keys(errors).length) {
          throw new ApplicationError('กรุณาตรวจสอบข้อมูลการสมัคร', { code: 'VALIDATION', fields: errors });
        }

        const people = peopleOfSubmission(type, normalized);
        const personKeys = uniqueStudentIds(people);
        for (const key of personKeys) {
          const lock = await tx.get(f.doc(db, 'applicationDedupe', `${activity.id}__${key}`));
          if (lock.exists()) {
            throw new ApplicationError(`เลขประจำตัวนักเรียน ${key} มีใบสมัครอยู่แล้วในกิจกรรมนี้`, {
              code: 'DUPLICATE',
              fields: { studentIds: `เลขประจำตัว ${key} มีใบสมัครอยู่แล้วในกิจกรรมนี้` },
            });
          }
        }

        let code = '';
        let codeRef = null;
        for (let attempt = 0; attempt < 5; attempt += 1) {
          const candidate = applicationCode();
          const ref = f.doc(db, 'applicationCodes', candidate);
          if (!(await tx.get(ref)).exists()) {
            code = candidate;
            codeRef = ref;
            break;
          }
        }
        if (!code) {
          throw new ApplicationError('ไม่สามารถสร้างรหัสใบสมัครได้ กรุณาลองใหม่', { code: 'CODE_COLLISION' });
        }

        // 4-digit human-friendly verification code, unique among active
        // applications via a dedicated single-document lock.
        let shortCode = '';
        let shortRef = null;
        for (let attempt = 0; attempt < 20; attempt += 1) {
          const candidate = verifyCode();
          const ref = f.doc(db, 'applicationVerifyCodes', candidate);
          if (!(await tx.get(ref)).exists()) {
            shortCode = candidate;
            shortRef = ref;
            break;
          }
        }
        if (!shortCode) {
          throw new ApplicationError('ไม่สามารถสร้างรหัสตรวจสอบได้ กรุณาลองใหม่', { code: 'VERIFY_CODE_COLLISION' });
        }

        const appRef = f.doc(f.collection(db, 'applications'));
        const now = new Date().toISOString();
        const status = activity.autoApprove ? 'approved' : 'pending';
        const record = {
          code,
          verifyCode: shortCode,
          activityId: activity.id,
          activityTitle: activity.title,
          gameId: activity.gameId ?? '',
          gameName,
          type,
          applicant: normalized.applicant,
          team: normalized.team,
          answers: normalized.answers,
          answerLabels: Object.fromEntries((activity.customFields ?? []).map((field) => [field.name, field.label])),
          personKeys,
          dedupeKey: `${activity.id}::${type}::${personKeys[0] ?? ''}`,
          status,
          adminNote: status === 'approved' ? 'อนุมัติอัตโนมัติตามการตั้งค่ากิจกรรม' : '',
          reviewedAt: status === 'approved' ? now : null,
          reviewedBy: status === 'approved' ? 'auto' : null,
          source: 'online',
          isDemo: false,
          submittedAt: now,
          createdAt: now,
          updatedAt: now,
        };

        // All reads are complete; writes only from here.
        tx.set(appRef, record);
        tx.set(codeRef, { applicationId: appRef.id, code, createdAt: now });
        tx.set(shortRef, { applicationId: appRef.id, code, verifyCode: shortCode, createdAt: now });
        for (const key of personKeys) {
          tx.set(f.doc(db, 'applicationDedupe', `${activity.id}__${key}`), {
            activityId: activity.id, studentId: key, applicationId: appRef.id, createdAt: now,
          });
        }
        tx.set(f.doc(db, 'tracking', code), {
          code,
          verifyCode: shortCode,
          activityTitle: activity.title,
          gameName: record.gameName,
          type,
          status,
          adminNote: record.adminNote,
          submittedAt: now,
          reviewedAt: record.reviewedAt,
          isDemo: false,
        });
        tx.update(activityRef, {
          registrationCount: f.increment(1),
          [`${status}Count`]: f.increment(1),
        });
        tx.set(f.doc(db, 'stats', 'public'), {
          total: f.increment(1),
          approved: f.increment(status === 'approved' ? 1 : 0),
          pending: f.increment(status === 'pending' ? 1 : 0),
          reviewing: f.increment(0),
          waitlisted: f.increment(0),
          rejected: f.increment(0),
          individuals: f.increment(type === 'individual' ? 1 : 0),
          teams: f.increment(type === 'team' ? 1 : 0),
          applicants: f.increment(personKeys.length),
        }, { merge: true });

        return {
          application: {
            id: appRef.id,
            code,
            verifyCode: shortCode,
            activityTitle: activity.title,
            status,
            isDemo: false,
          },
        };
      }), 25000, 'บันทึกใบสมัครใช้เวลานานเกินไป กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองใหม่');
    } catch (error) {
      throw toGatewayError(error);
    }
  },

  /**
   * Public status tracking by 4-digit verification code or application code.
   * Reads only the PII-free tracking projection; never reads applications.
   */
  async track(code) {
    const cleanCode = String(code ?? '').trim().toUpperCase();
    const limit = checkTrackingLimit();
    if (!limit.allowed) {
      throw new ApplicationError(`ตรวจสอบบ่อยเกินไป กรุณารอ ${limit.retryAfter} วินาทีแล้วลองใหม่`, { code: 'RATE_LIMITED' });
    }

    try {
      const { db, firestoreMod: f } = await getFirebase();
      let trackingKey = cleanCode;
      if (/^\d{4}$/.test(cleanCode)) {
        const verifySnap = await f.getDoc(f.doc(db, 'applicationVerifyCodes', cleanCode));
        if (!verifySnap.exists()) {
          recordTrackingFailure();
          throw new ApplicationError('ไม่พบใบสมัครจากรหัสที่กรอก', { code: 'NOT_FOUND' });
        }
        trackingKey = String(verifySnap.data()?.code || '').toUpperCase();
      }
      if (!/^PPS-\d{4}-[A-Z2-9]{4}$/.test(trackingKey)) {
        recordTrackingFailure();
        throw new ApplicationError('ไม่พบใบสมัครจากรหัสที่กรอก', { code: 'NOT_FOUND' });
      }

      const snap = await withTimeout(f.getDoc(f.doc(db, 'tracking', trackingKey)), 12000);
      if (!snap.exists()) {
        recordTrackingFailure();
        throw new ApplicationError('ไม่พบใบสมัครจากรหัสที่กรอก', { code: 'NOT_FOUND' });
      }
      resetTrackingLimit();
      const data = snap.data() || {};
      return {
        code: data.code,
        verifyCode: data.verifyCode ?? '',
        activityTitle: data.activityTitle,
        gameName: data.gameName,
        type: data.type,
        status: data.status,
        adminNote: data.adminNote || '',
        submittedAt: data.submittedAt?.toDate?.().toISOString?.() || data.submittedAt || null,
        reviewedAt: data.reviewedAt?.toDate?.().toISOString?.() || data.reviewedAt || null,
        isDemo: Boolean(data.isDemo),
      };
    } catch (error) {
      if (error instanceof ApplicationError) throw error;
      throw toGatewayError(error);
    }
  },

  async publicStats() {
    try {
      const { db, firestoreMod: f } = await getFirebase();
      const snapshot = await withTimeout(f.getDoc(f.doc(db, 'stats', 'public')), 10000);
      const data = snapshot.exists() ? snapshot.data() : {};
      return {
        total: Number(data.total) || 0,
        approved: Number(data.approved) || 0,
        pending: Number(data.pending) || 0,
        reviewing: Number(data.reviewing) || 0,
        teams: Number(data.teams) || 0,
        individuals: Number(data.individuals) || 0,
        applicants: Number(data.applicants) || 0,
      };
    } catch (error) {
      throw toGatewayError(error);
    }
  },
};
