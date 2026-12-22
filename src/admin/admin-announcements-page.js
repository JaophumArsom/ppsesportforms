import { html, qs } from '../utilities/dom.js';
import { adminLayout } from '../layouts/admin-layout.js';
import { icon } from '../components/icons.js';
import { confirmDialog } from '../components/modal.js';
import { toast } from '../components/toast.js';
import {
  announcementTypeDef, chip, coverImage, demoBadge, emptyState, skeletonPage,
} from '../components/ui.js';
import { ANNOUNCEMENT_STATUS, ANNOUNCEMENT_TYPES } from '../config/constants.js';
import { thaiDate } from '../utilities/format.js';
import { AnnouncementService } from '../services/announcement-service.js';
import { AuthService } from '../services/auth-service.js';

export async function adminAnnouncementsPage(ctx) {
  const session = AuthService.getSession();
  ctx.render(adminLayout({ content: skeletonPage({ admin: true }), active: 'announcements', session, title: 'ประกาศ' }));

  const query = ctx.query ?? {};
  const items = await AnnouncementService.listAdmin({
    search: query.q ?? '',
    status: query.status ?? '',
    type: query.type ?? '',
  });

  const content = html`<div class="admin-page" data-admin-announcements>
    <div class="admin-page__top">
      <div>
        <p class="eyebrow"><span class="eyebrow__line"></span>ANNOUNCEMENT MANAGEMENT</p>
        <h2>ประกาศทั้งหมด <span class="count-badge">${items.length}</span></h2>
        <p>สร้างข่าวสาร ประกาศผล และเผยแพร่ให้ผู้เยี่ยมชมเห็น</p>
      </div>
      <a class="btn btn--primary" href="#/admin/announcements/new">${icon('plus', { size: 17 })} สร้างประกาศ</a>
    </div>

    <form class="filter-bar filter-bar--admin" data-announcement-filter>
      <div class="filter-bar__search">
        <span class="filter-bar__icon">${icon('search', { size: 17 })}</span>
        <input class="input" type="search" name="q" value="${query.q ?? ''}" placeholder="ค้นหาประกาศ..." aria-label="ค้นหาประกาศ">
      </div>
      <select class="input select" name="type" aria-label="ประเภทประกาศ">
        <option value="">ทุกประเภท</option>
        ${ANNOUNCEMENT_TYPES.map((type) => html`<option value="${type.value}" ${query.type === type.value ? 'selected' : ''}>${type.label}</option>`)}
      </select>
      <select class="input select" name="status" aria-label="สถานะประกาศ">
        <option value="">ทุกสถานะ</option>
        <option value="published" ${query.status === 'published' ? 'selected' : ''}>เผยแพร่</option>
        <option value="draft" ${query.status === 'draft' ? 'selected' : ''}>ฉบับร่าง</option>
      </select>
      <button class="btn btn--secondary btn--sm" type="submit">${icon('filter', { size: 15 })} กรอง</button>
      ${query.q || query.type || query.status ? html`<a class="btn btn--ghost btn--sm" href="#/admin/announcements">${icon('x', { size: 15 })} ล้าง</a>` : ''}
    </form>

    ${items.length ? html`<div class="panel panel--flush">
      <div class="table-wrap">
        <table class="data-table data-table--announcements">
          <thead><tr><th>ประกาศ</th><th>ประเภท</th><th>สถานะ</th><th>เผยแพร่</th><th class="cell-actions">จัดการ</th></tr></thead>
          <tbody>
            ${items.map((item) => html`<tr>
              <td>
                <div class="activity-cell">
                  <span class="activity-cell__thumb-wrap">${coverImage(item.cover, item.title, { fallback: 'PPS', className: 'activity-cell__thumb' })}</span>
                  <div class="activity-cell__text">
                    <a href="#/admin/announcements/${item.id}/edit">${item.title}</a>
                    <span>${demoBadge(item.isDemo)} ${item.excerpt || 'ไม่มีคำอธิบายสั้น'}</span>
                  </div>
                </div>
              </td>
              <td>${chip(announcementTypeDef(item.type).label, announcementTypeDef(item.type).tone)}</td>
              <td>${chip(ANNOUNCEMENT_STATUS[item.status]?.label ?? item.status, ANNOUNCEMENT_STATUS[item.status]?.tone ?? 'neutral')}</td>
              <td class="cell-muted">${item.publishAt ? thaiDate(item.publishAt) : 'ยังไม่กำหนด'}</td>
              <td class="cell-actions">
                <div class="row-actions">
                  <a class="icon-btn" href="#/admin/announcements/${item.id}/edit" title="แก้ไข" aria-label="แก้ไข ${item.title}">${icon('edit', { size: 16 })}</a>
                  <button class="icon-btn" type="button" data-action="${item.status === 'published' ? 'unpublish' : 'publish'}" data-id="${item.id}" title="${item.status === 'published' ? 'ยกเลิกการเผยแพร่' : 'เผยแพร่'}" aria-label="${item.status === 'published' ? 'ยกเลิกการเผยแพร่' : 'เผยแพร่'} ${item.title}">${icon(item.status === 'published' ? 'eyeOff' : 'send', { size: 16 })}</button>
                  <button class="icon-btn icon-btn--danger" type="button" data-action="delete" data-id="${item.id}" title="ลบ" aria-label="ลบ ${item.title}">${icon('trash', { size: 16 })}</button>
                </div>
              </td>
            </tr>`)}
          </tbody>
        </table>
      </div>
    </div>` : emptyState({
      icon: 'news',
      title: 'ยังไม่มีประกาศ',
      message: 'สร้างประกาศแรกเพื่อแจ้งข่าวสารให้ผู้เยี่ยมชม',
      action: html`<a class="btn btn--primary" href="#/admin/announcements/new">${icon('plus', { size: 16 })} สร้างประกาศ</a>`,
    })}
  </div>`;

  ctx.render(adminLayout({ content, active: 'announcements', session, title: 'ประกาศ' }));

  const filterForm = qs('[data-announcement-filter]');
  filterForm?.addEventListener('submit', (event) => {
    event.preventDefault();
    const data = new FormData(filterForm);
    const params = new URLSearchParams();
    for (const [key, value] of data.entries()) if (String(value).trim()) params.set(key, String(value).trim());
    ctx.navigate(`/admin/announcements${params.toString() ? `?${params}` : ''}`);
  });
  filterForm?.querySelectorAll('select').forEach((select) => select.addEventListener('change', () => filterForm.requestSubmit()));

  const currentPath = `/admin/announcements${Object.keys(query).length ? `?${new URLSearchParams(query)}` : ''}`;
  qs('[data-admin-announcements]')?.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-action]');
    if (!button) return;
    const { action, id } = button.dataset;
    const item = items.find((entry) => entry.id === id);
    if (!item) return;
    button.disabled = true;
    try {
      if (action === 'publish') {
        await AnnouncementService.publish(id, { actor: session });
        toast.success('เผยแพร่ประกาศแล้ว');
        ctx.navigate(currentPath, { replace: true });
      } else if (action === 'unpublish') {
        await AnnouncementService.unpublish(id, { actor: session });
        toast.success('ยกเลิกการเผยแพร่แล้ว');
        ctx.navigate(currentPath, { replace: true });
      } else if (action === 'delete') {
        const ok = await confirmDialog({ title: 'ลบประกาศ', message: `ต้องการลบ “${item.title}” หรือไม่?`, confirmLabel: 'ลบประกาศ', danger: true });
        if (!ok) return;
        await AnnouncementService.delete(id, { actor: session });
        toast.success('ลบประกาศแล้ว');
        ctx.navigate(currentPath, { replace: true });
      }
    } catch (error) {
      toast.error(error.message);
    } finally {
      button.disabled = false;
    }
  });
}
