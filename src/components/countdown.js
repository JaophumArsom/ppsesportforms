import { countdownParts } from '../utilities/format.js';

/**
 * Live countdown for every [data-countdown] element currently in the DOM.
 * Timers clean themselves up when the element is removed by a route change.
 */
export function initCountdowns(root = document) {
  root.querySelectorAll('[data-countdown]').forEach((node) => {
    if (node.dataset.countdownBound === 'true') return;
    node.dataset.countdownBound = 'true';
    const target = node.getAttribute('data-countdown');
    const value = node.querySelector('[data-countdown-value]');
    if (!target || !value) return;

    const tick = () => {
      if (!node.isConnected) {
        clearInterval(timer);
        return;
      }
      const parts = countdownParts(target);
      if (parts.total <= 0) {
        value.textContent = 'หมดเวลา';
        clearInterval(timer);
        return;
      }
      value.textContent = `${parts.days} วัน ${String(parts.hours).padStart(2, '0')}:${String(parts.minutes).padStart(2, '0')}:${String(parts.seconds).padStart(2, '0')}`;
    };
    const timer = setInterval(tick, 1000);
    tick();
  });
}
