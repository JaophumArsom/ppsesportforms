import { clearFormErrors, formValues, html, setFieldError } from '../utilities/dom.js';
import { publicLayout } from '../layouts/public-layout.js';
import { icon } from '../components/icons.js';
import { breadcrumbs, demoBadge, statusChip, typeLabel } from '../components/ui.js';
import { thaiDateTime } from '../utilities/format.js';
import { validateTracking } from '../utilities/validators.js';
import { ApplicationService } from '../services/application-service.js';
import { APPLICATION_STATUS } from '../config/constants.js';

function timeline(status, submittedAt) {
  const final = ['approved', 'rejected', 'waitlisted'].includes(status);
  const reviewed = final || status === 'reviewing';
  const finalDef = APPLICATION_STATUS[status] ?? APPLICATION_STATUS.pending;
  return html`<ol class="timeline">
    <li class="is-done">
      <span class="timeline__dot">${icon('check', { size: 13 })}</span>
      <div><strong>ส่งใบสมัครแล้ว</strong><span>${thaiDateTime(submittedAt)}</span></div>
    </li>
    <li class="${reviewed ? 'is-done' : 'is-current'}">
      <span class="timeline__dot">${reviewed ? icon('check', { size: 13 }) : icon('clock', { size: 13 })}</span>
      <div><strong>ระหว่างการตรวจสอบ</strong><span>ผู้ดูแลตรวจสอบข้อมูลและคุณสมบัติ</span></div>
    </li>
    <li class="${final ? (status === 'rejected' ? 'is-rejected' : 'is-done') : ''}">
      <span class="timeline__dot">${final ? icon(status === 'rejected' ? 'x' : 'flag', { size: 13 }) : icon('flag', { size: 13 })}</span>
      <div><strong>${final ? finalDef.label : 'รอผลการพิจารณา'}</strong><span>${final ? finalDef.description : 'จะแสดงผลเมื่อผู้ดูแลอัปเดตสถานะ'}</span></div>
    </li>
  </ol>`;
}

function resultMarkup(result) {
  return html`<div class="track-result__head">
      <div>
        <p class="eyebrow">APPLICATION FOUND</p>
        <h3>${result.activityTitle}</h3>
        <p class="track-result__code">${result.code} ${result.isDemo ? demoBadge(true) : ''}</p>
      </div>
      ${statusChip(result.status)}
    </div>
    <div class="track-summary">
      <div><span>วันที่สมัคร</span><strong>${thaiDateTime(result.submittedAt)}</strong></div>
      <div><span>ประเภทการสมัคร</span><strong>${typeLabel(result.type)}</strong></div>
      <div><span>เกม</span><strong>${result.gameName}</strong></div>
    </div>
    ${timeline(result.status, result.submittedAt)}
    ${result.adminNote ? html`<div class="track-note">
      <span>${icon('clipboard', { size: 16 })} หมายเหตุจากผู้ดูแล</span>
      <p>${result.adminNote}</p>
    </div>` : ''}
    <p class="track-result__privacy">${icon('shield', { size: 15 })} ระบบแสดงเฉพาะข้อมูลที่จำเป็นต่อการติดตามสถานะ ไม่แสดงข้อมูลส่วนตัวหรือเบอร์โทรศัพท์</p>`;
}

export async function trackPage(ctx) {
  const content = html`
    <section class="page-hero page-hero--track">
      <div class="container">
        ${breadcrumbs([{ label: 'หน้าแรก', href: '#/' }, { label: 'ติดตามใบสมัคร' }])}
        <div class="track-hero">
          <div>
            <p class="eyebrow"><span class="eyebrow__line"></span>APPLICATION TRACKING</p>
            <h1>ติดตามใบสมัคร<span class="dot-accent">.</span></h1>
            <p>ตรวจสอบสถานะใบสมัครด้วยรหัสตรวจสอบ 4 หลัก (หรือรหัสใบสมัคร) และรหัสติดตามที่ได้รับหลังส่งใบสมัคร</p>
          </div>
          <div class="track-hero__art" aria-hidden="true">
            <span class="track-hero__ring"></span>
            <span class="track-hero__icon">${icon('search', { size: 38 })}</span>
          </div>
        </div>
      </div>
    </section>

    <section class="section">
      <div class="container track-layout">
        <div class="track-card">
          <header class="track-card__head">
            <span class="track-card__icon">${icon('clipboard', { size: 22 })}</span>
            <div><h2>ตรวจสอบสถานะ</h2><p>กรอกรหัสที่ได้รับหลังจากส่งใบสมัคร</p></div>
          </header>

          <form id="track-form" class="track-form" novalidate>
            <div class="field">
              <label class="field__label" for="track-code">รหัสตรวจสอบ 4 หลัก หรือรหัสใบสมัคร</label>
              <input class="input input--mono" id="track-code" name="code" value="${ctx.query?.code ?? ''}" placeholder="เช่น 5831 หรือ PPS-2601-XXXX" autocomplete="off" spellcheck="false" maxlength="16">
            </div>
            <div class="field">
              <label class="field__label" for="track-secret">รหัสติดตาม (Tracking Secret)</label>
              <input class="input input--mono" id="track-secret" name="secret" type="password" placeholder="TRK-XXXX-XXXX-XXXX-XXXX" autocomplete="off" spellcheck="false">
              <p class="field__help">รหัสนี้จะแสดงเพียงครั้งเดียวหลังส่งใบสมัคร</p>
            </div>
            <button class="btn btn--primary btn--lg btn--block" type="submit" data-track-submit>${icon('search', { size: 18 })} ตรวจสอบสถานะ</button>
          </form>

          <div id="track-result" class="track-result" hidden></div>
        </div>

        <aside class="track-aside">
          <div class="aside-card">
            <h3>${icon('key', { size: 18 })} รหัสอยู่ที่ไหน?</h3>
            <p>หลังส่งใบสมัครสำเร็จ หน้าจอจะแสดงรหัสตรวจสอบ 4 หลัก รหัสใบสมัคร และรหัสติดตาม ต้องกรอกรหัสตรวจสอบพร้อมรหัสติดตามทุกครั้ง ระบบไม่จัดเก็บรหัสติดตามแบบข้อความธรรมดา จึงไม่สามารถแสดงซ้ำได้</p>
          </div>
          <div class="aside-card">
            <h3>${icon('shield', { size: 18 })} ความเป็นส่วนตัว</h3>
            <p>หน้านี้ใช้สำหรับเจ้าของใบสมัครเท่านั้น กรุณาไม่แชร์รหัสติดตามให้ผู้อื่น</p>
          </div>
        </aside>
      </div>
    </section>`;

  ctx.render(publicLayout({ content, active: 'track', title: 'ติดตามใบสมัคร' }));

  const form = document.getElementById('track-form');
  const resultBox = document.getElementById('track-result');
  const submit = form.querySelector('[data-track-submit]');

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (form.dataset.busy === 'true') return;
    clearFormErrors(form);

    const values = formValues(form);
    const errors = validateTracking(values);
    if (Object.keys(errors).length) {
      for (const [key, message] of Object.entries(errors)) setFieldError(form.querySelector(`[name="${key}"]`), message);
      return;
    }

    const original = submit.innerHTML;
    form.dataset.busy = 'true';
    submit.disabled = true;
    submit.textContent = 'กำลังตรวจสอบ...';
    resultBox.hidden = false;

    try {
      const result = await ApplicationService.track(values.code, values.secret);
      resultBox.className = 'track-result is-found';
      resultBox.innerHTML = resultMarkup(result).value;
      form.querySelector('[name="secret"]').value = '';
      resultBox.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    } catch (error) {
      const rateLimited = error?.code === 'RATE_LIMITED';
      resultBox.className = 'track-result is-error';
      resultBox.innerHTML = html`<div class="track-error">
        <span class="track-error__icon">${icon('xCircle', { size: 24 })}</span>
        <div><strong>${rateLimited ? 'ตรวจสอบบ่อยเกินไป' : 'ไม่พบข้อมูลที่ตรงกัน'}</strong><p>${error?.message || 'รหัสตรวจสอบหรือรหัสติดตามไม่ถูกต้อง'}</p><span>${rateLimited ? 'รอสักครู่แล้วลองใหม่อีกครั้ง' : 'ต้องกรอกรหัสตรวจสอบ 4 หลักพร้อมรหัสติดตาม และตรวจสอบตัวอักษรให้ถูกต้อง'}</span></div>
      </div>`.value;
    } finally {
      form.dataset.busy = 'false';
      submit.disabled = false;
      submit.innerHTML = original;
    }
  });
}
