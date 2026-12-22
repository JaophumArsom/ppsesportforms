import { Repositories } from '../repositories/index.js';
import { uuid } from '../utilities/crypto.js';
import { readSession } from './session.js';

/**
 * Records every meaningful admin mutation. Audit logs are local and can be
 * wiped by anyone with access to the browser profile - see README security
 * notes. Never log passwords, tracking secrets or full form answers.
 */
export const AuditService = {
  async log(action, { entityType = 'system', entityId = null, summary = '', details = null, actor = null, isDemo = false } = {}) {
    const session = actor ?? readSession();
    const entry = {
      id: uuid(),
      action,
      entityType,
      entityId,
      actorId: session?.adminId ?? 'system',
      actorName: session?.displayName ?? session?.username ?? 'ระบบ',
      summary,
      details,
      isDemo,
      createdAt: new Date().toISOString(),
    };
    try {
      await Repositories.auditLogs.create(entry);
    } catch (error) {
      // Audit logging must never break the user's action.
      console.warn('[PPS] audit log failed', error);
    }
    return entry;
  },

  async recent(limit = 30) {
    return Repositories.auditLogs.recent(limit);
  },

  async query(filters) {
    return Repositories.auditLogs.query(filters);
  },
};
