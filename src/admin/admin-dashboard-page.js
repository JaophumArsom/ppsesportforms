import { html } from '../utilities/dom.js';
import { adminLayout } from '../layouts/admin-layout.js';
import { icon } from '../components/icons.js';
import { barChart, donutChart, lineChart } from '../components/charts.js';
import {
  demoBadge, emptyState, skeletonPage, statTile, statusChip,
} from '../components/ui.js';
import { APPLICATION_STATUS } from '../config/constants.js';
import { thaiDate, thaiDateTime, number } from '../utilities/format.js';
import { AnalyticsService } from '../services/analytics-service.js';
import { ApplicationService } from '../services/application-service.js';
import { AuthService } from '../services/auth-service.js';

export async function adminDashboardPage(ctx) {
  const session = AuthService.getSession();
  ctx.render(adminLayout({ content: skeletonPage({ admin: true }), active: 'dashboard', session, title: 'ภาพรวม' }));

  const [data, recent] = await Promise.all([
    AnalyticsService.getDashboard(),
    ApplicationService.listAdmin({}),
  ]);
  const { applications, activities, games, announcements } = data;
  const recentItems = recent.slice(0, 6);

  const statusSegments = Object.entries(applications.byStatus)
    .filter(([, value]) => value > 0)
    .map(([key, value]) => ({ label: APPLICATION_STATUS[key]?.label ?? key, value }));

  const content = html`
    <div class="admin-page">
      <section class="admin-hero">
        <div>
          <p class="eyebrow"><span class="eyebrow__line"></span>DASHBOARD · ${thaiDate(new Date())}</p>
          <h2>สวัสดี, ${session?.displayName || 'ผู้ดูแล'}<span class="dot-accent">.</span></h2>
          <p>ภาพรวมข้อมูล PPS ESPORTS ทั้งหมดคำนวณจาก IndexedDB ในเครื่องนี้</p>
        </div>
        <div class="admin-hero__actions">
          <a class="btn btn--primary btn--sm" href="#/admin/activities/new">${icon('plus', { size: 16 })} สร้างกิจกรรม</a>
          <a class="btn btn--ghost btn--sm" href="#/admin/applications">${icon('clipboard', { size: 16 })} ดูใบสมัคร</a>
        </div>
      </section>

      <section class="kpi-grid" aria-label="ตัวเลขสำคัญ">
        ${statTile({ label: 'กิจกรรมทั้งหมด', value: number(activities.total), hint: `เปิดรับ ${activities.open} · ปิดรับ ${activities.closed}`, iconName: 'trophy', tone: 'blue' })}
        ${statTile({ label: 'ใบสมัครทั้งหมด', value: number(applications.total), hint: `รายบุคคล ${applications.individuals} · ทีม ${applications.teams}`, iconName: 'clipboard', tone: 'pink' })}
        ${statTile({ label: 'รอตรวจสอบ', value: number(applications.pending + applications.reviewing), hint: `รอใหม่ ${applications.pending} · กำลังตรวจ ${applications.reviewing}`, iconName: 'clock', tone: 'amber' })}
        ${statTile({ label: 'ผ่านการคัดเลือก', value: number(applications.approved), hint: `ไม่ผ่าน ${applications.rejected} · สำรอง ${applications.waitlisted}`, iconName: 'checkCircle', tone: 'green' })}
      </section>

      <section class="mini-stats" aria-label="สถิติเพิ่มเติม">
        ${[
          { icon: 'zap', label: 'เปิดรับสมัคร', value: activities.open },
          { icon: 'lock', label: 'ปิดรับสมัคร', value: activities.closed },
          { icon: 'user', label: 'ผู้สมัครรายบุคคล', value: applications.individuals },
          { icon: 'users', label: 'ทีม', value: applications.teams },
          { icon: 'gamepad', label: 'เกมที่ใช้งาน', value: games.enabled },
          { icon: 'news', label: 'ประกาศเผยแพร่', value: announcements.published },
        ].map((item) => html`<div class="mini-stat">
          <span class="mini-stat__icon">${icon(item.icon, { size: 17 })}</span>
          <span class="mini-stat__label">${item.label}</span>
          <strong class="mini-stat__value">${number(item.value)}</strong>
        </div>`)}
      </section>

      <div class="admin-grid admin-grid--charts">
        <article class="panel">
          <header class="panel__head"><div><h3>ผู้สมัครตามกิจกรรม</h3><p>จำนวนใบสมัครต่อกิจกรรม</p></div>${icon('chart', { size: 18 })}</header>
          ${barChart(applications.byActivity.slice(0, 6), { emptyLabel: 'ยังไม่มีใบสมัคร' })}
        </article>

        <article class="panel">
          <header class="panel__head"><div><h3>สัดส่วนสถานะใบสมัคร</h3><p>ทุกสถานะในระบบ</p></div>${icon('target', { size: 18 })}</header>
          ${donutChart(statusSegments, { centerLabel: 'ใบสมัคร' })}
        </article>

        <article class="panel">
          <header class="panel__head"><div><h3>ผู้สมัครตามเกม</h3><p>แยกตามเกมของกิจกรรม</p></div>${icon('gamepad', { size: 18 })}</header>
          ${barChart(applications.byGame, { emptyLabel: 'ยังไม่มีข้อมูลเกม' })}
        </article>

        <article class="panel">
          <header class="panel__head"><div><h3>รายบุคคล / ทีม</h3><p>สัดส่วนประเภทการสมัคร</p></div>${icon('users', { size: 18 })}</header>
          ${donutChart([
            { label: 'รายบุคคล', value: applications.byType.individual },
            { label: 'ทีม', value: applications.byType.team },
          ], { centerLabel: 'ทั้งหมด' })}
        </article>

        <article class="panel panel--wide">
          <header class="panel__head"><div><h3>แนวโน้มการสมัคร</h3><p>14 วันล่าสุด · จำนวนใบสมัครต่อวัน</p></div><span class="panel__badge">LIVE DATA</span></header>
          ${lineChart(applications.trend, { label: 'แนวโน้มการสมัคร 14 วันล่าสุด' })}
        </article>

        <article class="panel panel--wide">
          <header class="panel__head">
            <div><h3>ใบสมัครล่าสุด</h3><p>6 รายการล่าสุดจากฐานข้อมูล</p></div>
            <a class="btn btn--ghost btn--sm" href="#/admin/applications">ดูทั้งหมด ${icon('arrowRight', { size: 15 })}</a>
          </header>
          ${recentItems.length ? html`<div class="table-wrap">
            <table class="data-table">
              <thead><tr><th>รหัส</th><th>ผู้สมัคร / ทีม</th><th>กิจกรรม</th><th>ประเภท</th><th>สถานะ</th><th>วันที่</th><th></th></tr></thead>
              <tbody>${recentItems.map((item) => html`<tr>
                <td><a class="mono-link" href="#/admin/applications/${item.id}">${item.code}</a>${demoBadge(item.isDemo)}</td>
                <td>${item.type === 'team' ? item.team?.name : [item.applicant?.firstName, item.applicant?.lastName].filter(Boolean).join(' ')}</td>
                <td class="cell-muted">${item.activityTitle}</td>
                <td>${item.type === 'team' ? 'ทีม' : 'รายบุคคล'}</td>
                <td>${statusChip(item.status)}</td>
                <td class="cell-muted">${thaiDateTime(item.submittedAt || item.createdAt)}</td>
                <td><a class="icon-btn" href="#/admin/applications/${item.id}" aria-label="ดูใบสมัคร ${item.code}">${icon('chevronRight', { size: 16 })}</a></td>
              </tr>`)}</tbody>
            </table>
          </div>` : emptyState({ icon: 'clipboard', title: 'ยังไม่มีใบสมัคร', message: 'เมื่อมีผู้สมัคร รายการจะแสดงที่นี่' })}
        </article>
      </div>
    </div>`;

  ctx.render(adminLayout({ content, active: 'dashboard', session, title: 'ภาพรวม' }));
}
