import { BaseRepository, matchesSearch, sortBy } from './base-repository.js';

export class AuditLogRepository extends BaseRepository {
  constructor() {
    super('auditLogs');
  }

  async recent(limit = 50) {
    const all = await this.getAll();
    return sortBy(all, (entry) => entry.createdAt, 'desc').slice(0, limit);
  }

  async getForEntity(entityType, entityId) {
    const all = await this.getAll();
    return sortBy(
      all.filter((entry) => entry.entityType === entityType && entry.entityId === entityId),
      (entry) => entry.createdAt,
      'desc',
    );
  }

  async query({ search = '', action = '', entityType = '', limit = 200 } = {}) {
    let items = await this.getAll();
    items = items.filter((entry) => {
      if (action && entry.action !== action) return false;
      if (entityType && entry.entityType !== entityType) return false;
      return matchesSearch([entry.action, entry.actorName, entry.entityType, entry.entityId, entry.summary], search);
    });
    return sortBy(items, (entry) => entry.createdAt, 'desc').slice(0, limit);
  }

  async findDemo() {
    const all = await this.getAll();
    return all.filter((entry) => entry.isDemo);
  }
}
