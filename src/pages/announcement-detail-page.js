import { html } from '../utilities/dom.js';
import { publicLayout } from '../layouts/public-layout.js';
import { icon } from '../components/icons.js';
import { announcementCard } from '../components/announcement-card.js';
import {
  announcementTypeDef, breadcrumbs, chip, coverImage, demoBadge, multiline,
} from '../components/ui.js';
import { thaiDate } from '../utilities/format.js';
import { AnnouncementService } from '../services/announcement-service.js';
import { notFoundSection } from './not-found-page.js';

export async function announcementDetailPage(ctx) {
  const item = await AnnouncementService.getPublic(ctx.params.id);
  if (!item) {
    ctx.render(publicLayout({ content: notFoundSection({ title: 'ไม่พบประกาศนี้', message: 'ประกาศอาจถูกลบหรือยังไม่เผยแพร่', backHref: '#/announcements', backLabel: 'กลับไปหน้าประกาศ' }), active: 'announcements', title: 'ไม่พบประกาศ' }));
    return;
  }
  const type = announcementTypeDef(item.type);
  const related = (await AnnouncementService.listPublic({ type: item.type })).filter((other) => other.id !== item.id).slice(0, 2);

  const content = html`
    <section class="article-hero">
      <div class="container article-hero__inner">
        ${breadcrumbs([{ label: 'หน้าแรก', href: '#/' }, { label: 'ประกาศ', href: '#/announcements' }, { label: item.title }])}
        <div class="article-hero__meta">
          ${chip(type.label, type.tone)}
          ${demoBadge(item.isDemo)}
          <time datetime="${item.publishAt || item.createdAt}">${thaiDate(item.publishAt || item.createdAt)}</time>
        </div>
        <h1>${item.title}</h1>
        ${item.excerpt ? html`<p class="article-hero__excerpt">${item.excerpt}</p>` : ''}
      </div>
    </section>

    <section class="section article-section">
      <div class="container article-layout">
        <article class="article reveal">
          ${item.cover ? html`<div class="article__cover">${coverImage(item.cover, item.title)}</div>` : ''}
          <div class="article__content">${multiline(item.content)}</div>
          <div class="article__foot">
            <a class="btn btn--ghost btn--sm" href="#/announcements">${icon('arrowLeft', { size: 16 })} กลับไปหน้าประกาศ</a>
            <span class="article__signature">PPS ESPORTS · ${thaiDate(item.publishAt || item.createdAt)}</span>
          </div>
        </article>

        <aside class="article-aside">
          ${related.length ? html`<div class="aside-card">
            <h3>ประกาศที่เกี่ยวข้อง</h3>
            <div class="aside-list">${related.map((other) => announcementCard(other, { compact: true }))}</div>
          </div>` : ''}
          <div class="aside-card aside-card--cta">
            <span class="aside-card__icon">${icon('clipboard', { size: 22 })}</span>
            <h3>มีใบสมัครอยู่แล้ว?</h3>
            <p>ตรวจสอบสถานะใบสมัครด้วยรหัสตรวจสอบ 4 หลักหรือรหัสใบสมัคร</p>
            <a class="btn btn--secondary btn--sm" href="#/track">ติดตามใบสมัคร ${icon('arrowRight', { size: 15 })}</a>
          </div>
        </aside>
      </div>
    </section>`;

  ctx.render(publicLayout({ content, active: 'announcements', title: item.title, description: item.excerpt }));
}
