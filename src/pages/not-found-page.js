import { html } from '../utilities/dom.js';
import { publicLayout } from '../layouts/public-layout.js';
import { icon } from '../components/icons.js';

export function notFoundSection({
  title = 'ไม่พบหน้าที่ต้องการ',
  message = 'หน้านี้อาจถูกย้าย ถูกลบ หรือลิงก์ไม่ถูกต้อง',
  backHref = '#/',
  backLabel = 'กลับหน้าแรก',
} = {}) {
  return html`<section class="section not-found">
    <div class="container narrow not-found__inner">
      <p class="not-found__code" aria-hidden="true">404</p>
      <span class="not-found__icon">${icon('target', { size: 30 })}</span>
      <h1>${title}</h1>
      <p>${message}</p>
      <div class="not-found__actions">
        <a class="btn btn--primary" href="${backHref}">${backLabel}</a>
        <a class="btn btn--ghost" href="#/activities">ดูกิจกรรม</a>
      </div>
    </div>
  </section>`;
}

export function notFoundPage(ctx) {
  ctx.render(publicLayout({ content: notFoundSection(), active: '', title: 'ไม่พบหน้า' }));
}
