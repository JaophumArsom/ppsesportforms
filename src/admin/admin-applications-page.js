import { html, qs } from '../utilities/dom.js';
import { adminLayout } from '../layouts/admin-layout.js';
import { icon } from '../components/icons.js';
import { toast } from '../components/toast.js';
import {
  demoBadge, emptyState, skeletonPage, statusChip,
} from '../components/ui.js';
import {
  ACTIVITY_TYPES, APPLICATION_STATUS, APPLICATION_STATUS_ORDER, GRADES,
} from '../config/constants.js';
import { thaiDateTime } from '../utilities/format.js';
import { applicationPrimaryGrade, applicationPrimaryRoom, teamPlayerCount } from '../utilities/people.js';
import { ApplicationService } from '../services/application-service.js';
import { ActivityService } from '../services/activity-service.js';
import { GameService } from '../services/game-service.js';
import { ExportService } from '../services/export-service.js';
import { AuthService } from '../services/auth-service.js';

export async function adminApplicationsPage(ctx) {
  const session = AuthService.getSession();
  ctx.render(adminLayout({ content: skeletonPage({ admin: true }), active: 'applications', session, title: 'ใบสมัคร' }));

  const query = ctx.query ?? {};
  const [items, activities, games] = await Promise.all([
    ApplicationService.listAdmin({
      search: query.q ?? '',
      activityId: query.activity ?? '',
      gameId: query.game ?? '',
      type: query.type ?? '',
      status: query.status ?? '',
      grade: query.grade ?? '',
      room: query.room ?? '',
    }),
    ActivityService.listBasic(),
    GameService.list({ includeDisabled: true }),
  ]);

  const counts = Object.fromEntries(APPLICATION_STATUS_ORDER.map((status) => [status, items.filter((item) => item.status === status).length]));
  const hasFilters = ['q', 'activity', 'game', 'type', 'status', 'grade', 'room'].some((key) => query[key]);

  const content = html`<div class="admin-page" data-admin-applications>
    <div class="admin-page__top">
      <div>
        <p class="eyebrow"><span class="eyebrow__line"></span>APPLICATION MANAGEMENT</p>
        <h2>ใบสมัครทั้งหมด <span class="count-badge">${items.length}</span></h2>
        <p>ตรวจสอบ จัดสถานะ และส่งออกข้อมูลใบสมัครทั้งรายบุคคลและทีม</p>
      </div>
      <div class="admin-page__actions">
        <button class="btn btn--secondary btn--sm" type="button" data-export="csv">${icon('download', { size: 15 })} CSV</button>
        <button class="btn btn--secondary btn--sm" type="button" data-export="xlsx">${icon('download', { size: 15 })} Excel (.xlsx)</button>
      </div>
    </div>

    <div class="status-strip">
      ${APPLICATION_STATUS_ORDER.map((status) => html`<span class="status-strip__item status-strip__item--${APPLICATION_STATUS[status].tone}">
        <span class="status-strip__dot"></span>${APPLICATION_STATUS[status].label}<strong>${counts[status] ?? 0}</strong>
      </span>`)}
    </div>

    <form class="filter-bar filter-bar--admin filter-bar--applications" data-application-filter>
      <div class="filter-bar__search">
        <span class="filter-bar__icon">${icon('search', { size: 17 })}</span>
        <input class="input" type="search" name="q" value="${query.q ?? ''}" placeholder="ค้นหารหัส, ชื่อ, เลขประจำตัว, เบอร์โทร..." aria-label="ค้นหาใบสมัคร">
      </div>
      <select class="input select" name="activity" aria-label="กิจกรรม">
        <option value="">ทุกกิจกรรม</option>
        ${activities.map((activity) => html`<option value="${activity.id}" ${query.activity === activity.id ? 'selected' : ''}>${activity.title}</option>`)}
      </select>
      <select class="input select" name="game" aria-label="เกม">
        <option value="">ทุกเกม</option>
        ${games.map((game) => html`<option value="${game.id}" ${query.game === game.id ? 'selected' : ''}>${game.name}</option>`)}
      </select>
      <select class="input select" name="type" aria-label="ประเภท">
        <option value="">ทุกรูปแบบ</option>
        ${ACTIVITY_TYPES.filter((type) => type.value !== 'both').map((type) => html`<option value="${type.value}" ${query.type === type.value ? 'selected' : ''}>${type.label}</option>`)}
      </select>
      <select class="input select" name="status" aria-label="สถานะ">
        <option value="">ทุกสถานะ</option>
        ${APPLICATION_STATUS_ORDER.map((status) => html`<option value="${status}" ${query.status === status ? 'selected' : ''}>${APPLICATION_STATUS[status].label}</option>`)}
      </select>
      <select class="input select" name="grade" aria-label="ระดับชั้น">
        <option value="">ทุกชั้น</option>
        ${GRADES.map((grade) => html`<option value="${grade}" ${query.grade === grade ? 'selected' : ''}>${grade}</option>`)}
      </select>
      <input class="input" name="room" value="${query.room ?? ''}" placeholder="ห้อง" aria-label="ห้อง" style="max-width:90px">
      <button class="btn btn--secondary btn--sm" type="submit">${icon('filter', { size: 15 })} กรอง</button>
      ${hasFilters ? html`<a class="btn btn--ghost btn--sm" href="#/admin/applications">${icon('x', { size: 15 })} ล้าง</a>` : ''}
    </form>

    ${items.length ? html`<div class="panel panel--flush">
      <div class="table-wrap">
        <table class="data-table data-table--applications">
          <thead><tr><th>ใบสมัคร</th><th>ผู้สมัคร / ทีม</th><th>กิจกรรม</th><th>เกม</th><th>ชั้น / ห้อง</th><th>ประเภท</th><th>สถานะ</th><th class="cell-actions">จัดการ</th></tr></thead>
          <tbody>
            ${items.map((item) => html`<tr>
              <td>
                <div class="cell-stack">
                  <a class="mono-link" href="#/admin/applications/${item.id}">${item.code}</a>
                  <span class="cell-muted cell-xs">${thaiDateTime(item.submittedAt || item.createdAt)} ${demoBadge(item.isDemo)}</span>
                </div>
              </td>
              <td>
                <div class="cell-stack">
                  <strong>${item.type === 'team' ? item.team?.name : [item.applicant?.firstName, item.applicant?.lastName].filter(Boolean).join(' ')}</strong>
                  <span class="cell-muted cell-xs">${item.type === 'team' ? `${teamPlayerCount(item)} ผู้เล่น · ${item.team?.substitutes?.length ?? 0} สำรอง` : [item.applicant?.grade, item.applicant?.room].filter(Boolean).join('/')}</span>
                </div>
              </td>
              <td class="cell-muted cell-clamp">${item.activityTitle}</td>
              <td>${item.gameName}</td>
              <td>${applicationPrimaryGrade(item)}${applicationPrimaryRoom(item) ? ` / ${applicationPrimaryRoom(item)}` : ''}</td>
              <td>${item.type === 'team' ? 'ทีม' : 'รายบุคคล'}</td>
              <td>${statusChip(item.status)}</td>
              <td class="cell-actions"><a class="icon-btn" href="#/admin/applications/${item.id}" aria-label="ดูใบสมัคร ${item.code}" title="ดูรายละเอียด">${icon('chevronRight', { size: 16 })}</a></td>
            </tr>`)}
          </tbody>
        </table>
      </div>
    </div>` : emptyState({
      icon: 'clipboard',
      title: hasFilters ? 'ไม่พบใบสมัครที่ตรงกับตัวกรอง' : 'ยังไม่มีใบสมัคร',
      message: hasFilters ? 'ลองล้างตัวกรองหรือเปลี่ยนคำค้นหา' : 'เมื่อมีผู้สมัคร ใบสมัครจะแสดงที่นี่',
      action: hasFilters ? html`<a class="btn btn--secondary" href="#/admin/applications">ล้างตัวกรอง</a>` : '',
    })}
  </div>`;

  ctx.render(adminLayout({ content, active: 'applications', session, title: 'ใบสมัคร' }));

  const filterForm = qs('[data-application-filter]');
  filterForm?.addEventListener('submit', (event) => {
    event.preventDefault();
    const data = new FormData(filterForm);
    const params = new URLSearchParams();
    for (const [key, value] of data.entries()) if (String(value).trim()) params.set(key, String(value).trim());
    ctx.navigate(`/admin/applications${params.toString() ? `?${params}` : ''}`);
  });
  filterForm?.querySelectorAll('select').forEach((select) => select.addEventListener('change', () => filterForm.requestSubmit()));

  qs('[data-admin-applications]')?.addEventListener('click', (event) => {
    const button = event.target.closest('[data-export]');
    if (!button) return;
    if (!items.length) {
      toast.warning('ไม่มีข้อมูลให้ส่งออก');
      return;
    }
    try {
      const count = ExportService.exportApplications(button.dataset.export, items);
      toast.success(`ส่งออก ${count} รายการแล้ว`);
    } catch (error) {
      console.error(error);
      toast.error('ส่งออกข้อมูลไม่สำเร็จ');
    }
  });
}
