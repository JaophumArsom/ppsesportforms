import { html } from '../utilities/dom.js';
import { publicLayout } from '../layouts/public-layout.js';
import { icon } from '../components/icons.js';
import { activityCard } from '../components/activity-card.js';
import { initCountdowns } from '../components/countdown.js';
import {
  breadcrumbs, bulletList, categoryLabel, chip, countdownBlock, coverImage, dateTimeRange, demoBadge,
  gameChip, metaItem, multiline, progressBar, registrationChip, sectionHead, skeletonPage, typeLabel,
} from '../components/ui.js';
import { FIELD_TYPES } from '../config/constants.js';
import { ActivityService } from '../services/activity-service.js';
import { notFoundSection } from './not-found-page.js';

function fieldTypeLabel(type) {
  return FIELD_TYPES.find((item) => item.value === type)?.label ?? type;
}

export async function activityDetailPage(ctx) {
  const { id } = ctx.params;
  ctx.render(publicLayout({ content: skeletonPage(), active: 'activities' }));

  const activity = await ActivityService.get(id).catch(() => null);
  if (!activity || activity.status !== 'published') {
    ctx.render(publicLayout({
      content: notFoundSection({ title: 'ไม่พบกิจกรรมนี้', message: 'กิจกรรมอาจถูกลบ ยังไม่เผยแพร่ หรือลิงก์ไม่ถูกต้อง', backHref: '#/activities', backLabel: 'กลับไปหน้ากิจกรรม' }),
      active: 'activities',
      title: 'ไม่พบกิจกรรม',
    }));
    return;
  }

  const related = (await ActivityService.listPublic({ gameId: activity.gameId }))
    .filter((item) => item.id !== activity.id)
    .slice(0, 3);
  const canRegister = activity.regState === 'open';
  const gameName = activity.game?.name ?? 'ไม่ระบุเกม';
  let sectionNo = 0;
  const idx = () => String(++sectionNo).padStart(2, '0');

  const content = html`
    <section class="detail-hero">
      <div class="detail-hero__bg" aria-hidden="true">
        ${activity.cover ? html`<img src="${activity.cover}" alt="">` : html`<span class="detail-hero__glow"></span>`}
      </div>
      <div class="container detail-hero__inner">
        ${breadcrumbs([{ label: 'หน้าแรก', href: '#/' }, { label: 'กิจกรรม', href: '#/activities' }, { label: activity.title }])}
        <div class="detail-hero__grid">
          <div class="detail-hero__copy">
            <div class="detail-hero__chips">
              ${registrationChip(activity.regState)}
              ${chip(categoryLabel(activity.category), 'neutral')}
              ${demoBadge(activity.isDemo)}
            </div>
            <h1>${activity.title}</h1>
            <p class="detail-hero__summary">${activity.summary}</p>
            <div class="detail-hero__meta">
              ${gameChip(activity.game)}
              ${metaItem('users', typeLabel(activity.type))}
              ${metaItem('mapPin', activity.venue || 'ไม่ระบุสถานที่')}
            </div>
            ${activity.tags?.length ? html`<div class="detail-tags">${activity.tags.map((tag) => chip(tag, 'neutral'))}</div>` : ''}
          </div>
          <div class="detail-hero__cover reveal">
            ${coverImage(activity.cover, activity.title, { fallback: gameName })}
          </div>
        </div>
      </div>
    </section>

    <section class="section detail-section">
      <div class="container detail-layout">
        <div class="detail-main">
          <article class="detail-block reveal">
            <header><span class="detail-block__index">${idx()}</span><h2>รายละเอียดกิจกรรม</h2></header>
            <div class="prose">${multiline(activity.description)}</div>
          </article>

          <article class="detail-block reveal">
            <header><span class="detail-block__index">${idx()}</span><h2>คุณสมบัติผู้สมัคร</h2></header>
            ${bulletList(activity.qualifications)}
          </article>

          <article class="detail-block reveal">
            <header><span class="detail-block__index">${idx()}</span><h2>กติกาการแข่งขัน</h2></header>
            ${bulletList(activity.rules, { ordered: true })}
          </article>

          ${activity.prizes?.length ? html`<article class="detail-block reveal">
            <header><span class="detail-block__index">${idx()}</span><h2>รางวัล</h2></header>
            ${bulletList(activity.prizes, { ordered: true })}
          </article>` : ''}

          ${(activity.contactName || activity.contactPhone || activity.contactEmail) ? html`<article class="detail-block reveal">
            <header><span class="detail-block__index">${idx()}</span><h2>ติดต่อผู้จัดกิจกรรม</h2></header>
            <div class="contact-card">
              ${activity.contactName ? html`<div class="contact-card__row"><span>ผู้ติดต่อ</span><strong>${activity.contactName}</strong></div>` : ''}
              ${activity.contactPhone ? html`<a class="contact-card__row" href="tel:${activity.contactPhone}"><span>โทรศัพท์</span><strong>${icon('phone', { size: 14 })} ${activity.contactPhone}</strong></a>` : ''}
              ${activity.contactEmail ? html`<a class="contact-card__row" href="mailto:${activity.contactEmail}"><span>อีเมล</span><strong>${icon('mail', { size: 14 })} ${activity.contactEmail}</strong></a>` : ''}
            </div>
          </article>` : ''}

          ${activity.customFields?.length ? html`<article class="detail-block reveal">
            <header><span class="detail-block__index">${idx()}</span><h2>ข้อมูลที่ต้องกรอกในใบสมัคร</h2></header>
            <div class="field-preview">
              ${activity.customFields.map((field) => html`<div class="field-preview__item">
                <span class="field-preview__type">${fieldTypeLabel(field.type)}</span>
                <div>
                  <strong>${field.label}</strong>
                  ${field.required ? html`<span class="field-preview__req">ต้องกรอก</span>` : html`<span class="field-preview__opt">ไม่บังคับ</span>`}
                  <p>${field.description || field.placeholder || '—'}</p>
                </div>
              </div>`)}
            </div>
          </article>` : ''}
        </div>

        <aside class="detail-aside">
          <div class="apply-card">
            <div class="apply-card__head">${registrationChip(activity.regState)}${activity.isDemo ? demoBadge(true) : ''}</div>
            <h3>ใบสมัคร</h3>
            ${canRegister ? countdownBlock(activity.registrationCloseAt, { label: 'ปิดรับสมัครใน' }) : ''}
            <dl class="apply-card__list">
              <div><dt>รับสมัคร</dt><dd>${dateTimeRange(activity.registrationOpenAt, activity.registrationCloseAt)}</dd></div>
              <div><dt>จำนวนที่รับ</dt><dd>${activity.limit ? `${activity.limit} ${activity.type === 'team' ? 'ทีม' : 'คน'}` : 'ไม่จำกัด'}</dd></div>
              <div><dt>สมัครแล้ว</dt><dd>${activity.counts.active} รายการ</dd></div>
              ${(activity.eventStartAt || activity.eventEndAt) ? html`<div><dt>กำหนดแข่งขัน</dt><dd>${dateTimeRange(activity.eventStartAt, activity.eventEndAt)}</dd></div>` : ''}
              ${activity.entryFee ? html`<div><dt>ค่าสมัคร</dt><dd>${activity.entryFee}</dd></div>` : ''}
              ${activity.eligibleGrades?.length ? html`<div><dt>ระดับชั้น</dt><dd>${activity.eligibleGrades.join(', ')}</dd></div>` : ''}
              <div><dt>ประเภท</dt><dd>${typeLabel(activity.type)}</dd></div>
              ${activity.type !== 'individual' ? html`<div><dt>ขนาดทีม</dt><dd>${activity.teamMin}–${activity.teamMax} คน · สำรอง ${activity.substitutesMax}</dd></div>` : ''}
            </dl>
            ${activity.limit ? progressBar(activity.counts.active, activity.limit, { label: 'ที่นั่งที่ใช้ไป' }) : ''}
            ${canRegister
              ? html`<a class="btn btn--primary btn--lg btn--block" href="#/activities/${activity.id}/register">${icon('send', { size: 18 })} สมัครกิจกรรมนี้</a>`
              : html`<button class="btn btn--primary btn--lg btn--block" type="button" disabled>${icon('lock', { size: 17 })} ${activity.regState === 'upcoming' ? 'ยังไม่เปิดรับสมัคร' : activity.regState === 'full' ? 'ที่นั่งเต็มแล้ว' : 'ปิดรับสมัครแล้ว'}</button>`}
            <a class="apply-card__track" href="#/track">${icon('search', { size: 15 })} ติดตามใบสมัครของฉัน</a>
            <p class="apply-card__note">${icon('info', { size: 14 })} ข้อมูลทั้งหมดจัดเก็บในเครื่องของคุณ</p>
          </div>

          <div class="aside-note">
            <span class="aside-note__icon">${icon('shield', { size: 20 })}</span>
            <div>
              <strong>ความปลอดภัยของข้อมูล</strong>
              <p>หน้านี้ไม่แสดงข้อมูลส่วนตัวของผู้สมัคร การติดตามสถานะใช้รหัสตรวจสอบ 4 หลักหรือรหัสใบสมัครเท่านั้น</p>
            </div>
          </div>
        </aside>
      </div>
    </section>

    ${related.length ? html`<section class="section section--tinted">
      <div class="container">
        ${sectionHead({ eyebrow: 'MORE DROPS', title: 'กิจกรรมที่เกี่ยวข้อง', action: html`<a class="btn btn--ghost btn--sm" href="#/activities">ดูกิจกรรมทั้งหมด ${icon('arrowRight', { size: 15 })}</a>` })}
        <div class="grid grid--cards">${related.map((item) => activityCard(item))}</div>
      </div>
    </section>` : ''}`;

  ctx.render(publicLayout({ content, active: 'activities', title: activity.title, description: activity.summary }));
  initCountdowns();
}
