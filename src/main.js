import { html, mount, copyText } from './utilities/dom.js';
import { Router } from './utilities/router.js';
import { routes } from './config/routes.js';
import { SettingsService } from './services/settings-service.js';
import { AuthService } from './services/auth-service.js';
import { bootstrapData } from './database/seed.js';
import { isFirebaseMode } from './config/firebase-config.js';
import { bindNetworkStatus } from './components/ui.js';
import { icon } from './components/icons.js';
import { confirmDialog } from './components/modal.js';
import { toast } from './components/toast.js';

function renderFatal(error) {
  const app = document.getElementById('app');
  if (!app) return;
  mount(app, html`<div class="fatal-screen">
    <div class="fatal-card">
      <img src="assets/team-logo-512.png" alt="" width="56" height="56">
      <p class="eyebrow">SYSTEM ERROR</p>
      <h1>ไม่สามารถเริ่มต้นระบบได้</h1>
      <p>${error?.message || 'เกิดข้อผิดพลาดที่ไม่คาดคิด'}</p>
      <ul>
        <li>ตรวจสอบว่าเปิดผ่าน Local Web Server (http://localhost) ไม่ใช่การเปิดไฟล์โดยตรง</li>
        <li>ตรวจสอบว่าเบราว์เซอร์อนุญาต IndexedDB และ JavaScript</li>
        <li>ลองรีเฟรชหน้าหรือเปลี่ยนเบราว์เซอร์</li>
      </ul>
      <button class="btn btn--primary" type="button" data-reload>${icon('refresh', { size: 16 })} ลองโหลดใหม่</button>
    </div>
  </div>`);
  app.querySelector('[data-reload]')?.addEventListener('click', () => window.location.reload());
}

function closeSiteNav() {
  const header = document.querySelector('.site-header');
  if (!header) return;
  header.classList.remove('is-nav-open');
  header.querySelector('[data-menu-toggle]')?.setAttribute('aria-expanded', 'false');
}

function closeAdminNav() {
  const shell = document.querySelector('.admin-shell');
  if (!shell) return;
  shell.classList.remove('is-menu-open');
  shell.querySelector('[data-admin-menu-toggle]')?.setAttribute('aria-expanded', 'false');
}

function bindImageFallbacks() {
  document.addEventListener('error', (event) => {
    const img = event.target;
    if (!(img instanceof HTMLImageElement)) return;
    if (img.dataset.fallbackApplied === 'true') return;
    const isBrand = img.classList.contains('brand__mark')
      || img.classList.contains('boot-mark')
      || Boolean(img.closest('.admin-brand, .auth-art__brand'));
    if (!isBrand) return;
    img.dataset.fallbackApplied = 'true';
    img.src = 'assets/team-logo-512.png';
  }, true);
}

function bindGlobalActions() {
  document.addEventListener('click', async (event) => {
    const menuToggle = event.target.closest('[data-menu-toggle]');
    if (menuToggle) {
      const header = menuToggle.closest('.site-header');
      const open = header?.classList.toggle('is-nav-open');
      menuToggle.setAttribute('aria-expanded', String(Boolean(open)));
    }

    if (event.target.closest('.site-nav__link')) closeSiteNav();

    const adminToggle = event.target.closest('[data-admin-menu-toggle]');
    if (adminToggle) {
      const shell = document.querySelector('.admin-shell');
      const open = shell?.classList.toggle('is-menu-open');
      adminToggle.setAttribute('aria-expanded', String(Boolean(open)));
    }

    if (event.target.closest('[data-admin-overlay]')) closeAdminNav();

    const logoutButton = event.target.closest('[data-admin-logout]');
    if (logoutButton) {
      event.preventDefault();
      const ok = await confirmDialog({
        title: 'ออกจากระบบ',
        message: 'ต้องการออกจากระบบผู้ดูแลหรือไม่?',
        confirmLabel: 'ออกจากระบบ',
      });
      if (!ok) return;
      await AuthService.logout();
      toast.info('ออกจากระบบแล้ว');
      window.location.hash = '#/admin/login';
    }

    const copyButton = event.target.closest('[data-copy]');
    if (copyButton) {
      const ok = await copyText(copyButton.getAttribute('data-copy') ?? '');
      if (ok) toast.success('คัดลอกไปยังคลิปบอร์ดแล้ว');
      else toast.error('คัดลอกไม่สำเร็จ กรุณาคัดลอกด้วยตนเอง');
    }
  });

  window.addEventListener('hashchange', () => {
    closeSiteNav();
    closeAdminNav();
    // A route change should never leave a modal floating over the new page.
    document.querySelectorAll('#modal-root dialog[open]').forEach((dialog) => {
      dialog.close();
      dialog.remove();
    });
  });
}

async function registerServiceWorker() {
  if (!('serviceWorker' in navigator)) return;
  if (location.protocol === 'file:') {
    console.info('[PPS] Service Worker ต้องเปิดผ่าน localhost หรือ HTTPS');
    return;
  }
  try {
    await navigator.serviceWorker.register('./sw.js', { scope: './' });
  } catch (error) {
    console.warn('[PPS] Service Worker registration failed', error);
  }
}

function withTimeout(promise, ms, message) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error(message)), ms)),
  ]);
}

async function boot() {
  SettingsService.applyCachedTheme();
  try {
    if (isFirebaseMode()) {
      const { installFirebase } = await import('./firebase/install.js');
      await withTimeout(
        installFirebase(),
        15000,
        'ไม่สามารถเชื่อมต่อ Firebase ได้ กรุณาตรวจสอบอินเทอร์เน็ตและการตั้งค่า Firestore ใน Firebase Console',
      );
      try {
        await withTimeout(SettingsService.preload(), 8000, 'Firestore settings timeout');
      } catch (error) {
        // Firestore may be temporarily unreachable; boot with defaults and
        // let the onSnapshot listeners refresh settings once it reconnects.
        console.warn('[PPS boot] Firestore settings unavailable, retrying via live sync', error);
      }
    } else {
      await SettingsService.preload();
      await bootstrapData();
      await SettingsService.preload();
    }
    SettingsService.applyTheme();
    bindNetworkStatus();
    bindImageFallbacks();
    bindGlobalActions();

    const router = new Router({ routes, outlet: document.getElementById('app') });
    window.__ppsRouter = router;
    await withTimeout(router.start(), 15000, 'ไม่สามารถโหลดข้อมูลจาก Firestore ได้ กรุณาตรวจสอบการเชื่อมต่อและ rules');
    registerServiceWorker();
    document.body.classList.add('app-ready');
  } catch (error) {
    console.error('[PPS boot]', error);
    renderFatal(error);
  }
}

boot();
