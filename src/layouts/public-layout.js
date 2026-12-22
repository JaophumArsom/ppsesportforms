import { html, raw } from '../utilities/dom.js';
import { icon } from '../components/icons.js';
import { socialLinks } from '../components/ui.js';
import { SettingsService, resolveLogoSrc } from '../services/settings-service.js';

const NAV_ITEMS = Object.freeze([
  { href: '#/', label: 'หน้าแรก', key: 'home' },
  { href: '#/activities', label: 'กิจกรรม', key: 'activities' },
  { href: '#/track', label: 'ติดตามใบสมัคร', key: 'track' },
]);

function brandText(site) {
  const parts = String(site.name || 'PPS ESPORTS').trim().split(/\s+/).filter(Boolean);
  const first = parts.shift() || 'PPS';
  const rest = parts.join(' ') || 'ESPORTS';
  return html`<span class="brand__text"><strong>${first}</strong><span>${rest}</span></span>`;
}

function activeFromPath() {
  const path = (location.hash.replace(/^#/, '') || '/').split('?')[0];
  if (path === '/' || path === '') return 'home';
  if (path.startsWith('/activities')) return 'activities';
  if (path.startsWith('/track')) return 'track';
  if (path.startsWith('/announcements')) return 'announcements';
  return '';
}

export function publicLayout({ content, active = '', title = '', description = '' }) {
  const site = SettingsService.getSync('site');
  const activeKey = activeFromPath() || active;
  const socials = site.socials ?? {};
  const hasSocials = Object.values(socials).some(Boolean);
  document.title = title ? `${title} · ${site.name}` : `ระบบสมัครร่วมกิจกรรม · ${site.name}`;
  const metaDescription = document.querySelector('meta[name="description"]');
  if (metaDescription && description) metaDescription.setAttribute('content', description);

  return html`<div class="site-shell">
    <a class="skip-link" href="#main-content">ข้ามไปยังเนื้อหาหลัก</a>
    <header class="site-header" data-site-header>
      <div class="container site-header__inner">
        <a class="brand" href="#/" aria-label="${site.name} หน้าแรก">
          <img class="brand__mark" src="${resolveLogoSrc(site)}" alt="" width="40" height="40">
          ${brandText(site)}
        </a>
        <nav class="site-nav" id="site-nav" aria-label="เมนูหลัก">
          ${NAV_ITEMS.map((item) => html`<a href="${item.href}" class="site-nav__link ${activeKey === item.key ? 'is-active' : ''}" ${activeKey === item.key ? raw('aria-current="page"') : ''}>${item.label}</a>`)}
        </nav>
        <div class="site-header__actions">
          <a class="btn btn--primary btn--sm nav-cta" href="#/activities">สมัครกิจกรรม</a>
          <button class="icon-btn site-menu-btn" type="button" data-menu-toggle aria-label="เปิดเมนู" aria-expanded="false" aria-controls="site-nav">${icon('menu')}</button>
        </div>
      </div>
    </header>

    <main id="main-content" class="site-main">${content}</main>

    <footer class="site-footer">
      <div class="container footer-main">
        <div class="footer-brand">
          <a class="brand" href="#/">
            <img class="brand__mark" src="${resolveLogoSrc(site)}" alt="" width="40" height="40">
            ${brandText(site)}
          </a>
          <p>${site.description}</p>
        </div>

        <nav class="footer-nav" aria-label="ลิงก์ส่วนท้าย">
          <h3>เมนู</h3>
          <a href="#/">หน้าแรก</a>
          <a href="#/activities">กิจกรรม</a>
          <a href="#/track">ติดตามใบสมัคร</a>
        </nav>

        <div class="footer-contact">
          <h3>ติดต่อ</h3>
          ${site.contactEmail ? html`<a href="mailto:${site.contactEmail}">${icon('mail', { size: 14 })}<span>${site.contactEmail}</span></a>` : ''}
          ${site.contactPhone ? html`<a href="tel:${site.contactPhone}">${icon('phone', { size: 14 })}<span>${site.contactPhone}</span></a>` : ''}
          ${site.address ? html`<span>${icon('mapPin', { size: 14 })}<span>${site.address}</span></span>` : ''}
          ${site.schoolName ? html`<span>${icon('school', { size: 14 })}<span>${site.schoolName}</span></span>` : ''}
          ${hasSocials ? html`<div class="footer-social">
            <span class="footer-social__label">โซเชียล</span>
            ${socialLinks(socials)}
          </div>` : ''}
        </div>
      </div>
      <div class="container footer-copy">
        <span>© ${new Date().getFullYear() + 543} PPS ESPORTS</span>
      </div>
    </footer>
  </div>`;
}
