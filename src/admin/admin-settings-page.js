import { formValues, html, qs } from '../utilities/dom.js';
import { adminLayout } from '../layouts/admin-layout.js';
import { icon } from '../components/icons.js';
import { confirmDialog } from '../components/modal.js';
import { toast } from '../components/toast.js';
import {
  chip, notice, selectField, skeletonPage, switchField, textField, textareaField,
} from '../components/ui.js';
import { formatBytes, thaiDateTime } from '../utilities/format.js';
import { SettingsService, resolveLogoSrc } from '../services/settings-service.js';
import { AuthService } from '../services/auth-service.js';
import { BackupService } from '../services/backup-service.js';
import { AuditService } from '../services/audit-service.js';
import { MediaService } from '../services/media-service.js';
import { APP } from '../config/constants.js';
import { isFirebaseMode } from '../config/firebase-config.js';

const TABS = [
  { key: 'general', label: 'ทั่วไป', icon: 'settings' },
  { key: 'contact', label: 'ติดต่อ & โซเชียล', icon: 'mail' },
  { key: 'theme', label: 'ธีม', icon: 'spark' },
  { key: 'registration', label: 'การสมัคร', icon: 'clipboard' },
  { key: 'account', label: 'บัญชีผู้ดูแล', icon: 'user' },
  { key: 'system', label: 'ระบบ', icon: 'database' },
];

const ACCENTS = [
  { value: 'electric', label: 'Electric Blue', color: '#287BFF' },
  { value: 'neon', label: 'Neon Pink', color: '#FF3D9A' },
  { value: 'violet', label: 'Ultra Violet', color: '#7C5CFF' },
  { value: 'emerald', label: 'Emerald', color: '#22C55E' },
];

function logoUploader(logo) {
  return html`<div class="field">
    <span class="field__label">โลโก้เว็บไซต์</span>
    <div class="logo-uploader">
      <div class="logo-uploader__preview logo-uploader__preview--site" data-logo-preview>
        ${logo ? html`<img src="${logo}" alt="โลโก้เว็บไซต์">` : html`<span>${icon('image', { size: 26 })}</span>`}
      </div>
      <div class="logo-uploader__meta">
        <label class="btn btn--secondary btn--sm" for="site-logo-input">${icon('upload', { size: 15 })} เปลี่ยนโลโก้</label>
        <input id="site-logo-input" type="file" accept="image/*" hidden>
        <button class="btn btn--ghost btn--sm" type="button" data-remove-logo ${logo ? '' : 'hidden'}>${icon('trash', { size: 15 })} ลบ</button>
        <p class="hint">SVG / PNG เหมาะที่สุด · ไม่เกิน 2 MB</p>
      </div>
    </div>
  </div>`;
}

function tabGeneral(site) {
  return html`<form class="panel form-panel" data-settings-form="site">
    <header class="panel__head"><div><span class="panel__index">01</span><h3>ข้อมูลเว็บไซต์</h3><p>ชื่อแบรนด์ โรงเรียน และคำอธิบาย</p></div>${icon('settings', { size: 18 })}</header>
    <div class="form-grid">
      ${textField({ label: 'ชื่อเว็บไซต์', name: 'name', value: site.name, required: true, maxlength: 80 })}
      ${textField({ label: 'Tagline', name: 'tagline', value: site.tagline, maxlength: 80, placeholder: 'PLAY BEYOND LIMITS' })}
      ${textField({ label: 'ชื่อโรงเรียน', name: 'schoolName', value: site.schoolName, maxlength: 120 })}
    </div>
    ${textareaField({ label: 'คำอธิบายเว็บไซต์', name: 'description', value: site.description, rows: 3, maxlength: 400 })}
    ${logoUploader(site.logo)}
    <div class="form-actions">
      <button class="btn btn--primary" type="submit">${icon('save', { size: 16 })} บันทึกการตั้งค่า</button>
      <span class="hint">มีผลทันทีกับหน้าเว็บและเมนู</span>
    </div>
  </form>`;
}

function tabContact(site) {
  const social = site.socials ?? {};
  return html`<form class="panel form-panel" data-settings-form="site" data-contact-form>
    <header class="panel__head"><div><span class="panel__index">02</span><h3>ช่องทางติดต่อ</h3><p>แสดงใน Footer และหน้าติดต่อ</p></div>${icon('mail', { size: 18 })}</header>
    <div class="form-grid">
      ${textField({ label: 'อีเมล', name: 'contactEmail', type: 'email', value: site.contactEmail, placeholder: 'contact@example.com' })}
      ${textField({ label: 'เบอร์โทรศัพท์', name: 'contactPhone', type: 'tel', value: site.contactPhone, placeholder: '0x-xxx-xxxx' })}
    </div>
    ${textField({ label: 'ที่อยู่', name: 'address', value: site.address, maxlength: 200 })}
    <div class="form-subhead"><h4>${icon('external', { size: 16 })} ลิงก์โซเชียลมีเดีย</h4><p>เว้นว่างได้หากไม่ใช้งาน</p></div>
    <div class="form-grid">
      ${textField({ label: 'Facebook', name: 'social_facebook', value: social.facebook ?? '', placeholder: 'https://facebook.com/...' })}
      ${textField({ label: 'Instagram', name: 'social_instagram', value: social.instagram ?? '', placeholder: 'https://instagram.com/...' })}
      ${textField({ label: 'YouTube', name: 'social_youtube', value: social.youtube ?? '', placeholder: 'https://youtube.com/...' })}
      ${textField({ label: 'TikTok', name: 'social_tiktok', value: social.tiktok ?? '', placeholder: 'https://tiktok.com/...' })}
      ${textField({ label: 'Discord', name: 'social_discord', value: social.discord ?? '', placeholder: 'https://discord.gg/...' })}
    </div>
    <div class="form-actions"><button class="btn btn--primary" type="submit">${icon('save', { size: 16 })} บันทึกช่องทางติดต่อ</button></div>
  </form>`;
}

function tabTheme(theme) {
  return html`<form class="panel form-panel" data-settings-form="theme">
    <header class="panel__head"><div><span class="panel__index">03</span><h3>ธีมและสีหลัก</h3><p>ปรับสีเน้นของทั้งระบบ</p></div>${icon('spark', { size: 18 })}</header>
    <div class="field">
      <span class="field__label">สีเน้น (Accent)</span>
      <div class="accent-grid">
        ${ACCENTS.map((accent) => html`<label class="accent-option">
          <input type="radio" name="accent" value="${accent.value}" ${theme.accent === accent.value ? 'checked' : ''}>
          <span class="accent-option__swatch" style="--swatch:${accent.color}"></span>
          <span class="accent-option__label">${accent.label}</span>
          <span class="accent-option__check">${icon('check', { size: 13 })}</span>
        </label>`)}
      </div>
    </div>
    ${switchField({ label: 'เปิดเอฟเฟกต์เรืองแสง (Glow Effects)', name: 'glow', checked: theme.glow !== false, help: 'ปิดได้หากอุปกรณ์แสดงผลช้า' })}
    <div class="theme-preview">
      <span class="theme-preview__label">ตัวอย่าง</span>
      <div class="theme-preview__row"><span class="btn btn--primary btn--sm">ปุ่มหลัก</span><span class="chip chip--accent">CHIP</span><span class="text-gradient">ข้อความไล่สี</span></div>
    </div>
    <div class="form-actions"><button class="btn btn--primary" type="submit">${icon('save', { size: 16 })} บันทึกธีม</button></div>
  </form>`;
}

function tabRegistration(registration) {
  return html`<form class="panel form-panel" data-settings-form="registration">
    <header class="panel__head"><div><span class="panel__index">04</span><h3>ค่าการสมัคร</h3><p>ค่าเริ่มต้นเมื่อสร้างกิจกรรมใหม่</p></div>${icon('clipboard', { size: 18 })}</header>
    <div class="form-grid">
      ${textField({ label: 'จำนวนรับเริ่มต้น (ว่าง = ไม่จำกัด)', name: 'defaultLimit', type: 'number', min: 0, step: 1, value: registration.defaultLimit ?? '' })}
      ${textField({ label: 'ตัวสำรองเริ่มต้นต่อทีม', name: 'defaultMaxSubstitutes', type: 'number', min: 0, max: 10, value: registration.defaultMaxSubstitutes ?? 1 })}
    </div>
    ${selectField({
      label: 'ขอบเขตการตรวจสอบการสมัครซ้ำ', name: 'duplicateScope', value: registration.duplicateScope,
      options: [
        { value: 'activity', label: 'ภายในกิจกรรมเดียวกัน (แนะนำ)' },
        { value: 'global', label: 'ทั้งระบบ (นักเรียน 1 คนสมัครได้ครั้งเดียว)' },
      ],
      help: 'การตรวจสอบใช้เลขประจำตัวนักเรียนของสมาชิกทุกคนในใบสมัคร',
    })}
    ${switchField({ label: 'เปิดรับสมัครทันทีเมื่อสร้างกิจกรรมใหม่', name: 'autoOpenOnCreate', checked: registration.autoOpenOnCreate !== false })}
    <div class="form-actions"><button class="btn btn--primary" type="submit">${icon('save', { size: 16 })} บันทึกค่าการสมัคร</button></div>
  </form>`;
}

function tabAccount(admin, session, online = false) {
  return html`<div class="settings-stack">
    <form class="panel form-panel" data-profile-form>
      <header class="panel__head"><div><span class="panel__index">05</span><h3>โปรไฟล์ผู้ดูแล</h3><p>ชื่อที่แสดงและบัญชีผู้ใช้</p></div>${icon('user', { size: 18 })}</header>
      <div class="form-grid">
        ${textField({ label: 'ชื่อที่แสดง', name: 'displayName', value: admin?.displayName ?? session?.displayName ?? '', required: true, maxlength: 80 })}
        ${textField({
          label: 'ชื่อผู้ใช้', name: 'username', value: admin?.username ?? session?.username ?? '',
          required: true, maxlength: online ? 120 : 32, disabled: online,
          help: online ? 'ชื่อผู้ใช้สำหรับเข้าสู่ระบบ (จัดการผ่าน Firebase Authentication)' : '',
        })}
      </div>
      <div class="form-actions"><button class="btn btn--primary" type="submit">${icon('save', { size: 16 })} บันทึกโปรไฟล์</button>
        <span class="hint">เข้าสู่ระบบล่าสุด: ${admin?.lastLoginAt ? thaiDateTime(admin.lastLoginAt) : 'ยังไม่มีข้อมูล'}</span>
      </div>
    </form>

    <form class="panel form-panel" data-password-form>
      <header class="panel__head"><div><span class="panel__index">06</span><h3>เปลี่ยน PIN / รหัสผ่าน</h3><p>PIN ตัวเลข 6 หลักขึ้นไป หรือรหัสผ่าน 8 ตัวอักษร</p></div>${icon('lock', { size: 18 })}</header>
      ${textField({ label: 'PIN ปัจจุบัน', name: 'currentPassword', type: 'password', required: true, autocomplete: 'current-password' })}
      <div class="form-grid">
        ${textField({ label: 'PIN ใหม่', name: 'newPassword', type: 'password', required: true, autocomplete: 'new-password' })}
        ${textField({ label: 'ยืนยัน PIN ใหม่', name: 'confirmPassword', type: 'password', required: true, autocomplete: 'new-password' })}
      </div>
      ${online
        ? notice('info', 'Firebase Authentication', 'รหัสผ่านถูกจัดการโดย Firebase Authentication และจะถูกเปลี่ยนทั้งบัญชี')
        : notice('warning', 'Local Authentication', 'PIN/รหัสผ่านถูกแฮชด้วย PBKDF2-SHA256 แต่ข้อมูลทั้งหมดอยู่ในเบราว์เซอร์เครื่องนี้ ใครที่เข้าถึงโปรไฟล์เบราว์เซอร์ได้ก็อาจเข้าถึงข้อมูลได้')}
      <div class="form-actions"><button class="btn btn--primary" type="submit">${icon('key', { size: 16 })} เปลี่ยน PIN</button></div>
    </form>
  </div>`;
}

function tabSystem(system, storage, logs, online = false) {
  const usage = storage?.usage ?? 0;
  const quota = storage?.quota ?? 0;
  const pct = quota ? Math.min(100, Math.round((usage / quota) * 100)) : 0;
  return html`<div class="settings-stack">
    <section class="panel form-panel">
      <header class="panel__head"><div><span class="panel__index">08</span><h3>ระบบและพื้นที่จัดเก็บ</h3><p>${online ? 'โหมดออนไลน์ · ข้อมูลหลักอยู่ใน Firestore' : 'ข้อมูลทำงานใน IndexedDB ของเบราว์เซอร์นี้'}</p></div>${icon('database', { size: 18 })}</header>
      <div class="system-grid">
        <div class="system-item"><span>เวอร์ชันแอป</span><strong>v${APP.version}</strong></div>
        <div class="system-item"><span>โครงสร้างฐานข้อมูล</span><strong>schema v${APP.schemaVersion}</strong></div>
        <div class="system-item"><span>ติดตั้งเมื่อ</span><strong>${system.installedAt ? thaiDateTime(system.installedAt) : 'ไม่ทราบ'}</strong></div>
        ${online ? '' : html`<div class="system-item"><span>พื้นที่ใช้งาน</span><strong>${formatBytes(usage)}${quota ? ` / ${formatBytes(quota)}` : ''}</strong></div>`}
      </div>
      ${quota && !online ? html`<div class="progress-wrap"><div class="progress"><span style="width:${pct}%"></span></div><p class="hint">ใช้พื้นที่ประมาณ ${pct}% ของโควตาที่เบราว์เซอร์อนุญาต</p></div>` : ''}
      <div class="settings-actions">
        ${online ? '' : html`<button class="btn btn--secondary btn--sm" type="button" data-persist-storage>${icon('shield', { size: 15 })} ขอพื้นที่จัดเก็บแบบถาวร</button>`}
        <a class="btn btn--ghost btn--sm" href="#/admin/backup">${icon('database', { size: 15 })} ไปหน้าสำรองข้อมูล</a>
      </div>
      ${online
        ? notice('info', 'โหมดออนไลน์', 'ข้อมูลกิจกรรม ใบสมัคร และการตั้งค่าอยู่ใน Firestore · ใช้ Firestore managed export สำหรับสำรองข้อมูล')
        : html`<div class="danger-row">
          <div><strong>ล้างข้อมูลทั้งหมด</strong><p>ลบกิจกรรม ใบสมัคร ประกาศ เกม และการตั้งค่า · เก็บบัญชีผู้ดูแลไว้</p></div>
          <button class="btn btn--danger btn--sm" type="button" data-clear-all>${icon('alert', { size: 15 })} ล้างข้อมูลทั้งหมด</button>
        </div>`}
    </section>

    <section class="panel">
      <header class="panel__head"><div><h3>บันทึกการใช้งานล่าสุด</h3><p>Audit Log ของผู้ดูแล</p></div>${icon('clock', { size: 18 })}</header>
      ${logs.length ? html`<ul class="audit-list">
        ${logs.map((log) => html`<li><span class="audit-list__dot"></span><div><strong>${log.summary || log.action}</strong><span>${thaiDateTime(log.createdAt)} · ${log.actorName}</span></div></li>`)}
      </ul>` : html`<p class="muted">ยังไม่มีบันทึกการใช้งาน</p>`}
    </section>
  </div>`;
}

export async function adminSettingsPage(ctx) {
  const session = AuthService.getSession();
  const online = isFirebaseMode();
  ctx.render(adminLayout({ content: skeletonPage({ admin: true }), active: 'settings', session, title: 'ตั้งค่า' }));

  const requestedTab = ctx.query?.tab;
  const tab = TABS.some((item) => item.key === requestedTab) ? requestedTab : 'general';
  const [site, theme, registration, system, auth, storage, logs] = await Promise.all([
    SettingsService.get('site'),
    SettingsService.get('theme'),
    SettingsService.get('registration'),
    SettingsService.get('system'),
    AuthService.requireSession(),
    BackupService.getStorageEstimate(),
    AuditService.recent(10),
  ]);

  const content = html`<div class="admin-page" data-admin-settings>
    <div class="admin-page__top">
      <div>
        <p class="eyebrow"><span class="eyebrow__line"></span>SYSTEM SETTINGS</p>
        <h2>ตั้งค่าระบบ</h2>
        <p>ปรับแต่งเว็บไซต์ การสมัคร และบัญชีผู้ดูแล</p>
      </div>
      ${chip(online ? 'FIREBASE ONLINE' : 'LOCAL STORAGE', 'accent', { iconName: online ? 'zap' : 'database' })}
    </div>

    <div class="settings-layout">
      <nav class="settings-tabs" aria-label="หมวดการตั้งค่า">
        ${TABS.map((item) => html`<a class="settings-tabs__item ${tab === item.key ? 'is-active' : ''}" href="#/admin/settings?tab=${item.key}">
          ${icon(item.icon, { size: 17 })}<span>${item.label}</span>
        </a>`)}
      </nav>

      <div class="settings-panel">
        ${tab === 'general' ? tabGeneral(site) : ''}
        ${tab === 'contact' ? tabContact(site) : ''}
        ${tab === 'theme' ? tabTheme(theme) : ''}
        ${tab === 'registration' ? tabRegistration(registration) : ''}
        ${tab === 'account' ? tabAccount(auth?.admin, session, online) : ''}
        ${tab === 'system' ? tabSystem(system, storage, logs, online) : ''}
      </div>
    </div>
  </div>`;

  ctx.render(adminLayout({ content, active: 'settings', session, title: 'ตั้งค่า' }));

  /* ------------------------------ general ------------------------------ */
  let logoValue = resolveLogoSrc(site);
  const logoPreview = qs('[data-logo-preview]');
  const refreshLogo = () => {
    if (logoPreview) {
      logoPreview.innerHTML = logoValue
        ? html`<img src="${logoValue}" alt="โลโก้เว็บไซต์">`.value
        : html`<span>${icon('image', { size: 26 })}</span>`.value;
    }
    const remove = qs('[data-remove-logo]');
    if (remove) remove.hidden = !logoValue;
  };

  qs('#site-logo-input')?.addEventListener('change', async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      logoValue = await MediaService.uploadImage(file, { folder: 'brand' });
      refreshLogo();
    } catch (error) {
      toast.error(error.message);
    } finally {
      event.target.value = '';
    }
  });
  qs('[data-remove-logo]')?.addEventListener('click', () => {
    logoValue = 'assets/team-logo-512.png';
    refreshLogo();
  });

  const saveSettings = async (form, section, patchFn) => {
    const button = form.querySelector('[type="submit"]');
    button.disabled = true;
    try {
      const values = formValues(form);
      await SettingsService.update(section, patchFn(values, form));
      await AuditService.log('settings.updated', {
        entityType: 'settings',
        entityId: section,
        summary: `อัปเดตการตั้งค่า: ${section}`,
      });
      SettingsService.applyTheme();
      toast.success('บันทึกการตั้งค่าแล้ว');
      ctx.navigate(`/admin/settings?tab=${tab}`, { replace: true });
    } catch (error) {
      toast.error(error.message);
      button.disabled = false;
    }
  };

  const siteForm = qs('[data-settings-form="site"]:not([data-contact-form])');
  siteForm?.addEventListener('submit', (event) => {
    event.preventDefault();
    saveSettings(siteForm, 'site', (values) => ({
      name: values.name,
      tagline: values.tagline,
      schoolName: values.schoolName,
      description: values.description,
      logo: logoValue,
    }));
  });

  /* ------------------------------ contact ------------------------------ */
  const contactForm = qs('[data-contact-form]');
  contactForm?.addEventListener('submit', (event) => {
    event.preventDefault();
    saveSettings(contactForm, 'site', (values) => ({
      contactEmail: values.contactEmail,
      contactPhone: values.contactPhone,
      address: values.address,
      socials: {
        facebook: values.social_facebook,
        instagram: values.social_instagram,
        youtube: values.social_youtube,
        tiktok: values.social_tiktok,
        discord: values.social_discord,
      },
    }));
  });

  /* ------------------------------- theme ------------------------------- */
  const themeForm = qs('[data-settings-form="theme"]');
  themeForm?.addEventListener('submit', (event) => {
    event.preventDefault();
    saveSettings(themeForm, 'theme', (values, form) => ({
      accent: form.querySelector('[name="accent"]:checked')?.value || 'electric',
      glow: form.querySelector('[name="glow"]').checked,
    }));
  });

  /* ---------------------------- registration --------------------------- */
  const registrationForm = qs('[data-settings-form="registration"]');
  registrationForm?.addEventListener('submit', (event) => {
    event.preventDefault();
    saveSettings(registrationForm, 'registration', (values, form) => ({
      defaultLimit: values.defaultLimit === '' ? null : Number(values.defaultLimit),
      defaultMaxSubstitutes: Number(values.defaultMaxSubstitutes) || 0,
      duplicateScope: values.duplicateScope,
      autoOpenOnCreate: form.querySelector('[name="autoOpenOnCreate"]').checked,
    }));
  });

  /* ------------------------------- account ----------------------------- */
  const profileForm = qs('[data-profile-form]');
  profileForm?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = profileForm.querySelector('[type="submit"]');
    button.disabled = true;
    try {
      const values = formValues(profileForm);
      await AuthService.updateProfile({ displayName: values.displayName, username: values.username });
      toast.success('อัปเดตโปรไฟล์แล้ว');
      ctx.navigate(`/admin/settings?tab=account`, { replace: true });
    } catch (error) {
      toast.error(error.message);
      button.disabled = false;
    }
  });

  const passwordForm = qs('[data-password-form]');
  passwordForm?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = passwordForm.querySelector('[type="submit"]');
    button.disabled = true;
    try {
      const values = formValues(passwordForm);
      await AuthService.changePassword(values.currentPassword, values.newPassword, values.confirmPassword);
      toast.success('เปลี่ยนรหัสผ่านแล้ว');
      passwordForm.reset();
    } catch (error) {
      toast.error(error.message);
    } finally {
      button.disabled = false;
    }
  });

  /* ------------------------------- system ------------------------------ */
  qs('[data-persist-storage]')?.addEventListener('click', async () => {
    const granted = await BackupService.requestPersistence();
    if (granted) toast.success('ได้รับพื้นที่จัดเก็บแบบถาวรแล้ว');
    else toast.warning('เบราว์เซอร์ยังไม่อนุญาตพื้นที่จัดเก็บถาวร (อาจขึ้นกับนโยบายของเบราว์เซอร์)');
  });

  qs('[data-clear-all]')?.addEventListener('click', async () => {
    const ok = await confirmDialog({
      title: 'ล้างข้อมูลทั้งหมด',
      message: 'ต้องการลบกิจกรรม ใบสมัคร ประกาศ เกม และการตั้งค่าทั้งหมดหรือไม่? บัญชีผู้ดูแลจะยังอยู่ แต่ข้อมูลอื่นจะหายถาวร แนะนำให้สำรองข้อมูลก่อน',
      confirmLabel: 'ล้างข้อมูลทั้งหมด',
      danger: true,
    });
    if (!ok) return;
    try {
      await BackupService.clearAllData();
      toast.success('ล้างข้อมูลแล้ว');
      ctx.navigate('/admin', { replace: true });
    } catch (error) {
      toast.error(error.message);
    }
  });
}
