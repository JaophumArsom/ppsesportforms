import { html } from '../utilities/dom.js';
import { publicLayout } from '../layouts/public-layout.js';
import { icon } from '../components/icons.js';
import { registrationEventCard } from '../components/activity-card.js';
import { emptyState, sectionHead, skeletonPage } from '../components/ui.js';
import { ActivityService } from '../services/activity-service.js';
import { ApplicationService } from '../services/application-service.js';
import { number } from '../utilities/format.js';

export async function homePage(ctx) {
  ctx.render(publicLayout({ content: skeletonPage(), active: 'home' }));

  const [allActivities, applicationStats] = await Promise.all([
    ActivityService.listPublic({ sort: 'registration' }),
    ApplicationService.publicStats(),
  ]);

  const openActivities = allActivities.filter((activity) => activity.regState === 'open');
  const openCount = openActivities.length;
  const activityStats = {
    total: allActivities.length,
    open: openCount,
    closed: allActivities.filter((activity) => ['closed', 'full'].includes(activity.regState)).length,
  };

  const statCards = [
    {
      icon: 'trophy',
      label: 'กิจกรรมทั้งหมด',
      value: activityStats.total,
      hint: activityStats.total
        ? `เปิดรับ ${activityStats.open} · ปิดรับ ${activityStats.closed}`
        : 'ยังไม่มีกิจกรรมในระบบ',
    },
    {
      icon: 'clipboard',
      label: 'รายการสมัคร',
      value: applicationStats.total,
      hint: applicationStats.total
        ? `อนุมัติ ${applicationStats.approved} · รอตรวจ ${applicationStats.pending + applicationStats.reviewing}`
        : 'ยังไม่มีรายการสมัคร',
    },
    {
      icon: 'users',
      label: 'ผู้สมัคร',
      value: applicationStats.applicants,
      hint: applicationStats.applicants
        ? `ทีม ${applicationStats.teams} ทีม · รายบุคคล ${applicationStats.individuals} รายการ`
        : 'ยังไม่มีผู้สมัคร',
    },
  ];

  const content = html`
    <section class="hero hero--centered hero--compact">
      <div class="hero__mesh" aria-hidden="true"></div>
      <div class="container hero__inner hero__inner--centered">
        <a class="hero-badge" href="#/activities">
          <span class="hero-badge__dot"></span>
          <span>${openCount ? `เปิดรับสมัคร ${openCount} กิจกรรม` : 'ระบบสมัครกิจกรรม PPS ESPORTS'}</span>
          ${icon('arrowRight', { size: 13 })}
        </a>

        <h1 class="hero__title">ระบบสมัคร<br>ร่วมกิจกรรม<span class="hero__period">.</span></h1>
        <p class="hero__lead">เลือกกิจกรรมที่เปิดรับสมัคร กรอกข้อมูลให้ครบ แล้วเก็บรหัสตรวจสอบ 4 หลักไว้ตรวจสอบสถานะใบสมัครของคุณ</p>

        <div class="hero__actions">
          <a class="btn btn--primary btn--lg" href="#/activities?state=open">ดูกิจกรรมที่เปิดรับ ${icon('arrowRight', { size: 17 })}</a>
          <a class="btn btn--secondary btn--lg" href="#/track">ติดตามใบสมัคร</a>
        </div>
      </div>
    </section>

    <section class="stats-section" aria-label="สถิติระบบ">
      <div class="container stats-grid">
        ${statCards.map((card) => html`<article class="stat-card reveal">
          <span class="stat-card__icon">${icon(card.icon, { size: 20 })}</span>
          <div class="stat-card__body">
            <strong class="stat-card__value">${number(card.value)}</strong>
            <span class="stat-card__label">${card.label}</span>
            <p class="stat-card__hint">${card.hint}</p>
          </div>
        </article>`)}
      </div>
    </section>

    <section class="section section--events" id="open-registration">
      <div class="container">
        ${sectionHead({
          eyebrow: 'REGISTRATION OPEN',
          title: 'กิจกรรมที่เปิดรับสมัคร',
          description: 'เลือกกิจกรรมที่สนใจ ตรวจสอบรายละเอียด แล้วส่งใบสมัครได้เลย',
          action: html`<a class="text-link" href="#/activities">ดูกิจกรรมทั้งหมด ${icon('arrowRight', { size: 15 })}</a>`,
        })}
        ${openActivities.length
          ? html`<div class="grid grid--events">${openActivities.map((activity) => registrationEventCard(activity))}</div>`
          : emptyState({
            compact: true,
            icon: 'calendar',
            title: 'ยังไม่มีกิจกรรมที่เปิดรับสมัคร',
            message: 'กิจกรรมใหม่จะแสดงที่นี่เมื่อผู้ดูแลเปิดรับสมัคร',
            action: html`<a class="btn btn--secondary btn--sm" href="#/activities">ดูกิจกรรมทั้งหมด</a>`,
          })}
      </div>
    </section>

    <section class="track-cta-section">
      <div class="container">
        <div class="track-cta">
          <div class="track-cta__copy">
            <p class="eyebrow"><span class="eyebrow__line"></span>APPLICATION STATUS</p>
            <h2>ติดตามใบสมัคร<span class="dot-accent">.</span></h2>
            <p>ตรวจสอบสถานะการสมัครและรายละเอียดการเข้าร่วมกิจกรรม</p>
            <span class="track-cta__note">${icon('key', { size: 14 })} ใช้รหัสตรวจสอบ 4 หลักหรือรหัสใบสมัครของคุณ</span>
          </div>
          <div class="track-cta__actions">
            <a class="btn btn--light btn--lg" href="#/track">ติดตามสถานะ ${icon('arrowRight', { size: 17 })}</a>
          </div>
          <div class="track-cta__rings" aria-hidden="true"></div>
        </div>
      </div>
    </section>`;

  ctx.render(publicLayout({ content, active: 'home' }));
}
