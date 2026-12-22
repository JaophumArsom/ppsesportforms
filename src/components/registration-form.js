import {
  clearFieldError, clearFormErrors, html, setFieldError,
} from '../utilities/dom.js';
import { ANSWER_IMAGE, GRADES } from '../config/constants.js';
import {
  checkboxField, fieldId, radioGroupField, selectField, textField, textareaField,
} from './ui.js';
import { icon } from './icons.js';
import { normalizePerson, validateSubmission } from '../services/application-model.js';
import { MediaService } from '../services/media-service.js';
import { toast } from './toast.js';

/* ------------------------------------------------------------------ */
/* Field groups                                                        */
/* ------------------------------------------------------------------ */

function personFields(prefix, person = {}) {
  return html`
    ${textField({ label: 'ชื่อ', name: `${prefix}.firstName`, value: person.firstName, placeholder: 'ชื่อจริง', required: true, maxlength: 80 })}
    ${textField({ label: 'นามสกุล', name: `${prefix}.lastName`, value: person.lastName, placeholder: 'นามสกุล', required: true, maxlength: 80 })}
    ${selectField({ label: 'ระดับชั้น', name: `${prefix}.grade`, value: person.grade, options: GRADES, placeholder: 'เลือกชั้น', required: true })}
    ${textField({ label: 'ห้อง', name: `${prefix}.room`, value: person.room, placeholder: 'เช่น 1', required: true, maxlength: 20 })}
    ${textField({ label: 'เลขประจำตัวนักเรียน', name: `${prefix}.studentId`, value: person.studentId, placeholder: 'เช่น 12345', required: true, inputmode: 'numeric', maxlength: 20 })}
    ${textField({ label: 'เบอร์โทรศัพท์', name: `${prefix}.phone`, type: 'tel', value: person.phone, placeholder: '08xxxxxxxx', required: true, inputmode: 'tel', maxlength: 20 })}
    ${textField({ label: 'ชื่อในเกม (IGN)', name: `${prefix}.inGameName`, value: person.inGameName, placeholder: 'ชื่อที่ใช้ในเกม', required: true, maxlength: 80 })}
    ${textField({ label: 'ไอดีในเกม', name: `${prefix}.inGameId`, value: person.inGameId, placeholder: 'UID / ไอดีผู้เล่น', required: true, maxlength: 80 })}
    ${textField({ label: 'แรงค์ / ระดับฝีมือ', name: `${prefix}.rank`, value: person.rank, placeholder: 'เช่น Diamond (ไม่บังคับ)', maxlength: 60 })}
  `;
}

function memberRow(kind, index, person = {}) {
  const isSub = kind === 'substitutes';
  const prefix = `team.${kind}.${index}`;
  return html`<fieldset class="member-card" data-member-row data-kind="${kind}" data-prefix-base="team.${kind}" data-index="${index}">
    <legend class="member-card__head">
      <span class="member-card__title" data-member-title>${isSub ? `ตัวสำรอง ${index + 1}` : `สมาชิก ${index + 2}`}</span>
      <button class="icon-btn icon-btn--danger" type="button" data-remove-member aria-label="ลบรายชื่อนี้">${icon('trash', { size: 16 })}</button>
    </legend>
    <div class="form-grid form-grid--person">${personFields(prefix, person)}</div>
  </fieldset>`;
}

function validationHint(field) {
  const rules = field.validation ?? {};
  const parts = [];
  if (rules.minLength) parts.push(`ขั้นต่ำ ${rules.minLength} ตัวอักษร`);
  if (rules.maxLength) parts.push(`ไม่เกิน ${rules.maxLength} ตัวอักษร`);
  if (field.type === 'number' && (rules.min !== '' || rules.max !== '')) {
    parts.push(`ช่วง ${rules.min || '-'} ถึง ${rules.max || '-'}`);
  }
  if (field.type === 'date' && (rules.min || rules.max)) {
    parts.push(`ช่วงวันที่ ${rules.min || '-'} ถึง ${rules.max || '-'}`);
  }
  if (field.type === 'multiselect') {
    if (rules.minSelections) parts.push(`เลือกอย่างน้อย ${rules.minSelections} ข้อ`);
    if (rules.maxSelections) parts.push(`เลือกไม่เกิน ${rules.maxSelections} ข้อ`);
  }
  if (rules.pattern) parts.push('ต้องตรงตามรูปแบบที่กำหนด');
  return parts.join(' · ');
}

function imageValues(value) {
  const items = Array.isArray(value) ? value : (value ? [value] : []);
  return items.filter((item) => item && typeof item === 'object').slice(0, ANSWER_IMAGE.maxFiles);
}

function imageField(field, value) {
  const name = `custom.${field.name}`;
  const inputId = fieldId(name);
  const current = imageValues(value);
  const help = [field.description, `PNG / JPG / WebP · ไม่เกิน ${Math.round(ANSWER_IMAGE.maxBytes / 1024 / 1024)} MB / รูป · สูงสุด ${ANSWER_IMAGE.maxFiles} รูป`]
    .filter(Boolean).join(' · ');
  return html`<div class="field field--image" data-image-field="${field.name}">
    <span class="field__label">${field.label}${field.required ? html`<span class="req" aria-hidden="true">*</span>` : ''}</span>
    <input type="hidden" name="${name}" value="${JSON.stringify(current)}">
    <div class="image-field__list" data-image-list></div>
    <div class="image-field__actions">
      <label class="btn btn--secondary btn--sm" for="${inputId}">${icon('upload', { size: 15 })} เลือกรูปภาพ</label>
      <input class="image-field__input" id="${inputId}" type="file" accept="${ANSWER_IMAGE.accept}" multiple hidden>
      <span class="image-field__status" data-image-status></span>
    </div>
    ${help ? html`<p class="field__help">${help}</p>` : ''}
    <p class="image-field__error" data-image-error></p>
  </div>`;
}

function customFieldInput(field, value) {
  const name = `custom.${field.name}`;
  const help = [field.description, validationHint(field)].filter(Boolean).join(' · ');
  const required = Boolean(field.required);
  switch (field.type) {
    case 'image':
      return imageField(field, value);
    case 'textarea':
      return textareaField({ label: field.label, name, value, placeholder: field.placeholder, help, required, rows: 4, maxlength: field.validation?.maxLength || undefined });
    case 'select':
      return selectField({ label: field.label, name, value, options: field.options, placeholder: field.placeholder || 'เลือก...', help, required });
    case 'radio':
      return radioGroupField({ label: field.label, name, value, options: field.options, help, required });
    case 'checkbox':
      return checkboxField({ label: field.label, name, checked: Boolean(value), help, required });
    case 'multiselect':
      return html`<div class="field field--checks">
        <span class="field__label">${field.label}${required ? html`<span class="req" aria-hidden="true">*</span>` : ''}</span>
        <div class="check-group">
          ${(field.options ?? []).map((option) => html`<label class="check">
            <input type="checkbox" name="${name}" value="${option}" ${Array.isArray(value) && value.includes(option) ? 'checked' : ''}>
            <span class="check__box">${icon('check', { size: 13 })}</span>
            <span class="check__label">${option}</span>
          </label>`)}
          ${!(field.options ?? []).length ? html`<span class="hint">ยังไม่ได้กำหนดตัวเลือก</span>` : ''}
        </div>
        ${help ? html`<p class="field__help">${help}</p>` : ''}
      </div>`;
    case 'phone':
      return textField({ label: field.label, name, type: 'tel', inputmode: 'tel', value, placeholder: field.placeholder || '08xxxxxxxx', help, required });
    case 'email':
      return textField({ label: field.label, name, type: 'email', value, placeholder: field.placeholder || 'name@example.com', help, required });
    case 'date':
      return textField({
        label: field.label, name, type: 'date', value, help, required,
        min: field.validation?.min || undefined, max: field.validation?.max || undefined,
      });
    case 'time':
      return textField({ label: field.label, name, type: 'time', value, help, required });
    case 'url':
      return textField({ label: field.label, name, type: 'url', value, placeholder: field.placeholder || 'https://...', help, required });
    case 'number':
      return textField({
        label: field.label, name, type: 'number', value, placeholder: field.placeholder, help, required,
        min: field.validation?.min !== '' ? field.validation?.min : undefined,
        max: field.validation?.max !== '' ? field.validation?.max : undefined,
      });
    default:
      return textField({ label: field.label, name, value, placeholder: field.placeholder, help, required, maxlength: field.validation?.maxLength || undefined });
  }
}

function customFieldsSection(fields, answers, index) {
  if (!fields?.length) return '';
  return html`<section class="form-section">
    <header class="form-section__head">
      <span class="form-section__index">${String(index).padStart(2, '0')}</span>
      <div><h2>คำถามเพิ่มเติม</h2><p>คำถามเฉพาะของกิจกรรมนี้ กำหนดโดยผู้จัดกิจกรรม</p></div>
    </header>
    <div class="form-grid form-grid--one">
      ${fields.map((field) => customFieldInput(field, answers?.[field.name]))}
    </div>
  </section>`;
}

/* ------------------------------------------------------------------ */
/* Form rendering                                                      */
/* ------------------------------------------------------------------ */

export function renderRegistrationForm({
  activity, type, application = null, mode = 'register', formId = 'registration-form',
}) {
  const isTeam = type === 'team';
  const applicant = application?.applicant ?? {};
  const team = application?.team ?? {};
  const answers = application?.answers ?? {};

  return html`<form class="reg-form" id="${formId}" data-registration-form data-mode="${mode}" data-type="${type}" novalidate>
    ${isTeam ? html`
      <section class="form-section">
        <header class="form-section__head">
          <span class="form-section__index">01</span>
          <div><h2>ข้อมูลทีม</h2><p>ชื่อทีมจะแสดงในตารางการแข่งขัน</p></div>
        </header>
        <div class="form-grid">
          ${textField({ label: 'ชื่อทีม', name: 'team.name', value: team.name, placeholder: 'ชื่อทีมของคุณ', required: true, maxlength: 100 })}
          ${textField({ label: 'แท็กทีม', name: 'team.tag', value: team.tag, placeholder: 'เช่น PPS (ไม่บังคับ)', maxlength: 20 })}
        </div>
      </section>

      <section class="form-section">
        <header class="form-section__head">
          <span class="form-section__index">02</span>
          <div><h2>หัวหน้าทีม</h2><p>ใช้เป็นผู้ติดต่อหลักของทีม</p></div>
        </header>
        <div class="form-grid form-grid--person">${personFields('team.captain', team.captain)}</div>
      </section>

      <section class="form-section">
        <header class="form-section__head">
          <span class="form-section__index">03</span>
          <div>
            <h2>สมาชิกในทีม <span class="form-section__count" data-team-count></span></h2>
            <p>ทีมหลัก ${activity.teamMin}–${activity.teamMax} คน (รวมหัวหน้าทีม)</p>
          </div>
        </header>
        <div class="form-alert" data-error-for="teamSize"></div>
        <div class="form-alert" data-error-for="studentIds"></div>
        <div class="member-list" id="team-members">
          ${(team.members ?? []).map((member, index) => memberRow('members', index, member))}
        </div>
        <button class="btn btn--ghost btn--sm" type="button" data-add-member="members">${icon('plus', { size: 16 })} เพิ่มสมาชิก</button>
      </section>

      ${activity.substitutesMax > 0 ? html`<section class="form-section">
        <header class="form-section__head">
          <span class="form-section__index">04</span>
          <div>
            <h2>ตัวสำรอง <span class="form-section__count" data-sub-count></span></h2>
            <p>ไม่บังคับ · รับได้สูงสุด ${activity.substitutesMax} คน</p>
          </div>
        </header>
        <div class="member-list" id="team-substitutes">
          ${(team.substitutes ?? []).map((member, index) => memberRow('substitutes', index, member))}
        </div>
        <button class="btn btn--ghost btn--sm" type="button" data-add-member="substitutes">${icon('plus', { size: 16 })} เพิ่มตัวสำรอง</button>
      </section>` : ''}
    ` : html`
      <section class="form-section">
        <header class="form-section__head">
          <span class="form-section__index">01</span>
          <div><h2>ข้อมูลผู้สมัคร</h2><p>ข้อมูลใช้ติดต่อและตรวจสอบสิทธิ์การสมัคร</p></div>
        </header>
        <div class="form-grid form-grid--person">${personFields('applicant', applicant)}</div>
      </section>
    `}

    ${customFieldsSection(activity.customFields, answers, isTeam ? (activity.substitutesMax > 0 ? 5 : 4) : 2)}

    ${mode === 'register' ? html`<div class="consent-box">
      ${checkboxField({
        label: activity.consentText || 'ข้าพเจ้ายืนยันว่าข้อมูลที่กรอกเป็นความจริง และยินยอมให้ผู้จัดกิจกรรมใช้ข้อมูลเพื่อการพิจารณาใบสมัคร',
        name: 'consent',
        required: true,
      })}
    </div>` : ''}

    <div class="form-submit">
      <button class="btn btn--primary btn--lg" type="submit" data-submit>
        ${icon(mode === 'edit' ? 'save' : 'send', { size: 18 })}
        ${mode === 'edit' ? 'บันทึกการแก้ไข' : 'ส่งใบสมัคร'}
      </button>
      <p>${mode === 'edit' ? 'การแก้ไขข้อมูลจะถูกบันทึกใน Audit Log' : 'หลังส่งสำเร็จ ระบบจะแสดงรหัสตรวจสอบ 4 หลักและรหัสใบสมัคร'}</p>
    </div>
  </form>`;
}

/* ------------------------------------------------------------------ */
/* Reading + validating                                               */
/* ------------------------------------------------------------------ */

function readPerson(form, prefix) {
  const value = (key) => form.querySelector(`[name="${prefix}.${key}"]`)?.value ?? '';
  return normalizePerson({
    firstName: value('firstName'),
    lastName: value('lastName'),
    grade: value('grade'),
    room: value('room'),
    studentId: value('studentId'),
    phone: value('phone'),
    inGameName: value('inGameName'),
    inGameId: value('inGameId'),
    rank: value('rank'),
  });
}

function readImageValues(fieldEl) {
  try {
    const parsed = JSON.parse(fieldEl?.value ?? '[]');
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeImageValues(fieldEl, values) {
  fieldEl.value = JSON.stringify(values.slice(0, ANSWER_IMAGE.maxFiles));
}

export function collectRegistrationPayload(form, activity) {
  const type = form.dataset.type;
  let applicant = null;
  let team = null;

  if (type === 'individual') {
    applicant = readPerson(form, 'applicant');
  } else {
    const members = [...form.querySelectorAll('#team-members [data-member-row]')]
      .map((row) => readPerson(form, `${row.dataset.prefixBase}.${row.dataset.index}`));
    const substitutes = [...form.querySelectorAll('#team-substitutes [data-member-row]')]
      .map((row) => readPerson(form, `${row.dataset.prefixBase}.${row.dataset.index}`));
    team = {
      name: form.querySelector('[name="team.name"]')?.value ?? '',
      tag: form.querySelector('[name="team.tag"]')?.value ?? '',
      captain: readPerson(form, 'team.captain'),
      members,
      substitutes,
    };
  }

  const answers = {};
  for (const field of activity.customFields ?? []) {
    const name = `custom.${field.name}`;
    if (field.type === 'image') {
      answers[field.name] = readImageValues(form.querySelector(`[name="${name}"]`));
    } else if (field.type === 'checkbox') {
      answers[field.name] = Boolean(form.querySelector(`[name="${name}"]`)?.checked);
    } else if (field.type === 'multiselect') {
      answers[field.name] = [...form.querySelectorAll(`[name="${name}"]:checked`)].map((input) => input.value);
    } else if (field.type === 'radio') {
      answers[field.name] = form.querySelector(`[name="${name}"]:checked`)?.value ?? '';
    } else {
      answers[field.name] = form.querySelector(`[name="${name}"]`)?.value?.trim() ?? '';
    }
  }

  return { applicant, team, answers };
}

function setAlert(form, key, message) {
  const holder = form.querySelector(`[data-error-for="${key}"]`);
  if (!holder) return;
  holder.textContent = message;
  holder.classList.add('is-visible');
}

export function applyFormErrors(form, fields = {}) {
  for (const [key, message] of Object.entries(fields)) {
    const input = [...form.querySelectorAll('[name]')].find((node) => node.name === key);
    if (input) setFieldError(input, message);
    else {
      const holder = form.querySelector(`[data-error-for="${key}"]`);
      if (holder) {
        holder.textContent = message;
        holder.classList.add('is-visible');
      }
    }
    if (key.startsWith('custom.')) {
      const wrapper = form.querySelector(`[data-image-field="${key.slice(7)}"]`);
      const errorNode = wrapper?.querySelector('[data-image-error]');
      if (errorNode) errorNode.textContent = message;
    }
  }
}

/**
 * Validates the form, paints inline errors and returns
 * { valid, errors, payload }.
 */
export function validateRegistrationForm(form, activity) {
  clearFormErrors(form);
  form.querySelectorAll('.form-alert').forEach((node) => {
    node.textContent = '';
    node.classList.remove('is-visible');
  });
  form.querySelectorAll('[data-image-error]').forEach((node) => { node.textContent = ''; });

  const type = form.dataset.type;
  const payload = collectRegistrationPayload(form, activity);
  const errors = validateSubmission(activity, type, payload);

  const consent = form.querySelector('[name="consent"]');
  if (consent && !consent.checked) errors.consent = 'กรุณายืนยันความถูกต้องของข้อมูลก่อนส่งใบสมัคร';

  for (const [key, message] of Object.entries(errors)) {
    const input = [...form.querySelectorAll('[name]')].find((node) => node.name === key);
    if (input) setFieldError(input, message);
    else setAlert(form, key, message);
    if (key.startsWith('custom.')) {
      const wrapper = form.querySelector(`[data-image-field="${key.slice(7)}"]`);
      const errorNode = wrapper?.querySelector('[data-image-error]');
      if (errorNode) errorNode.textContent = message;
    }
  }

  return { valid: Object.keys(errors).length === 0, errors, payload };
}

/* ------------------------------------------------------------------ */
/* Image upload interactions                                           */
/* ------------------------------------------------------------------ */

const previewCache = new WeakMap();

function paintThumbs(wrapper, values, previewUrls = []) {
  const list = wrapper.querySelector('[data-image-list]');
  if (!list) return;
  list.innerHTML = values.map((descriptor, index) => {
    const preview = previewUrls[index];
    return html`<div class="image-thumb" data-image-thumb data-image-index="${index}">
      ${preview
        ? html`<img src="${preview}" alt="${descriptor.name || 'รูปที่อัปโหลด'}">`
        : html`<span class="image-thumb__placeholder" data-image-placeholder>${icon('image', { size: 20 })}</span>`}
      <button class="image-thumb__remove" type="button" data-image-remove aria-label="ลบรูปภาพนี้">${icon('x', { size: 13 })}</button>
      <span class="image-thumb__name">${descriptor.name || 'รูปภาพ'}</span>
    </div>`.value;
  }).join('');

  const input = wrapper.querySelector('.image-field__input');
  if (input) input.disabled = values.length >= ANSWER_IMAGE.maxFiles;
}

function syncUploadState(form) {
  const active = Boolean(form.dataset.uploading || 'false') === true;
  const submit = form.querySelector('[data-submit]');
  if (submit && form.dataset.busy !== 'true') submit.disabled = active;
}

async function hydrateImagePreviews(form) {
  const wrappers = [...form.querySelectorAll('[data-image-field]')];
  await Promise.all(wrappers.map(async (wrapper) => {
    const hidden = wrapper.querySelector('input[type="hidden"]');
    const values = readImageValues(hidden);
    if (!values.length) {
      paintThumbs(wrapper, [], []);
      return;
    }
    const cached = previewCache.get(wrapper) ?? [];
    const urls = await Promise.all(values.map(async (descriptor, index) => {
      if (cached[index]) return cached[index];
      if (descriptor.kind === 'data' && descriptor.url) return descriptor.url;
      try { return await MediaService.resolveImage(descriptor); } catch { return ''; }
    }));
    previewCache.set(wrapper, urls);
    paintThumbs(wrapper, values, urls);
  }));
}

function bindImageFields(form) {
  form.addEventListener('change', async (event) => {
    const input = event.target.closest('.image-field__input');
    if (!input) return;
    const wrapper = input.closest('[data-image-field]');
    const hidden = wrapper?.querySelector('input[type="hidden"]');
    const status = wrapper?.querySelector('[data-image-status]');
    const errorNode = wrapper?.querySelector('[data-image-error]');
    const files = [...(input.files ?? [])];
    input.value = '';
    if (!files.length || !hidden) return;

    errorNode.textContent = '';
    const existing = readImageValues(hidden);
    const room = ANSWER_IMAGE.maxFiles - existing.length;
    if (files.length > room) {
      errorNode.textContent = `อัปโหลดได้อีกไม่เกิน ${room} รูป`;
      return;
    }
    const invalid = files.find((file) => !ANSWER_IMAGE.types.includes(file.type));
    if (invalid) {
      errorNode.textContent = 'รองรับเฉพาะไฟล์ PNG, JPG หรือ WebP';
      return;
    }
    const oversized = files.find((file) => file.size > ANSWER_IMAGE.maxBytes);
    if (oversized) {
      errorNode.textContent = `ไฟล์มีขนาดใหญ่เกินกำหนด (สูงสุด ${Math.round(ANSWER_IMAGE.maxBytes / 1024 / 1024)} MB ต่อรูป)`;
      return;
    }

    form.dataset.uploading = 'true';
    syncUploadState(form);
    const values = [...existing];
    const previews = [...(previewCache.get(wrapper) ?? [])];
    for (const file of files) {
      const localPreview = URL.createObjectURL(file);
      status.textContent = `กำลังอัปโหลด ${file.name}...`;
      try {
        const descriptor = await MediaService.uploadAnswerImage(file);
        values.push(descriptor);
        previews.push(localPreview);
        previewCache.set(wrapper, previews);
        writeImageValues(hidden, values);
        paintThumbs(wrapper, values, previews);
      } catch (error) {
        URL.revokeObjectURL(localPreview);
        errorNode.textContent = error?.message || 'อัปโหลดไม่สำเร็จ กรุณาลองใหม่';
        toast.error(error?.message || 'อัปโหลดรูปภาพไม่สำเร็จ');
      }
    }
    status.textContent = '';
    form.dataset.uploading = 'false';
    syncUploadState(form);
  });

  form.addEventListener('click', (event) => {
    const remove = event.target.closest('[data-image-remove]');
    if (!remove) return;
    const wrapper = remove.closest('[data-image-field]');
    const hidden = wrapper?.querySelector('input[type="hidden"]');
    const index = Number(remove.closest('[data-image-thumb]')?.dataset.imageIndex);
    if (!hidden || !Number.isInteger(index)) return;
    const values = readImageValues(hidden);
    values.splice(index, 1);
    const previews = previewCache.get(wrapper) ?? [];
    previews.splice(index, 1);
    previewCache.set(wrapper, previews);
    writeImageValues(hidden, values);
    const errorNode = wrapper.querySelector('[data-image-error]');
    if (errorNode) errorNode.textContent = '';
    paintThumbs(wrapper, values, previews);
  });
}

/* ------------------------------------------------------------------ */
/* Interactions                                                       */
/* ------------------------------------------------------------------ */

function reindexRows(form) {
  for (const kind of ['members', 'substitutes']) {
    [...form.querySelectorAll(`[data-member-row][data-kind="${kind}"]`)].forEach((row, index) => {
      row.dataset.index = String(index);
      const title = row.querySelector('[data-member-title]');
      if (title) title.textContent = kind === 'substitutes' ? `ตัวสำรอง ${index + 1}` : `สมาชิก ${index + 2}`;
      row.querySelectorAll('[name]').forEach((input) => {
        input.name = input.name.replace(new RegExp(`^team\\.${kind}\\.\\d+\\.`), `team.${kind}.${index}.`);
        if (input.id) {
          input.id = fieldId(input.name);
          const label = input.closest('.field')?.querySelector('label');
          if (label) label.htmlFor = input.id;
        }
      });
    });
  }
}

export function updateMemberCounters(form, activity) {
  const memberCount = form.querySelectorAll('[data-member-row][data-kind="members"]').length;
  const subCount = form.querySelectorAll('[data-member-row][data-kind="substitutes"]').length;
  const total = 1 + memberCount;

  const teamCount = form.querySelector('[data-team-count]');
  if (teamCount) teamCount.textContent = `${total} คน`;
  const subCountNode = form.querySelector('[data-sub-count]');
  if (subCountNode) subCountNode.textContent = `${subCount} คน`;

  const addMembers = form.querySelector('[data-add-member="members"]');
  if (addMembers) addMembers.disabled = total >= (Number(activity.teamMax) || 99);
  const addSubs = form.querySelector('[data-add-member="substitutes"]');
  if (addSubs) addSubs.disabled = subCount >= (Number(activity.substitutesMax) || 0);
}

export function bindRegistrationForm(form, activity) {
  if (!form) return;

  form.addEventListener('click', (event) => {
    const addButton = event.target.closest('[data-add-member]');
    if (addButton) {
      const kind = addButton.dataset.addMember;
      const container = form.querySelector(kind === 'members' ? '#team-members' : '#team-substitutes');
      if (!container) return;
      const index = container.querySelectorAll('[data-member-row]').length;
      container.insertAdjacentHTML('beforeend', memberRow(kind, index).value);
      clearFormErrors(form);
      updateMemberCounters(form, activity);
      container.lastElementChild?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      return;
    }
    const removeButton = event.target.closest('[data-remove-member]');
    if (removeButton) {
      removeButton.closest('[data-member-row]')?.remove();
      reindexRows(form);
      clearFormErrors(form);
      updateMemberCounters(form, activity);
    }
  });

  form.addEventListener('input', (event) => {
    if (event.target.matches('input, select, textarea')) clearFieldError(event.target);
  });
  form.addEventListener('change', (event) => {
    if (event.target.matches('input, select, textarea')) clearFieldError(event.target);
  });

  bindImageFields(form);
  hydrateImagePreviews(form);
  updateMemberCounters(form, activity);
}
