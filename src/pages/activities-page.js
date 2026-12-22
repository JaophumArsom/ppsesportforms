import { html, qs } from '../utilities/dom.js';
import { publicLayout } from '../layouts/public-layout.js';
import { icon } from '../components/icons.js';
import { activityCard } from '../components/activity-card.js';
import { breadcrumbs, emptyState, skeletonGrid } from '../components/ui.js';
import { ACTIVITY_CATEGORIES } from '../config/constants.js';
import { ActivityService } from '../services/activity-service.js';
import { GameService } from '../services/game-service.js';

const STATE_TABS = [
  { value: '', label: 'ทั้งหมด' },
  { value: 'open', label: 'เปิดรับสมัคร' },
  { value: 'upcoming', label: 'กำลังจะมาถึง' },
  { value: 'closed', label: 'ปิดรับสมัคร' },
];

function hrefWith(query, patch = {}) {
  const merged = { ...query, ...patch };
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(merged)) {
    if (value !== undefined && value !== null && String(value).trim() !== '') params.set(key, String(value));
  }
  return `#/activities${params.toString() ? `?${params}` : ''}`;
}

function stateMatches(activity, state) {
  if (!state) return true;
  if (state === 'closed') return ['closed', 'full'].includes(activity.regState);
  return activity.regState === state;
}

function section(title, description, items) {
  if (!items.length) return '';
  return html`<section class="activity-group">
    <header class="activity-group__head">
      <div><h2>${title}</h2>${description ? html`<p>${description}</p>` : ''}</div>
      <span class="activity-group__count">${items.length}</span>
    </header>
    <div class="grid grid--cards">${items.map((activity) => activityCard(activity))}</div>
  </section>`;
}

export async function activitiesPage(ctx) {
  const query = ctx.query ?? {};
  ctx.render(publicLayout({ content: html`<div class="container section">${skeletonGrid(4)}</div>`, active: 'activities', title: 'กิจกรรม' }));

  const [games, allActivities] = await Promise.all([
    GameService.list({ includeDisabled: false }),
    ActivityService.listPublic({
      search: query.q ?? '',
      gameId: query.game ?? '',
      category: query.category ?? '',
      sort: query.sort ?? 'registration',
    }),
  ]);

  const state = query.state ?? '';
  const filtered = allActivities.filter((activity) => stateMatches(activity, state));
  const open = allActivities.filter((activity) => activity.regState === 'open');
  const upcoming = allActivities.filter((activity) => activity.regState === 'upcoming');
  const closed = allActivities.filter((activity) => ['closed', 'full'].includes(activity.regState));
  const counts = { '': allActivities.length, open: open.length, upcoming: upcoming.length, closed: closed.length };
  const hasFilters = Boolean(query.q || query.game || query.category || query.state || (query.sort && query.sort !== 'registration'));

  const content = html`
    <section class="page-hero page-hero--activities">
      <div class="container">
        ${breadcrumbs([{ label: 'หน้าแรก', href: '#/' }, { label: 'กิจกรรม' }])}
        <div class="page-hero__grid">
          <div class="page-hero__copy">
            <p class="eyebrow"><span class="eyebrow__line"></span>ACTIVITY HUB</p>
            <h1>กิจกรรม<span class="dot-accent">.</span></h1>
            <p>รวมทุกกิจกรรมของ PPS ESPORTS ทั้งการแข่งขัน คัดเลือกตัวแทน และอีเวนต์ภายในโรงเรียน</p>
          </div>
          <dl class="page-hero__stats">
            <div><dt>ทั้งหมด</dt><dd>${allActivities.length}</dd></div>
            <div><dt>เปิดรับสมัคร</dt><dd>${open.length}</dd></div>
            <div><dt>กำลังจะมาถึง</dt><dd>${upcoming.length}</dd></div>
            <div><dt>ปิดรับสมัคร</dt><dd>${closed.length}</dd></div>
          </dl>
        </div>
      </div>
    </section>

    <section class="section">
      <div class="container">
        <form class="filter-bar" data-filter-form role="search">
          <div class="filter-bar__search">
            <span class="filter-bar__icon">${icon('search', { size: 18 })}</span>
            <input class="input" type="search" name="q" value="${query.q ?? ''}" placeholder="ค้นหาชื่อกิจกรรม..." aria-label="ค้นหากิจกรรม">
          </div>
          <select class="input select" name="game" aria-label="กรองตามเกม">
            <option value="">ทุกเกม</option>
            ${games.map((game) => html`<option value="${game.id}" ${query.game === game.id ? 'selected' : ''}>${game.name}</option>`)}
          </select>
          <select class="input select" name="category" aria-label="กรองตามประเภทกิจกรรม">
            <option value="">ทุกประเภท</option>
            ${ACTIVITY_CATEGORIES.map((category) => html`<option value="${category.value}" ${query.category === category.value ? 'selected' : ''}>${category.label}</option>`)}
          </select>
          <select class="input select" name="state" aria-label="กรองตามสถานะ">
            ${STATE_TABS.map((tab) => html`<option value="${tab.value}" ${state === tab.value ? 'selected' : ''}>${tab.label}</option>`)}
          </select>
          <select class="input select" name="sort" aria-label="เรียงลำดับ">
            <option value="registration" ${(!query.sort || query.sort === 'registration') ? 'selected' : ''}>เรียงตามการเปิดรับ</option>
            <option value="newest" ${query.sort === 'newest' ? 'selected' : ''}>ใหม่ล่าสุด</option>
            <option value="closing" ${query.sort === 'closing' ? 'selected' : ''}>ใกล้ปิดรับสมัคร</option>
            <option value="title" ${query.sort === 'title' ? 'selected' : ''}>ชื่อกิจกรรม ก–ฮ</option>
          </select>
          <button class="btn btn--secondary btn--sm" type="submit">${icon('search', { size: 16 })} ค้นหา</button>
          ${hasFilters ? html`<a class="btn btn--ghost btn--sm" href="#/activities">${icon('x', { size: 15 })} ล้าง</a>` : ''}
        </form>

        <div class="segmented" role="tablist" aria-label="สถานะกิจกรรม">
          ${STATE_TABS.map((tab) => html`<a class="segmented__item ${state === tab.value ? 'is-active' : ''}" href="${hrefWith(query, { state: tab.value })}" role="tab" aria-selected="${state === tab.value}">
            ${tab.label}<span class="segmented__count">${counts[tab.value] ?? 0}</span>
          </a>`)}
        </div>

        ${filtered.length === 0
          ? emptyState({
            icon: 'search',
            title: 'ไม่พบกิจกรรมที่ตรงกับเงื่อนไข',
            message: 'ลองเปลี่ยนคำค้นหาหรือล้างตัวกรองเพื่อดูกิจกรรมทั้งหมด',
            action: html`<a class="btn btn--secondary" href="#/activities">ล้างตัวกรอง</a>`,
          })
          : state
            ? html`<section class="activity-group">
                <header class="activity-group__head"><div><h2>${STATE_TABS.find((tab) => tab.value === state)?.label ?? 'ผลลัพธ์'}</h2><p>พบ ${filtered.length} กิจกรรม</p></div><span class="activity-group__count">${filtered.length}</span></header>
                <div class="grid grid--cards">${filtered.map((activity) => activityCard(activity))}</div>
              </section>`
            : html`
              ${section('เปิดรับสมัคร', 'กิจกรรมที่สามารถส่งใบสมัครได้ในขณะนี้', open)}
              ${section('กำลังจะมาถึง', 'เตรียมตัวก่อนเปิดรับสมัคร', upcoming)}
              ${section('ปิดรับสมัครแล้ว', 'ยังดูรายละเอียดและประกาศผลได้', closed)}
              ${!open.length && !upcoming.length && !closed.length ? emptyState({ icon: 'calendar', title: 'ยังไม่มีกิจกรรม', message: 'กิจกรรมใหม่จะแสดงที่นี่เมื่อผู้ดูแลเผยแพร่' }) : ''}
            `}
      </div>
    </section>`;

  ctx.render(publicLayout({ content, active: 'activities', title: 'กิจกรรม' }));

  const form = qs('[data-filter-form]');
  form?.querySelectorAll('select').forEach((select) => {
    select.addEventListener('change', () => form.requestSubmit());
  });
  form?.addEventListener('submit', (event) => {
    event.preventDefault();
    const data = new FormData(form);
    const params = new URLSearchParams();
    for (const [key, value] of data.entries()) {
      if (String(value).trim()) params.set(key, String(value).trim());
    }
    ctx.navigate(`/activities${params.toString() ? `?${params}` : ''}`);
  });
}
