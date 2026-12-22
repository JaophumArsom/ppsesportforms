import { APP } from '../config/constants.js';

const dateFormatter = new Intl.DateTimeFormat('th-TH', {
  day: 'numeric', month: 'short', year: 'numeric', timeZone: APP.timeZone,
});

const dateTimeFormatter = new Intl.DateTimeFormat('th-TH', {
  day: 'numeric', month: 'short', year: 'numeric',
  hour: '2-digit', minute: '2-digit', timeZone: APP.timeZone,
});

const timeFormatter = new Intl.DateTimeFormat('th-TH', {
  hour: '2-digit', minute: '2-digit', timeZone: APP.timeZone,
});

const relativeFormatter = new Intl.RelativeTimeFormat('th-TH', { numeric: 'auto' });

export function isValidDate(value) {
  if (value === null || value === undefined || value === '') return false;
  const date = value instanceof Date ? value : new Date(value);
  return !Number.isNaN(date.getTime());
}

export function toDate(value) {
  if (value instanceof Date) return value;
  if (typeof value === 'number') return new Date(value);
  return new Date(value);
}

export function thaiDate(value) {
  if (!isValidDate(value)) return '—';
  return dateFormatter.format(toDate(value));
}

export function thaiDateTime(value) {
  if (!isValidDate(value)) return '—';
  return dateTimeFormatter.format(toDate(value));
}

export function thaiTime(value) {
  if (!isValidDate(value)) return '—';
  return timeFormatter.format(toDate(value));
}

export function relativeTime(value) {
  if (!isValidDate(value)) return '—';
  const target = toDate(value).getTime();
  const diffSeconds = Math.round((target - Date.now()) / 1000);
  const abs = Math.abs(diffSeconds);
  if (abs < 45) return 'เมื่อสักครู่';
  if (abs < 3600) return relativeFormatter.format(Math.round(diffSeconds / 60), 'minute');
  if (abs < 86400) return relativeFormatter.format(Math.round(diffSeconds / 3600), 'hour');
  if (abs < 2592000) return relativeFormatter.format(Math.round(diffSeconds / 86400), 'day');
  if (abs < 31536000) return relativeFormatter.format(Math.round(diffSeconds / 2592000), 'month');
  return relativeFormatter.format(Math.round(diffSeconds / 31536000), 'year');
}

/** ISO -> value for <input type="datetime-local"> in the browser's local zone. */
export function toDateTimeLocal(value) {
  if (!isValidDate(value)) return '';
  const date = toDate(value);
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** <input type="datetime-local"> value -> ISO string (or null). */
export function fromDateTimeLocal(value) {
  if (!value) return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export function toDateInput(value) {
  if (!isValidDate(value)) return '';
  const date = toDate(value);
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function number(value, options = {}) {
  const n = Number(value);
  if (!Number.isFinite(n)) return '0';
  return new Intl.NumberFormat(APP.locale, options).format(n);
}

export function percent(value, total) {
  if (!total) return 0;
  return Math.min(100, Math.max(0, Math.round((Number(value) / Number(total)) * 100)));
}

export function truncate(value, max = 120) {
  const text = String(value ?? '').trim();
  if (text.length <= max) return text;
  return `${text.slice(0, Math.max(0, max - 1)).trimEnd()}…`;
}

export function initials(value) {
  const text = String(value ?? '').trim();
  if (!text) return '—';
  const parts = text.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return Array.from(parts[0]).slice(0, 2).join('').toUpperCase();
  return `${Array.from(parts[0])[0] ?? ''}${Array.from(parts[1])[0] ?? ''}`.toUpperCase();
}

export function maskName(value) {
  const text = String(value ?? '').trim();
  if (!text) return 'ผู้สมัคร';
  const visible = Array.from(text).slice(0, Math.min(3, text.length)).join('');
  return `${visible}***`;
}

export function maskId(value) {
  const text = String(value ?? '').trim();
  if (!text) return '—';
  if (text.length <= 2) return '***';
  return `${'*'.repeat(Math.max(2, text.length - 2))}${text.slice(-2)}`;
}

export function formatBytes(bytes) {
  const value = Number(bytes) || 0;
  if (value < 1024) return `${value} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let v = value / 1024;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i += 1;
  }
  return `${v.toFixed(v >= 10 ? 0 : 1)} ${units[i]}`;
}

export function slugify(value) {
  return String(value ?? '')
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

export function dateKey(value) {
  if (!isValidDate(value)) return '';
  const date = toDate(value);
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function startOfDay(value = new Date()) {
  const date = toDate(value);
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export function daysBetween(from, to) {
  const start = startOfDay(from).getTime();
  const end = startOfDay(to).getTime();
  return Math.round((end - start) / 86400000);
}

export function countdownParts(target) {
  const diff = Math.max(0, toDate(target).getTime() - Date.now());
  return {
    total: diff,
    days: Math.floor(diff / 86400000),
    hours: Math.floor((diff % 86400000) / 3600000),
    minutes: Math.floor((diff % 3600000) / 60000),
    seconds: Math.floor((diff % 60000) / 1000),
  };
}

export function registrationWindowText(openAt, closeAt) {
  if (!openAt && !closeAt) return 'ไม่กำหนดช่วงเวลา';
  if (openAt && closeAt) return `${thaiDateTime(openAt)} – ${thaiDateTime(closeAt)}`;
  if (openAt) return `เปิด ${thaiDateTime(openAt)} เป็นต้นไป`;
  return `ปิด ${thaiDateTime(closeAt)}`;
}

export function personName(person) {
  if (!person) return '';
  return [person.firstName, person.lastName].filter(Boolean).join(' ').trim();
}

export function plural(value, singular, pluralForm) {
  return Number(value) === 1 ? singular : pluralForm;
}
