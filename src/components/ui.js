import { html, raw } from '../utilities/dom.js';
import {
  ACTIVITY_CATEGORIES, ACTIVITY_TYPES, ANNOUNCEMENT_TYPES, APPLICATION_STATUS, REGISTRATION_STATE,
} from '../config/constants.js';
import { initials, number, percent, thaiDate, thaiDateTime, truncate } from '../utilities/format.js';
import { icon, SOCIAL_ICONS } from './icons.js';

export function chip(label, tone = 'neutral', { iconName = null, className = '' } = {}) {
  return html`<span class="chip chip--${tone} ${className}">${iconName ? icon(iconName, { size: 14 }) : ''}<span>${label}</span></span>`;
}

export function statusChip(status) {
  const def = APPLICATION_STATUS[status] ?? { label: status, tone: 'neutral' };
  return chip(def.label, def.tone, { iconName: 'dot' });
}

export function registrationChip(state) {
  const def = REGISTRATION_STATE[state] ?? { label: state, tone: 'neutral' };
  return chip(def.label, def.tone, { iconName: state === 'open' ? 'zap' : state === 'full' ? 'alert' : 'clock' });
}

export function demoBadge(show) {
  return show ? html`<span class="demo-badge" title="ข้อมูลตัวอย่าง (DEMO)">DEMO</span>` : '';
}

export function demoNotice(message = 'ข้อมูลชุดนี้เป็นข้อมูลตัวอย่าง (DEMO) สำหรับสาธิตการใช้งาน') {
  return html`<div class="notice notice--demo">${icon('info', { size: 18 })}<p>${message}</p></div>`;
}

export function categoryLabel(value) {
  return ACTIVITY_CATEGORIES.find((item) => item.value === value)?.label ?? value ?? 'อื่น ๆ';
}

export function typeLabel(value) {
  return ACTIVITY_TYPES.find((item) => item.value === value)?.label ?? value ?? 'รายบุคคล';
}

export function typeShort(value) {
  return ACTIVITY_TYPES.find((item) => item.value === value)?.short ?? 'SOLO';
}

export function announcementTypeDef(value) {
  return ANNOUNCEMENT_TYPES.find((item) => item.value === value) ?? { label: value, tone: 'neutral' };
}

export function emptyState({ icon: iconName = 'search', title = 'ไม่พบข้อมูล', message = '', action = '', compact = false } = {}) {
  return html`<div class="empty-state ${compact ? 'empty-state--compact' : ''}">
    <span class="empty-state__icon">${icon(iconName, { size: compact ? 22 : 30 })}</span>
    <div class="empty-state__text">
      <h3>${title}</h3>
      ${message ? html`<p>${message}</p>` : ''}
    </div>
    ${action ? html`<div class="empty-state__action">${action}</div>` : ''}
  </div>`;
}

export function errorState({ title = 'เกิดข้อผิดพลาด', message = 'ไม่สามารถโหลดข้อมูลได้ กรุณาลองใหม่อีกครั้ง', retryHref = '', retryLabel = 'ลองใหม่' } = {}) {
  return html`<div class="error-state">
    <span class="error-state__icon">${icon('alert', { size: 30 })}</span>
    <h3>${title}</h3>
    <p>${message}</p>
    ${retryHref ? html`<a class="btn btn--secondary" href="${retryHref}">${icon('refresh', { size: 17 })} ${retryLabel}</a>` : ''}
  </div>`;
}

export function skeletonBlock(className = '') {
  return html`<span class="skeleton ${className}" aria-hidden="true"></span>`;
}

export function skeletonCard() {
  return html`<div class="skeleton-card" aria-hidden="true">
    <div class="skeleton skeleton--cover"></div>
    <div class="skeleton-card__body">
      <div class="skeleton skeleton--line is-sm"></div>
      <div class="skeleton skeleton--line"></div>
      <div class="skeleton skeleton--line is-xs"></div>
    </div>
  </div>`;
}

export function skeletonGrid(count = 3) {
  return html`<div class="grid grid--cards">${Array.from({ length: count }, () => skeletonCard())}</div>`;
}

export function skeletonPage({ admin = false } = {}) {
  return html`<div class="page-skeleton ${admin ? 'page-skeleton--admin' : ''}" aria-busy="true" aria-label="กำลังโหลด">
    <div class="skeleton skeleton--line is-title"></div>
    <div class="skeleton skeleton--line is-sm"></div>
    ${skeletonGrid(3)}
  </div>`;
}

export function sectionHead({ eyebrow = '', title, description = '', action = '', id = '' }) {
  return html`<header class="section-head" ${id ? raw(`id="${id}"`) : ''}>
    <div class="section-head__text">
      ${eyebrow ? html`<p class="eyebrow"><span class="eyebrow__line"></span>${eyebrow}</p>` : ''}
      <h2>${title}</h2>
      ${description ? html`<p class="section-head__desc">${description}</p>` : ''}
    </div>
    ${action ? html`<div class="section-head__action">${action}</div>` : ''}
  </header>`;
}

export function pageHead({ eyebrow = '', title, description = '', action = '' }) {
  return html`<header class="page-head">
    <div>
      ${eyebrow ? html`<p class="eyebrow"><span class="eyebrow__line"></span>${eyebrow}</p>` : ''}
      <h1>${title}</h1>
      ${description ? html`<p class="page-head__desc">${description}</p>` : ''}
    </div>
    ${action ? html`<div class="page-head__action">${action}</div>` : ''}
  </header>`;
}

export function statTile({ label, value, hint = '', iconName = 'chart', tone = '' }) {
  return html`<article class="stat-tile ${tone ? `stat-tile--${tone}` : ''}">
    <span class="stat-tile__icon">${icon(iconName, { size: 20 })}</span>
    <div>
      <p class="stat-tile__label">${label}</p>
      <p class="stat-tile__value">${value}</p>
      ${hint ? html`<p class="stat-tile__hint">${hint}</p>` : ''}
    </div>
  </article>`;
}

export function progressBar(value, max, { label = '' } = {}) {
  const pct = percent(value, max);
  return html`<div class="progress-wrap">
    ${label ? html`<div class="progress-wrap__label"><span>${label}</span><strong>${pct}%</strong></div>` : ''}
    <div class="progress" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${pct}">
      <span style="width:${pct}%"></span>
    </div>
  </div>`;
}

export function coverImage(src, alt = '', { fallback = 'PPS', className = '' } = {}) {
  if (src) {
    return html`<span class="cover ${className}"><img src="${src}" alt="${alt}" loading="lazy" decoding="async"></span>`;
  }
  return html`<span class="cover cover--fallback ${className}" role="img" aria-label="${alt || 'ไม่มีภาพปก'}"><span>${initials(fallback)}</span></span>`;
}

export function gameChip(game) {
  if (!game) return chip('ไม่ระบุเกม', 'neutral', { iconName: 'gamepad' });
  return html`<span class="game-chip">
    ${game.logo ? html`<img src="${game.logo}" alt="" loading="lazy">` : html`<span class="game-chip__dot"></span>`}
    <span>${game.name}</span>
  </span>`;
}

export function avatar(name, { size = '' } = {}) {
  return html`<span class="avatar ${size ? `avatar--${size}` : ''}" aria-hidden="true">${initials(name)}</span>`;
}

export function multiline(text) {
  const blocks = String(text ?? '').replace(/\r\n/g, '\n').split(/\n{2,}/).map((block) => block.trim()).filter(Boolean);
  if (!blocks.length) return html`<p class="muted">ไม่มีรายละเอียด</p>`;
  return blocks.map((block) => {
    const lines = block.split('\n');
    return html`<p>${lines.map((line, index) => html`${index ? raw('<br>') : ''}${line}`)}</p>`;
  });
}

export function bulletList(items, { ordered = false, className = '' } = {}) {
  const list = (items ?? []).filter(Boolean);
  if (!list.length) return html`<p class="muted">ยังไม่มีข้อมูล</p>`;
  if (ordered) {
    return html`<ol class="bullets bullets--ordered ${className}">${list.map((item) => html`<li>${item}</li>`)}</ol>`;
  }
  return html`<ul class="bullets ${className}">${list.map((item) => html`<li>${item}</li>`)}</ul>`;
}

export function metaItem(iconName, text) {
  return html`<span class="meta-item">${icon(iconName, { size: 15 })}<span>${text}</span></span>`;
}

export function breadcrumbs(items = []) {
  return html`<nav class="breadcrumbs" aria-label="breadcrumb">${items.map((item, index) => html`
    ${index ? html`<span class="breadcrumbs__sep">${icon('chevronRight', { size: 13 })}</span>` : ''}
    ${item.href ? html`<a href="${item.href}">${item.label}</a>` : html`<span aria-current="page">${item.label}</span>`}
  `)}</nav>`;
}

export function notice(tone, title, message = '') {
  const iconName = tone === 'danger' ? 'alert' : tone === 'success' ? 'checkCircle' : tone === 'warning' ? 'alert' : 'info';
  return html`<div class="notice notice--${tone}">
    ${icon(iconName, { size: 19 })}
    <div>${title ? html`<strong>${title}</strong>` : ''}${message ? html`<p>${message}</p>` : ''}</div>
  </div>`;
}

export function networkStatus() {
  const online = navigator.onLine;
  return html`<span class="net-status ${online ? '' : 'is-offline'}" data-net-status title="สถานะการเชื่อมต่ออินเทอร์เน็ต (ระบบทำงานออฟไลน์ได้)">
    <span class="net-status__dot"></span>
    <span class="net-status__text">${online ? 'ออนไลน์' : 'ออฟไลน์'}</span>
  </span>`;
}

export function bindNetworkStatus() {
  const update = () => {
    document.querySelectorAll('[data-net-status]').forEach((node) => {
      const online = navigator.onLine;
      node.classList.toggle('is-offline', !online);
      const text = node.querySelector('.net-status__text');
      if (text) text.textContent = online ? 'ออนไลน์' : 'ออฟไลน์';
    });
  };
  window.addEventListener('online', update);
  window.addEventListener('offline', update);
  update();
}

/* ------------------------------------------------------------------ */
/* Form field helpers                                                  */
/* ------------------------------------------------------------------ */

export function fieldId(name) {
  return `f-${String(name).replace(/[^a-zA-Z0-9_-]+/g, '-')}`;
}

function optionsOf(options) {
  return (options ?? []).map((option) => (
    typeof option === 'string' ? { value: option, label: option } : option
  ));
}

export function textField({
  label, name, type = 'text', value = '', placeholder = '', help = '', required = false,
  min, max, step, maxlength, minlength, pattern, autocomplete = 'off', inputmode, disabled = false,
}) {
  const id = fieldId(name);
  return html`<div class="field">
    <label class="field__label" for="${id}">${label}${required ? html`<span class="req" aria-hidden="true">*</span>` : ''}</label>
    <input class="input" id="${id}" name="${name}" type="${type}" value="${value}" placeholder="${placeholder}"
      ${min !== undefined ? raw(`min="${min}"`) : ''} ${max !== undefined ? raw(`max="${max}"`) : ''}
      ${step !== undefined ? raw(`step="${step}"`) : ''} ${maxlength ? raw(`maxlength="${maxlength}"`) : ''}
      ${minlength ? raw(`minlength="${minlength}"`) : ''} ${pattern ? raw(`pattern="${pattern}"`) : ''}
      ${inputmode ? raw(`inputmode="${inputmode}"`) : ''} autocomplete="${autocomplete}"
      ${required ? raw('required') : ''} ${disabled ? raw('disabled') : ''}>
    ${help ? html`<p class="field__help">${help}</p>` : ''}
  </div>`;
}

export function selectField({
  label, name, value = '', options = [], placeholder = 'เลือก...', help = '', required = false, disabled = false,
}) {
  const id = fieldId(name);
  return html`<div class="field">
    <label class="field__label" for="${id}">${label}${required ? html`<span class="req" aria-hidden="true">*</span>` : ''}</label>
    <select class="input select" id="${id}" name="${name}" ${required ? raw('required') : ''} ${disabled ? raw('disabled') : ''}>
      <option value="">${placeholder}</option>
      ${optionsOf(options).map((option) => html`<option value="${option.value}" ${String(option.value) === String(value) ? raw('selected') : ''}>${option.label}</option>`)}
    </select>
    ${help ? html`<p class="field__help">${help}</p>` : ''}
  </div>`;
}

export function textareaField({
  label, name, value = '', placeholder = '', help = '', required = false, rows = 4, maxlength,
}) {
  const id = fieldId(name);
  return html`<div class="field">
    <label class="field__label" for="${id}">${label}${required ? html`<span class="req" aria-hidden="true">*</span>` : ''}</label>
    <textarea class="input textarea" id="${id}" name="${name}" rows="${rows}" placeholder="${placeholder}"
      ${maxlength ? raw(`maxlength="${maxlength}"`) : ''} ${required ? raw('required') : ''}>${value}</textarea>
    ${help ? html`<p class="field__help">${help}</p>` : ''}
  </div>`;
}

export function checkboxField({ label, name, checked = false, help = '', value = '1', required = false }) {
  const id = fieldId(name);
  return html`<div class="field field--check">
    <label class="check" for="${id}">
      <input id="${id}" type="checkbox" name="${name}" value="${value}" ${checked ? raw('checked') : ''} ${required ? raw('required') : ''}>
      <span class="check__box">${icon('check', { size: 13 })}</span>
      <span class="check__label">${label}</span>
    </label>
    ${help ? html`<p class="field__help">${help}</p>` : ''}
  </div>`;
}

export function switchField({ label, name, checked = false, help = '' }) {
  const id = fieldId(name);
  return html`<div class="field field--switch">
    <label class="switch" for="${id}">
      <input id="${id}" type="checkbox" name="${name}" ${checked ? raw('checked') : ''}>
      <span class="switch__track"><span class="switch__thumb"></span></span>
      <span class="switch__label">${label}</span>
    </label>
    ${help ? html`<p class="field__help">${help}</p>` : ''}
  </div>`;
}

export function radioGroupField({ label, name, value = '', options = [], required = false, help = '' }) {
  return html`<fieldset class="field field--radio">
    <legend class="field__label">${label}${required ? html`<span class="req" aria-hidden="true">*</span>` : ''}</legend>
    <div class="radio-group">
      ${optionsOf(options).map((option) => html`<label class="radio">
        <input type="radio" name="${name}" value="${option.value}" ${String(option.value) === String(value) ? raw('checked') : ''} ${required ? raw('required') : ''}>
        <span class="radio__dot"></span>
        <span>${option.label}</span>
      </label>`)}
    </div>
    ${help ? html`<p class="field__help">${help}</p>` : ''}
  </fieldset>`;
}

export function socialLinks(socials = {}) {
  const entries = Object.entries(socials).filter(([, url]) => url);
  if (!entries.length) return '';
  return html`<div class="social-links">${entries.map(([name, url]) => html`
    <a href="${url}" target="_blank" rel="noopener noreferrer" class="social-link" aria-label="${name}">${icon(SOCIAL_ICONS[name] ?? 'external', { size: 18 })}</a>
  `)}</div>`;
}

export function dateBlock(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return html`<time class="date-block" datetime="${value}">
    <span class="date-block__day">${date.getDate()}</span>
    <span class="date-block__month">${date.toLocaleDateString('th-TH', { month: 'short' })}</span>
    <span class="date-block__year">${date.getFullYear() + 543}</span>
  </time>`;
}

export function countdownBlock(target, { label = 'ปิดรับสมัครใน' } = {}) {
  if (!target) return '';
  return html`<div class="countdown" data-countdown="${target}">
    <span class="countdown__label">${label}</span>
    <span class="countdown__value" data-countdown-value>—</span>
  </div>`;
}

export function slotText(activity) {
  const { counts, limit, remaining } = activity;
  if (!limit) return 'ไม่จำกัดจำนวน';
  if (remaining === 0) return 'เต็มแล้ว';
  return html`เหลือ ${number(remaining)} จาก ${number(limit)} ที่นั่ง`;
}

export function activityMeta(activity) {
  return html`<div class="activity-meta">
    <span class="activity-meta__item">${icon('gamepad', { size: 14 })}${activity.game?.name ?? 'เกม'}</span>
    <span class="activity-meta__item">${icon('layers', { size: 14 })}${categoryLabel(activity.category)}</span>
    <span class="activity-meta__item">${icon('users', { size: 14 })}${typeLabel(activity.type)}</span>
  </div>`;
}

export function activityDateRange(activity) {
  if (activity.registrationOpenAt && activity.registrationCloseAt) {
    return `${thaiDate(activity.registrationOpenAt)} – ${thaiDate(activity.registrationCloseAt)}`;
  }
  if (activity.registrationCloseAt) return `ถึง ${thaiDate(activity.registrationCloseAt)}`;
  if (activity.registrationOpenAt) return `ตั้งแต่ ${thaiDate(activity.registrationOpenAt)}`;
  return 'ไม่กำหนดช่วงเวลา';
}

export function dateTimeRange(openAt, closeAt) {
  if (openAt && closeAt) return `${thaiDateTime(openAt)} – ${thaiDateTime(closeAt)}`;
  if (closeAt) return `ปิด ${thaiDateTime(closeAt)}`;
  if (openAt) return `เปิด ${thaiDateTime(openAt)}`;
  return 'ไม่กำหนดช่วงเวลา';
}

export function truncateText(value, max) {
  return truncate(value, max);
}
