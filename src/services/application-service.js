import { Repositories } from '../repositories/index.js';
import { APPLICATION_STATUS_ORDER } from '../config/constants.js';
import { getOnlineGateway } from './backend-bridge.js';
import {
  applicationCode, randomSecret, hashTrackingSecret, constantTimeEqual, uuid, verifyCode,
} from '../utilities/crypto.js';
import { checkTrackingLimit, recordTrackingFailure, resetTrackingLimit } from './tracking-rate-limit.js';
import { dateKey } from '../utilities/format.js';
import { ActivityService } from './activity-service.js';
import { AuditService } from './audit-service.js';
import { SettingsService } from './settings-service.js';
import {
  normalizeAnswers, normalizeSubmission, peopleOfSubmission, validateSubmission,
  buildDedupeKey, uniqueStudentIds,
} from './application-model.js';

export class ApplicationError extends Error {
  constructor(message, { code = 'APPLICATION_ERROR', fields = {} } = {}) {
    super(message);
    this.name = 'ApplicationError';
    this.code = code;
    this.fields = fields;
  }
}

function closedMessage(state) {
  switch (state) {
    case 'upcoming': return 'กิจกรรมนี้ยังไม่เปิดรับสมัคร กรุณากลับมาใหม่เมื่อถึงกำหนด';
    case 'full': return 'ที่นั่งเต็มแล้ว ไม่สามารถส่งใบสมัครเพิ่มได้';
    case 'closed': return 'ปิดรับสมัครสำหรับกิจกรรมนี้แล้ว';
    default: return 'ไม่สามารถสมัครกิจกรรมนี้ได้ในขณะนี้';
  }
}

export const ApplicationService = {
  async submit({ activityId, type, payload = {}, isDemo = false, source = 'public', consent = false }) {
    const gateway = getOnlineGateway();
    if (gateway?.submit) return gateway.submit({ activityId, type, payload, consent });

    const info = await ActivityService.registrationInfo(activityId);
    const { activity } = info;

    if (activity.status !== 'published') {
      throw new ApplicationError('กิจกรรมนี้ยังไม่เปิดให้สมัคร', { code: 'NOT_OPEN' });
    }
    if (activity.type !== 'both' && activity.type !== type) {
      throw new ApplicationError('กิจกรรมนี้ไม่รองรับประเภทการสมัครที่เลือก', { code: 'TYPE_NOT_ALLOWED' });
    }
    if (!info.canRegister) {
      throw new ApplicationError(closedMessage(info.regState), { code: 'REGISTRATION_CLOSED' });
    }

    const normalizedPayload = normalizeSubmission(type, payload);
    normalizedPayload.answers = normalizeAnswers(activity.customFields, payload.answers);

    const errors = validateSubmission(activity, type, normalizedPayload);
    if (Object.keys(errors).length) {
      throw new ApplicationError('กรุณาตรวจสอบข้อมูลการสมัคร', { code: 'VALIDATION', fields: errors });
    }

    const people = peopleOfSubmission(type, normalizedPayload);
    const studentIds = uniqueStudentIds(people);
    const { duplicateScope } = await SettingsService.get('registration');

    for (const studentId of studentIds) {
      const existing = await Repositories.applications.findByPersonKey(studentId);
      const conflict = existing.find((application) => (
        duplicateScope === 'global' || application.activityId === activity.id
      ));
      if (conflict) {
        const where = duplicateScope === 'global' ? 'ในระบบ' : 'ในกิจกรรมนี้';
        throw new ApplicationError(`เลขประจำตัวนักเรียน ${studentId} มีใบสมัครอยู่แล้ว${where}`, {
          code: 'DUPLICATE',
          fields: { studentIds: `เลขประจำตัว ${studentId} มีใบสมัครอยู่แล้ว${where}` },
        });
      }
    }

    const dedupeKey = buildDedupeKey(activity.id, type, people, normalizedPayload.team?.name);
    if ((await Repositories.applications.findByDedupeKey(dedupeKey)).length) {
      throw new ApplicationError('พบการสมัครซ้ำสำหรับกิจกรรมนี้', {
        code: 'DUPLICATE',
        fields: { studentIds: 'คุณได้ส่งใบสมัครสำหรับกิจกรรมนี้แล้ว' },
      });
    }

    // Re-check capacity immediately before writing.
    const counts = await Repositories.applications.countsForActivity(activity.id);
    if (info.limit && counts.active >= info.limit) {
      throw new ApplicationError(closedMessage('full'), { code: 'REGISTRATION_CLOSED' });
    }

    let code = applicationCode();
    for (let attempt = 0; attempt < 5; attempt += 1) {
      if (!(await Repositories.applications.findByCode(code))) break;
      code = applicationCode();
    }
    let shortCode = verifyCode();
    for (let attempt = 0; attempt < 20; attempt += 1) {
      if (!(await Repositories.applications.findByVerifyCode(shortCode))) break;
      shortCode = verifyCode();
      if (attempt === 19) {
        throw new ApplicationError('ไม่สามารถสร้างรหัสตรวจสอบได้ กรุณาลองใหม่', { code: 'VERIFY_CODE_COLLISION' });
      }
    }
    const secret = randomSecret();
    const secretHash = await hashTrackingSecret(code, secret);
    const now = new Date().toISOString();
    const autoApprove = Boolean(activity.autoApprove);

    const record = {
      id: uuid(),
      code,
      verifyCode: shortCode,
      activityId: activity.id,
      activityTitle: activity.title,
      gameId: activity.gameId,
      gameName: info.game?.name ?? 'ไม่ระบุเกม',
      type,
      applicant: normalizedPayload.applicant,
      team: normalizedPayload.team,
      answers: normalizedPayload.answers,
      answerLabels: Object.fromEntries((activity.customFields ?? []).map((field) => [field.name, field.label])),
      personKeys: studentIds,
      dedupeKey,
      secretHash,
      status: autoApprove ? 'approved' : 'pending',
      adminNote: autoApprove ? 'อนุมัติอัตโนมัติตามการตั้งค่ากิจกรรม' : '',
      reviewedAt: autoApprove ? now : null,
      reviewedBy: autoApprove ? 'auto' : null,
      source,
      isDemo: Boolean(isDemo),
      submittedAt: now,
    };

    let saved;
    try {
      saved = await Repositories.applications.create(record);
    } catch (error) {
      if (error?.name === 'ConstraintError') {
        throw new ApplicationError('รหัสใบสมัครชนกัน กรุณากดส่งอีกครั้ง', { code: 'CONFLICT' });
      }
      throw error;
    }

    await AuditService.log('application.submitted', {
      entityType: 'application',
      entityId: saved.id,
      summary: `มีใบสมัครใหม่: ${saved.code} (${activity.title})`,
      actor: { adminId: 'public', displayName: 'ผู้สมัคร' },
      isDemo: saved.isDemo,
    });

    return { application: saved, secret };
  },

  /**
   * Public tracking. Returns only the minimum fields needed to display status;
   * personal data, phone numbers and student IDs are never returned.
   */
  async track(code, secret) {
    const gateway = getOnlineGateway();
    if (gateway?.track) return gateway.track(code, secret);

    const cleanCode = String(code ?? '').trim().toUpperCase();
    const cleanSecret = String(secret ?? '').trim().toUpperCase();
    const limit = checkTrackingLimit();
    if (!limit.allowed) {
      throw new ApplicationError(`ตรวจสอบบ่อยเกินไป กรุณารอ ${limit.retryAfter} วินาทีแล้วลองใหม่`, { code: 'RATE_LIMITED' });
    }

    const application = /^\d{4}$/.test(cleanCode)
      ? await Repositories.applications.findByVerifyCode(cleanCode)
      : (cleanCode ? await Repositories.applications.findByCode(cleanCode) : null);
    const suppliedHash = await hashTrackingSecret(application?.code || cleanCode || 'invalid', cleanSecret || 'invalid');

    if (!application || !constantTimeEqual(suppliedHash, application.secretHash)) {
      recordTrackingFailure();
      throw new ApplicationError('ไม่พบใบสมัคร หรือรหัสติดตามไม่ถูกต้อง', { code: 'NOT_FOUND' });
    }
    resetTrackingLimit();

    // Prefer the current activity title, falling back to the snapshot stored
    // with the application (activity may have been deleted).
    const activity = application.activityId ? await Repositories.activities.get(application.activityId) : null;
    const game = activity?.gameId ? await Repositories.games.get(activity.gameId) : null;

    return {
      code: application.code,
      verifyCode: application.verifyCode ?? '',
      activityTitle: activity?.title ?? application.activityTitle,
      gameName: game?.name ?? application.gameName,
      type: application.type,
      status: application.status,
      adminNote: application.adminNote || '',
      submittedAt: application.submittedAt || application.createdAt,
      reviewedAt: application.reviewedAt || null,
      isDemo: Boolean(application.isDemo),
    };
  },

  async get(id) {
    return Repositories.applications.get(id);
  },

  /**
   * Aggregate counters safe for public pages. In online mode these come from
   * the direct Firestore gateway's stats/public projection (clients cannot
   * read the applications collection).
   */
  async publicStats() {
    const gateway = getOnlineGateway();
    if (gateway?.publicStats) return gateway.publicStats();
    return this.stats();
  },

  async listAdmin(filters = {}) {
    return Repositories.applications.query(filters);
  },

  async updateStatus(id, status, { note, actor } = {}) {
    if (!APPLICATION_STATUS_ORDER.includes(status)) {
      throw new ApplicationError('สถานะใบสมัครไม่ถูกต้อง');
    }
    const current = await Repositories.applications.get(id);
    if (!current) throw new ApplicationError('ไม่พบใบสมัคร');
    const patch = {
      status,
      reviewedAt: new Date().toISOString(),
      reviewedBy: actor?.username ?? 'admin',
    };
    if (note !== undefined) patch.adminNote = String(note).trim().slice(0, 1000);
    const updated = await Repositories.applications.update(id, patch);
    await AuditService.log('application.status_changed', {
      entityType: 'application',
      entityId: id,
      summary: `เปลี่ยนสถานะ ${current.code}: ${current.status} → ${status}`,
      actor,
      isDemo: current.isDemo,
    });
    return updated;
  },

  async update(id, input, { actor } = {}) {
    const current = await Repositories.applications.get(id);
    if (!current) throw new ApplicationError('ไม่พบใบสมัคร');
    const activity = await Repositories.activities.get(current.activityId);
    if (!activity) throw new ApplicationError('ไม่พบกิจกรรมต้นทางของใบสมัคร (อาจถูกลบไปแล้ว)');

    const type = current.type;
    const normalizedPayload = normalizeSubmission(type, input);
    normalizedPayload.answers = normalizeAnswers(activity.customFields, input.answers);

    const errors = validateSubmission(activity, type, normalizedPayload);
    if (Object.keys(errors).length) {
      throw new ApplicationError('กรุณาตรวจสอบข้อมูลใบสมัคร', { code: 'VALIDATION', fields: errors });
    }

    const people = peopleOfSubmission(type, normalizedPayload);
    const studentIds = uniqueStudentIds(people);
    const { duplicateScope } = await SettingsService.get('registration');

    for (const studentId of studentIds) {
      const existing = await Repositories.applications.findByPersonKey(studentId);
      const conflict = existing.find((application) => (
        application.id !== id
        && (duplicateScope === 'global' || application.activityId === current.activityId)
      ));
      if (conflict) {
        throw new ApplicationError(`เลขประจำตัว ${studentId} ถูกใช้ในใบสมัครอื่นแล้ว`, {
          code: 'DUPLICATE',
          fields: { studentIds: `เลขประจำตัว ${studentId} ถูกใช้ในใบสมัครอื่นแล้ว` },
        });
      }
    }

    const dedupeKey = buildDedupeKey(current.activityId, type, people, normalizedPayload.team?.name);
    const sameKey = await Repositories.applications.findByDedupeKey(dedupeKey);
    if (sameKey.some((application) => application.id !== id)) {
      throw new ApplicationError('ข้อมูลทีม/ผู้สมัครซ้ำกับใบสมัครอื่น', { code: 'DUPLICATE' });
    }

    const updated = await Repositories.applications.update(id, {
      applicant: normalizedPayload.applicant,
      team: normalizedPayload.team,
      answers: normalizedPayload.answers,
      answerLabels: Object.fromEntries((activity.customFields ?? []).map((field) => [field.name, field.label])),
      personKeys: studentIds,
      dedupeKey,
      editedAt: new Date().toISOString(),
      editedBy: actor?.username ?? 'admin',
    });
    await AuditService.log('application.updated', {
      entityType: 'application',
      entityId: id,
      summary: `แก้ไขข้อมูลใบสมัคร: ${current.code}`,
      actor,
      isDemo: current.isDemo,
    });
    return updated;
  },

  async delete(id, { actor } = {}) {
    const current = await Repositories.applications.get(id);
    if (!current) throw new ApplicationError('ไม่พบใบสมัคร');
    await Repositories.applications.delete(id);
    await AuditService.log('application.deleted', {
      entityType: 'application',
      entityId: id,
      summary: `ลบใบสมัคร: ${current.code}`,
      actor,
      isDemo: current.isDemo,
    });
    return true;
  },

  async stats() {
    const applications = await Repositories.applications.getAll();
    const byStatus = {};
    for (const status of APPLICATION_STATUS_ORDER) byStatus[status] = 0;
    const byGame = new Map();
    const byActivity = new Map();
    const applicantKeys = new Set();
    let individuals = 0;
    let teams = 0;
    let demoCount = 0;

    for (const application of applications) {
      byStatus[application.status] = (byStatus[application.status] ?? 0) + 1;
      byGame.set(application.gameName || 'ไม่ระบุเกม', (byGame.get(application.gameName || 'ไม่ระบุเกม') ?? 0) + 1);
      byActivity.set(application.activityTitle || 'ไม่ระบุกิจกรรม', (byActivity.get(application.activityTitle || 'ไม่ระบุกิจกรรม') ?? 0) + 1);
      if (application.type === 'team') teams += 1;
      else individuals += 1;
      if (application.isDemo) demoCount += 1;
      const keys = Array.isArray(application.personKeys) && application.personKeys.length
        ? application.personKeys
        : [application.applicant?.studentId, application.team?.captain?.studentId, application.id];
      for (const key of keys) if (key) applicantKeys.add(String(key));
    }

    const trend = [];
    const today = new Date();
    for (let offset = 13; offset >= 0; offset -= 1) {
      const day = new Date(today.getFullYear(), today.getMonth(), today.getDate() - offset);
      const key = dateKey(day);
      trend.push({
        date: key,
        label: `${String(day.getDate()).padStart(2, '0')}/${String(day.getMonth() + 1).padStart(2, '0')}`,
        count: applications.filter((application) => dateKey(application.submittedAt || application.createdAt) === key).length,
      });
    }

    const mapToArray = (map) => [...map.entries()]
      .map(([label, value]) => ({ label, value }))
      .sort((a, b) => b.value - a.value);

    return {
      total: applications.length,
      individuals,
      teams,
      applicants: applicantKeys.size,
      demoCount,
      realCount: applications.length - demoCount,
      byStatus,
      byType: { individual: individuals, team: teams },
      byGame: mapToArray(byGame),
      byActivity: mapToArray(byActivity),
      trend,
      pending: byStatus.pending ?? 0,
      reviewing: byStatus.reviewing ?? 0,
      approved: byStatus.approved ?? 0,
      rejected: byStatus.rejected ?? 0,
      waitlisted: byStatus.waitlisted ?? 0,
    };
  },
};
