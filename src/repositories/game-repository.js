import { BaseRepository, matchesSearch, sortBy } from './base-repository.js';

export class GameRepository extends BaseRepository {
  constructor() {
    super('games');
  }

  async getEnabled() {
    const all = await this.getAll();
    return sortBy(all.filter((game) => game.enabled !== false), (game) => game.name, 'asc');
  }

  async findByName(name) {
    const normalized = String(name ?? '').trim().toLowerCase();
    if (!normalized) return null;
    const all = await this.getAll();
    return all.find((game) => String(game.name ?? '').trim().toLowerCase() === normalized) ?? null;
  }

  async query({ search = '', enabled, sort = 'name' } = {}) {
    let items = await this.getAll();
    items = items.filter((game) => {
      if (enabled !== undefined && Boolean(game.enabled) !== Boolean(enabled)) return false;
      return matchesSearch([game.name, game.category, game.description], search);
    });
    return sortBy(items, (game) => game[sort === 'newest' ? 'createdAt' : 'name'], sort === 'newest' ? 'desc' : 'asc');
  }

  async findDemo() {
    const all = await this.getAll();
    return all.filter((game) => game.isDemo);
  }
}
