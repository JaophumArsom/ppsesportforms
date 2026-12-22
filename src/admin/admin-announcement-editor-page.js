import { formValues, html, qs } from '../utilities/dom.js';
import { adminLayout } from '../layouts/admin-layout.js';
import { icon } from '../components/icons.js';
import { confirmDialog } from '../components/modal.js';
import { toast } from '../components/toast.js';
import {
  announcementTypeDef, chip, emptyState, selectField, skeletonPage, textField, textareaField,
} from '../components/ui.js';
import { ANNOUNCEMENT_TYPES } from '../config/constants.js';
import { fromDateTimeLocal, thaiDate, toDateTimeLocal } from '../utilities/format.js';
import { AnnouncementService } from '../services/announcement-service.js';
import { AuthService } from '../services/auth-service.js';
import { MediaService } from '../services/media-service.js';

export async function adminAnnouncementEditorPage(ctx) {
  const session = AuthService.getSession();
  const isEdit = Boolean(ctx.params.id);
  const title = isEdit ? 'แก้ไขประกาศ' : 'สร้างประกาศ';
  ctx.render(adminLayout({ content: skeletonPage({ admin: true }), active: 'announcements', session, title }));

  const announcement = isEdit ? await AnnouncementService.get(ctx.params.id) : null;
  if (isEdit && !announcement) {
    ctx.render(adminLayout({
      content: emptyState({ icon: 'news', title: 'ไม่พบประกาศ', message: 'ประกาศอาจถูกลบไปแล้ว', action: html`<a class="btn btn--primary" href="#/admin/announcements">กลับไปหน้ารวมประกาศ</a>` }),
      active: 'announcements', session, title: 'ไม่พบประกาศ',
    }));
    return;
  }

  const draft = announcement ?? {
    id: null, title: '', excerpt: '', content: '', type: 'news', cover: null, status: 'draft', publishAt: null, isDemo: false,
  };
  const state = { cover: draft.cover ?? null };
  const isPublished = draft.status === 'published';

  const content = html`<div class="admin-page editor-page" data-announcement-editor>
    <div class="editor-topbar">
      <div class="editor-topbar__left">
        <a class="btn btn--ghost btn--sm" href="#/admin/announcements">${icon('arrowLeft', { size: 16 })} กลับ</a>
        <div class="editor-topbar__title">
          <span>${isEdit ? 'EDIT ANNOUNCEMENT' : 'NEW ANNOUNCEMENT'}</span>
          <h2>${isEdit ? draft.title : 'สร้างประกาศใหม่'}</h2>
        </div>
      </div>
      <div class="editor-topbar__actions">
        ${isPublished ? html`<button class="btn btn--ghost btn--sm" type="button" data-save="draft">${icon('eyeOff', { size: 16 })} ยกเลิกการเผยแพร่</button>
          <button class="btn btn--primary btn--sm" type="button" data-save="published">${icon('save', { size: 16 })} บันทึก</button>`
        : html`<button class="btn btn--ghost btn--sm" type="button" data-save="draft">${icon('save', { size: 16 })} บันทึกฉบับร่าง</button>
           <button class="btn btn--primary btn--sm" type="button" data-save="published">${icon('send', { size: 16 })} เผยแพร่</button>`}
      </div>
    </div>

    <div class="editor-layout">
      <div class="editor-main">
        <form id="announcement-form" class="panel form-panel" novalidate>
          <header class="panel__head"><div><span class="panel__index">01</span><h3>เนื้อหาประกาศ</h3><p>หัวข้อ เนื้อหา และการจัดหมวด</p></div>${icon('news', { size: 18 })}</header>
          <div class="form-grid">
            ${selectField({ label: 'ประเภทประกาศ', name: 'type', value: draft.type, options: ANNOUNCEMENT_TYPES })}
            ${textField({ label: 'วันเผยแพร่ (ถ้ากำหนด)', name: 'publishAt', type: 'datetime-local', value: toDateTimeLocal(draft.publishAt) })}
          </div>
          ${textField({ label: 'หัวข้อประกาศ', name: 'title', value: draft.title, required: true, maxlength: 180, placeholder: 'เช่น เปิดรับสมัคร RoV Selection 2026' })}
          ${textField({ label: 'คำอธิบายสั้น', name: 'excerpt', value: draft.excerpt, maxlength: 300, placeholder: 'สรุปหนึ่งประโยคที่แสดงบนการ์ดประกาศ' })}
          ${textareaField({ label: 'เนื้อหาประกาศ', name: 'content', value: draft.content, rows: 14, required: true, placeholder: 'เนื้อหาประกาศ... (เว้นบรรทัดเพื่อขึ้นย่อหน้าใหม่)' })}
        </form>

        <section class="panel form-panel">
          <header class="panel__head"><div><span class="panel__index">02</span><h3>ภาพประกอบ</h3><p>ไม่บังคับ · แสดงบนการ์ดและหน้ารายละเอียด</p></div>${icon('image', { size: 18 })}</header>
          <div class="cover-uploader">
            <div class="cover-uploader__preview" data-cover-preview>
              ${state.cover ? html`<img src="${state.cover}" alt="ภาพประกอบประกาศ">` : html`<span class="cover-uploader__placeholder">${icon('image', { size: 30 })}<span>ยังไม่มีภาพประกอบ</span></span>`}
            </div>
            <div class="cover-uploader__meta">
              <div class="cover-uploader__actions">
                <label class="btn btn--secondary btn--sm" for="cover-input">${icon('upload', { size: 16 })} เลือกภาพ</label>
                <input id="cover-input" type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" hidden>
                <button class="btn btn--ghost btn--sm" type="button" data-remove-cover ${state.cover ? '' : 'hidden'}>${icon('trash', { size: 16 })} ลบภาพ</button>
              </div>
              <p class="hint">เก็บเป็น Data URL ใน IndexedDB · ไม่เกิน 2 MB</p>
            </div>
          </div>
        </section>

        ${isEdit ? html`<section class="panel form-panel form-panel--danger">
          <header class="panel__head"><div><span class="panel__index">03</span><h3>โซนอันตราย</h3><p>ลบประกาศถาวร</p></div>${icon('alert', { size: 18 })}</header>
          <div class="danger-row">
            <div><strong>ลบประกาศนี้</strong><p>ไม่สามารถกู้คืนได้</p></div>
            <button class="btn btn--danger btn--sm" type="button" data-delete-announcement>${icon('trash', { size: 16 })} ลบประกาศ</button>
          </div>
        </section>` : ''}
      </div>

      <aside class="editor-aside">
        <div class="panel editor-summary">
          <h3>สรุปประกาศ</h3>
          <dl>
            <div><dt>สถานะ</dt><dd>${chip(isPublished ? 'เผยแพร่' : 'ฉบับร่าง', isPublished ? 'success' : 'neutral')}</dd></div>
            <div><dt>ประเภท</dt><dd>${announcementTypeDef(draft.type).label}</dd></div>
            <div><dt>เผยแพร่เมื่อ</dt><dd>${draft.publishAt ? thaiDate(draft.publishAt) : 'ยังไม่กำหนด'}</dd></div>
            <div><dt>ล่าสุด</dt><dd>${isEdit ? thaiDate(draft.updatedAt) : 'ยังไม่บันทึก'}</dd></div>
          </dl>
          ${isEdit && isPublished ? html`<a class="btn btn--ghost btn--sm btn--block" href="#/announcements/${draft.id}">${icon('external', { size: 15 })} เปิดหน้าจริง</a>` : ''}
        </div>
        <div class="panel editor-tips">
          <h3>${icon('info', { size: 17 })} เคล็ดลับ</h3>
          <ul>
            <li>เว้นหนึ่งบรรทัดเพื่อแยกย่อหน้า</li>
            <li>กำหนดวันเผยแพร่ล่วงหน้า ระบบจะซ่อนจนถึงวันนั้น</li>
            <li>ใช้ประเภทประกาศให้ตรงกับเนื้อหา เพื่อให้ผู้เยี่ยมชมกรองได้</li>
          </ul>
        </div>
      </aside>
    </div>
  </div>`;

  ctx.render(adminLayout({ content, active: 'announcements', session, title }));

  const form = qs('#announcement-form');
  const refreshCover = () => {
    const preview = qs('[data-cover-preview]');
    if (preview) {
      preview.innerHTML = state.cover
        ? html`<img src="${state.cover}" alt="ภาพประกอบประกาศ">`.value
        : html`<span class="cover-uploader__placeholder">${icon('image', { size: 30 })}<span>ยังไม่มีภาพประกอบ</span></span>`.value;
    }
    const remove = qs('[data-remove-cover]');
    if (remove) remove.hidden = !state.cover;
  };

  qs('#cover-input')?.addEventListener('change', async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      state.cover = await MediaService.uploadImage(file, { folder: 'announcements' });
      refreshCover();
    } catch (error) {
      toast.error(error.message);
    } finally {
      event.target.value = '';
    }
  });
  qs('[data-remove-cover]')?.addEventListener('click', () => { state.cover = null; refreshCover(); });

  const save = async (status) => {
    const values = formValues(form);
    const payload = {
      ...values,
      status,
      cover: state.cover,
      publishAt: fromDateTimeLocal(values.publishAt)
        || (status === 'published' ? new Date().toISOString() : null),
    };
    const buttons = [...document.querySelectorAll('[data-save]')];
    buttons.forEach((button) => { button.disabled = true; });
    try {
      if (isEdit) {
        await AnnouncementService.update(draft.id, payload, { actor: session });
        toast.success(status === 'published' ? 'บันทึกและเผยแพร่ประกาศแล้ว' : 'บันทึกประกาศแล้ว');
        ctx.navigate(ctx.path, { replace: true });
      } else {
        const created = await AnnouncementService.create(payload, { actor: session });
        toast.success(status === 'published' ? 'เผยแพร่ประกาศแล้ว' : 'สร้างประกาศฉบับร่างแล้ว');
        ctx.navigate(`/admin/announcements/${created.id}/edit`, { replace: true });
      }
    } catch (error) {
      toast.error(error.message);
      buttons.forEach((button) => { button.disabled = false; });
    }
  };

  const editor = qs('[data-announcement-editor]');
  editor?.addEventListener('click', async (event) => {
    const saveButton = event.target.closest('[data-save]');
    if (saveButton) {
      await save(saveButton.dataset.save);
      return;
    }
    if (event.target.closest('[data-delete-announcement]')) {
      const ok = await confirmDialog({ title: 'ลบประกาศ', message: `ต้องการลบ “${draft.title}” หรือไม่?`, confirmLabel: 'ลบประกาศ', danger: true });
      if (!ok) return;
      try {
        await AnnouncementService.delete(draft.id, { actor: session });
        toast.success('ลบประกาศแล้ว');
        ctx.navigate('/admin/announcements');
      } catch (error) {
        toast.error(error.message);
      }
    }
  });
}
