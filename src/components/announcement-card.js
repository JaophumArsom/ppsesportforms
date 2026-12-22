import { html } from '../utilities/dom.js';
import { icon } from './icons.js';
import { announcementTypeDef, chip, coverImage, demoBadge } from './ui.js';
import { thaiDate, truncate } from '../utilities/format.js';

export function announcementCard(item, { compact = false } = {}) {
  const type = announcementTypeDef(item.type);
  return html`<a class="announcement-card ${compact ? 'announcement-card--compact' : ''} reveal" href="#/announcements/${item.id}">
    ${item.cover ? html`<span class="announcement-card__media">${coverImage(item.cover, item.title)}</span>` : ''}
    <div class="announcement-card__body">
      <div class="announcement-card__meta">
        ${chip(type.label, type.tone)}
        ${demoBadge(item.isDemo)}
        <time datetime="${item.publishAt || item.createdAt}">${thaiDate(item.publishAt || item.createdAt)}</time>
      </div>
      <h3>${item.title}</h3>
      <p>${truncate(item.excerpt || item.content, 132)}</p>
      <span class="text-link">อ่านต่อ ${icon('arrowRight', { size: 15 })}</span>
    </div>
  </a>`;
}
