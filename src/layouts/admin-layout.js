import { html, raw } from '../utilities/dom.js';
import { icon } from '../components/icons.js';
import { avatar, networkStatus } from '../components/ui.js';
import { SettingsService, resolveLogoSrc } from '../services/settings-service.js';
import { APP } from '../config/constants.js';
import { isFirebaseMode } from '../config/firebase-config.js';

const NAV_GROUPS = Object.freeze([
  {
    label: 'จัดการ',
    items: [
      { key: 'dashboard', href: '#/admin', label: 'ภาพรวม', iconName: 'grid' },
      { key: 'applications', href: '#/admin/applications', label: 'ใบสมัคร', iconName: 'clipboard' },
      { key: 'activities', href: '#/admin/activities', label: 'กิจกรรม', iconName: 'trophy' },
      { key: 'games', href: '#/admin/games', label: 'เกม', iconName: 'gamepad' },
      { key: 'announcements', href: '#/admin/announcements', label: 'ประกาศ', iconName: 'news' },
    ],
  },
  {
    label: 'ระบบ',
    items: [
      { key: 'settings', href: '#/admin/settings', label: 'ตั้งค่า', iconName: 'settings' },
      { key: 'backup', href: '#/admin/backup', label: 'สำรองข้อมูล', iconName: 'database' },
    ],
  },
]);

export function adminLayout({ content, active = 'dashboard', session = null, title = 'ภาพรวม', subtitle = '' }) {
  const site = SettingsService.getSync('site');
  document.title = `${title} · ADMIN · ${site.name}`;
  const displayName = session?.displayName || session?.username || 'ผู้ดูแล';

  return html`<div class="admin-shell">
    <a class="skip-link" href="#main-content">ข้ามไปยังเนื้อหาหลัก</a>
    <aside class="admin-sidebar" id="admin-sidebar" aria-label="เมนูผู้ดูแล">
      <a class="admin-brand" href="#/admin">
        <img src="${resolveLogoSrc(site)}" alt="" width="34" height="34">
        <span><strong>PPS</strong><span>ADMIN CONSOLE</span></span>
      </a>
      <nav class="admin-nav">
        ${NAV_GROUPS.map((group) => html`<div class="admin-nav__group">
          <p class="admin-nav__label">${group.label}</p>
          ${group.items.map((item) => html`<a href="${item.href}" class="admin-nav__link ${active === item.key ? 'is-active' : ''}" ${active === item.key ? raw('aria-current="page"') : ''}>
            ${icon(item.iconName, { size: 18 })}<span>${item.label}</span>
          </a>`)}
        </div>`)}
      </nav>
      <div class="admin-user">
        ${avatar(displayName)}
        <div class="admin-user__info">
          <strong>${displayName}</strong>
          <span>@${session?.username ?? 'admin'}</span>
        </div>
        <a class="icon-btn" href="#/admin/settings" aria-label="ตั้งค่าโปรไฟล์" title="โปรไฟล์">${icon('user', { size: 17 })}</a>
        <button class="icon-btn" type="button" data-admin-logout aria-label="ออกจากระบบ" title="ออกจากระบบ">${icon('logout', { size: 17 })}</button>
      </div>
    </aside>
    <button class="admin-overlay" type="button" data-admin-overlay aria-label="ปิดเมนู" tabindex="-1"></button>

    <div class="admin-main">
      <header class="admin-topbar">
        <button class="icon-btn admin-menu-btn" type="button" data-admin-menu-toggle aria-label="เปิดเมนู" aria-expanded="false" aria-controls="admin-sidebar">${icon('menu')}</button>
        <div class="admin-topbar__title">
          <span class="admin-topbar__crumb">ADMIN / ${title.toUpperCase()}</span>
          <h1>${title}</h1>
          ${subtitle ? html`<p>${subtitle}</p>` : ''}
        </div>
        <div class="admin-topbar__actions">
          ${networkStatus()}
          <a class="btn btn--ghost btn--sm admin-topbar__site" href="#/">${icon('external', { size: 15 })}<span>ดูเว็บไซต์</span></a>
          <button class="btn btn--ghost btn--sm" type="button" data-admin-logout>${icon('logout', { size: 15 })}<span>ออกจากระบบ</span></button>
        </div>
      </header>
      <main id="main-content" class="admin-content">${content}</main>
      <footer class="admin-footer">
        <span>${isFirebaseMode() ? 'PPS ESPORTS ONLINE · REALTIME' : `PPS ESPORTS LOCAL · v${APP.version}`}</span>
        <span>${isFirebaseMode() ? 'ข้อมูลซิงก์แบบเรียลไทม์ทุกเครื่องผ่าน Cloud Firestore' : 'ข้อมูลจัดเก็บใน IndexedDB ของเบราว์เซอร์เครื่องนี้'}</span>
      </footer>
    </div>
  </div>`;
}
