import { Repositories } from '../repositories/index.js';
import { ANNOUNCEMENT_TYPES } from '../config/constants.js';
import { AuditService } from './audit-service.js';

export class AnnouncementError extends Error {
  constructor(message, { code = 'ANNOUNCEMENT_ERROR' } = {}) {
    super(message);
    this.name = 'AnnouncementError';
    this.code = code;
  }
}

const TYPE_VALUES = ANNOUNCEMENT_TYPES.map((item) => item.value);

function normalize(input = {}) {
  return {
    title: String(input.title ?? '').trim().slice(0, 180),
    excerpt: String(input.excerpt ?? '').trim().slice(0, 300),
    content: String(input.content ?? '').trim().slice(0, 30000),
    type: TYPE_VALUES.includes(input.type) ? input.type : 'news',
    cover: typeof input.cover === 'string' && input.cover ? input.cover : null,
    status: ['draft', 'published'].includes(input.status) ? input.status : 'draft',
    publishAt: input.publishAt || null,
    pinned: Boolean(input.pinned),
  };
}

function validate(announcement) {
  if (!announcement.title || announcement.title.length < 3) throw new AnnouncementError('กรุณากรอกหัวข้อประกาศอย่างน้อย 3 ตัวอักษร');
  if (!announcement.content) throw new AnnouncementError('กรุณากรอกเนื้อหาประกาศ');
  if (announcement.publishAt && Number.isNaN(new Date(announcement.publishAt).getTime())) {
    throw new AnnouncementError('วันเผยแพร่ไม่ถูกต้อง');
  }
}

export const AnnouncementService = {
  async listPublic({ type = '', limit = 0 } = {}) {
    const items = await Repositories.announcements.getPublished();
    const filtered = type ? items.filter((item) => item.type === type) : items;
    return limit ? filtered.slice(0, limit) : filtered;
  },

  async getPublic(id) {
    let item;
    try {
      item = await Repositories.announcements.get(id);
    } catch {
      // Firestore rules deny drafts to anonymous readers.
      return null;
    }
    if (!item) return null;
    if (item.status !== 'published') return null;
    if (item.publishAt && item.publishAt > new Date().toISOString()) return null;
    return item;
  },

  async get(id) {
    return Repositories.announcements.get(id);
  },

  async listAdmin(filters = {}) {
    return Repositories.announcements.query(filters);
  },

  async create(input, { actor } = {}) {
    const announcement = normalize(input);
    validate(announcement);
    if (announcement.status === 'published' && !announcement.publishAt) {
      announcement.publishAt = new Date().toISOString();
    }
    const created = await Repositories.announcements.create({ ...announcement, isDemo: Boolean(input.isDemo) });
    await AuditService.log('announcement.created', {
      entityType: 'announcement', entityId: created.id,
      summary: `สร้างประกาศ: ${created.title}`, actor, isDemo: created.isDemo,
    });
    return created;
  },

  async update(id, input, { actor } = {}) {
    const current = await Repositories.announcements.get(id);
    if (!current) throw new AnnouncementError('ไม่พบประกาศ');
    const announcement = normalize({ ...current, ...input });
    validate(announcement);
    const updated = await Repositories.announcements.update(id, announcement);
    await AuditService.log('announcement.updated', {
      entityType: 'announcement', entityId: id,
      summary: `แก้ไขประกาศ: ${updated.title}`, actor, isDemo: updated.isDemo,
    });
    return updated;
  },

  async publish(id, { actor, publishAt } = {}) {
    const current = await Repositories.announcements.get(id);
    if (!current) throw new AnnouncementError('ไม่พบประกาศ');
    validate(current);
    const updated = await Repositories.announcements.update(id, {
      status: 'published',
      publishAt: publishAt || current.publishAt || new Date().toISOString(),
    });
    await AuditService.log('announcement.published', {
      entityType: 'announcement', entityId: id,
      summary: `เผยแพร่ประกาศ: ${updated.title}`, actor, isDemo: updated.isDemo,
    });
    return updated;
  },

  async unpublish(id, { actor } = {}) {
    const updated = await Repositories.announcements.update(id, { status: 'draft' });
    await AuditService.log('announcement.unpublished', {
      entityType: 'announcement', entityId: id,
      summary: `ยกเลิกการเผยแพร่: ${updated.title}`, actor, isDemo: updated.isDemo,
    });
    return updated;
  },

  async delete(id, { actor } = {}) {
    const announcement = await Repositories.announcements.get(id);
    if (!announcement) throw new AnnouncementError('ไม่พบประกาศ');
    await Repositories.announcements.delete(id);
    await AuditService.log('announcement.deleted', {
      entityType: 'announcement', entityId: id,
      summary: `ลบประกาศ: ${announcement.title}`, actor, isDemo: announcement.isDemo,
    });
    return true;
  },
};
