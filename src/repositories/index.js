import { ActivityRepository } from './activity-repository.js';
import { ApplicationRepository } from './application-repository.js';
import { AnnouncementRepository } from './announcement-repository.js';
import { GameRepository } from './game-repository.js';
import { SettingsRepository } from './settings-repository.js';
import { AdminRepository } from './admin-repository.js';
import { AuditLogRepository } from './audit-log-repository.js';

/**
 * Single composition point for the data layer.
 *
 * To move to Firebase later: implement repositories with the same public
 * interface (get/getAll/query/create/update/delete...) and replace the
 * instances below. Services and UI stay untouched.
 */
export const Repositories = {
  activities: new ActivityRepository(),
  applications: new ApplicationRepository(),
  announcements: new AnnouncementRepository(),
  games: new GameRepository(),
  settings: new SettingsRepository(),
  admin: new AdminRepository(),
  auditLogs: new AuditLogRepository(),
};

/**
 * Swaps repository implementations at runtime (used by the optional
 * Firebase backend). Must run before services start reading data.
 */
export function configureRepositories(overrides = {}) {
  Object.assign(Repositories, overrides);
}
