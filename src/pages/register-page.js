import { focusFirstError, html } from '../utilities/dom.js';
import { publicLayout } from '../layouts/public-layout.js';
import { icon } from '../components/icons.js';
import { initCountdowns } from '../components/countdown.js';
import {
  breadcrumbs, countdownBlock, demoBadge, notice, registrationChip, skeletonPage, typeLabel, typeShort,
} from '../components/ui.js';
import {
  bindRegistrationForm, renderRegistrationForm, validateRegistrationForm, applyFormErrors,
} from '../components/registration-form.js';
import { ActivityService } from '../services/activity-service.js';
import { ApplicationService } from '../services/application-service.js';
import { toast } from '../components/toast.js';
import { notFoundSection } from './not-found-page.js';

function renderMissing(ctx) {
  ctx.render(publicLayout({
    content: notFoundSection({ title: 'ไม่พบกิจกรรมนี้', message: 'กิจกรรมอาจถูกลบหรือลิงก์ไม่ถูกต้อง', backHref: '#/activities', backLabel: 'กลับไปหน้ากิจกรรม' }),
    active: 'activities',
    title: 'ไม่พบกิจกรรม',
  }));
}

function unavailableMessage(info) {
  switch (info.regState) {
    case 'upcoming': return 'ยังไม่ถึงเวลเปิดรับสมัคร กรุณากลับมาอีกครั้งเมื่อเปิดรับ';
    case 'full': return 'ที่นั่งของกิจกรรมนี้เต็มแล้ว';
    case 'closed': return 'กิจกรรมนี้ปิดรับสมัครแล้ว';
    default: return 'ไม่สามารถสมัครกิจกรรมนี้ได้ในขณะนี้';
  }
}

function renderUnavailable(ctx, info) {
  const content = html`<section class="section">
    <div class="container narrow">
      ${breadcrumbs([{ label: 'หน้าแรก', href: '#/' }, { label: 'กิจกรรม', href: '#/activities' }, { label: info.activity.title, href: `#/activities/${info.activity.id}` }, { label: 'สมัคร' }])}
      <div class="state-card">
        ${registrationChip(info.regState)}
        <h1>ยังไม่สามารถสมัครได้</h1>
        <p>${unavailableMessage(info)}</p>
        <div class="state-card__actions">
          <a class="btn btn--primary" href="#/activities/${info.activity.id}">ดูรายละเอียดกิจกรรม</a>
          <a class="btn btn--ghost" href="#/activities">ดูกิจกรรมอื่น</a>
        </div>
      </div>
    </div>
  </section>`;
  ctx.render(publicLayout({ content, active: 'activities', title: 'ไม่สามารถสมัครได้' }));
}

function renderTypeChooser(ctx, info) {
  const { activity } = info;
  const content = html`
    <section class="page-hero page-hero--compact">
      <div class="container">
        ${breadcrumbs([{ label: 'หน้าแรก', href: '#/' }, { label: 'กิจกรรม', href: '#/activities' }, { label: activity.title, href: `#/activities/${activity.id}` }, { label: 'สมัคร' }])}
        <p class="eyebrow"><span class="eyebrow__line"></span>REGISTRATION · ${activity.game?.name ?? 'PPS'}</p>
        <h1>เลือกประเภทการสมัคร<span class="dot-accent">.</span></h1>
        <p class="page-hero__lead">${activity.title}</p>
      </div>
    </section>
    <section class="section">
      <div class="container narrow">
        <div class="type-choice-grid">
          <a class="type-choice reveal" href="#/activities/${activity.id}/register?type=individual">
            <span class="type-choice__icon">${icon('user', { size: 26 })}</span>
            <span class="type-choice__tag">SOLO</span>
            <h2>รายบุคคล</h2>
            <p>สมัครคนเดียว เหมาะกับกิจกรรมแนวเดี่ยวหรือการแข่งขันที่จัดทีมให้ภายหลัง</p>
            <span class="type-choice__cta">เลือกแบบรายบุคคล ${icon('arrowRight', { size: 16 })}</span>
          </a>
          <a class="type-choice reveal" href="#/activities/${activity.id}/register?type=team">
            <span class="type-choice__icon">${icon('users', { size: 26 })}</span>
            <span class="type-choice__tag">TEAM</span>
            <h2>แบบทีม</h2>
            <p>สมัครเป็นทีม ${activity.teamMin}–${activity.teamMax} คน (รวมหัวหน้าทีม) และตัวสำรองสูงสุด ${activity.substitutesMax} คน</p>
            <span class="type-choice__cta">เลือกแบบทีม ${icon('arrowRight', { size: 16 })}</span>
          </a>
        </div>
        ${notice('info', 'ยังไม่ตัดสินใจ?', 'คุณสามารถกลับไปอ่านรายละเอียดและกติกาก่อนได้ที่หน้ากิจกรรม')}
        <a class="back-link" href="#/activities/${activity.id}">${icon('arrowLeft', { size: 15 })} กลับไปหน้ารายละเอียดกิจกรรม</a>
      </div>
    </section>`;
  ctx.render(publicLayout({ content, active: 'activities', title: 'เลือกประเภทการสมัคร' }));
}

function renderSuccess(ctx, application, secret) {
  const content = html`<section class="section success-page">
    <div class="container narrow">
      <div class="success-card">
        <span class="success-card__icon">${icon('checkCircle', { size: 34 })}</span>
        <p class="eyebrow">APPLICATION RECEIVED</p>
        <h1>ส่งใบสมัครสำเร็จ<span class="dot-accent">.</span></h1>
        <p class="success-card__lead">ระบบบันทึกใบสมัครสำหรับ <strong>${application.activityTitle}</strong> เรียบร้อยแล้ว</p>

        <div class="credential-grid credential-grid--verify">
          <div class="credential credential--verify">
            <span class="credential__label">รหัสตรวจสอบ 4 หลัก</span>
            <strong class="credential__verify-code">${application.verifyCode ?? ''}</strong>
            <button class="btn btn--ghost btn--sm" type="button" data-copy="${application.verifyCode ?? ''}">${icon('copy', { size: 15 })} คัดลอก</button>
          </div>
          <div class="credential">
            <span class="credential__label">รหัสใบสมัคร</span>
            <strong>${application.code}</strong>
            <button class="btn btn--ghost btn--sm" type="button" data-copy="${application.code}">${icon('copy', { size: 15 })} คัดลอก</button>
          </div>
          <div class="credential credential--secret">
            <span class="credential__label">รหัสติดตาม · แสดงเพียงครั้งเดียว</span>
            <strong>${secret}</strong>
            <button class="btn btn--ghost btn--sm" type="button" data-copy="${secret}">${icon('copy', { size: 15 })} คัดลอก</button>
          </div>
        </div>

        ${notice('warning', 'เก็บรหัสติดตามไว้ให้ดี', 'ใช้รหัสตรวจสอบ 4 หลักร่วมกับรหัสติดตามเพื่อเช็กสถานะได้ทันที ระบบจัดเก็บรหัสติดตามในรูปแบบแฮชและไม่สามารถแสดงซ้ำได้ หากทำหายกรุณาติดต่อผู้ดูแลกิจกรรม')}

        <div class="success-card__actions">
          <a class="btn btn--primary" href="#/track">ไปหน้าติดตามใบสมัคร ${icon('arrowRight', { size: 17 })}</a>
          <a class="btn btn--ghost" href="#/activities">ดูกิจกรรมอื่น</a>
        </div>
        ${application.isDemo ? html`<p class="success-card__demo">${demoBadge(true)} ใบสมัครนี้เป็นข้อมูลตัวอย่าง</p>` : ''}
      </div>
    </div>
  </section>`;
  ctx.render(publicLayout({ content, active: 'activities', title: 'ส่งใบสมัครสำเร็จ' }));
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function renderForm(ctx, info, type) {
  const { activity } = info;
  const content = html`
    <section class="page-hero page-hero--compact">
      <div class="container">
        ${breadcrumbs([{ label: 'หน้าแรก', href: '#/' }, { label: 'กิจกรรม', href: '#/activities' }, { label: activity.title, href: `#/activities/${activity.id}` }, { label: 'สมัคร' }])}
        <div class="reg-hero">
          <div>
            <p class="eyebrow"><span class="eyebrow__line"></span>REGISTRATION · ${typeShort(type)}</p>
            <h1>สมัครกิจกรรม<span class="dot-accent">.</span></h1>
            <p class="page-hero__lead">${activity.title}</p>
          </div>
          <div class="reg-hero__meta">
            ${registrationChip(info.regState)}
            <span class="reg-hero__game">${activity.game?.name ?? 'PPS ESPORTS'}</span>
          </div>
        </div>
      </div>
    </section>

    <section class="section">
      <div class="container reg-layout">
        <div class="reg-main">
          ${notice('info', 'ก่อนส่งใบสมัคร', 'กรอกข้อมูลให้ครบถ้วนและตรวจสอบเลขประจำตัวนักเรียนของสมาชิกทุกคน ระบบจะตรวจสอบการสมัครซ้ำให้อัตโนมัติ')}
          <div class="reg-card">
            <header class="reg-card__head">
              <div>
                <span class="reg-card__step">FORM · ${typeShort(type)}</span>
                <h2>${typeLabel(type)}</h2>
              </div>
              ${activity.type === 'both' ? html`<a class="btn btn--ghost btn--sm" href="#/activities/${activity.id}/register?type=${type === 'team' ? 'individual' : 'team'}">
                ${icon('refresh', { size: 15 })} สลับเป็น${type === 'team' ? 'รายบุคคล' : 'ทีม'}
              </a>` : ''}
            </header>
            ${renderRegistrationForm({ activity, type })}
          </div>
        </div>

        <aside class="reg-aside">
          <div class="apply-card apply-card--summary">
            <div class="apply-card__head">${registrationChip(info.regState)}${activity.isDemo ? demoBadge(true) : ''}</div>
            <h3>สรุปกิจกรรม</h3>
            ${countdownBlock(activity.registrationCloseAt, { label: 'ปิดรับสมัครใน' })}
            <dl class="apply-card__list">
              <div><dt>เกม</dt><dd>${activity.game?.name ?? 'ไม่ระบุ'}</dd></div>
              <div><dt>ประเภท</dt><dd>${typeLabel(type)}</dd></div>
              <div><dt>จำนวนที่รับ</dt><dd>${info.limit ? `${info.limit} รายการ` : 'ไม่จำกัด'}</dd></div>
              <div><dt>เหลือ</dt><dd>${info.remaining === null ? 'ไม่จำกัด' : `${info.remaining} ที่นั่ง`}</dd></div>
              ${type === 'team' ? html`<div><dt>ขนาดทีม</dt><dd>${activity.teamMin}–${activity.teamMax} คน</dd></div>` : ''}
            </dl>
          </div>
          <a class="back-link" href="#/activities/${activity.id}">${icon('arrowLeft', { size: 15 })} กลับไปหน้ารายละเอียดกิจกรรม</a>
        </aside>
      </div>
    </section>`;

  ctx.render(publicLayout({ content, active: 'activities', title: `สมัคร · ${activity.title}` }));
  initCountdowns();

  const form = document.getElementById('registration-form');
  bindRegistrationForm(form, activity);

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (form.dataset.busy === 'true') return;
    if (form.dataset.uploading === 'true') {
      toast.error('กำลังอัปโหลดรูปภาพ กรุณารอสักครู่ก่อนส่งใบสมัคร');
      return;
    }

    const { valid, payload } = validateRegistrationForm(form, activity);
    if (!valid) {
      focusFirstError(form);
      toast.error('กรุณาตรวจสอบข้อมูลในแบบฟอร์ม');
      return;
    }

    const submitButton = form.querySelector('[data-submit]');
    const originalMarkup = submitButton.innerHTML;
    form.dataset.busy = 'true';
    submitButton.disabled = true;
    submitButton.textContent = 'กำลังส่งใบสมัคร...';

    try {
      const { application, secret } = await ApplicationService.submit({
        activityId: activity.id,
        type,
        payload,
        consent: Boolean(form.querySelector('[name="consent"]')?.checked),
      });
      renderSuccess(ctx, application, secret);
    } catch (error) {
      if (error?.fields) applyFormErrors(form, error.fields);
      toast.error(error?.message || 'ไม่สามารถส่งใบสมัครได้');
      form.dataset.busy = 'false';
      submitButton.disabled = false;
      submitButton.innerHTML = originalMarkup;
    }
  });
}

export async function registerPage(ctx) {
  const { id } = ctx.params;
  ctx.render(publicLayout({ content: skeletonPage(), active: 'activities', title: 'สมัครกิจกรรม' }));

  let info;
  try {
    info = await ActivityService.registrationInfo(id);
  } catch {
    renderMissing(ctx);
    return;
  }

  if (!info.activity || info.activity.status !== 'published') {
    renderMissing(ctx);
    return;
  }
  if (!info.canRegister) {
    renderUnavailable(ctx, info);
    return;
  }

  const requested = ctx.query?.type;
  const type = info.activity.type === 'both'
    ? (['individual', 'team'].includes(requested) ? requested : null)
    : info.activity.type;

  if (!type) {
    renderTypeChooser(ctx, info);
    return;
  }
  renderForm(ctx, info, type);
}
