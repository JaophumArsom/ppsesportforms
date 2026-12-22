import { html } from '../utilities/dom.js';
import { icon } from './icons.js';
import {
  activityDateRange, activityMeta, categoryLabel, coverImage, demoBadge, metaItem, registrationChip,
  slotText, typeLabel,
} from './ui.js';
import { truncate, thaiDate } from '../utilities/format.js';

/** Whole card is a single link: no nested interactive elements. */
export function activityCard(activity) {
  return html`<a class="activity-card reveal" href="#/activities/${activity.id}">
    <div class="activity-card__media">
      ${coverImage(activity.cover, activity.title, { fallback: activity.game?.name })}
      <span class="activity-card__badge">${registrationChip(activity.regState)}</span>
      <span class="activity-card__flags">${demoBadge(activity.isDemo)}${activity.featured ? html`<span class="flag-badge">${icon('star', { size: 12 })} FEATURED</span>` : ''}</span>
    </div>
    <div class="activity-card__body">
      ${activityMeta(activity)}
      <h3>${activity.title}</h3>
      <p>${truncate(activity.summary, 118)}</p>
      <div class="activity-card__foot">
        ${metaItem('calendar', activityDateRange(activity))}
        ${metaItem('users', slotText(activity))}
      </div>
    </div>
  </a>`;
}

export function featuredActivityCard(activity, index = 0) {
  return html`<a class="featured-card reveal" href="#/activities/${activity.id}">
    <div class="featured-card__media">
      ${coverImage(activity.cover, activity.title, { fallback: activity.game?.name })}
      <span class="featured-card__index">${String(index + 1).padStart(2, '0')}</span>
      <span class="featured-card__badge">${registrationChip(activity.regState)}</span>
    </div>
    <div class="featured-card__body">
      ${activityMeta(activity)}
      <h3>${activity.title}</h3>
      <p>${truncate(activity.summary, 150)}</p>
      <div class="featured-card__foot">
        <span class="text-link">ดูรายละเอียด ${icon('arrowRight', { size: 16 })}</span>
        <span class="featured-card__slots">${slotText(activity)}</span>
      </div>
    </div>
  </a>`;
}

/**
 * Registration-focused card with explicit detail / register actions.
 * Used on the home page's "เปิดรับสมัคร" section.
 */
export function registrationEventCard(activity) {
  const canRegister = activity.regState === 'open';
  return html`<article class="event-card reveal">
    <a class="event-card__media" href="#/activities/${activity.id}" aria-label="ดูรายละเอียด ${activity.title}">
      ${coverImage(activity.cover, activity.title, { fallback: activity.game?.name })}
      <span class="event-card__state">${registrationChip(activity.regState)}</span>
      ${activity.isDemo ? html`<span class="event-card__demo">${demoBadge(true)}</span>` : ''}
    </a>
    <div class="event-card__body">
      <div class="event-card__meta">
        <span class="event-card__game">${activity.game?.name ?? 'ไม่ระบุเกม'}</span>
        <span class="event-card__dot" aria-hidden="true"></span>
        <span>${categoryLabel(activity.category)}</span>
      </div>
      <h3><a href="#/activities/${activity.id}">${activity.title}</a></h3>
      <p class="event-card__summary">${truncate(activity.summary, 108)}</p>
      <ul class="event-card__info">
        <li>${icon('users', { size: 14 })}<span>${typeLabel(activity.type)}</span></li>
        <li>${icon('calendar', { size: 14 })}<span>${activity.registrationCloseAt ? `ปิดรับสมัคร ${thaiDate(activity.registrationCloseAt)}` : 'ไม่กำหนดวันปิดรับสมัคร'}</span></li>
        <li>${icon('target', { size: 14 })}<span>${slotText(activity)}</span></li>
      </ul>
      <div class="event-card__actions">
        <a class="btn btn--secondary btn--sm" href="#/activities/${activity.id}">ดูรายละเอียด</a>
        ${canRegister
          ? html`<a class="btn btn--primary btn--sm" href="#/activities/${activity.id}/register">สมัครกิจกรรม ${icon('arrowRight', { size: 14 })}</a>`
          : html`<button class="btn btn--primary btn--sm" type="button" disabled>${activity.regState === 'upcoming' ? 'ยังไม่เปิดรับ' : 'ปิดรับสมัคร'}</button>`}
      </div>
    </div>
  </article>`;
}
