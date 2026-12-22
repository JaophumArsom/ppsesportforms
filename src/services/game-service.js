import { Repositories } from '../repositories/index.js';
import { AuditService } from './audit-service.js';

export class GameError extends Error {
  constructor(message, { code = 'GAME_ERROR' } = {}) {
    super(message);
    this.name = 'GameError';
    this.code = code;
  }
}

function normalize(input = {}) {
  return {
    name: String(input.name ?? '').trim().slice(0, 60),
    category: String(input.category ?? '').trim().slice(0, 60),
    description: String(input.description ?? '').trim().slice(0, 800),
    logo: typeof input.logo === 'string' && input.logo ? input.logo : null,
    enabled: input.enabled !== false,
    order: Number(input.order) || 0,
  };
}

export const GameService = {
  async list({ includeDisabled = true, search = '' } = {}) {
    return Repositories.games.query({ search, enabled: includeDisabled ? undefined : true });
  },

  async get(id) {
    return Repositories.games.get(id);
  },

  async validate(game, { excludeId = null } = {}) {
    if (!game.name) throw new GameError('กรุณากรอกชื่อเกม');
    if (game.name.length < 2) throw new GameError('ชื่อเกมสั้นเกินไป');
    const existing = await Repositories.games.findByName(game.name);
    if (existing && existing.id !== excludeId) throw new GameError('มีเกมชื่อนี้อยู่แล้ว');
  },

  async create(input, { actor } = {}) {
    const game = normalize(input);
    await this.validate(game);
    const created = await Repositories.games.create({ ...game, isDemo: Boolean(input.isDemo) });
    await AuditService.log('game.created', {
      entityType: 'game', entityId: created.id,
      summary: `เพิ่มเกม: ${created.name}`, actor, isDemo: created.isDemo,
    });
    return created;
  },

  async update(id, input, { actor } = {}) {
    const current = await Repositories.games.get(id);
    if (!current) throw new GameError('ไม่พบเกม');
    const game = normalize({ ...current, ...input });
    await this.validate(game, { excludeId: id });
    const updated = await Repositories.games.update(id, game);
    await AuditService.log('game.updated', {
      entityType: 'game', entityId: id,
      summary: `แก้ไขเกม: ${updated.name}`, actor, isDemo: updated.isDemo,
    });
    return updated;
  },

  async toggle(id, enabled, { actor } = {}) {
    const updated = await Repositories.games.update(id, { enabled: Boolean(enabled) });
    await AuditService.log('game.toggled', {
      entityType: 'game', entityId: id,
      summary: `${enabled ? 'เปิด' : 'ปิด'}ใช้งานเกม: ${updated.name}`, actor, isDemo: updated.isDemo,
    });
    return updated;
  },

  async delete(id, { actor } = {}) {
    const game = await Repositories.games.get(id);
    if (!game) throw new GameError('ไม่พบเกม');
    const activities = await Repositories.activities.getByGame(id);
    if (activities.length) {
      throw new GameError(`ไม่สามารถลบเกมได้ เพราะมีกิจกรรม ${activities.length} รายการใช้งานอยู่`);
    }
    await Repositories.games.delete(id);
    await AuditService.log('game.deleted', {
      entityType: 'game', entityId: id,
      summary: `ลบเกม: ${game.name}`, actor, isDemo: game.isDemo,
    });
    return true;
  },
};
