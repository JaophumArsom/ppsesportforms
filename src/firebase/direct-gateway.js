import { getFirebase } from './client.js';
import { ApplicationError } from '../services/application-service.js';
import {
  normalizeAnswers, normalizeSubmission, peopleOfSubmission,
  uniqueStudentIds, validateSubmission,
} from '../services/application-model.js';
import {
  applicationCode, hashTrackingSecret, randomSecret, verifyCode,
} from '../utilities/crypto.js';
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
      const result = await withTimeout(f.runTransaction(db, async (tx) => {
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
        let secret = '';
        let secretHash = '';
        let codeRef = null;
        for (let attempt = 0; attempt < 5; attempt += 1) {
          const candidate = applicationCode();
          const ref = f.doc(db, 'applicationCodes', candidate);
          if (!(await tx.get(ref)).exists()) {
            code = candidate;
            secret = randomSecret();
            secretHash = await hashTrackingSecret(code, secret);
            codeRef = ref;
            break;
          }
        }
        if (!code) {
          throw new ApplicationError('ไม่สามารถสร้างรหัสใบสมัครได้ กรุณาลองใหม่', { code: 'CODE_COLLISION' });
        }

        // 4-digit human-friendly verification code. Uniqueness is enforced
        // against active submissions via a dedicated single-doc lock, and is
        // ALWAYS combined with the high-entropy secret for tracking.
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
          secretHash,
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
        tx.set(f.doc(db, 'tracking', secretHash), {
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
          secret,
        };
      }), 25000, 'บันทึกใบสมัครใช้เวลานานเกินไป กรุณาตรวจสอบอินเทอร์เน็ตแล้วลองใหม่');
      return result;
    } catch (error) {
      throw toGatewayError(error);
    }
  },

  /**
   * Public status tracking. Requires BOTH the 4-digit verification code (or
   * legacy application code) AND the high-entropy tracking secret. Returns only
   * safe status fields; never reads the applications collection.
   */
  async track(code, secret) {
    const cleanCode = String(code ?? '').trim().toUpperCase();
    const cleanSecret = String(secret ?? '').trim().toUpperCase();
    if (!cleanCode || !cleanSecret) {
      throw new ApplicationError('กรุณากรอกรหัสตรวจสอบและรหัสติดตาม');
    }
    const limit = checkTrackingLimit();
    if (!limit.allowed) {
      throw new ApplicationError(`ตรวจสอบบ่อยเกินไป กรุณารอ ${limit.retryAfter} วินาทีแล้วลองใหม่`, { code: 'RATE_LIMITED' });
    }

    try {
      const { db, firestoreMod: f } = await getFirebase();
      let applicationCodeValue = cleanCode;
      let verifiedShortCode = '';

      if (/^\d{4}$/.test(cleanCode)) {
        const shortSnap = await withTimeout(
          f.getDoc(f.doc(db, 'applicationVerifyCodes', cleanCode)), 10000,
        );
        if (!shortSnap.exists()) throw new ApplicationError('ไม่พบใบสมัคร หรือรหัสตรวจสอบไม่ถูกต้อง', { code: 'NOT_FOUND' });
        applicationCodeValue = String(shortSnap.data().code ?? '');
        verifiedShortCode = cleanCode;
        if (!applicationCodeValue) throw new ApplicationError('ไม่พบใบสมัคร หรือรหัสตรวจสอบไม่ถูกต้อง', { code: 'NOT_FOUND' });
      }

      const hash = await hashTrackingSecret(applicationCodeValue, cleanSecret);
      const snapshot = await withTimeout(f.getDoc(f.doc(db, 'tracking', hash)), 10000);
      if (!snapshot.exists()) {
        recordTrackingFailure();
        throw new ApplicationError('ไม่พบใบสมัคร หรือรหัสติดตามไม่ถูกต้อง', { code: 'NOT_FOUND' });
      }
      const data = snapshot.data();
      resetTrackingLimit();
      return {
        code: data.code,
        verifyCode: data.verifyCode ?? verifiedShortCode,
        activityTitle: data.activityTitle,
        gameName: data.gameName,
        type: data.type,
        status: data.status,
        adminNote: data.adminNote ?? '',
        submittedAt: data.submittedAt ?? null,
        reviewedAt: data.reviewedAt ?? null,
        isDemo: false,
      };
    } catch (error) {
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
