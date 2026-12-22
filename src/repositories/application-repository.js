import { BaseRepository, matchesSearch, sortBy } from './base-repository.js';
import { applicationPeople, applicationStudentIds, applicationDisplayName } from '../utilities/people.js';

export class ApplicationRepository extends BaseRepository {
  constructor() {
    super('applications');
  }

  async findByActivity(activityId) {
    return this.getAllByIndex('by_activity', activityId);
  }

  async findActiveByActivity(activityId) {
    const items = await this.findByActivity(activityId);
    return items.filter((application) => application.status !== 'rejected');
  }

  async findByPersonKey(personKey) {
    return this.getAllByIndex('by_person', String(personKey));
  }

  async findByDedupeKey(dedupeKey) {
    return this.getAllByIndex('by_dedupe', dedupeKey);
  }

  async findByCode(code) {
    return (await this.getByIndex('by_code', String(code ?? '').trim().toUpperCase())) ?? null;
  }

  async findByVerifyCode(code) {
    const clean = String(code ?? '').trim();
    if (!/^\d{4}$/.test(clean)) return null;
    return (await this.getByIndex('by_verifyCode', clean)) ?? null;
  }

  async getByStatus(status) {
    return this.getAllByIndex('by_status', status);
  }

  async query(filters = {}) {
    const {
      search = '', activityId = '', gameId = '', type = '', status = '',
      grade = '', room = '', demo, from = '', to = '',
    } = filters;
    let items = await this.getAll();

    items = items.filter((application) => {
      if (activityId && application.activityId !== activityId) return false;
      if (gameId && application.gameId !== gameId) return false;
      if (type && application.type !== type) return false;
      if (status && application.status !== status) return false;
      if (demo !== undefined && Boolean(application.isDemo) !== Boolean(demo)) return false;
      if (from && application.createdAt < from) return false;
      if (to && application.createdAt > to) return false;

      const people = applicationPeople(application);
      if (grade && !people.some((person) => person?.grade === grade)) return false;
      if (room && !people.some((person) => String(person?.room ?? '') === String(room))) return false;

      if (search) {
        const haystack = [
          application.code,
          application.verifyCode,
          application.activityTitle,
          application.gameName,
          applicationDisplayName(application),
          ...applicationStudentIds(application),
          ...people.map((person) => person?.phone),
        ];
        if (!matchesSearch(haystack, search)) return false;
      }
      return true;
    });

    return sortBy(items, (a) => a.createdAt, 'desc');
  }

  async countsForActivity(activityId) {
    const items = await this.findByActivity(activityId);
    const result = { total: items.length, active: 0, approved: 0, pending: 0, rejected: 0, waitlisted: 0 };
    for (const application of items) {
      if (application.status !== 'rejected') result.active += 1;
      if (application.status === 'approved') result.approved += 1;
      if (application.status === 'pending') result.pending += 1;
      if (application.status === 'rejected') result.rejected += 1;
      if (application.status === 'waitlisted') result.waitlisted += 1;
    }
    return result;
  }

  async findDemo() {
    const all = await this.getAll();
    return all.filter((application) => application.isDemo);
  }

  async findNonDemoByActivity(activityId) {
    return (await this.findByActivity(activityId)).filter((application) => !application.isDemo);
  }
}
