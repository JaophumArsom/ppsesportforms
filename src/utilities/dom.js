/**
 * Tiny DOM helpers.
 *
 * Templates are built with the `html` tagged template which escapes every
 * interpolation by default. Only values wrapped with `raw()` (or nested
 * `html` results) are treated as trusted markup. User/admin supplied data
 * should always go through the default escaping path.
 */

export class SafeHtml {
  constructor(value) {
    this.value = String(value ?? '');
  }
  toString() {
    return this.value;
  }
}

export function raw(value) {
  return new SafeHtml(value);
}

export function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

function renderValue(value) {
  if (value === null || value === undefined || value === false) return '';
  if (value instanceof SafeHtml) return value.value;
  if (Array.isArray(value)) return value.map(renderValue).join('');
  return escapeHtml(value);
}

export function html(strings, ...values) {
  let out = strings[0];
  for (let i = 0; i < values.length; i += 1) {
    out += renderValue(values[i]);
    out += strings[i + 1];
  }
  return new SafeHtml(out);
}

export function mount(target, content) {
  if (!target) return null;
  target.innerHTML = content instanceof SafeHtml ? content.value : String(content ?? '');
  return target;
}

export function qs(selector, root = document) {
  return root.querySelector(selector);
}

export function qsa(selector, root = document) {
  return Array.from(root.querySelectorAll(selector));
}

export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props || {})) {
    if (value === null || value === undefined || value === false) continue;
    if (key === 'class' || key === 'className') node.className = value;
    else if (key === 'dataset') Object.assign(node.dataset, value);
    else if (key === 'style' && typeof value === 'object') Object.assign(node.style, value);
    else if (key === 'html') node.innerHTML = value instanceof SafeHtml ? value.value : String(value);
    else if (key === 'text') node.textContent = value;
    else if (key.startsWith('on') && typeof value === 'function') {
      node.addEventListener(key.slice(2).toLowerCase(), value);
    } else if (key in node && key !== 'list' && typeof value !== 'string') {
      node[key] = value;
    } else {
      node.setAttribute(key, value);
    }
  }
  for (const child of children.flat()) {
    if (child === null || child === undefined || child === false) continue;
    node.append(child instanceof Node ? child : document.createTextNode(String(child)));
  }
  return node;
}

export function on(root, type, handler, options) {
  root.addEventListener(type, handler, options);
  return () => root.removeEventListener(type, handler, options);
}

export function delegate(root, type, selector, handler, options) {
  const listener = (event) => {
    const target = event.target instanceof Element ? event.target.closest(selector) : null;
    if (target && root.contains(target)) handler(event, target);
  };
  root.addEventListener(type, listener, options);
  return () => root.removeEventListener(type, listener, options);
}

export function cls(...values) {
  return values.flat().filter(Boolean).join(' ');
}

export function formValues(form) {
  const data = new FormData(form);
  const out = {};
  for (const [key, value] of data.entries()) {
    const normalized = typeof value === 'string' ? value.trim() : value;
    if (Object.prototype.hasOwnProperty.call(out, key)) {
      if (Array.isArray(out[key])) out[key].push(normalized);
      else out[key] = [out[key], normalized];
    } else {
      out[key] = normalized;
    }
  }
  return out;
}

export function fieldWrapper(input) {
  return input?.closest?.('.field') || null;
}

export function setFieldError(input, message) {
  if (!input) return;
  input.classList.add('is-invalid');
  input.setAttribute('aria-invalid', 'true');
  const wrapper = fieldWrapper(input);
  if (!wrapper) return;
  wrapper.classList.add('has-error');
  let node = wrapper.querySelector('.field-error');
  if (!node) {
    node = document.createElement('p');
    node.className = 'field-error';
    wrapper.appendChild(node);
  }
  node.textContent = message;
}

export function clearFieldError(input) {
  if (!input) return;
  input.classList.remove('is-invalid');
  input.removeAttribute('aria-invalid');
  const wrapper = fieldWrapper(input);
  if (!wrapper) return;
  wrapper.classList.remove('has-error');
  const node = wrapper.querySelector('.field-error');
  if (node) node.remove();
}

export function clearFormErrors(form) {
  if (!form) return;
  form.querySelectorAll('.is-invalid').forEach((input) => clearFieldError(input));
}

export function focusFirstError(form) {
  const input = form?.querySelector('.is-invalid, [aria-invalid="true"]');
  if (!input) return false;
  input.scrollIntoView({ behavior: 'smooth', block: 'center' });
  input.focus({ preventScroll: true });
  return true;
}

export function debounce(fn, wait = 250) {
  let timer = null;
  const debounced = (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), wait);
  };
  debounced.cancel = () => clearTimeout(timer);
  return debounced;
}

export function throttle(fn, wait = 200) {
  let last = 0;
  let timer = null;
  return (...args) => {
    const now = Date.now();
    const remaining = wait - (now - last);
    if (remaining <= 0) {
      clearTimeout(timer);
      timer = null;
      last = now;
      fn(...args);
    } else if (!timer) {
      timer = setTimeout(() => {
        last = Date.now();
        timer = null;
        fn(...args);
      }, remaining);
    }
  };
}

export function fileToDataUrl(file, { maxBytes = 2 * 1024 * 1024, types = ['image/'] } = {}) {
  return new Promise((resolve, reject) => {
    if (!file) {
      reject(new Error('ไม่พบไฟล์'));
      return;
    }
    if (!types.some((type) => file.type.startsWith(type))) {
      reject(new Error('ชนิดไฟล์ไม่ถูกต้อง'));
      return;
    }
    if (file.size > maxBytes) {
      reject(new Error('ไฟล์มีขนาดใหญ่เกินกำหนด'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error || new Error('อ่านไฟล์ไม่สำเร็จ'));
    reader.readAsDataURL(file);
  });
}

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

export async function copyText(text) {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through to legacy path
  }
  try {
    const area = document.createElement('textarea');
    area.value = text;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.append(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  } catch {
    return false;
  }
}

let revealObserver = null;

export function observeReveals(root = document) {
  const nodes = qsa('.reveal:not(.is-visible)', root);
  if (!nodes.length) return;
  if (!('IntersectionObserver' in window)) {
    nodes.forEach((node) => node.classList.add('is-visible'));
    return;
  }
  revealObserver ??= new IntersectionObserver((entries) => {
    for (const entry of entries) {
      if (entry.isIntersecting) {
        entry.target.classList.add('is-visible');
        revealObserver.unobserve(entry.target);
      }
    }
  }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
  nodes.forEach((node) => revealObserver.observe(node));
}

export function scrollTop() {
  window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
}

export function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
