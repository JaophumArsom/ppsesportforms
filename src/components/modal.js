import { html } from '../utilities/dom.js';
import { icon } from './icons.js';

/**
 * Accessible modal built on native <dialog>. Returns handles so callers can
 * close it programmatically.
 */
export function openModal({ title = '', content = '', actions = '', size = 'md', className = '', onClose = null } = {}) {
  const root = document.getElementById('modal-root');
  if (!root) throw new Error('Modal root not found');

  const dialog = document.createElement('dialog');
  dialog.className = `modal modal--${size} ${className}`.trim();
  dialog.innerHTML = html`<div class="modal__panel">
    <header class="modal__head">
      <h2>${title}</h2>
      <button class="icon-btn" type="button" data-modal-close aria-label="ปิดหน้าต่าง">${icon('x', { size: 18 })}</button>
    </header>
    <div class="modal__body">${content}</div>
    ${actions ? html`<footer class="modal__foot">${actions}</footer>` : ''}
  </div>`.value;

  root.append(dialog);
  dialog.showModal();

  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    if (dialog.open) dialog.close();
    dialog.remove();
    onClose?.();
  };

  dialog.querySelectorAll('[data-modal-close]').forEach((button) => button.addEventListener('click', close));
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) close();
  });
  dialog.addEventListener('cancel', (event) => {
    event.preventDefault();
    close();
  });

  return {
    dialog,
    close,
    body: dialog.querySelector('.modal__body'),
    footer: dialog.querySelector('.modal__foot'),
  };
}

/**
 * Promise-based confirmation dialog.
 * @returns {Promise<boolean>}
 */
export function confirmDialog({
  title = 'ยืนยันการทำรายการ',
  message = '',
  confirmLabel = 'ยืนยัน',
  cancelLabel = 'ยกเลิก',
  danger = false,
} = {}) {
  return new Promise((resolve) => {
    let result = false;
    const { dialog, close } = openModal({
      title,
      size: 'sm',
      content: html`<div class="confirm">
        <span class="confirm__icon ${danger ? 'is-danger' : ''}">${icon(danger ? 'alert' : 'info', { size: 26 })}</span>
        <div class="confirm__text">${message}</div>
      </div>`,
      actions: html`<button class="btn btn--ghost" type="button" data-cancel>${cancelLabel}</button>
        <button class="btn ${danger ? 'btn--danger' : 'btn--primary'}" type="button" data-confirm>${confirmLabel}</button>`,
      onClose: () => resolve(result),
    });
    dialog.querySelector('[data-cancel]').addEventListener('click', () => { result = false; close(); });
    dialog.querySelector('[data-confirm]').addEventListener('click', () => { result = true; close(); });
  });
}
