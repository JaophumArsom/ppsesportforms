import { Repositories } from '../repositories/index.js';
import { APP } from '../config/constants.js';

/**
 * Default configuration. Settings are grouped into documents
 * ({ key: 'site', value: {...} }) so they can be replaced by a Firebase
 * collection later without changing call sites.
 */
export const DEFAULT_SETTINGS = Object.freeze({
  site: {
    name: 'PPS ESPORTS',
    tagline: 'PLAY BEYOND LIMITS',
    schoolName: 'โรงเรียนพิจิตรพิทยาคม',
    logo: 'assets/team-logo-512.png',
    description: 'ระบบสมัครร่วมกิจกรรม E-Sports ของทีม PPS ESPORTS โรงเรียนพิจิตรพิทยาคม',
    contactEmail: '',
    contactPhone: '',
    address: '31 ถนนพิจิตร-กำแพงเพชร ตำบลในเมือง อำเภอเมืองพิจิตร จังหวัดพิจิตร 66000',
    socials: {
      facebook: '',
      instagram: '',
      youtube: '',
      tiktok: '',
      discord: '',
    },
  },
  theme: {
    accent: 'electric',
    glow: true,
  },
  footer: {
    text: 'พื้นที่สำหรับนักเรียนที่สนใจ E-Sports ของโรงเรียนพิจิตรพิทยาคม',
    copyright: '© PPS ESPORTS',
    note: 'LOCAL-FIRST SYSTEM',
  },
  registration: {
    defaultLimit: null,
    duplicateScope: 'activity',
    autoOpenOnCreate: true,
    defaultMaxSubstitutes: 1,
  },
  system: {
    initialized: false,
    installedAt: null,
  },
});

const cache = new Map();

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export function deepMerge(base, patch) {
  if (!isPlainObject(base) || !isPlainObject(patch)) {
    return patch === undefined ? base : patch;
  }
  const out = { ...base };
  for (const [key, value] of Object.entries(patch)) {
    if (key === '__proto__' || key === 'constructor' || key === 'prototype') continue;
    out[key] = isPlainObject(value) && isPlainObject(base[key]) ? deepMerge(base[key], value) : value;
  }
  return out;
}

function clone(value) {
  return typeof structuredClone === 'function'
    ? structuredClone(value)
    : JSON.parse(JSON.stringify(value));
}

export function resolveLogoSrc(site) {
  const logo = String(site?.logo ?? '').trim();
  if (!logo || logo === 'assets/logo.svg') return 'assets/team-logo-512.png';
  return logo;
}

export const SettingsService = {
  defaults: DEFAULT_SETTINGS,

  async preload() {
    const records = await Repositories.settings.getAll();
    cache.clear();
    for (const record of records) {
      const base = DEFAULT_SETTINGS[record.key];
      cache.set(record.key, base === undefined ? record.value : deepMerge(base, record.value ?? {}));
    }
  },

  getSync(key) {
    if (cache.has(key)) return clone(cache.get(key));
    return clone(DEFAULT_SETTINGS[key] ?? {});
  },

  async get(key) {
    if (cache.has(key)) return clone(cache.get(key));
    const record = await Repositories.settings.get(key);
    const base = DEFAULT_SETTINGS[key];
    const value = record ? (base === undefined ? record.value : deepMerge(base, record.value ?? {})) : clone(base ?? {});
    cache.set(key, value);
    return clone(value);
  },

  async update(key, patch) {
    const current = await this.get(key);
    const next = deepMerge(current, patch);
    await Repositories.settings.set(key, next);
    cache.set(key, next);
    return clone(next);
  },

  async replace(key, value) {
    await Repositories.settings.set(key, value);
    cache.set(key, clone(value));
    return clone(value);
  },

  async ensureDefaults() {
    for (const [key, value] of Object.entries(DEFAULT_SETTINGS)) {
      const existing = await Repositories.settings.get(key);
      if (!existing) await Repositories.settings.set(key, clone(value));
    }
  },

  applyTheme(theme = this.getSync('theme')) {
    const root = document.documentElement;
    root.dataset.accent = theme?.accent || 'electric';
    root.classList.toggle('no-glow', theme?.glow === false);
    try {
      localStorage.setItem(APP.themeKey, JSON.stringify({ accent: root.dataset.accent, glow: theme?.glow !== false }));
    } catch {
      // localStorage may be unavailable in private modes; theme still applies.
    }
  },

  /** Applies the last theme synchronously before IndexedDB loads (avoids a color flash). */
  applyCachedTheme() {
    try {
      const raw = localStorage.getItem(APP.themeKey);
      if (!raw) return;
      const theme = JSON.parse(raw);
      const root = document.documentElement;
      if (theme?.accent) root.dataset.accent = theme.accent;
      if (theme?.glow === false) root.classList.add('no-glow');
    } catch {
      // ignore malformed cache
    }
  },
};
