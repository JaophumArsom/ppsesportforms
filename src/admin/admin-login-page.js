import { html, qs } from '../utilities/dom.js';
import { icon } from '../components/icons.js';
import { SettingsService, resolveLogoSrc } from '../services/settings-service.js';
import { AuthService } from '../services/auth-service.js';
import { toast } from '../components/toast.js';
import { isFirebaseMode } from '../config/firebase-config.js';

function safeNext(value) {
  const next = String(value ?? '');
  if (!next.startsWith('/admin')) return '/admin';
  if (next.startsWith('/admin/login')) return '/admin';
  return next;
}

export function adminLoginPage(ctx) {
  const site = SettingsService.getSync('site');
  const online = isFirebaseMode();
  document.title = `เข้าสู่ระบบผู้ดูแล · ${site.name}`;
  const next = safeNext(ctx.query?.next);

  const content = html`<div class="auth-shell">
    <section class="auth-art" aria-hidden="true">
      <a class="brand auth-art__brand" href="#/">
        <img class="brand__mark" src="${resolveLogoSrc(site)}" alt="" width="40" height="40">
        <span class="brand__text"><strong>PPS</strong><span>ESPORTS</span></span>
      </a>
      <div class="auth-art__copy">
        <p class="eyebrow"><span class="eyebrow__line"></span>AUTHORIZED PERSONNEL ONLY</p>
        <h1>CONTROL<br><span>THE ARENA</span><span class="dot-accent">.</span></h1>
        <p>จัดการกิจกรรม ใบสมัคร ประกาศ เกม และข้อมูลทั้งหมดของ PPS ESPORTS จากพื้นที่ทำงานเดียว</p>
      </div>
      <div class="auth-art__footer">
        <span>PPS ESPORTS · ADMIN CONSOLE</span>
        <span>LOCAL-FIRST SYSTEM</span>
      </div>
      <div class="auth-art__grid"></div>
      <div class="auth-art__orb"></div>
    </section>

    <section class="auth-form-wrap">
      <div class="auth-card">
        <header class="auth-card__head">
          <span class="auth-card__badge">${icon('lock', { size: 14 })} ADMIN ACCESS</span>
          <h2>เข้าสู่ระบบผู้ดูแล</h2>
          <p>ใช้บัญชีผู้ดูแลที่ถูกสร้างไว้ในเบราว์เซอร์เครื่องนี้</p>
        </header>

        <div class="auth-error" id="login-error" role="alert" hidden></div>

        <form id="login-form" novalidate>
          <div class="field">
            <label class="field__label" for="login-pin">PIN</label>
            <div class="input-wrap">
              <span class="input-wrap__icon">${icon('key', { size: 17 })}</span>
              <input class="input" id="login-pin" name="pin" type="password" autocomplete="current-password" placeholder="••••••" required>
              <button class="input-wrap__action" type="button" data-toggle-password aria-label="แสดง PIN">${icon('eye', { size: 17 })}</button>
            </div>
            <p class="field__help">PIN ตัวเลข 6 หลักขึ้นไป หรือรหัสผ่านของผู้ดูแลระบบ</p>
          </div>
          <button class="btn btn--primary btn--lg btn--block" type="submit" data-login-submit>${icon('arrowRight', { size: 18 })} เข้าสู่ระบบ</button>
        </form>

        <div class="auth-links">
          <a href="#/">${icon('arrowLeft', { size: 14 })} กลับหน้าเว็บไซต์</a>
          <a href="#/track">ติดตามใบสมัคร</a>
        </div>

        <div class="auth-note">
          ${icon('shield', { size: 18 })}
          ${online
            ? html`<p><strong>Firebase Authentication</strong> ระบบตรวจสอบสิทธิ์ผ่าน Firebase และใช้ custom claim <code>admin</code> สำหรับสิทธิ์ผู้ดูแล ชื่อผู้ใช้จะถูกแปลงเป็นอีเมลผู้ให้บริการ Auth ที่กำหนดไว้ใน config</p>`
            : html`<p><strong>Local Authentication</strong> ระบบนี้ตรวจสอบบัญชีในเครื่องเท่านั้น ไม่ใช่ระบบรักษาความปลอดภัยที่เพียงพอสำหรับการเปิดเว็บสาธารณะ ควรเปิดผ่านเครื่องที่ควบคุมได้เท่านั้น</p>`}
        </div>
      </div>
    </section>
  </div>`;

  ctx.render(content);

  const form = qs('#login-form');
  const errorBox = qs('#login-error');
  const submit = qs('[data-login-submit]');
  const pinInput = qs('#login-pin');

  qs('[data-toggle-password]')?.addEventListener('click', (event) => {
    const button = event.currentTarget;
    const show = pinInput.type === 'password';
    pinInput.type = show ? 'text' : 'password';
    button.innerHTML = icon(show ? 'eyeOff' : 'eye', { size: 17 }).value;
    button.setAttribute('aria-label', show ? 'ซ่อน PIN' : 'แสดง PIN');
  });

  const showError = (message) => {
    errorBox.hidden = false;
    errorBox.textContent = message;
    errorBox.classList.remove('is-shaking');
    // retrigger animation
    void errorBox.offsetWidth;
    errorBox.classList.add('is-shaking');
  };

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    errorBox.hidden = true;
    const pin = form.querySelector('[name="pin"]').value;
    if (!pin) {
      showError('กรุณากรอก PIN');
      return;
    }
    const original = submit.innerHTML;
    submit.disabled = true;
    submit.textContent = 'กำลังตรวจสอบ...';
    try {
      await AuthService.loginWithPin(pin);
      toast.success('เข้าสู่ระบบสำเร็จ');
      ctx.navigate(next, { replace: true });
    } catch (error) {
      showError(error?.message || 'เข้าสู่ระบบไม่สำเร็จ');
    } finally {
      submit.disabled = false;
      submit.innerHTML = original;
    }
  });
}
