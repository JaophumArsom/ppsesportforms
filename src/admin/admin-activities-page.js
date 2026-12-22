import { html, qs } from '../utilities/dom.js';
import { adminLayout } from '../layouts/admin-layout.js';
import { icon } from '../components/icons.js';
import { confirmDialog } from '../components/modal.js';
import { toast } from '../components/toast.js';
import {
  chip, coverImage, demoBadge, emptyState, registrationChip, skeletonPage,
} from '../components/ui.js';
import { ACTIVITY_STATUS } from '../config/constants.js';
import { thaiDate } from '../utilities/format.js';
import { ActivityService } from '../services/activity-service.js';
import { GameService } from '../services/game-service.js';
import { AuthService } from '../services/auth-service.js';

function regStateMatches(activity, state) {
  if (!state) return true;
  if (state === 'closed') return ['closed', 'full'].includes(activity.regState);
  return activity.regState === state;
}

export async function adminActivitiesPage(ctx) {
  const session = AuthService.getSession();
  ctx.render(adminLayout({ content: skeletonPage({ admin: true }), active: 'activities', session, title: 'กิจกรรม' }));

  const query = ctx.query ?? {};
  const [games, items] = await Promise.all([
    GameService.list({ includeDisabled: true }),
    ActivityService.listAdmin({
      search: query.q ?? '',
      status: query.status ?? '',
      gameId: query.game ?? '',
      sort: 'newest',
    }),
  ]);
  const filtered = items.filter((activity) => regStateMatches(activity, query.state ?? ''));

  const content = html`<div class="admin-page" data-admin-activities>
    <div class="admin-page__top">
      <div>
        <p class="eyebrow"><span class="eyebrow__line"></span>ACTIVITY MANAGEMENT</p>
        <h2>กิจกรรมทั้งหมด <span class="count-badge">${filtered.length}</span></h2>
        <p>สร้าง แก้ไข ทำสำเนา และควบคุมการเปิดรับสมัคร</p>
      </div>
      <a class="btn btn--primary" href="#/admin/activities/new">${icon('plus', { size: 17 })} สร้างกิจกรรม</a>
    </div>

    <form class="filter-bar filter-bar--admin" data-activity-filter>
      <div class="filter-bar__search">
        <span class="filter-bar__icon">${icon('search', { size: 17 })}</span>
        <input class="input" type="search" name="q" value="${query.q ?? ''}" placeholder="ค้นหากิจกรรม..." aria-label="ค้นหากิจกรรม">
      </div>
      <select class="input select" name="game" aria-label="เกม">
        <option value="">ทุกเกม</option>
        ${games.map((game) => html`<option value="${game.id}" ${query.game === game.id ? 'selected' : ''}>${game.name}</option>`)}
      </select>
      <select class="input select" name="status" aria-label="สถานะการเผยแพร่">
        <option value="">ทุกสถานะ</option>
        <option value="published" ${query.status === 'published' ? 'selected' : ''}>เผยแพร่แล้ว</option>
        <option value="draft" ${query.status === 'draft' ? 'selected' : ''}>ฉบับร่าง</option>
        <option value="archived" ${query.status === 'archived' ? 'selected' : ''}>เก็บถาวร</option>
      </select>
      <select class="input select" name="state" aria-label="สถานะรับสมัคร">
        <option value="">ทุกการรับสมัคร</option>
        <option value="open" ${query.state === 'open' ? 'selected' : ''}>เปิดรับสมัคร</option>
        <option value="upcoming" ${query.state === 'upcoming' ? 'selected' : ''}>ยังไม่เปิด</option>
        <option value="closed" ${query.state === 'closed' ? 'selected' : ''}>ปิด / เต็ม</option>
      </select>
      <button class="btn btn--secondary btn--sm" type="submit">${icon('filter', { size: 15 })} กรอง</button>
      ${query.q || query.game || query.status || query.state ? html`<a class="btn btn--ghost btn--sm" href="#/admin/activities">${icon('x', { size: 15 })} ล้าง</a>` : ''}
    </form>

    ${filtered.length ? html`<div class="panel panel--flush">
      <div class="table-wrap">
        <table class="data-table data-table--activities">
          <thead><tr>
            <th>กิจกรรม</th><th>เกม</th><th>ประเภท</th><th>การรับสมัคร</th><th>ใบสมัคร</th><th>สถานะ</th><th class="cell-actions">จัดการ</th>
          </tr></thead>
          <tbody>
            ${filtered.map((activity) => html`<tr>
              <td>
                <div class="activity-cell">
                  <span class="activity-cell__thumb-wrap">${coverImage(activity.cover, activity.title, { fallback: activity.game?.name, className: 'activity-cell__thumb' })}</span>
                  <div class="activity-cell__text">
                    <a href="#/admin/activities/${activity.id}/edit">${activity.title}</a>
                    <span>${demoBadge(activity.isDemo)} อัปเดต ${thaiDate(activity.updatedAt)}</span>
                  </div>
                </div>
              </td>
              <td>${activity.game?.name ?? html`<span class="muted">ไม่ระบุ</span>`}</td>
              <td>${activity.type === 'team' ? 'ทีม' : activity.type === 'both' ? 'ทั้งสอง' : 'รายบุคคล'}</td>
              <td><div class="stack-sm">${registrationChip(activity.regState)}<span class="cell-muted cell-xs">${activity.registrationCloseAt ? `ปิด ${thaiDate(activity.registrationCloseAt)}` : 'ไม่กำหนดวันปิด'}</span></div></td>
              <td><strong>${activity.counts.active}</strong><span class="cell-muted"> / ${activity.limit ?? '∞'}</span></td>
              <td>${chip(ACTIVITY_STATUS[activity.status]?.label ?? activity.status, ACTIVITY_STATUS[activity.status]?.tone ?? 'neutral')}</td>
              <td class="cell-actions">
                <div class="row-actions">
                  <a class="icon-btn" href="#/admin/activities/${activity.id}/edit" title="แก้ไข" aria-label="แก้ไข ${activity.title}">${icon('edit', { size: 16 })}</a>
                  <button class="icon-btn" type="button" data-action="duplicate" data-id="${activity.id}" title="ทำสำเนา" aria-label="ทำสำเนา ${activity.title}">${icon('copy', { size: 16 })}</button>
                  <button class="icon-btn" type="button" data-action="toggle-registration" data-id="${activity.id}" title="${activity.regState === 'open' ? 'ปิดรับสมัคร' : 'เปิดรับสมัคร'}" aria-label="${activity.regState === 'open' ? 'ปิดรับสมัคร' : 'เปิดรับสมัคร'} ${activity.title}">${icon(activity.regState === 'open' ? 'lock' : 'zap', { size: 16 })}</button>
                  <button class="icon-btn icon-btn--danger" type="button" data-action="delete" data-id="${activity.id}" title="ลบ" aria-label="ลบ ${activity.title}">${icon('trash', { size: 16 })}</button>
                </div>
              </td>
            </tr>`)}
          </tbody>
        </table>
      </div>
    </div>` : emptyState({
      icon: 'trophy',
      title: 'ยังไม่มีกิจกรรมที่ตรงกับตัวกรอง',
      message: items.length ? 'ลองล้างตัวกรองหรือเปลี่ยนคำค้นหา' : 'เริ่มสร้างกิจกรรมแรกของ PPS ESPORTS',
      action: html`<a class="btn btn--primary" href="#/admin/activities/new">${icon('plus', { size: 16 })} สร้างกิจกรรม</a>`,
    })}
  </div>`;

  ctx.render(adminLayout({ content, active: 'activities', session, title: 'กิจกรรม' }));

  const filterForm = qs('[data-activity-filter]');
  filterForm?.addEventListener('submit', (event) => {
    event.preventDefault();
    const data = new FormData(filterForm);
    const params = new URLSearchParams();
    for (const [key, value] of data.entries()) if (String(value).trim()) params.set(key, String(value).trim());
    ctx.navigate(`/admin/activities${params.toString() ? `?${params}` : ''}`);
  });
  filterForm?.querySelectorAll('select').forEach((select) => select.addEventListener('change', () => filterForm.requestSubmit()));

  const currentPath = `${ctx.path}${Object.keys(query).length ? `?${new URLSearchParams(query)}` : ''}`;
  const page = qs('[data-admin-activities]');
  page?.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-action]');
    if (!button) return;
    const { action, id } = button.dataset;
    const activity = filtered.find((item) => item.id === id);
    if (!activity) return;
    button.disabled = true;
    try {
      if (action === 'duplicate') {
        const copy = await ActivityService.duplicate(id, { actor: session });
        toast.success('ทำสำเนากิจกรรมแล้ว');
        ctx.navigate(`/admin/activities/${copy.id}/edit`);
        return;
      }
      if (action === 'toggle-registration') {
        const closing = activity.regState === 'open';
        await ActivityService.setRegistrationMode(id, closing ? 'force-closed' : 'force-open', { actor: session });
        toast.success(closing ? 'ปิดรับสมัครแล้ว' : 'เปิดรับสมัครแล้ว');
        ctx.navigate(currentPath, { replace: true });
        return;
      }
      if (action === 'delete') {
        const ok = await confirmDialog({
          title: 'ลบกิจกรรม',
          message: `ต้องการลบ “${activity.title}” หรือไม่? การลบไม่สามารถกู้คืนได้`,
          confirmLabel: 'ลบกิจกรรม',
          danger: true,
        });
        if (!ok) return;
        try {
          await ActivityService.delete(id, { actor: session });
          toast.success('ลบกิจกรรมแล้ว');
          ctx.navigate(currentPath, { replace: true });
        } catch (error) {
          toast.error(error.message);
        }
      }
    } finally {
      button.disabled = false;
    }
  });
}
