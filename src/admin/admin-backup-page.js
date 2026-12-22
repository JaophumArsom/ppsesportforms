import { downloadBlob, html, qs } from '../utilities/dom.js';
import { adminLayout } from '../layouts/admin-layout.js';
import { icon } from '../components/icons.js';
import { confirmDialog } from '../components/modal.js';
import { toast } from '../components/toast.js';
import {
  chip, notice, skeletonPage, switchField,
} from '../components/ui.js';
import { dateKey, formatBytes, thaiDateTime } from '../utilities/format.js';
import { BackupService } from '../services/backup-service.js';
import { SettingsService } from '../services/settings-service.js';
import { ActivityService } from '../services/activity-service.js';
import { ApplicationService } from '../services/application-service.js';
import { GameService } from '../services/game-service.js';
import { AnnouncementService } from '../services/announcement-service.js';
import { AuthService } from '../services/auth-service.js';
import { firebaseConfig, isFirebaseMode } from '../config/firebase-config.js';

const MAX_IMPORT_BYTES = 25 * 1024 * 1024;

function previewMarkup(validation, payload) {
  return html`<div class="import-preview__inner">
    <div class="import-preview__head">
      ${validation.ok ? chip('ไฟล์ถูกต้อง', 'success', { iconName: 'checkCircle' }) : chip('ไฟล์ไม่ถูกต้อง', 'danger', { iconName: 'xCircle' })}
      <span class="cell-muted">schema v${validation.meta?.schemaVersion ?? '?'} · ${validation.meta?.exportedAt ? thaiDateTime(validation.meta.exportedAt) : 'ไม่ทราบวันที่ส่งออก'}</span>
    </div>

    <div class="import-counts">
      ${Object.entries(validation.counts).map(([name, count]) => html`<div><strong>${count}</strong><span>${name}</span></div>`)}
    </div>

    ${validation.errors.length ? html`<div class="import-errors"><strong>${icon('xCircle', { size: 16 })} พบข้อผิดพลาด</strong><ul>${validation.errors.map((error) => html`<li>${error}</li>`)}</ul></div>` : ''}
    ${validation.warnings.length ? html`<div class="import-warnings"><strong>${icon('alert', { size: 16 })} คำเตือน</strong><ul>${validation.warnings.map((warning) => html`<li>${warning}</li>`)}</ul></div>` : ''}

    ${validation.ok
      ? html`<p class="hint">${icon('info', { size: 14 })} ระบบจะเขียนข้อมูลเฉพาะหมวดที่มีในไฟล์นี้ (${validation.stores.join(', ')})</p>`
      : html`<p class="hint hint--danger">กรุณาเลือกไฟล์สำรองข้อมูลที่ถูกต้องจากระบบนี้</p>`}
    ${payload?.data?.admin ? notice('warning', 'ไฟล์นี้มีบัญชีผู้ดูแล', 'หลังนำเข้าอาจต้องเข้าสู่ระบบใหม่') : ''}
  </div>`;
}

export async function adminBackupPage(ctx) {
  const session = AuthService.getSession();

  if (isFirebaseMode()) {
    ctx.render(adminLayout({
      active: 'backup',
      session,
      title: 'สำรองข้อมูล',
      content: html`<div class="admin-page">
        <div class="admin-page__top">
          <div>
            <p class="eyebrow"><span class="eyebrow__line"></span>DATA BACKUP</p>
            <h2>สำรองข้อมูลออนไลน์</h2>
            <p>โหมด Firebase ใช้ระบบสำรองข้อมูลของ Firestore โดยตรง</p>
          </div>
          ${chip('FIRESTORE', 'accent', { iconName: 'database' })}
        </div>
        <section class="panel form-panel">
          <header class="panel__head"><div><h3>โหมดออนไลน์</h3><p>ไฟล์สำรอง JSON ในเบราว์เซอร์ใช้เฉพาะโหมด Local</p></div>${icon('shield', { size: 18 })}</header>
          ${notice('info', 'ใช้ Firestore Managed Export', 'ข้อมูลหลักอยู่ใน Firestore ให้สำรองผ่าน Firebase Console หรือ Google Cloud CLI เพื่อให้ได้ข้อมูลครบทุก collection อย่างถูกต้อง')}
          <div>
            <p class="hint">ตัวอย่างคำสั่ง</p>
            <pre class="deploy-command">gcloud firestore export gs://YOUR_BUCKET/backups/$(date +%Y%m%d-%H%M)</pre>
          </div>
          <div class="settings-actions">
            <a class="btn btn--ghost btn--sm" href="https://console.firebase.google.com/project/${firebaseConfig.projectId}/firestore" target="_blank" rel="noopener noreferrer">เปิด Firebase Console ${icon('external', { size: 14 })}</a>
            <a class="btn btn--ghost btn--sm" href="#/admin/settings?tab=system">ตั้งค่าระบบ</a>
          </div>
        </section>
      </div>`,
    }));
    return;
  }

  ctx.render(adminLayout({ content: skeletonPage({ admin: true }), active: 'backup', session, title: 'สำรองข้อมูล' }));

  const [storage, activityStats, applicationStats, games, announcements] = await Promise.all([
    BackupService.getStorageEstimate(),
    ActivityService.stats(),
    ApplicationService.stats(),
    GameService.list({ includeDisabled: true }),
    AnnouncementService.listAdmin({}),
  ]);

  const content = html`<div class="admin-page" data-admin-backup>
    <div class="admin-page__top">
      <div>
        <p class="eyebrow"><span class="eyebrow__line"></span>DATA BACKUP</p>
        <h2>สำรองและกู้คืนข้อมูล</h2>
        <p>ส่งออกฐานข้อมูลทั้งหมดเป็น JSON หรือนำเข้าข้อมูลที่สำรองไว้ (ตรวจสอบก่อนเขียนทับทุกครั้ง)</p>
      </div>
      ${chip('JSON FORMAT', 'accent', { iconName: 'database' })}
    </div>

    <div class="backup-grid">
      <section class="panel form-panel">
        <header class="panel__head"><div><span class="panel__index">01</span><h3>ส่งออกข้อมูล</h3><p>ดาวน์โหลดสำเนาข้อมูลในเครื่อง</p></div>${icon('download', { size: 18 })}</header>
        <div class="backup-counts">
          <div><strong>${activityStats.total}</strong><span>กิจกรรม</span></div>
          <div><strong>${applicationStats.total}</strong><span>ใบสมัคร</span></div>
          <div><strong>${games.length}</strong><span>เกม</span></div>
          <div><strong>${announcements.length}</strong><span>ประกาศ</span></div>
        </div>
        <form data-export-form>
          ${switchField({ label: 'รวมบัญชีผู้ดูแล', name: 'includeAdmin', checked: false, help: 'ไม่แนะนำ เว้นแต่ต้องการย้ายระบบทั้งชุด' })}
          <div class="form-actions">
            <button class="btn btn--primary" type="submit">${icon('download', { size: 16 })} ดาวน์โหลดไฟล์สำรอง (.json)</button>
          </div>
        </form>
        <p class="hint hint--muted">${icon('shield', { size: 13 })} ไฟล์สำรองจะถูกดาวน์โหลดไปยังเครื่องของคุณเท่านั้น ไม่มีการส่งขึ้นเซิร์ฟเวอร์</p>
      </section>

      <section class="panel form-panel">
        <header class="panel__head"><div><span class="panel__index">02</span><h3>นำเข้าข้อมูล</h3><p>กู้คืนจากไฟล์สำรองที่ตรวจสอบแล้ว</p></div>${icon('upload', { size: 18 })}</header>
        <div class="import-drop">
          <span class="import-drop__icon">${icon('file', { size: 26 })}</span>
          <label class="btn btn--secondary btn--sm" for="backup-file">${icon('upload', { size: 15 })} เลือกไฟล์ .json</label>
          <input id="backup-file" type="file" accept="application/json,.json" hidden>
          <p data-file-name>ยังไม่ได้เลือกไฟล์</p>
          <span class="hint">ขนาดไฟล์สูงสุด 25 MB</span>
        </div>

        <div id="import-preview" class="import-preview" hidden></div>

        <div class="field">
          <label class="field__label" for="import-mode">โหมดนำเข้า</label>
          <select class="input select" id="import-mode">
            <option value="replace">แทนที่ข้อมูลในหมวดที่นำเข้า (แนะนำ)</option>
            <option value="merge">รวมกับข้อมูลเดิม (key ซ้ำจะถูกเขียนทับ)</option>
          </select>
          <p class="field__help">โหมดแทนที่จะล้างข้อมูลเดิมเฉพาะหมวดที่มีในไฟล์ ส่วนบัญชีผู้ดูแลจะไม่ถูกล้างเว้นแต่ไฟล์มีข้อมูลบัญชี</p>
        </div>

        <button class="btn btn--primary btn--block" type="button" data-import-backup disabled>${icon('upload', { size: 16 })} นำเข้าข้อมูล</button>
      </section>
    </div>

    <section class="panel">
      <header class="panel__head"><div><h3>พื้นที่จัดเก็บในเครื่อง</h3><p>ข้อมูลทั้งหมดอยู่ใน IndexedDB ของเบราว์เซอร์นี้</p></div>${icon('database', { size: 18 })}</header>
      <div class="system-grid">
        <div class="system-item"><span>ใช้งานแล้ว</span><strong>${formatBytes(storage?.usage ?? 0)}</strong></div>
        <div class="system-item"><span>โควตาที่ได้รับ</span><strong>${storage?.quota ? formatBytes(storage.quota) : 'ไม่ทราบ'}</strong></div>
        <div class="system-item"><span>ใบสมัครทั้งหมด</span><strong>${applicationStats.total} รายการ</strong></div>
        <div class="system-item"><span>กิจกรรมทั้งหมด</span><strong>${activityStats.total} กิจกรรม</strong></div>
      </div>
      <div class="settings-actions">
        <a class="btn btn--ghost btn--sm" href="#/admin/settings?tab=system">${icon('settings', { size: 15 })} จัดการพื้นที่และล้างข้อมูล</a>
      </div>
    </section>
  </div>`;

  ctx.render(adminLayout({ content, active: 'backup', session, title: 'สำรองข้อมูล' }));

  /* ------------------------------ export ------------------------------ */
  const exportForm = qs('[data-export-form]');
  exportForm?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const button = exportForm.querySelector('[type="submit"]');
    button.disabled = true;
    try {
      const includeAdmin = exportForm.querySelector('[name="includeAdmin"]').checked;
      const payload = await BackupService.exportData({ includeAdmin });
      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      downloadBlob(blob, `pps-esports-backup-${dateKey(new Date())}.json`);
      toast.success('ดาวน์โหลดไฟล์สำรองข้อมูลแล้ว');
    } catch (error) {
      console.error(error);
      toast.error('ส่งออกข้อมูลไม่สำเร็จ');
    } finally {
      button.disabled = false;
    }
  });

  /* ------------------------------ import ------------------------------ */
  let parsed = null;
  let validation = null;
  const fileInput = qs('#backup-file');
  const preview = qs('#import-preview');
  const fileName = qs('[data-file-name]');
  const importButton = qs('[data-import-backup]');

  fileInput?.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    parsed = null;
    validation = null;
    importButton.disabled = true;
    if (!file) return;
    if (fileName) fileName.textContent = `${file.name} · ${formatBytes(file.size)}`;
    if (file.size > MAX_IMPORT_BYTES) {
      preview.hidden = false;
      preview.innerHTML = html`<div class="import-errors"><strong>${icon('xCircle', { size: 16 })} ไฟล์ใหญ่เกินไป</strong><p>รองรับไฟล์ไม่เกิน 25 MB</p></div>`.value;
      return;
    }
    try {
      const text = await file.text();
      parsed = JSON.parse(text);
    } catch {
      preview.hidden = false;
      preview.innerHTML = html`<div class="import-errors"><strong>${icon('xCircle', { size: 16 })} อ่านไฟล์ไม่สำเร็จ</strong><p>ไฟล์ต้องเป็น JSON ที่ถูกต้อง</p></div>`.value;
      return;
    }
    validation = BackupService.validateBackup(parsed);
    preview.hidden = false;
    preview.innerHTML = previewMarkup(validation, parsed).value;
    importButton.disabled = !validation.ok;
  });

  importButton?.addEventListener('click', async () => {
    if (!parsed || !validation?.ok) return;
    const mode = qs('#import-mode')?.value ?? 'replace';
    const ok = await confirmDialog({
      title: 'ยืนยันการนำเข้าข้อมูล',
      message: mode === 'replace'
        ? `ข้อมูลเดิมในหมวด (${validation.stores.join(', ')}) จะถูกแทนที่ด้วยไฟล์นี้ ต้องการดำเนินการต่อหรือไม่?`
        : 'ข้อมูลจากไฟล์จะถูกนำไปรวมกับข้อมูลเดิม โดย key ที่ซ้ำจะถูกเขียนทับ ต้องการดำเนินการต่อหรือไม่?',
      confirmLabel: 'นำเข้าข้อมูล',
      danger: mode === 'replace',
    });
    if (!ok) return;

    importButton.disabled = true;
    try {
      const counts = await BackupService.importData(parsed, { mode });
      SettingsService.applyTheme();
      const total = Object.values(counts).reduce((sum, value) => sum + value, 0);
      toast.success(`นำเข้าข้อมูลสำเร็จ ${total} รายการ`);
      if (parsed.data?.admin) {
        AuthService.logout();
        ctx.navigate('/admin/login', { replace: true });
      } else {
        ctx.navigate('/admin/backup', { replace: true });
      }
    } catch (error) {
      console.error(error);
      toast.error(error.message || 'นำเข้าข้อมูลไม่สำเร็จ');
      importButton.disabled = false;
    }
  });
}
