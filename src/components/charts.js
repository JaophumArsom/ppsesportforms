import { html, raw } from '../utilities/dom.js';
import { number } from '../utilities/format.js';
import { emptyState } from './ui.js';

export const CHART_PALETTE = Object.freeze([
  '#287BFF', '#FF3D9A', '#7C5CFF', '#22C55E', '#F59E0B', '#06B6D4', '#EF4444', '#A855F7',
]);

let chartCounter = 0;

function colorAt(index) {
  return CHART_PALETTE[index % CHART_PALETTE.length];
}

export function barChart(data = [], { max = null, emptyLabel = 'ยังไม่มีข้อมูล' } = {}) {
  const items = (data ?? []).filter(Boolean);
  if (!items.length) return emptyState({ icon: 'chart', title: emptyLabel, message: 'ข้อมูลจะแสดงเมื่อมีรายการในระบบ' });
  const maxValue = max ?? Math.max(1, ...items.map((item) => Number(item.value) || 0));
  return html`<div class="bars">
    ${items.map((item, index) => {
      const value = Number(item.value) || 0;
      const width = Math.max(value > 0 ? 3 : 0, Math.round((value / maxValue) * 100));
      return html`<div class="bars__row">
        <span class="bars__label" title="${item.label}">${item.label}</span>
        <div class="bars__track">
          <span class="bars__fill" style="width:${width}%;--bar-color:${colorAt(index)}"></span>
        </div>
        <span class="bars__value">${number(value)}</span>
      </div>`;
    })}
  </div>`;
}

export function donutChart(segments = [], { size = 190, thickness = 22, centerValue = '', centerLabel = 'ทั้งหมด', emptyLabel = 'ยังไม่มีข้อมูล' } = {}) {
  const items = (segments ?? []).filter((segment) => segment && (Number(segment.value) || 0) > 0);
  const total = items.reduce((sum, segment) => sum + (Number(segment.value) || 0), 0);
  if (!total) return emptyState({ icon: 'target', title: emptyLabel, message: 'สัดส่วนจะแสดงเมื่อมีข้อมูลในระบบ' });

  const radius = (size - thickness) / 2;
  const circumference = 2 * Math.PI * radius;
  const center = size / 2;
  let offset = 0;

  const arcs = items.map((segment, index) => {
    const fraction = (Number(segment.value) || 0) / total;
    const dash = fraction * circumference;
    const arc = `<circle cx="${center}" cy="${center}" r="${radius}" fill="none" stroke="${colorAt(index)}" stroke-width="${thickness}" stroke-dasharray="${dash.toFixed(2)} ${(circumference - dash).toFixed(2)}" stroke-dashoffset="${(-offset).toFixed(2)}" transform="rotate(-90 ${center} ${center})"><title>${String(segment.label).replace(/[<>&"]/g, '')}: ${segment.value}</title></circle>`;
    offset += dash;
    return raw(arc);
  });

  return html`<div class="donut">
    <div class="donut__chart" style="width:${size}px;height:${size}px">
      <svg width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" role="img" aria-label="แผนภูมิวงกลม">
        <circle cx="${center}" cy="${center}" r="${radius}" fill="none" stroke="rgba(245,247,255,.07)" stroke-width="${thickness}"></circle>
        ${arcs}
      </svg>
      <div class="donut__center">
        <strong>${centerValue === '' ? number(total) : centerValue}</strong>
        <span>${centerLabel}</span>
      </div>
    </div>
    <ul class="chart-legend">
      ${items.map((segment, index) => html`<li>
        <span class="chart-legend__dot" style="background:${colorAt(index)}"></span>
        <span class="chart-legend__label">${segment.label}</span>
        <strong>${number(segment.value)}</strong>
      </li>`)}
    </ul>
  </div>`;
}

export function lineChart(points = [], { height = 190, label = 'แนวโน้ม' } = {}) {
  const items = (points ?? []).filter(Boolean);
  if (!items.length) return emptyState({ icon: 'chart', title: 'ยังไม่มีข้อมูลแนวโน้ม' });

  const width = 600;
  const pad = { top: 22, right: 18, bottom: 30, left: 18 };
  const chartHeight = height;
  const maxValue = Math.max(1, ...items.map((point) => Number(point.count) || 0));
  const innerWidth = width - pad.left - pad.right;
  const innerHeight = chartHeight - pad.top - pad.bottom;
  const x = (index) => pad.left + (items.length === 1 ? innerWidth / 2 : (index * innerWidth) / (items.length - 1));
  const y = (value) => pad.top + innerHeight - ((Number(value) || 0) / maxValue) * innerHeight;

  const linePath = items.map((point, index) => `${index ? 'L' : 'M'}${x(index).toFixed(1)},${y(point.count).toFixed(1)}`).join(' ');
  const areaPath = `${linePath} L${x(items.length - 1).toFixed(1)},${chartHeight - pad.bottom} L${x(0).toFixed(1)},${chartHeight - pad.bottom} Z`;
  const gradientId = `trendGradient${++chartCounter}`;
  const labelEvery = Math.max(1, Math.ceil(items.length / 7));

  return html`<div class="line-chart" role="img" aria-label="${label}">
    <svg viewBox="0 0 ${width} ${chartHeight}">
      <defs>
        <linearGradient id="${gradientId}" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#287BFF" stop-opacity=".38"/>
          <stop offset="100%" stop-color="#287BFF" stop-opacity="0"/>
        </linearGradient>
      </defs>
      ${[0.25, 0.5, 0.75, 1].map((fraction) => raw(`<line x1="${pad.left}" x2="${width - pad.right}" y1="${(pad.top + innerHeight * fraction).toFixed(1)}" y2="${(pad.top + innerHeight * fraction).toFixed(1)}" stroke="rgba(245,247,255,.06)" stroke-dasharray="4 6"/>`))}
      <path d="${areaPath}" fill="url(#${gradientId})"/>
      <path d="${linePath}" fill="none" stroke="#287BFF" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"/>
      ${items.map((point, index) => raw(`<circle cx="${x(index).toFixed(1)}" cy="${y(point.count).toFixed(1)}" r="3" fill="#080D1A" stroke="#287BFF" stroke-width="2"><title>${point.label}: ${point.count}</title></circle>`))}
      ${items.map((point, index) => (index % labelEvery === 0 || index === items.length - 1)
        ? raw(`<text x="${x(index).toFixed(1)}" y="${chartHeight - 8}" text-anchor="middle" font-size="11" fill="#929CB0">${point.label}</text>`)
        : '')}
    </svg>
  </div>`;
}

export function miniSparkline(values = [], { width = 120, height = 34 } = {}) {
  const items = values.map((value) => Number(value) || 0);
  if (!items.length) return '';
  const max = Math.max(1, ...items);
  const points = items.map((value, index) => {
    const x = (index / Math.max(1, items.length - 1)) * width;
    const y = height - (value / max) * height;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(' ');
  return html`<svg class="sparkline" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" aria-hidden="true">
    <polyline points="${points}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
  </svg>`;
}
