import { BaseRepository } from './base-repository.js';

export class AdminRepository extends BaseRepository {
  constructor() {
    super('admin');
  }

  async findByUsername(username) {
    const normalized = String(username ?? '').trim().toLowerCase();
    if (!normalized) return null;
    return (await this.getByIndex('by_username', normalized)) ?? null;
  }

  async getPrimaryAdmin() {
    const all = await this.getAll();
    return all[0] ?? null;
  }
}
