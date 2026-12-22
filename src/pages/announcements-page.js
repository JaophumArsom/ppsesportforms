import { html } from '../utilities/dom.js';
import { publicLayout } from '../layouts/public-layout.js';
import { announcementCard } from '../components/announcement-card.js';
import { breadcrumbs, emptyState, skeletonGrid } from '../components/ui.js';
import { ANNOUNCEMENT_TYPES } from '../config/constants.js';
import { AnnouncementService } from '../services/announcement-service.js';

function hrefWith(query, patch = {}) {
  const merged = { ...query, ...patch };
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(merged)) {
    if (value) params.set(key, String(value));
  }
  return `#/announcements${params.toString() ? `?${params}` : ''}`;
}

export async function announcementsPage(ctx) {
  const query = ctx.query ?? {};
  ctx.render(publicLayout({ content: html`<div class="container section">${skeletonGrid(3)}</div>`, active: 'announcements', title: 'ประกาศ' }));

  const all = await AnnouncementService.listPublic();
  const type = query.type ?? '';
  const items = type ? all.filter((item) => item.type === type) : all;
  const counts = Object.fromEntries(ANNOUNCEMENT_TYPES.map((t) => [t.value, all.filter((item) => item.type === t.value).length]));

  const content = html`
    <section class="page-hero page-hero--announcements">
      <div class="container">
        ${breadcrumbs([{ label: 'หน้าแรก', href: '#/' }, { label: 'ประกาศ' }])}
        <div class="page-hero__grid">
          <div class="page-hero__copy">
            <p class="eyebrow"><span class="eyebrow__line"></span>INTEL FEED</p>
            <h1>ประกาศ<span class="dot-accent">.</span></h1>
            <p>ข่าวสาร ผลการแข่งขัน ผลคัดเลือก และประกาศกิจกรรมจาก PPS ESPORTS</p>
          </div>
          <div class="page-hero__stamp" aria-hidden="true">
            <span>PPS</span><span>INTEL</span><span>FEED</span>
          </div>
        </div>
      </div>
    </section>

    <section class="section">
      <div class="container">
        <div class="segmented segmented--wrap" role="tablist" aria-label="ประเภทประกาศ">
          <a class="segmented__item ${!type ? 'is-active' : ''}" href="${hrefWith(query, { type: '' })}" role="tab" aria-selected="${!type}">ทั้งหมด<span class="segmented__count">${all.length}</span></a>
          ${ANNOUNCEMENT_TYPES.map((t) => html`<a class="segmented__item ${type === t.value ? 'is-active' : ''}" href="${hrefWith(query, { type: t.value })}" role="tab" aria-selected="${type === t.value}">${t.label}<span class="segmented__count">${counts[t.value] ?? 0}</span></a>`)}
        </div>

        ${items.length
          ? html`<div class="grid grid--announcements">${items.map((item) => announcementCard(item))}</div>`
          : emptyState({ icon: 'news', title: 'ยังไม่มีประกาศในหมวดนี้', message: 'ประกาศใหม่จะแสดงที่นี่เมื่อเผยแพร่', action: html`<a class="btn btn--secondary" href="#/announcements">ดูประกาศทั้งหมด</a>` })}
      </div>
    </section>`;

  ctx.render(publicLayout({ content, active: 'announcements', title: 'ประกาศ' }));
}
