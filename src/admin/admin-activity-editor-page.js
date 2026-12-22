import {
  clearFormErrors, formValues, html, qs, setFieldError, throttle,
} from '../utilities/dom.js';
import { adminLayout } from '../layouts/admin-layout.js';
import { icon } from '../components/icons.js';
import { confirmDialog, openModal } from '../components/modal.js';
import { toast } from '../components/toast.js';
import {
  chip, demoBadge, emptyState, notice, selectField, skeletonPage, switchField, textField, textareaField,
} from '../components/ui.js';
import {
  ACTIVITY_CATEGORIES, ACTIVITY_STATUS, ACTIVITY_TYPES, ANSWER_IMAGE, FIELD_TYPES, GRADES, REGISTRATION_MODES,
} from '../config/constants.js';
import { fromDateTimeLocal, toDateTimeLocal } from '../utilities/format.js';
import { uuid } from '../utilities/crypto.js';
import { ActivityService } from '../services/activity-service.js';
import { GameService } from '../services/game-service.js';
import { AuthService } from '../services/auth-service.js';
import { MediaService } from '../services/media-service.js';
import { renderRegistrationForm } from '../components/registration-form.js';

function fieldTypeLabel(type) {
  return FIELD_TYPES.find((item) => item.value === type)?.label ?? type;
}

function fieldRow(field, index, total) {
  return html`<div class="custom-field-row" data-field-id="${field.id}">
    <span class="custom-field-row__order">${String(index + 1).padStart(2, '0')}</span>
    <div class="custom-field-row__main">
      <div class="custom-field-row__title">
        <strong>${field.label || '(ยังไม่มีชื่อ)'}</strong>
        ${field.required ? html`<span class="tag tag--required">ต้องกรอก</span>` : ''}
      </div>
      <div class="custom-field-row__meta">
        <span class="tag">${fieldTypeLabel(field.type)}</span>
        <code>${field.name}</code>
        ${field.options?.length ? html`<span class="tag">${field.options.length} ตัวเลือก</span>` : ''}
      </div>
    </div>
    <div class="custom-field-row__actions">
      <button class="icon-btn" type="button" data-field-action="up" data-id="${field.id}" aria-label="เลื่อนขึ้น" title="เลื่อนขึ้น" ${index === 0 ? 'disabled' : ''}>${icon('chevronUp', { size: 15 })}</button>
      <button class="icon-btn" type="button" data-field-action="down" data-id="${field.id}" aria-label="เลื่อนลง" title="เลื่อนลง" ${index === total - 1 ? 'disabled' : ''}>${icon('chevronDown', { size: 15 })}</button>
      <button class="icon-btn" type="button" data-field-action="edit" data-id="${field.id}" aria-label="แก้ไขคำถาม" title="แก้ไข">${icon('edit', { size: 15 })}</button>
      <button class="icon-btn" type="button" data-field-action="duplicate" data-id="${field.id}" aria-label="ทำสำเนาคำถาม" title="ทำสำเนา">${icon('copy', { size: 15 })}</button>
      <button class="icon-btn icon-btn--danger" type="button" data-field-action="delete" data-id="${field.id}" aria-label="ลบคำถาม" title="ลบ">${icon('trash', { size: 15 })}</button>
    </div>
  </div>`;
}

function fieldListMarkup(fields) {
  if (!fields.length) {
    return html`<div class="custom-field-empty">
      ${icon('layers', { size: 24 })}
      <div><strong>ยังไม่มีคำถามเพิ่มเติม</strong><p>เพิ่มคำถามที่กำหนดเอง เช่น ตำแหน่งที่เล่น พอร์ตโฟลิโอ หรือการยอมรับเงื่อนไข</p></div>
    </div>`;
  }
  return html`${fields.map((field, index) => fieldRow(field, index, fields.length))}`;
}

function uniqueFieldName(label, fields) {
  const base = String(label ?? '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'field';
  const used = new Set(fields.map((field) => field.name));
  let name = base;
  let counter = 2;
  while (used.has(name)) {
    name = `${base}_${counter}`;
    counter += 1;
  }
  return name;
}

export async function adminActivityEditorPage(ctx) {
  const session = AuthService.getSession();
  const isEdit = Boolean(ctx.params.id);
  const pageTitle = isEdit ? 'แก้ไขกิจกรรม' : 'สร้างกิจกรรม';
  ctx.render(adminLayout({ content: skeletonPage({ admin: true }), active: 'activities', session, title: pageTitle }));

  const games = await GameService.list({ includeDisabled: true });
  let activity = null;
  if (isEdit) {
    activity = await ActivityService.get(ctx.params.id);
    if (!activity) {
      ctx.render(adminLayout({
        content: emptyState({ icon: 'trophy', title: 'ไม่พบกิจกรรม', message: 'กิจกรรมอาจถูกลบไปแล้ว', action: html`<a class="btn btn--primary" href="#/admin/activities">กลับไปหน้ารวมกิจกรรม</a>` }),
        active: 'activities', session, title: 'ไม่พบกิจกรรม',
      }));
      return;
    }
  }

  const draft = activity ?? {
    id: null,
    title: '',
    summary: '',
    description: '',
    cover: null,
    gameId: '',
    category: 'tournament',
    type: 'team',
    status: 'draft',
    featured: false,
    venue: '',
    registrationOpenAt: null,
    registrationCloseAt: null,
    registrationMode: 'auto',
    registrationLimit: null,
    teamMin: 5,
    teamMax: 5,
    substitutesMax: 1,
    qualifications: [],
    rules: [],
    customFields: [],
    counts: { active: 0 },
    isDemo: false,
  };

  const state = {
    cover: draft.cover ?? null,
    customFields: (draft.customFields ?? []).map((field) => ({ ...field, validation: { ...(field.validation ?? {}) }, options: [...(field.options ?? [])] })),
  };

  const statusDef = ACTIVITY_STATUS[draft.status] ?? ACTIVITY_STATUS.draft;
  const isPublished = draft.status === 'published';

  const content = html`<div class="admin-page editor-page" data-editor>
    <div class="editor-topbar">
      <div class="editor-topbar__left">
        <a class="btn btn--ghost btn--sm" href="#/admin/activities">${icon('arrowLeft', { size: 16 })} กลับ</a>
        <div class="editor-topbar__title">
          <span>${isEdit ? 'EDIT ACTIVITY' : 'NEW ACTIVITY'}</span>
          <h2>${isEdit ? draft.title : 'สร้างกิจกรรมใหม่'} ${draft.isDemo ? demoBadge(true) : ''}</h2>
        </div>
      </div>
      <div class="editor-topbar__actions">
        <button class="btn btn--secondary btn--sm" type="button" data-preview>${icon('eye', { size: 16 })} พรีวิวฟอร์ม</button>
        ${isPublished
          ? html`<button class="btn btn--primary btn--sm" type="button" data-save="keep">${icon('save', { size: 16 })} บันทึกการเปลี่ยนแปลง</button>`
          : html`<button class="btn btn--ghost btn--sm" type="button" data-save="draft">${icon('save', { size: 16 })} บันทึกฉบับร่าง</button>
             <button class="btn btn--primary btn--sm" type="button" data-save="publish">${icon('send', { size: 16 })} เผยแพร่กิจกรรม</button>`}
      </div>
    </div>

    ${!games.length ? notice('warning', 'ยังไม่มีเกมในระบบ', 'กรุณาเพิ่มเกมก่อนบันทึกกิจกรรม (ไปที่เมนูเกม)') : ''}

    <form id="activity-form" class="editor-form" novalidate>
      <div class="editor-layout">
        <div class="editor-main">
          <section class="panel form-panel">
            <header class="panel__head"><div><span class="panel__index">01</span><h3>ข้อมูลหลัก</h3><p>ชื่อ รายละเอียด และการจัดหมวดหมู่</p></div>${icon('trophy', { size: 18 })}</header>
            <div class="form-grid">
              ${textField({ label: 'ชื่อกิจกรรม', name: 'title', value: draft.title, required: true, maxlength: 140, placeholder: 'เช่น RoV Selection 2026' })}
              ${selectField({
                label: 'เกม', name: 'gameId', value: draft.gameId, required: true, placeholder: 'เลือกเกม',
                options: games.map((game) => ({ value: game.id, label: `${game.name}${game.enabled === false ? ' (ปิดใช้งาน)' : ''}` })),
              })}
              ${selectField({ label: 'ประเภทกิจกรรม', name: 'category', value: draft.category, options: ACTIVITY_CATEGORIES, required: true })}
              ${selectField({ label: 'ประเภทการสมัคร', name: 'type', value: draft.type, options: ACTIVITY_TYPES })}
              ${textField({ label: 'สถานที่ / ช่องทาง', name: 'venue', value: draft.venue, placeholder: 'เช่น ห้องคอมพิวเตอร์ 1' })}
              ${switchField({ label: 'กิจกรรมเด่นบนหน้าแรก', name: 'featured', checked: draft.featured })}
            </div>
            <div class="form-grid">
              ${textField({ label: 'แท็ก / คำค้น', name: 'tags', value: (draft.tags ?? []).join(', '), placeholder: 'เช่น RoV, ทีม, เปิดรับ', help: 'คั่นด้วยเครื่องหมายจุลภาค' })}
              <div class="field">
                <span class="field__label">ระดับชั้นที่รับสมัคร</span>
                <div class="check-group check-group--inline">
                  ${GRADES.map((grade) => html`<label class="check">
                    <input type="checkbox" name="eligibleGrades" value="${grade}" ${(draft.eligibleGrades ?? []).includes(grade) ? 'checked' : ''}>
                    <span class="check__box">${icon('check', { size: 13 })}</span>
                    <span class="check__label">${grade}</span>
                  </label>`)}
                </div>
                <p class="field__help">ไม่เลือก = รับทุกระดับชั้น</p>
              </div>
            </div>
            ${textField({ label: 'คำอธิบายสั้น', name: 'summary', value: draft.summary, required: true, maxlength: 260, placeholder: 'หนึ่งประโยคที่อธิบายกิจกรรม' })}
            ${textareaField({ label: 'รายละเอียดกิจกรรม', name: 'description', value: draft.description, rows: 7, placeholder: 'รายละเอียด รูปแบบการแข่งขัน สิ่งที่ผู้สมัครควรรู้...' })}
          </section>

          <section class="panel form-panel">
            <header class="panel__head"><div><span class="panel__index">02</span><h3>ภาพปกกิจกรรม</h3><p>ใช้แสดงบนหน้าเว็บและการ์ดกิจกรรม</p></div>${icon('image', { size: 18 })}</header>
            <div class="cover-uploader">
              <div class="cover-uploader__preview" data-cover-preview>
                ${state.cover
                  ? html`<img src="${state.cover}" alt="ภาพปกกิจกรรม">`
                  : html`<span class="cover-uploader__placeholder">${icon('image', { size: 30 })}<span>ยังไม่มีภาพปก</span></span>`}
              </div>
              <div class="cover-uploader__meta">
                <div class="cover-uploader__actions">
                  <label class="btn btn--secondary btn--sm" for="cover-input">${icon('upload', { size: 16 })} เลือกภาพปก</label>
                  <input id="cover-input" type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" hidden>
                  <button class="btn btn--ghost btn--sm" type="button" data-remove-cover ${state.cover ? '' : 'hidden'}>${icon('trash', { size: 16 })} ลบภาพ</button>
                </div>
                <p class="hint">PNG / JPG / WebP / SVG · แนะนำ 1200×675 px · ไม่เกิน 2 MB</p>
                <p class="hint hint--muted">${icon('database', { size: 13 })} โหมดออนไลน์อัปโหลดภาพปกไปยัง Firebase Storage · โหมด Local เก็บเป็น Data URL ใน IndexedDB ของเครื่องนี้</p>
              </div>
            </div>
          </section>

          <section class="panel form-panel">
            <header class="panel__head"><div><span class="panel__index">03</span><h3>การรับสมัคร</h3><p>กำหนดช่วงเวลา จำนวนรับ และกติกา</p></div>${icon('calendar', { size: 18 })}</header>
            <div class="form-grid">
              ${textField({ label: 'เปิดรับสมัคร', name: 'registrationOpenAt', type: 'datetime-local', value: toDateTimeLocal(draft.registrationOpenAt) })}
              ${textField({ label: 'ปิดรับสมัคร', name: 'registrationCloseAt', type: 'datetime-local', value: toDateTimeLocal(draft.registrationCloseAt) })}
              ${selectField({ label: 'โหมดรับสมัคร', name: 'registrationMode', value: draft.registrationMode, options: REGISTRATION_MODES })}
              ${textField({ label: 'จำนวนที่รับ (ว่าง = ไม่จำกัด)', name: 'registrationLimit', type: 'number', value: draft.registrationLimit ?? '', min: 0, step: 1 })}
            </div>
            <div class="team-settings" data-team-settings>
              <p class="team-settings__title">${icon('users', { size: 16 })} ตั้งค่าทีม</p>
              <div class="form-grid form-grid--three">
                ${textField({ label: 'สมาชิกขั้นต่ำ (รวมหัวหน้า)', name: 'teamMin', type: 'number', value: draft.teamMin ?? 2, min: 2, max: 20 })}
                ${textField({ label: 'สมาชิกสูงสุด', name: 'teamMax', type: 'number', value: draft.teamMax ?? 5, min: 2, max: 20 })}
                ${textField({ label: 'ตัวสำรองสูงสุด', name: 'substitutesMax', type: 'number', value: draft.substitutesMax ?? 0, min: 0, max: 10 })}
              </div>
            </div>
            ${switchField({ label: 'อนุมัติใบสมัครอัตโนมัติเมื่อส่ง', name: 'autoApprove', checked: draft.autoApprove, help: 'ผู้สมัครจะเห็นสถานะผ่านการคัดเลือกทันที เหมาะกับกิจกรรมที่ไม่ต้องตรวจคุณสมบัติ' })}
          </section>

          <section class="panel form-panel">
            <header class="panel__head"><div><span class="panel__index">04</span><h3>กำหนดการแข่งขัน & รางวัล</h3><p>ข้อมูลสำหรับผู้สมัครและหน้าประกาศ</p></div>${icon('flag', { size: 18 })}</header>
            <div class="form-grid">
              ${textField({ label: 'เริ่มแข่งขัน', name: 'eventStartAt', type: 'datetime-local', value: toDateTimeLocal(draft.eventStartAt) })}
              ${textField({ label: 'สิ้นสุดแข่งขัน', name: 'eventEndAt', type: 'datetime-local', value: toDateTimeLocal(draft.eventEndAt) })}
              ${textField({ label: 'ค่าสมัคร', name: 'entryFee', value: draft.entryFee, placeholder: 'เช่น ฟรี / 50 บาท' })}
            </div>
            ${textareaField({ label: 'รางวัล (หนึ่งบรรทัดต่อรางวัล)', name: 'prizes', value: (draft.prizes ?? []).join('\n'), rows: 4, placeholder: 'รางวัลที่ 1: ถ้วย + 1,000 บาท\nรางวัลที่ 2: ...' })}
          </section>

          <section class="panel form-panel">
            <header class="panel__head"><div><span class="panel__index">05</span><h3>ติดต่อ & เงื่อนไข</h3><p>ข้อมูลผู้จัด คุณสมบัติ และกติกา</p></div>${icon('phone', { size: 18 })}</header>
            <div class="form-grid">
              ${textField({ label: 'ชื่อผู้ติดต่อ', name: 'contactName', value: draft.contactName, placeholder: 'เช่น ครูสมชาย / กิตติพงษ์' })}
              ${textField({ label: 'เบอร์โทรผู้ติดต่อ', name: 'contactPhone', type: 'tel', value: draft.contactPhone, placeholder: '08xxxxxxxx' })}
              ${textField({ label: 'อีเมลผู้ติดต่อ', name: 'contactEmail', type: 'email', value: draft.contactEmail, placeholder: 'contact@example.com' })}
            </div>
            ${textareaField({ label: 'คุณสมบัติผู้สมัคร (หนึ่งบรรทัดต่อข้อ)', name: 'qualifications', value: (draft.qualifications ?? []).join('\n'), rows: 4, placeholder: 'เป็นนักเรียนโรงเรียนพิจิตรพิทยาคม\n...' })}
            ${textareaField({ label: 'กติกาการแข่งขัน (หนึ่งบรรทัดต่อข้อ)', name: 'rules', value: (draft.rules ?? []).join('\n'), rows: 4, placeholder: 'ห้ามใช้โปรแกรมช่วยเล่น\n...' })}
            ${textareaField({ label: 'ข้อความยินยอมก่อนส่งใบสมัคร', name: 'consentText', value: draft.consentText, rows: 3, maxlength: 500, help: 'เว้นว่างเพื่อใช้ข้อความมาตรฐานของระบบ' })}
          </section>

          <section class="panel form-panel">
            <header class="panel__head">
              <div><span class="panel__index">06</span><h3>ฟอร์มคำถามเพิ่มเติม</h3><p>สร้างฟิลด์กำหนดเองได้ตามต้องการ</p></div>
              <button class="btn btn--secondary btn--sm" type="button" data-add-field>${icon('plus', { size: 16 })} เพิ่มคำถาม</button>
            </header>
            <div class="custom-field-list" id="custom-field-list">${fieldListMarkup(state.customFields)}</div>
            <p class="hint">ฟิลด์พื้นฐาน (ชื่อ, ระดับชั้น, ห้อง, เลขประจำตัว, เบอร์โทร, ข้อมูลในเกม) มีให้อัตโนมัติทุกกิจกรรม</p>
          </section>

          ${isEdit ? html`<section class="panel form-panel form-panel--danger">
            <header class="panel__head"><div><span class="panel__index">07</span><h3>โซนอันตราย</h3><p>การกระทำที่มีผลถาวร</p></div>${icon('alert', { size: 18 })}</header>
            <div class="danger-row">
              <div><strong>ลบกิจกรรมนี้</strong><p>ไม่สามารถกู้คืนได้ และจะลบไม่ได้หากยังมีใบสมัครอยู่</p></div>
              <button class="btn btn--danger btn--sm" type="button" data-delete-activity>${icon('trash', { size: 16 })} ลบกิจกรรม</button>
            </div>
            <div class="danger-row">
              <div><strong>สถานะการเผยแพร่</strong><p>ปัจจุบัน: ${statusDef.label}</p></div>
              <button class="btn btn--ghost btn--sm" type="button" data-toggle-publish>${isPublished ? 'ยกเลิกการเผยแพร่' : 'เผยแพร่ทันที'}</button>
            </div>
          </section>` : ''}
        </div>

        <aside class="editor-aside">
          <div class="panel editor-summary">
            <h3>สรุปกิจกรรม</h3>
            <dl>
              <div><dt>สถานะ</dt><dd>${chip(statusDef.label, statusDef.tone)}</dd></div>
              <div><dt>เกม</dt><dd>${games.find((game) => game.id === draft.gameId)?.name ?? 'ยังไม่เลือก'}</dd></div>
              <div><dt>ประเภท</dt><dd>${ACTIVITY_TYPES.find((item) => item.value === draft.type)?.label ?? 'รายบุคคล'}</dd></div>
              <div><dt>คำถามเพิ่มเติม</dt><dd data-field-count>${state.customFields.length}</dd></div>
              ${isEdit ? html`<div><dt>ใบสมัครที่ใช้งาน</dt><dd>${draft.counts?.active ?? 0} รายการ</dd></div>` : ''}
            </dl>
            <div class="editor-summary__links">
              ${isEdit && isPublished ? html`<a class="btn btn--ghost btn--sm btn--block" href="#/activities/${draft.id}">${icon('external', { size: 15 })} เปิดหน้าจริง</a>` : ''}
            </div>
          </div>
          <div class="panel editor-tips">
            <h3>${icon('info', { size: 17 })} เคล็ดลับ</h3>
            <ul>
              <li>กำหนดช่วงรับสมัครชัดเจน ระบบจะคำนวณสถานะเปิด/ปิดให้อัตโนมัติ</li>
              <li>โหมด “บังคับ” ใช้เมื่อต้องการเปิดหรือปิดรับสมัครทันที</li>
              <li>แบบฟอร์มคำถามจะถูกสร้างให้ผู้สมัครตาม schema ที่กำหนด และกด “พรีวิวฟอร์ม” เพื่อดูผลแบบเรียลไทม์ได้</li>
              <li>ข้อมูลซิงก์แบบเรียลไทม์ผ่าน Firebase ในโหมดออนไลน์ หรือเก็บในเครื่องนี้ในโหมด Local</li>
            </ul>
          </div>
        </aside>
      </div>
    </form>

    <div class="preview-dock" data-preview-dock hidden>
      <header class="preview-dock__head">
        <div>
          <span class="preview-dock__eyebrow">LIVE PREVIEW · ยังไม่บันทึก</span>
          <strong>ตัวอย่างฟอร์มที่ผู้สมัครจะเห็น</strong>
        </div>
        <div class="preview-dock__controls">
          <button class="btn btn--ghost btn--xs" type="button" data-preview-device="desktop">เดสก์ท็อป</button>
          <button class="btn btn--ghost btn--xs" type="button" data-preview-device="mobile">มือถือ</button>
          <button class="icon-btn" type="button" data-preview-close aria-label="ปิดพรีวิว">${icon('x', { size: 18 })}</button>
        </div>
      </header>
      <div class="preview-dock__type" data-preview-type-bar hidden>
        <span>ประเภทการสมัครในตัวอย่าง:</span>
        <button class="btn btn--ghost btn--xs" type="button" data-preview-type="individual">รายบุคคล</button>
        <button class="btn btn--ghost btn--xs" type="button" data-preview-type="team">แบบทีม</button>
      </div>
      <div class="preview-dock__viewport">
        <div class="preview-dock__frame" data-preview-body></div>
      </div>
    </div>
  </div>`;

  ctx.render(adminLayout({ content, active: 'activities', session, title: pageTitle }));

  /* ------------------------- interactions ------------------------- */
  const form = qs('#activity-form');
  const list = qs('#custom-field-list');
  const previewDock = qs('[data-preview-dock]');
  const previewBody = qs('[data-preview-body]');
  const previewTypeBar = qs('[data-preview-type-bar]');
  const preview = { open: false, device: 'desktop', type: null };

  const buildPreviewActivity = () => {
    const values = formValues(form);
    const game = games.find((item) => item.id === values.gameId);
    return {
      id: draft.id,
      title: values.title || 'ยังไม่ได้ระบุชื่อกิจกรรม',
      summary: values.summary,
      type: ['individual', 'team', 'both'].includes(values.type) ? values.type : 'individual',
      teamMin: Math.max(2, Number(values.teamMin) || 2),
      teamMax: Math.max(2, Number(values.teamMax) || 5),
      substitutesMax: Math.max(0, Math.min(10, Number(values.substitutesMax) || 0)),
      consentText: values.consentText,
      customFields: state.customFields,
      cover: state.cover,
      game: game ? { name: game.name } : null,
    };
  };

  const renderPreview = () => {
    if (!preview.open || !previewBody) return;
    const activity = buildPreviewActivity();
    const type = activity.type === 'both'
      ? (preview.type ?? 'individual')
      : (activity.type === 'team' ? 'team' : 'individual');
    if (previewTypeBar) {
      previewTypeBar.hidden = activity.type !== 'both';
      previewTypeBar.querySelectorAll('[data-preview-type]').forEach((button) => {
        button.classList.toggle('is-active', button.dataset.previewType === type);
      });
    }
    previewBody.innerHTML = renderRegistrationForm({
      activity, type, mode: 'register', formId: 'preview-registration-form',
    }).value;
    const previewForm = previewBody.querySelector('#preview-registration-form');
    if (!previewForm) return;
    previewForm.addEventListener('submit', (event) => event.preventDefault());
    const submit = previewForm.querySelector('[data-submit]');
    if (submit) {
      submit.disabled = true;
      submit.title = 'พรีวิวเท่านั้น ไม่สามารถส่งใบสมัครได้';
    }
    previewForm.querySelectorAll('[data-image-field]').forEach((wrapper) => {
      const input = wrapper.querySelector('.image-field__input');
      const status = wrapper.querySelector('[data-image-status]');
      const errorNode = wrapper.querySelector('[data-image-error]');
      input?.addEventListener('change', () => {
        const files = [...(input.files ?? [])];
        input.value = '';
        const invalid = files.find((file) => !ANSWER_IMAGE.types.includes(file.type));
        const oversized = files.find((file) => file.size > ANSWER_IMAGE.maxBytes);
        if (errorNode) {
          errorNode.textContent = invalid
            ? 'รองรับเฉพาะไฟล์ PNG, JPG หรือ WebP'
            : oversized
              ? `ไฟล์มีขนาดใหญ่เกินกำหนด (สูงสุด ${Math.round(ANSWER_IMAGE.maxBytes / 1024 / 1024)} MB ต่อรูป)`
              : '';
        }
        if (status) status.textContent = files.length ? `ตัวอย่าง: เลือกไฟล์ ${files.map((file) => file.name).join(', ')}` : '';
      });
    });
  };

  const schedulePreview = throttle(() => renderPreview(), 120);

  const refreshFields = () => {
    if (list) list.innerHTML = fieldListMarkup(state.customFields).value;
    const counter = qs('[data-field-count]');
    if (counter) counter.textContent = String(state.customFields.length);
    if (preview.open) renderPreview();
  };

  const refreshCover = () => {
    const preview = qs('[data-cover-preview]');
    if (preview) {
      preview.innerHTML = state.cover
        ? html`<img src="${state.cover}" alt="ภาพปกกิจกรรม">`.value
        : html`<span class="cover-uploader__placeholder">${icon('image', { size: 30 })}<span>ยังไม่มีภาพปก</span></span>`.value;
    }
    const remove = qs('[data-remove-cover]');
    if (remove) remove.hidden = !state.cover;
  };

  qs('#cover-input')?.addEventListener('change', async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      state.cover = await MediaService.uploadImage(file, { folder: 'covers' });
      refreshCover();
      toast.success('อัปเดตภาพปกแล้ว (ยังไม่บันทึก)');
    } catch (error) {
      toast.error(error?.message || 'ไม่สามารถอ่านไฟล์ภาพได้');
    } finally {
      event.target.value = '';
    }
  });

  qs('[data-remove-cover]')?.addEventListener('click', () => {
    state.cover = null;
    refreshCover();
    if (preview.open) renderPreview();
  });

  form?.addEventListener('input', () => { if (preview.open) schedulePreview(); });
  form?.addEventListener('change', () => { if (preview.open) schedulePreview(); });

  qs('[data-preview]')?.addEventListener('click', () => {
    preview.open = true;
    if (previewDock) {
      previewDock.hidden = false;
      previewDock.dataset.device = preview.device;
      previewDock.querySelectorAll('[data-preview-device]').forEach((button) => {
        button.classList.toggle('is-active', button.dataset.previewDevice === preview.device);
      });
    }
    renderPreview();
  });

  previewDock?.addEventListener('click', (event) => {
    const close = event.target.closest('[data-preview-close]');
    if (close) {
      preview.open = false;
      previewDock.hidden = true;
      if (previewBody) previewBody.innerHTML = '';
      return;
    }
    const device = event.target.closest('[data-preview-device]');
    if (device) {
      preview.device = device.dataset.previewDevice;
      previewDock.dataset.device = preview.device;
      previewDock.querySelectorAll('[data-preview-device]').forEach((button) => {
        button.classList.toggle('is-active', button.dataset.previewDevice === preview.device);
      });
      return;
    }
    const typeButton = event.target.closest('[data-preview-type]');
    if (typeButton) {
      preview.type = typeButton.dataset.previewType;
      renderPreview();
    }
  });

  const typeSelect = form?.querySelector('[name="type"]');
  const syncTeamSettings = () => {
    const block = qs('[data-team-settings]');
    if (block) block.hidden = typeSelect?.value === 'individual';
  };
  typeSelect?.addEventListener('change', syncTeamSettings);
  syncTeamSettings();

  const openFieldEditor = (field = null) => {
    const isNew = !field;
    const current = field ?? {
      id: uuid(), name: '', label: '', type: 'text', placeholder: '', description: '',
      required: false, options: [], defaultValue: '', order: state.customFields.length,
      validation: {
        min: '', max: '', minLength: '', maxLength: '', minSelections: '', maxSelections: '',
        pattern: '', patternMessage: '',
      },
    };

    const modal = openModal({
      title: isNew ? 'เพิ่มคำถามใหม่' : 'แก้ไขคำถาม',
      size: 'lg',
      content: html`<form id="field-form" class="field-builder" novalidate>
        <div class="form-grid">
          ${textField({ label: 'ชื่อคำถาม', name: 'label', value: current.label, required: true, maxlength: 120, placeholder: 'เช่น ตำแหน่งที่ต้องการ' })}
          ${selectField({ label: 'ชนิดฟิลด์', name: 'type', value: current.type, options: FIELD_TYPES, required: true })}
        </div>
        ${isNew
          ? textField({ label: 'Key ทางเทคนิค (ไม่บังคับ)', name: 'fieldName', value: '', placeholder: 'auto จากชื่อคำถาม เช่น position', help: 'ใช้ a-z, 0-9 และ _ เท่านั้น' })
          : html`<p class="hint">Key ทางเทคนิค: <code>${current.name}</code> (คงเดิมเพื่อรักษาคำตอบของใบสมัครเก่า)</p>`}
        <div class="form-grid">
          ${textField({ label: 'Placeholder', name: 'placeholder', value: current.placeholder, maxlength: 160 })}
          ${textField({ label: 'ค่าเริ่มต้น (Default)', name: 'defaultValue', value: current.defaultValue })}
        </div>
        ${textareaField({ label: 'คำอธิบายใต้ช่องกรอก', name: 'description', value: current.description, rows: 2, maxlength: 400 })}
        <div data-options-wrap>
          ${textareaField({ label: 'ตัวเลือก (หนึ่งบรรทัดต่อตัวเลือก)', name: 'options', value: (current.options ?? []).join('\n'), rows: 4, help: 'ใช้กับชนิด Select, Radio และ Multi-select' })}
        </div>
        <details class="field-advanced">
          <summary>${icon('settings', { size: 15 })} การตรวจสอบขั้นสูง (ไม่บังคับ)</summary>
          <div class="form-grid form-grid--three">
            ${textField({ label: 'ค่าต่ำสุด (Number/Date)', name: 'min', value: current.validation?.min ?? '', placeholder: 'เช่น 1 หรือ 2026-01-01' })}
            ${textField({ label: 'ค่าสูงสุด (Number/Date)', name: 'max', value: current.validation?.max ?? '', placeholder: 'เช่น 10 หรือ 2026-12-31' })}
            ${textField({ label: 'ความยาวขั้นต่ำ', name: 'minLength', type: 'number', value: current.validation?.minLength ?? '' })}
            ${textField({ label: 'ความยาวสูงสุด', name: 'maxLength', type: 'number', value: current.validation?.maxLength ?? '' })}
            ${textField({ label: 'เลือกขั้นต่ำ (Multi)', name: 'minSelections', type: 'number', value: current.validation?.minSelections ?? '' })}
            ${textField({ label: 'เลือกสูงสุด (Multi)', name: 'maxSelections', type: 'number', value: current.validation?.maxSelections ?? '' })}
            ${textField({ label: 'Pattern (RegExp)', name: 'pattern', value: current.validation?.pattern ?? '', placeholder: '^[0-9]+$' })}
            ${textField({ label: 'ข้อความเมื่อ Pattern ไม่ผ่าน', name: 'patternMessage', value: current.validation?.patternMessage ?? '', placeholder: 'เช่น ต้องเป็นตัวเลขเท่านั้น' })}
          </div>
          <p class="hint">ค่าต่ำสุด/สูงสุดใช้กับ Number และ Date · จำนวนเลือกใช้กับ Multi-select</p>
        </details>
        <div class="field-builder__footer">
          ${switchField({ label: 'บังคับกรอก (Required)', name: 'required', checked: current.required })}
        </div>
      </form>`,
      actions: html`<button class="btn btn--ghost" type="button" data-modal-close>ยกเลิก</button>
        <button class="btn btn--primary" type="button" data-field-save>${icon('save', { size: 16 })} บันทึกคำถาม</button>`,
    });

    const fieldForm = modal.dialog.querySelector('#field-form');
    const typeField = fieldForm.querySelector('[name="type"]');
    const optionsWrap = fieldForm.querySelector('[data-options-wrap]');
    const syncOptions = () => { optionsWrap.hidden = !['select', 'radio', 'multiselect'].includes(typeField.value); };
    typeField.addEventListener('change', syncOptions);
    syncOptions();

    modal.dialog.querySelector('[data-field-save]').addEventListener('click', () => {
      const values = formValues(fieldForm);
      if (!values.label.trim()) {
        setFieldError(fieldForm.querySelector('[name="label"]'), 'กรุณากรอกชื่อคำถาม');
        return;
      }
      if (['select', 'radio', 'multiselect'].includes(values.type) && !values.options.split('\n').some((line) => line.trim())) {
        setFieldError(fieldForm.querySelector('[name="options"]'), 'กรุณาเพิ่มตัวเลือกอย่างน้อย 1 รายการ');
        return;
      }
      const options = values.options.split('\n').map((line) => line.trim()).filter(Boolean);
      let fieldName = current.name;
      if (isNew) {
        const rawKey = String(values.fieldName ?? '').trim().toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^_+|_+$/g, '');
        fieldName = rawKey || uniqueFieldName(values.label, state.customFields);
        if (state.customFields.some((item) => item.name === fieldName)) {
          setFieldError(fieldForm.querySelector('[name="fieldName"]'), 'key นี้ถูกใช้แล้ว');
          return;
        }
      }
      const next = {
        ...current,
        label: values.label.trim(),
        type: values.type,
        placeholder: values.placeholder.trim(),
        description: values.description.trim(),
        defaultValue: values.defaultValue,
        options,
        required: fieldForm.querySelector('[name="required"]').checked,
        validation: {
          min: values.min, max: values.max, minLength: values.minLength, maxLength: values.maxLength,
          minSelections: values.minSelections, maxSelections: values.maxSelections,
          pattern: values.pattern, patternMessage: values.patternMessage,
        },
        name: fieldName,
      };
      if (isNew) state.customFields.push(next);
      else {
        const index = state.customFields.findIndex((item) => item.id === next.id);
        if (index >= 0) state.customFields[index] = next;
      }
      refreshFields();
      modal.close();
      toast.success(isNew ? 'เพิ่มคำถามแล้ว (ยังไม่บันทึกกิจกรรม)' : 'แก้ไขคำถามแล้ว (ยังไม่บันทึกกิจกรรม)');
    });
  };

  qs('[data-add-field]')?.addEventListener('click', () => openFieldEditor(null));

  list?.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-field-action]');
    if (!button) return;
    const { fieldAction: action, id } = button.dataset;
    const index = state.customFields.findIndex((field) => field.id === id);
    if (index < 0) return;
    if (action === 'up' && index > 0) {
      [state.customFields[index - 1], state.customFields[index]] = [state.customFields[index], state.customFields[index - 1]];
      refreshFields();
    } else if (action === 'down' && index < state.customFields.length - 1) {
      [state.customFields[index + 1], state.customFields[index]] = [state.customFields[index], state.customFields[index + 1]];
      refreshFields();
    } else if (action === 'edit') {
      openFieldEditor(state.customFields[index]);
    } else if (action === 'duplicate') {
      const source = state.customFields[index];
      const clone = {
        ...source,
        id: uuid(),
        name: uniqueFieldName(`${source.name}_copy`, state.customFields),
        label: `${source.label} (สำเนา)`,
        options: [...(source.options ?? [])],
        validation: { ...(source.validation ?? {}) },
        order: index + 1,
      };
      state.customFields.splice(index + 1, 0, clone);
      refreshFields();
      toast.success('ทำสำเนาคำถามแล้ว (ยังไม่บันทึกกิจกรรม)');
    } else if (action === 'delete') {
      const ok = await confirmDialog({ title: 'ลบคำถาม', message: `ต้องการลบคำถาม “${state.customFields[index].label}” หรือไม่?`, confirmLabel: 'ลบคำถาม', danger: true });
      if (!ok) return;
      state.customFields.splice(index, 1);
      refreshFields();
    }
  });

  const saveActivity = async (mode) => {
    if (!form || form.dataset.busy === 'true') return;
    clearFormErrors(form);
    const values = formValues(form);
    const status = mode === 'keep' ? draft.status : mode === 'publish' ? 'published' : 'draft';
    const payload = {
      ...values,
      status,
      featured: Boolean(form.querySelector('[name="featured"]')?.checked),
      autoApprove: Boolean(form.querySelector('[name="autoApprove"]')?.checked),
      registrationOpenAt: fromDateTimeLocal(values.registrationOpenAt),
      registrationCloseAt: fromDateTimeLocal(values.registrationCloseAt),
      eventStartAt: fromDateTimeLocal(values.eventStartAt),
      eventEndAt: fromDateTimeLocal(values.eventEndAt),
      registrationLimit: values.registrationLimit === '' ? null : Number(values.registrationLimit),
      teamMin: Number(values.teamMin) || 2,
      teamMax: Number(values.teamMax) || 2,
      substitutesMax: Number(values.substitutesMax) || 0,
      cover: state.cover,
      customFields: state.customFields,
    };

    const buttons = [...document.querySelectorAll('[data-save]')];
    buttons.forEach((button) => { button.disabled = true; });
    form.dataset.busy = 'true';
    try {
      if (isEdit) {
        await ActivityService.update(draft.id, payload, { actor: session });
        toast.success(status === 'published' ? 'บันทึกและเผยแพร่กิจกรรมแล้ว' : 'บันทึกกิจกรรมแล้ว');
        ctx.navigate(ctx.path, { replace: true });
      } else {
        const created = await ActivityService.create(payload, { actor: session });
        toast.success('สร้างกิจกรรมแล้ว');
        ctx.navigate(`/admin/activities/${created.id}/edit`, { replace: true });
      }
    } catch (error) {
      if (error?.fields) {
        for (const [key, message] of Object.entries(error.fields)) {
          const input = form.querySelector(`[name="${key}"]`);
          if (input) setFieldError(input, message);
        }
      }
      toast.error(error?.message || 'ไม่สามารถบันทึกกิจกรรมได้');
      form.dataset.busy = 'false';
      buttons.forEach((button) => { button.disabled = false; });
    }
  };

  const editor = qs('[data-editor]');
  editor?.addEventListener('click', async (event) => {
    const saveButton = event.target.closest('[data-save]');
    if (saveButton) {
      await saveActivity(saveButton.dataset.save);
      return;
    }
    const deleteButton = event.target.closest('[data-delete-activity]');
    if (deleteButton) {
      const ok = await confirmDialog({
        title: 'ลบกิจกรรม',
        message: `ต้องการลบ “${draft.title}” หรือไม่? ไม่สามารถกู้คืนได้`,
        confirmLabel: 'ลบกิจกรรม',
        danger: true,
      });
      if (!ok) return;
      try {
        await ActivityService.delete(draft.id, { actor: session });
        toast.success('ลบกิจกรรมแล้ว');
        ctx.navigate('/admin/activities');
      } catch (error) {
        toast.error(error.message);
      }
      return;
    }
    const publishButton = event.target.closest('[data-toggle-publish]');
    if (publishButton) {
      try {
        await ActivityService.setStatus(draft.id, isPublished ? 'draft' : 'published', { actor: session });
        toast.success(isPublished ? 'ยกเลิกการเผยแพร่แล้ว' : 'เผยแพร่กิจกรรมแล้ว');
        ctx.navigate(ctx.path, { replace: true });
      } catch (error) {
        toast.error(error.message);
      }
    }
  });
}
