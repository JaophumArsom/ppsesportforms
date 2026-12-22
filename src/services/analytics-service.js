import { Repositories } from '../repositories/index.js';
import { ActivityService } from './activity-service.js';
import { ApplicationService } from './application-service.js';

/**
 * Aggregates real IndexedDB data for the admin dashboard. Nothing here uses
 * mock numbers - every chart reads from the repositories.
 */
export const AnalyticsService = {
  async getDashboard() {
    const [applications, activities, games, announcements] = await Promise.all([
      ApplicationService.stats(),
      ActivityService.stats(),
      Repositories.games.getAll(),
      Repositories.announcements.getAll(),
    ]);

    return {
      applications,
      activities,
      games: {
        total: games.length,
        enabled: games.filter((game) => game.enabled !== false).length,
        demo: games.filter((game) => game.isDemo).length,
      },
      announcements: {
        total: announcements.length,
        published: announcements.filter((item) => item.status === 'published').length,
        draft: announcements.filter((item) => item.status === 'draft').length,
      },
      generatedAt: new Date().toISOString(),
    };
  },
};
