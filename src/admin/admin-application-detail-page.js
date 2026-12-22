import { focusFirstError, formValues, html, qs } from '../utilities/dom.js';
import { adminLayout } from '../layouts/admin-layout.js';
import { icon } from '../components/icons.js';
import { confirmDialog, openModal } from '../components/modal.js';
import { toast } from '../components/toast.js';
import { MediaService } from '../services/media-service.js';
import {
  applyFormErrors, bindRegistrationForm, renderRegistrationForm, validateRegistrationForm,
} from '../components/registration-form.js';
import {
  chip, demoBadge, emptyState, notice, skeletonPage, statusChip,
} from '../components/ui.js';
import { APPLICATION_STATUS, APPLICATION_STATUS_ORDER } from '../config/constants.js';
import { personName, thaiDateTime } from '../utilities/format.js';
import { applicationPeople, teamPlayerCount } from '../utilities/people.js';
import { ApplicationService } from '../services/application-service.js';
import { ActivityService } from '../services/activity-service.js';
import { AuditService } from '../services/audit-service.js';
import { AuthService } from '../services/auth-service.js';
import { isFirebaseMode } from '../config/firebase-config.js';

function metaCard(label, value, iconName) {
  return html`<div class="meta-card">
    <span class="meta-card__icon">${icon(iconName, { size: 17 })}</span>
    <div><span>${label}</span><strong>${value}</strong></div>
  </div>`;
}

function personCard(person, { role = 'สมาชิก' } = {}) {
  if (!person) return '';
  return html`<article class="person-card">
    <header class="person-card__head">
      <span class="person-card__role">${role}</span>
      <strong>${personName(person) || 'ไม่ระบุชื่อ'}</strong>
      <span class="person-card__grade">${person.grade || '—'}${person.room ? `/${person.room}` : ''}</span>
    </header>
    <dl class="person-card__grid">
      <div><dt>เลขประจำตัว</dt><dd>${person.studentId || '—'}</dd></div>
      <div><dt>เบอร์โทร</dt><dd>${person.phone || '—'}</dd></div>
      <div><dt>ชื่อในเกม</dt><dd>${person.inGameName || '—'}</dd></div>
      <div><dt>Game ID</dt><dd>${person.inGameId || '—'}</dd></div>
      <div><dt>แรงค์</dt><dd>${person.rank || '—'}</dd></div>
    </dl>
  </article>`;
}

function answerEntries(application, activity) {
  const fields = activity?.customFields ?? [];
  const labels = application.answerLabels ?? {};
  if (fields.length) {
    const known = new Set(fields.map((field) => field.name));
    const mapped = fields.map((field) => ({
      label: field.label,
      type: field.type,
      value: application.answers?.[field.name],
    }));
    const leftovers = Object.entries(application.answers ?? {})
      .filter(([key]) => !known.has(key))
      .map(([key, value]) => ({
        label: `${labels[key] ?? key} (ฟิลด์เดิม)`,
        type: leftoverType(value),
        value,
      }));
    return [...mapped, ...leftovers];
  }
  return Object.entries(application.answers ?? {}).map(([key, value]) => ({
    label: labels[key] ?? key,
    type: leftoverType(value),
    value,
  }));
}

function imageDescriptors(value) {
  const list = Array.isArray(value) ? value : (value ? [value] : []);
  return list.filter((item) => item && typeof item === 'object'
    && (item.kind === 'data' || item.kind === 'storage')
    && (item.url || item.path));
}

function leftoverType(value) {
  if (imageDescriptors(value).length) return 'image';
  return Array.isArray(value) ? 'multiselect' : 'text';
}

function answerText(entry) {
  const { type, value } = entry;
  if (type === 'image') {
    const images = imageDescriptors(value);
    return images.length ? `${images.length} รูปภาพ` : '—';
  }
  if (type === 'checkbox') return value ? 'ใช่' : 'ไม่ใช่';
  if (Array.isArray(value)) return value.length ? value.join(', ') : '—';
  if (value === null || value === undefined || value === '') return '—';
  return String(value);
}

function answerMarkup(entry) {
  const images = entry.type === 'image' ? imageDescriptors(entry.value) : [];
  if (entry.type !== 'image' || !images.length) {
    return html`<strong>${answerText(entry)}</strong>`;
  }
  return html`<div class="answer-images" data-answer-images>
    ${images.map((image, index) => html`<button class="answer-image" type="button" data-view-image data-image-json="${JSON.stringify(image)}" aria-label="ขยายรูปภาพ ${image.name || index + 1}">
      <span class="answer-image__placeholder" data-image-placeholder>${icon('image', { size: 20 })}</span>
      <img alt="${image.name || 'รูปภาพ'}" data-image-img hidden>
      <span class="answer-image__caption">${image.name || `รูปภาพ ${index + 1}`}</span>
    </button>`)}
  </div>`;
}

export async function adminApplicationDetailPage(ctx) {
  const session = AuthService.getSession();
  const { id } = ctx.params;
  const editing = ctx.query?.edit === '1';
  ctx.render(adminLayout({ content: skeletonPage({ admin: true }), active: 'applications', session, title: 'รายละเอียดใบสมัคร' }));

  const application = await ApplicationService.get(id);
  if (!application) {
    ctx.render(adminLayout({
      content: emptyState({ icon: 'clipboard', title: 'ไม่พบใบสมัคร', message: 'ใบสมัครอาจถูกลบไปแล้ว', action: html`<a class="btn btn--primary" href="#/admin/applications">กลับไปหน้ารวมใบสมัคร</a>` }),
      active: 'applications', session, title: 'ไม่พบใบสมัคร',
    }));
    return;
  }

  const [activity, logs] = await Promise.all([
    application.activityId ? ActivityService.get(application.activityId) : Promise.resolve(null),
    AuditService.query({ search: application.code, limit: 12 }),
  ]);

  const displayName = application.type === 'team'
    ? application.team?.name ?? 'ทีมไม่ระบุชื่อ'
    : personName(application.applicant) || 'ผู้สมัคร';
  const people = applicationPeople(application);
  const answers = answerEntries(application, activity);
  const submittedAt = application.submittedAt || application.createdAt;

  const content = html`<div class="admin-page application-detail" data-application-detail>
    <div class="detail-topbar">
      <a class="btn btn--ghost btn--sm" href="#/admin/applications">${icon('arrowLeft', { size: 16 })} กลับ</a>
      <div class="detail-topbar__title">
        <span class="mono">${application.code}</span>
        ${application.verifyCode ? html`<span class="verify-code-badge">รหัสตรวจสอบ ${application.verifyCode}</span>` : ''}
        <h2>${displayName} ${demoBadge(application.isDemo)}</h2>
        ${statusChip(application.status)}
      </div>
      <div class="detail-topbar__actions">
        ${isFirebaseMode() ? '' : (editing
          ? html`<a class="btn btn--ghost btn--sm" href="#/admin/applications/${id}">${icon('x', { size: 15 })} ยกเลิกแก้ไข</a>`
          : html`<a class="btn btn--secondary btn--sm" href="#/admin/applications/${id}?edit=1">${icon('edit', { size: 15 })} แก้ไขข้อมูล</a>`)}
        <button class="btn btn--danger btn--sm" type="button" data-delete-application>${icon('trash', { size: 15 })} ลบ</button>
      </div>
    </div>

    <div class="detail-meta-grid">
      ${metaCard('กิจกรรม', application.activityTitle, 'trophy')}
      ${metaCard('เกม', application.gameName, 'gamepad')}
      ${metaCard('ประเภท', application.type === 'team' ? `ทีม · ${teamPlayerCount(application)} ผู้เล่น` : 'รายบุคคล', application.type === 'team' ? 'users' : 'user')}
      ${metaCard('สมัครเมื่อ', thaiDateTime(submittedAt), 'calendar')}
      ${metaCard('อัปเดตล่าสุด', thaiDateTime(application.updatedAt), 'refresh')}
      ${metaCard('ผู้ตรวจสอบ', application.reviewedBy || 'ยังไม่มี', 'shield')}
    </div>

    ${editing && !isFirebaseMode() ? (activity ? html`<section class="panel form-panel edit-panel">
      <header class="panel__head"><div><h3>แก้ไขข้อมูลใบสมัคร</h3><p>การแก้ไขจะถูกบันทึกใน Audit Log</p></div>${icon('edit', { size: 18 })}</header>
      ${renderRegistrationForm({ activity, type: application.type, application, mode: 'edit' })}
    </section>` : notice('warning', 'ไม่สามารถแก้ไขได้', 'ไม่พบกิจกรรมต้นทางของใบสมัครนี้')) : ''}

    <div class="application-layout">
      <div class="application-main">
        ${application.type === 'team' ? html`<section class="panel">
          <header class="panel__head"><div><h3>ข้อมูลทีม</h3><p>${application.team?.name} · ${teamPlayerCount(application)} ผู้เล่นหลัก · ${application.team?.substitutes?.length ?? 0} ตัวสำรอง</p></div><span class="chip chip--accent">TEAM</span></header>
          <div class="team-summary">
            <div><span>ชื่อทีม</span><strong>${application.team?.name || '—'}</strong></div>
            <div><span>แท็กทีม</span><strong>${application.team?.tag || '—'}</strong></div>
          </div>
          <h4 class="person-group-title">หัวหน้าทีม</h4>
          ${personCard(application.team?.captain, { role: 'CAPTAIN' })}
          <h4 class="person-group-title">สมาชิกในทีม (${application.team?.members?.length ?? 0})</h4>
          <div class="person-grid">${(application.team?.members ?? []).map((member, index) => personCard(member, { role: `MEMBER ${index + 2}` }))}</div>
          ${(application.team?.substitutes?.length ?? 0) ? html`<h4 class="person-group-title">ตัวสำรอง (${application.team.substitutes.length})</h4>
          <div class="person-grid">${application.team.substitutes.map((member, index) => personCard(member, { role: `SUB ${index + 1}` }))}</div>` : ''}
        </section>` : html`<section class="panel">
          <header class="panel__head"><div><h3>ข้อมูลผู้สมัคร</h3><p>รายละเอียดส่วนตัวและข้อมูลในเกม</p></div><span class="chip chip--neutral">SOLO</span></header>
          ${personCard(application.applicant, { role: 'APPLICANT' })}
        </section>`}

        <section class="panel">
          <header class="panel__head"><div><h3>คำตอบจากแบบฟอร์ม</h3><p>คำถามเพิ่มเติมที่กำหนดในกิจกรรม</p></div>${icon('layers', { size: 18 })}</header>
          ${answers.length ? html`<div class="answer-list">
            ${answers.map((entry) => html`<div class="answer-row ${entry.type === 'image' ? 'answer-row--image' : ''}">
              <span>${entry.label}</span>
              ${answerMarkup(entry)}
            </div>`)}
          </div>` : html`<p class="muted">กิจกรรมนี้ไม่มีคำถามเพิ่มเติม</p>`}
        </section>

        <section class="panel">
          <header class="panel__head"><div><h3>หมายเหตุผู้ดูแล</h3><p>ข้อความล่าสุดที่บันทึกไว้กับใบสมัคร</p></div>${icon('clipboard', { size: 18 })}</header>
          <p class="admin-note ${application.adminNote ? '' : 'is-empty'}">${application.adminNote || 'ยังไม่มีหมายเหตุ'}</p>
        </section>

        <section class="panel">
          <header class="panel__head"><div><h3>ประวัติการดำเนินการ</h3><p>จาก Audit Log ของระบบ</p></div>${icon('clock', { size: 18 })}</header>
          ${logs.length ? html`<ul class="audit-list">
            ${logs.map((log) => html`<li><span class="audit-list__dot"></span><div><strong>${log.summary || log.action}</strong><span>${thaiDateTime(log.createdAt)} · ${log.actorName}</span></div></li>`)}
          </ul>` : html`<p class="muted">ยังไม่มีบันทึกการดำเนินการ</p>`}
        </section>
      </div>

      <aside class="application-aside">
        <section class="panel status-panel">
          <header class="panel__head"><div><h3>สถานะใบสมัคร</h3><p>อัปเดตและส่งหมายเหตุถึงผู้สมัคร</p></div>${statusChip(application.status)}</header>
          <form data-status-form class="status-form">
            <div class="field">
              <label class="field__label" for="status-select">เปลี่ยนสถานะ</label>
              <select class="input select" id="status-select" name="status">
                ${APPLICATION_STATUS_ORDER.map((status) => html`<option value="${status}" ${application.status === status ? 'selected' : ''}>${APPLICATION_STATUS[status].label}</option>`)}
              </select>
            </div>
            <div class="field">
              <label class="field__label" for="status-note">หมายเหตุถึงผู้สมัคร</label>
              <textarea class="input textarea" id="status-note" name="note" rows="4" maxlength="1000" placeholder="เช่น ผ่านการคัดเลือก นัดสัมภาษณ์วันที่...">${application.adminNote ?? ''}</textarea>
              <p class="field__help">ข้อความนี้จะแสดงในหน้าติดตามใบสมัคร</p>
            </div>
            <button class="btn btn--primary btn--block" type="submit">${icon('save', { size: 16 })} บันทึกสถานะ</button>
          </form>
          <div class="quick-status">
            <p>ทางลัด</p>
            <div>
              ${APPLICATION_STATUS_ORDER.map((status) => html`<button class="btn btn--ghost btn--xs" type="button" data-quick-status="${status}">${APPLICATION_STATUS[status].label}</button>`)}
            </div>
          </div>
        </section>

        <section class="panel side-info">
          <header class="panel__head"><div><h3>ข้อมูลการติดตาม</h3></div>${icon('key', { size: 18 })}</header>
          <dl>
            <div><dt>รหัสตรวจสอบ 4 หลัก</dt><dd class="mono">${application.verifyCode ?? '—'}</dd></div>
            <div><dt>รหัสใบสมัคร</dt><dd class="mono">${application.code}</dd></div>
            <div><dt>รหัสติดตาม</dt><dd>จัดเก็บแบบแฮช (SHA-256) ไม่สามารถแสดงซ้ำได้</dd></div>
            <div><dt>ช่องทาง</dt><dd>${application.source === 'demo' ? 'ข้อมูล DEMO' : 'เว็บไซต์'}</dd></div>
            <div><dt>จำนวนสมาชิก</dt><dd>${people.length} คน</dd></div>
            <div><dt>สถานะปัจจุบัน</dt><dd>${chip(APPLICATION_STATUS[application.status]?.label ?? application.status, APPLICATION_STATUS[application.status]?.tone ?? 'neutral')}</dd></div>
          </dl>
        </section>

        <div class="aside-note">
          <span class="aside-note__icon">${icon('shield', { size: 20 })}</span>
          <div><strong>ข้อมูลส่วนบุคคล</strong><p>หน้านี้เข้าถึงได้เฉพาะผู้ดูแลที่เข้าสู่ระบบแล้วเท่านั้น</p></div>
        </div>
      </aside>
    </div>
  </div>`;

  ctx.render(adminLayout({ content, active: 'applications', session, title: 'รายละเอียดใบสมัคร' }));

  /* ---------------------- answer images ---------------------- */
  const detail = qs('[data-application-detail]');
  detail?.querySelectorAll('[data-view-image]').forEach(async (button) => {
    let descriptor;
    try { descriptor = JSON.parse(button.dataset.imageJson || 'null'); } catch { return; }
    const img = button.querySelector('[data-image-img]');
    const placeholder = button.querySelector('[data-image-placeholder]');
    try {
      const url = await MediaService.resolveImage(descriptor);
      if (!url) throw new Error('ไม่พบรูปภาพ');
      if (img) { img.src = url; img.hidden = false; }
      if (placeholder) placeholder.hidden = true;
    } catch {
      if (placeholder) placeholder.textContent = 'โหลดรูปไม่ได้';
    }
  });

  detail?.addEventListener('click', async (event) => {
    const button = event.target.closest('[data-view-image]');
    if (!button) return;
    let descriptor;
    try { descriptor = JSON.parse(button.dataset.imageJson || 'null'); } catch { return; }
    try {
      const url = await MediaService.resolveImage(descriptor);
      if (!url) throw new Error('ไม่พบรูปภาพ');
      openModal({
        title: descriptor?.name || 'รูปภาพจากใบสมัคร',
        size: 'lg',
        className: 'modal--image',
        content: html`<div class="image-lightbox"><img src="${url}" alt="${descriptor?.name || 'รูปภาพ'}"></div>`,
      });
    } catch (error) {
      toast.error(error?.message || 'ไม่สามารถแสดงรูปภาพได้');
    }
  });

  /* ---------------------- edit form ---------------------- */
  const editForm = qs('#registration-form');
  if (editForm && activity) {
    bindRegistrationForm(editForm, activity);
    editForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      const { valid, payload } = validateRegistrationForm(editForm, activity);
      if (!valid) {
        focusFirstError(editForm);
        toast.error('กรุณาตรวจสอบข้อมูลในแบบฟอร์ม');
        return;
      }
      const submit = editForm.querySelector('[data-submit]');
      submit.disabled = true;
      try {
        await ApplicationService.update(id, payload, { actor: session });
        toast.success('บันทึกการแก้ไขใบสมัครแล้ว');
        ctx.navigate(`/admin/applications/${id}`);
      } catch (error) {
        if (error?.fields) applyFormErrors(editForm, error.fields);
        toast.error(error?.message || 'ไม่สามารถบันทึกได้');
        submit.disabled = false;
      }
    });
  }

  /* ---------------------- status workflow ---------------------- */
  const statusForm = qs('[data-status-form]');
  statusForm?.addEventListener('submit', async (event) => {
    event.preventDefault();
    const values = formValues(statusForm);
    const submit = statusForm.querySelector('button[type="submit"]');
    submit.disabled = true;
    try {
      await ApplicationService.updateStatus(id, values.status, { note: values.note, actor: session });
      toast.success('อัปเดตสถานะใบสมัครแล้ว');
      ctx.navigate(`/admin/applications/${id}`, { replace: true });
    } catch (error) {
      toast.error(error.message);
      submit.disabled = false;
    }
  });

  qs('.quick-status')?.addEventListener('click', (event) => {
    const button = event.target.closest('[data-quick-status]');
    if (!button) return;
    const select = statusForm?.querySelector('[name="status"]');
    if (select) select.value = button.dataset.quickStatus;
    statusForm?.querySelector('[name="note"]')?.focus();
  });

  qs('[data-delete-application]')?.addEventListener('click', async () => {
    const ok = await confirmDialog({
      title: 'ลบใบสมัคร',
      message: `ต้องการลบใบสมัคร ${application.code} ของ “${displayName}” หรือไม่? ไม่สามารถกู้คืนได้`,
      confirmLabel: 'ลบใบสมัคร',
      danger: true,
    });
    if (!ok) return;
    try {
      await ApplicationService.delete(id, { actor: session });
      toast.success('ลบใบสมัครแล้ว');
      ctx.navigate('/admin/applications');
    } catch (error) {
      toast.error(error.message);
    }
  });
}
