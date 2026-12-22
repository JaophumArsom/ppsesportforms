import { Repositories } from '../repositories/index.js';
import { ACTIVITY_CATEGORIES, ACTIVITY_TYPES, FIELD_TYPES, GRADES, REGISTRATION_MODES } from '../config/constants.js';
import { uuid } from '../utilities/crypto.js';
import { isEmail, isPhone } from '../utilities/validators.js';
import { AuditService } from './audit-service.js';
import { isOnlineMode } from './backend-bridge.js';

export class ActivityError extends Error {
  constructor(message, { code = 'ACTIVITY_ERROR', fields = {} } = {}) {
    super(message);
    this.name = 'ActivityError';
    this.code = code;
    this.fields = fields;
  }
}

const TYPE_VALUES = ACTIVITY_TYPES.map((item) => item.value);
const CATEGORY_VALUES = ACTIVITY_CATEGORIES.map((item) => item.value);
const MODE_VALUES = REGISTRATION_MODES.map((item) => item.value);
const FIELD_TYPE_VALUES = FIELD_TYPES.map((item) => item.value);
const STATUS_VALUES = ['draft', 'published', 'archived'];

function text(value, max = 5000) {
  return String(value ?? '').trim().slice(0, max);
}

export function toLines(value) {
  if (Array.isArray(value)) return value.map((line) => String(line).trim()).filter(Boolean);
  return String(value ?? '')
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
}

function normalizeFieldName(value, index) {
  const base = String(value ?? '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return base || `field_${index + 1}`;
}

function toTags(value) {
  const list = Array.isArray(value) ? value : String(value ?? '').split(/[,\n]/);
  return [...new Set(list.map((item) => String(item).trim()).filter(Boolean))].slice(0, 12);
}

export function normalizeCustomFields(fields = []) {
  const used = new Set();
  return (Array.isArray(fields) ? fields : [])
    .map((field, index) => {
      let name = normalizeFieldName(field.name, index);
      while (used.has(name)) name = `${name}_${index + 1}`;
      used.add(name);
      const type = FIELD_TYPE_VALUES.includes(field.type) ? field.type : 'text';
      return {
        id: field.id || uuid(),
        name,
        label: text(field.label, 120),
        type,
        placeholder: text(field.placeholder, 160),
        description: text(field.description, 400),
        required: Boolean(field.required),
        options: (Array.isArray(field.options) ? field.options : [])
          .map((option) => String(option).trim())
          .filter(Boolean),
        defaultValue: field.defaultValue ?? '',
        order: index,
        validation: {
          min: field.validation?.min ?? '',
          max: field.validation?.max ?? '',
          minLength: field.validation?.minLength ?? '',
          maxLength: field.validation?.maxLength ?? '',
          minSelections: field.validation?.minSelections ?? '',
          maxSelections: field.validation?.maxSelections ?? '',
          pattern: text(field.validation?.pattern, 300),
          patternMessage: text(field.validation?.patternMessage, 200),
        },
      };
    })
    .sort((a, b) => (Number(a.order) || 0) - (Number(b.order) || 0))
    .map((field, index) => ({ ...field, order: index }));
}

export function normalizeActivityInput(input = {}) {
  const type = TYPE_VALUES.includes(input.type) ? input.type : 'individual';
  const cover = typeof input.cover === 'string' && input.cover ? input.cover : null;
  const limit = Number(input.registrationLimit);
  return {
    title: text(input.title, 140),
    summary: text(input.summary, 260),
    description: String(input.description ?? '').trim().slice(0, 20000),
    cover,
    gameId: text(input.gameId, 100),
    category: CATEGORY_VALUES.includes(input.category) ? input.category : 'other',
    type,
    status: STATUS_VALUES.includes(input.status) ? input.status : 'draft',
    featured: Boolean(input.featured),
    venue: text(input.venue, 160),
    tags: toTags(input.tags),
    eligibleGrades: (Array.isArray(input.eligibleGrades) ? input.eligibleGrades : [input.eligibleGrades])
      .map((grade) => String(grade ?? '').trim())
      .filter((grade) => GRADES.includes(grade)),
    registrationOpenAt: input.registrationOpenAt || null,
    registrationCloseAt: input.registrationCloseAt || null,
    registrationMode: MODE_VALUES.includes(input.registrationMode) ? input.registrationMode : 'auto',
    registrationLimit: Number.isFinite(limit) && limit > 0 ? Math.floor(limit) : null,
    autoApprove: Boolean(input.autoApprove),
    teamMin: Math.max(2, Number(input.teamMin) || 2),
    teamMax: Math.max(2, Number(input.teamMax) || 5),
    substitutesMax: Math.max(0, Math.min(10, Number(input.substitutesMax) || 0)),
    eventStartAt: input.eventStartAt || null,
    eventEndAt: input.eventEndAt || null,
    entryFee: text(input.entryFee, 80),
    prizes: toLines(input.prizes),
    contactName: text(input.contactName, 120),
    contactPhone: text(input.contactPhone, 30),
    contactEmail: text(input.contactEmail, 120),
    consentText: text(input.consentText, 500),
    qualifications: toLines(input.qualifications),
    rules: toLines(input.rules),
    customFields: normalizeCustomFields(input.customFields),
  };
}

export function computeRegistrationState(activity, activeCount = 0, now = new Date()) {
  if (!activity) return 'closed';
  if (activity.registrationMode === 'force-closed') return 'closed';
  const limit = Number(activity.registrationLimit) || 0;
  if (limit > 0 && activeCount >= limit) return 'full';
  if (activity.registrationMode === 'force-open') return 'open';
  const time = now.getTime();
  const open = activity.registrationOpenAt ? new Date(activity.registrationOpenAt).getTime() : null;
  const close = activity.registrationCloseAt ? new Date(activity.registrationCloseAt).getTime() : null;
  if (close && time > close) return 'closed';
  if (open && time < open) return 'upcoming';
  return 'open';
}

function emptyCounts() {
  return { total: 0, active: 0, approved: 0, pending: 0, rejected: 0, waitlisted: 0 };
}

function onlineCounts(activity) {
  const active = Number(activity.registrationCount) || 0;
  const rejected = Number(activity.rejectedCount) || 0;
  return {
    total: active + rejected,
    active,
    approved: Number(activity.approvedCount) || 0,
    pending: Number(activity.pendingCount) || 0,
    rejected,
    waitlisted: Number(activity.waitlistedCount) || 0,
  };
}

const STATE_PRIORITY = { open: 0, upcoming: 1, full: 2, closed: 3 };

export const ActivityService = {
  async decorate(activities) {
    const games = await Repositories.games.getAll();
    const gameMap = new Map(games.map((game) => [game.id, game]));

    if (isOnlineMode()) {
      return activities.map((activity) => {
        const counts = onlineCounts(activity);
        const game = gameMap.get(activity.gameId) ?? null;
        const limit = Number(activity.registrationLimit) || 0;
        return {
          ...activity,
          game,
          counts,
          regState: computeRegistrationState(activity, counts.active),
          limit,
          remaining: limit ? Math.max(0, limit - counts.active) : null,
        };
      });
    }

    const applications = await Repositories.applications.getAll();
    const countMap = new Map();
    for (const application of applications) {
      const counts = countMap.get(application.activityId) ?? emptyCounts();
      counts.total += 1;
      if (application.status !== 'rejected') counts.active += 1;
      if (application.status === 'approved') counts.approved += 1;
      if (application.status === 'pending') counts.pending += 1;
      if (application.status === 'rejected') counts.rejected += 1;
      if (application.status === 'waitlisted') counts.waitlisted += 1;
      countMap.set(application.activityId, counts);
    }
    return activities.map((activity) => {
      const counts = countMap.get(activity.id) ?? emptyCounts();
      const game = gameMap.get(activity.gameId) ?? null;
      const limit = Number(activity.registrationLimit) || 0;
      return {
        ...activity,
        game,
        counts,
        regState: computeRegistrationState(activity, counts.active),
        limit,
        remaining: limit ? Math.max(0, limit - counts.active) : null,
      };
    });
  },

  async get(id) {
    const activity = await Repositories.activities.get(id);
    if (!activity) return null;
    const [decorated] = await this.decorate([activity]);
    return decorated;
  },

  async listBasic() {
    return Repositories.activities.query({ sort: 'title' });
  },

  async listPublic(filters = {}) {
    const items = await Repositories.activities.query({ ...filters, status: 'published' });
    const decorated = await this.decorate(items);
    const filtered = filters.regState ? decorated.filter((item) => item.regState === filters.regState) : decorated;
    if (filters.sort === 'newest') return filtered;
    return [...filtered].sort((a, b) => {
      const priority = (STATE_PRIORITY[a.regState] ?? 9) - (STATE_PRIORITY[b.regState] ?? 9);
      if (priority !== 0) return priority;
      return String(a.registrationCloseAt || a.createdAt).localeCompare(String(b.registrationCloseAt || b.createdAt));
    });
  },

  async listAdmin(filters = {}) {
    const items = await Repositories.activities.query(filters);
    const decorated = await this.decorate(items);
    return filters.regState ? decorated.filter((item) => item.regState === filters.regState) : decorated;
  },

  async registrationInfo(id) {
    const activity = await Repositories.activities.get(id);
    if (!activity) throw new ActivityError('ไม่พบกิจกรรม', { code: 'NOT_FOUND' });
    const [game, counts] = await Promise.all([
      activity.gameId ? Repositories.games.get(activity.gameId) : null,
      isOnlineMode()
        ? Promise.resolve(onlineCounts(activity))
        : Repositories.applications.countsForActivity(id),
    ]);
    const regState = computeRegistrationState(activity, counts.active);
    const limit = Number(activity.registrationLimit) || 0;
    return {
      activity,
      game: game ?? null,
      counts,
      regState,
      limit,
      remaining: limit ? Math.max(0, limit - counts.active) : null,
      canRegister: activity.status === 'published' && regState === 'open',
    };
  },

  async validate(activity) {
    const fields = {};
    if (!activity.title || activity.title.length < 3) fields.title = 'กรุณากรอกชื่อกิจกรรมอย่างน้อย 3 ตัวอักษร';
    if (!activity.gameId) fields.gameId = 'กรุณาเลือกเกม';
    else {
      const game = await Repositories.games.get(activity.gameId);
      if (!game) fields.gameId = 'ไม่พบเกมที่เลือก';
    }
    if (!activity.summary) fields.summary = 'กรุณากรอกคำอธิบายสั้น';
    if (activity.registrationOpenAt && activity.registrationCloseAt
      && new Date(activity.registrationCloseAt) <= new Date(activity.registrationOpenAt)) {
      fields.registrationCloseAt = 'วันปิดรับสมัครต้องอยู่หลังวันเปิดรับสมัคร';
    }
    if (activity.eventStartAt && activity.eventEndAt
      && new Date(activity.eventEndAt) < new Date(activity.eventStartAt)) {
      fields.eventEndAt = 'เวลาสิ้นสุดการแข่งขันต้องอยู่หลังเวลาเริ่ม';
    }
    if (activity.contactEmail && !isEmail(activity.contactEmail)) {
      fields.contactEmail = 'อีเมลผู้ติดต่อไม่ถูกต้อง';
    }
    if (activity.contactPhone && !isPhone(activity.contactPhone)) {
      fields.contactPhone = 'เบอร์โทรผู้ติดต่อไม่ถูกต้อง';
    }
    if (activity.type !== 'individual') {
      if (activity.teamMin > activity.teamMax) fields.teamMax = 'จำนวนสมาชิกสูงสุดต้องไม่น้อยกว่าขั้นต่ำ';
      if (activity.teamMax > 20) fields.teamMax = 'รองรับทีมสูงสุด 20 คน';
    }
    for (const field of activity.customFields) {
      if (!field.label) fields[`field_${field.id}`] = 'Custom field ต้องมีชื่อ';
      if (['select', 'radio'].includes(field.type) && field.options.length === 0) {
        fields[`field_${field.id}`] = `ฟิลด์ "${field.label || field.name}" ต้องมีตัวเลือกอย่างน้อย 1 รายการ`;
      }
    }
    if (Object.keys(fields).length) {
      throw new ActivityError('กรุณาตรวจสอบข้อมูลกิจกรรม', { code: 'VALIDATION', fields });
    }
    return true;
  },

  async create(input, { actor } = {}) {
    const normalized = normalizeActivityInput(input);
    await this.validate(normalized);
    const created = await Repositories.activities.create(normalized);
    await AuditService.log('activity.created', {
      entityType: 'activity', entityId: created.id,
      summary: `สร้างกิจกรรม: ${created.title}`, actor, isDemo: created.isDemo,
    });
    return created;
  },

  async update(id, input, { actor } = {}) {
    const current = await Repositories.activities.get(id);
    if (!current) throw new ActivityError('ไม่พบกิจกรรม', { code: 'NOT_FOUND' });
    const normalized = normalizeActivityInput({
      ...current,
      ...input,
      id: current.id,
      createdAt: current.createdAt,
      isDemo: current.isDemo,
    });
    await this.validate(normalized);
    const updated = await Repositories.activities.update(id, normalized);
    await AuditService.log('activity.updated', {
      entityType: 'activity', entityId: id,
      summary: `แก้ไขกิจกรรม: ${updated.title}`, actor, isDemo: updated.isDemo,
    });
    return updated;
  },

  async setStatus(id, status, { actor } = {}) {
    if (!STATUS_VALUES.includes(status)) throw new ActivityError('สถานะไม่ถูกต้อง');
    const updated = await Repositories.activities.update(id, { status });
    await AuditService.log('activity.status_changed', {
      entityType: 'activity', entityId: id,
      summary: `เปลี่ยนสถานะกิจกรรมเป็น ${status}: ${updated.title}`, actor, isDemo: updated.isDemo,
    });
    return updated;
  },

  async setRegistrationMode(id, mode, { actor } = {}) {
    if (!MODE_VALUES.includes(mode)) throw new ActivityError('โหมดรับสมัครไม่ถูกต้อง');
    const updated = await Repositories.activities.update(id, { registrationMode: mode });
    await AuditService.log('activity.registration_mode_changed', {
      entityType: 'activity', entityId: id,
      summary: `เปลี่ยนโหมดรับสมัครเป็น ${mode}: ${updated.title}`, actor, isDemo: updated.isDemo,
    });
    return updated;
  },

  async duplicate(id, { actor } = {}) {
    const source = await Repositories.activities.get(id);
    if (!source) throw new ActivityError('ไม่พบกิจกรรม', { code: 'NOT_FOUND' });
    // Drop backend-maintained counters so the copy starts clean.
    const {
      registrationCount, approvedCount, pendingCount, reviewingCount, waitlistedCount, rejectedCount,
      ...rest
    } = source;
    const copy = {
      ...rest,
      id: uuid(),
      title: `${source.title} (สำเนา)`,
      status: 'draft',
      featured: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const created = await Repositories.activities.create(copy);
    await AuditService.log('activity.duplicated', {
      entityType: 'activity', entityId: created.id,
      summary: `ทำสำเนากิจกรรม: ${source.title}`, actor, isDemo: created.isDemo,
    });
    return created;
  },

  async delete(id, { actor } = {}) {
    const applications = await Repositories.applications.findByActivity(id);
    if (applications.length) {
      throw new ActivityError(
        `ไม่สามารถลบกิจกรรมได้ เพราะมีใบสมัคร ${applications.length} รายการอยู่ (แนะนำให้เก็บถาวรแทน)`,
        { code: 'HAS_APPLICATIONS' },
      );
    }
    const activity = await Repositories.activities.get(id);
    if (!activity) throw new ActivityError('ไม่พบกิจกรรม', { code: 'NOT_FOUND' });
    await Repositories.activities.delete(id);
    await AuditService.log('activity.deleted', {
      entityType: 'activity', entityId: id,
      summary: `ลบกิจกรรม: ${activity.title}`, actor, isDemo: activity.isDemo,
    });
    return true;
  },

  async stats() {
    const activities = await this.decorate(await Repositories.activities.getAll());
    return {
      total: activities.length,
      published: activities.filter((a) => a.status === 'published').length,
      draft: activities.filter((a) => a.status === 'draft').length,
      open: activities.filter((a) => a.status === 'published' && a.regState === 'open').length,
      upcoming: activities.filter((a) => a.status === 'published' && a.regState === 'upcoming').length,
      closed: activities.filter((a) => a.status === 'published' && ['closed', 'full'].includes(a.regState)).length,
      full: activities.filter((a) => a.regState === 'full').length,
    };
  },
};
