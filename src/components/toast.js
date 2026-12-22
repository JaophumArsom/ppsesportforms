import { html } from '../utilities/dom.js';
import { icon } from './icons.js';

const ICON_BY_TYPE = {
  success: 'checkCircle',
  error: 'xCircle',
  warning: 'alert',
  info: 'info',
};

/**
 * Toast notifications. Uses textContent for the message so admin/entrant
 * supplied strings can never become markup.
 */
export function toast(message, { type = 'info', title = '', duration = 4200 } = {}) {
  const root = document.getElementById('toast-root');
  if (!root) return null;

  const wrapper = document.createElement('div');
  wrapper.innerHTML = html`<div class="toast toast--${type}" role="status">
    <span class="toast__icon">${icon(ICON_BY_TYPE[type] ?? 'info', { size: 20 })}</span>
    <div class="toast__body">${title ? html`<strong>${title}</strong>` : ''}<p></p></div>
    <button class="toast__close" type="button" aria-label="ปิดการแจ้งเตือน">${icon('x', { size: 15 })}</button>
  </div>`.value;

  const node = wrapper.firstElementChild;
  node.querySelector('.toast__body p').textContent = String(message ?? '');
  root.append(node);
  requestAnimationFrame(() => node.classList.add('is-in'));

  let timer = window.setTimeout(remove, duration);
  function remove() {
    window.clearTimeout(timer);
    node.classList.remove('is-in');
    node.classList.add('is-out');
    window.setTimeout(() => node.remove(), 260);
  }
  node.querySelector('.toast__close').addEventListener('click', remove);
  node.addEventListener('mouseenter', () => window.clearTimeout(timer));
  node.addEventListener('mouseleave', () => { timer = window.setTimeout(remove, 1600); });
  return node;
}

toast.success = (message, options = {}) => toast(message, { type: 'success', ...options });
toast.error = (message, options = {}) => toast(message, { type: 'error', ...options });
toast.warning = (message, options = {}) => toast(message, { type: 'warning', ...options });
toast.info = (message, options = {}) => toast(message, { type: 'info', ...options });
