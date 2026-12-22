import { BaseRepository, matchesSearch, sortBy } from './base-repository.js';

export class AnnouncementRepository extends BaseRepository {
  constructor() {
    super('announcements');
  }

  async getPublished(now = new Date().toISOString()) {
    const all = await this.getAll();
    return sortBy(
      all.filter((announcement) => announcement.status === 'published' && (!announcement.publishAt || announcement.publishAt <= now)),
      (announcement) => announcement.publishAt || announcement.createdAt,
      'desc',
    );
  }

  async query({ search = '', type = '', status = '', sort = 'newest' } = {}) {
    let items = await this.getAll();
    items = items.filter((announcement) => {
      if (type && announcement.type !== type) return false;
      if (status && announcement.status !== status) return false;
      return matchesSearch([announcement.title, announcement.excerpt, announcement.content], search);
    });
    if (sort === 'oldest') return sortBy(items, (a) => a.publishAt || a.createdAt, 'asc');
    return sortBy(items, (a) => a.publishAt || a.createdAt, 'desc');
  }

  async findDemo() {
    const all = await this.getAll();
    return all.filter((announcement) => announcement.isDemo);
  }
}
