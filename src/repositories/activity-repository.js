import { BaseRepository, matchesSearch, sortBy } from './base-repository.js';

export class ActivityRepository extends BaseRepository {
  constructor() {
    super('activities');
  }

  async getPublished() {
    const all = await this.getAll();
    return all.filter((activity) => activity.status === 'published');
  }

  async getFeatured() {
    const published = await this.getPublished();
    return published.filter((activity) => activity.featured);
  }

  async getByGame(gameId) {
    return this.getAllByIndex('by_game', gameId);
  }

  async beforeEachActivity() {
    const all = await this.getAll();
    return sortBy(all, (a) => a.registrationCloseAt || a.createdAt, 'asc');
  }

  /**
   * Repository-level search/filter/sort. Effective registration state is
   * computed by ActivityService because it depends on time and capacity.
   */
  async query(filters = {}) {
    const {
      search = '', gameId = '', category = '', status = '',
      featured, type = '', sort = 'newest',
    } = filters;
    let items = await this.getAll();

    items = items.filter((activity) => {
      if (gameId && activity.gameId !== gameId) return false;
      if (category && activity.category !== category) return false;
      if (status && activity.status !== status) return false;
      if (type && activity.type !== type && activity.type !== 'both') return false;
      if (featured !== undefined && Boolean(activity.featured) !== Boolean(featured)) return false;
      if (!matchesSearch([activity.title, activity.summary, activity.description, activity.venue, ...(activity.tags ?? [])], search)) return false;
      return true;
    });

    switch (sort) {
      case 'oldest':
        return sortBy(items, (a) => a.createdAt, 'asc');
      case 'title':
        return sortBy(items, (a) => a.title, 'asc');
      case 'closing':
        return sortBy(items, (a) => a.registrationCloseAt || '9999', 'asc');
      case 'updated':
        return sortBy(items, (a) => a.updatedAt, 'desc');
      case 'newest':
      default:
        return sortBy(items, (a) => a.createdAt, 'desc');
    }
  }

  async findDemo() {
    const all = await this.getAll();
    return all.filter((activity) => activity.isDemo);
  }
}
