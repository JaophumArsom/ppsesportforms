import { html, qs } from '../utilities/dom.js';
import { adminLayout } from '../layouts/admin-layout.js';
import { icon } from '../components/icons.js';
import { confirmDialog, openModal } from '../components/modal.js';
import { toast } from '../components/toast.js';
import {
  chip, demoBadge, emptyState, skeletonPage, switchField, textField, textareaField,
} from '../components/ui.js';
import { GameService } from '../services/game-service.js';
import { AuthService } from '../services/auth-service.js';
import { MediaService } from '../services/media-service.js';

function openGameEditor(game, onSaved) {
  let logo = game?.logo ?? null;
  const modal = openModal({
    title: game ? 'แก้ไขเกม' : 'เพิ่มเกมใหม่',
    size: 'md',
    content: html`<form id="game-form" class="game-form" novalidate>
      ${textField({ label: 'ชื่อเกม', name: 'name', value: game?.name ?? '', required: true, maxlength: 60, placeholder: 'เช่น RoV, Free Fire, Valorant' })}
      ${textField({ label: 'หมวดหมู่เกม', name: 'category', value: game?.category ?? '', placeholder: 'เช่น MOBA, FPS, Battle Royale', maxlength: 60 })}
      ${textareaField({ label: 'รายละเอียด', name: 'description', value: game?.description ?? '', rows: 3, maxlength: 800, placeholder: 'คำอธิบายสั้น ๆ เกี่ยวกับเกม' })}
      <div class="field">
        <span class="field__label">โลโก้เกม</span>
        <div class="logo-uploader">
          <div class="logo-uploader__preview" data-logo-preview>
            ${logo ? html`<img src="${logo}" alt="โลโก้เกม">` : html`<span>${icon('gamepad', { size: 26 })}</span>`}
          </div>
          <div class="logo-uploader__meta">
            <label class="btn btn--secondary btn--sm" for="game-logo-input">${icon('upload', { size: 15 })} เลือกโลโก้</label>
            <input id="game-logo-input" type="file" accept="image/*" hidden>
            <button class="btn btn--ghost btn--sm" type="button" data-remove-logo ${logo ? '' : 'hidden'}>${icon('trash', { size: 15 })} ลบ</button>
            <p class="hint">แนะนำภาพสี่เหลี่ยมจัตุรัส · ไม่เกิน 2 MB</p>
          </div>
        </div>
      </div>
      ${switchField({ label: 'เปิดใช้งานเกมนี้ในหน้าสมัคร', name: 'enabled', checked: game?.enabled !== false })}
    </form>`,
    actions: html`<button class="btn btn--ghost" type="button" data-modal-close>ยกเลิก</button>
      <button class="btn btn--primary" type="button" data-game-save>${icon('save', { size: 16 })} บันทึกเกม</button>`,
  });

  const form = modal.dialog.querySelector('#game-form');
  const preview = modal.dialog.querySelector('[data-logo-preview]');
  const remove = modal.dialog.querySelector('[data-remove-logo]');

  const refreshLogo = () => {
    preview.innerHTML = logo ? html`<img src="${logo}" alt="โลโก้เกม">`.value : html`<span>${icon('gamepad', { size: 26 })}</span>`.value;
    if (remove) remove.hidden = !logo;
  };

  modal.dialog.querySelector('#game-logo-input').addEventListener('change', async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      logo = await MediaService.uploadImage(file, { folder: 'game-logos' });
      refreshLogo();
    } catch (error) {
      toast.error(error.message);
    } finally {
      event.target.value = '';
    }
  });

  remove?.addEventListener('click', () => { logo = null; refreshLogo(); });

  const saveButton = modal.dialog.querySelector('[data-game-save]');
  saveButton.addEventListener('click', async () => {
    const values = {
      name: form.querySelector('[name="name"]').value,
      category: form.querySelector('[name="category"]').value,
      description: form.querySelector('[name="description"]').value,
      logo,
      enabled: form.querySelector('[name="enabled"]').checked,
    };
    saveButton.disabled = true;
    try {
      if (game) await GameService.update(game.id, values, { actor: AuthService.getSession() });
      else await GameService.create(values, { actor: AuthService.getSession() });
      toast.success(game ? 'แก้ไขเกมแล้ว' : 'เพิ่มเกมแล้ว');
      modal.close();
      onSaved();
    } catch (error) {
      toast.error(error.message);
      saveButton.disabled = false;
    }
  });
}

export async function adminGamesPage(ctx) {
  const session = AuthService.getSession();
  ctx.render(adminLayout({ content: skeletonPage({ admin: true }), active: 'games', session, title: 'เกม' }));

  const games = await GameService.list({ includeDisabled: true });
  const enabledCount = games.filter((game) => game.enabled !== false).length;

  const content = html`<div class="admin-page" data-admin-games>
    <div class="admin-page__top">
      <div>
        <p class="eyebrow"><span class="eyebrow__line"></span>GAME LIBRARY</p>
        <h2>เกมในระบบ <span class="count-badge">${games.length}</span></h2>
        <p>เพิ่ม แก้ไข เปิด/ปิดเกมได้อิสระ ไม่มีการ hardcode รายชื่อเกม · เปิดใช้งาน ${enabledCount} เกม</p>
      </div>
      <button class="btn btn--primary" type="button" data-add-game>${icon('plus', { size: 17 })} เพิ่มเกม</button>
    </div>

    ${games.length ? html`<div class="game-grid">
      ${games.map((game) => html`<article class="game-card ${game.enabled === false ? 'is-disabled' : ''}" data-game-id="${game.id}">
        <div class="game-card__top">
          <span class="game-card__logo">${game.logo ? html`<img src="${game.logo}" alt="โลโก้ ${game.name}">` : html`<span>${icon('gamepad', { size: 26 })}</span>`}</span>
          <div class="game-card__title">
            <h3>${game.name} ${demoBadge(game.isDemo)}</h3>
            <span>${game.category || 'ไม่ระบุหมวดหมู่'}</span>
          </div>
          <label class="switch switch--compact" title="${game.enabled === false ? 'เปิดใช้งาน' : 'ปิดใช้งาน'}">
            <input type="checkbox" data-game-toggle data-id="${game.id}" ${game.enabled !== false ? 'checked' : ''} aria-label="เปิดใช้งาน ${game.name}">
            <span class="switch__track"><span class="switch__thumb"></span></span>
          </label>
        </div>
        <p class="game-card__desc">${game.description || 'ยังไม่มีรายละเอียดเกม'}</p>
        <div class="game-card__foot">
          ${chip(game.enabled === false ? 'ปิดใช้งาน' : 'เปิดใช้งาน', game.enabled === false ? 'muted' : 'success')}
          <div class="row-actions">
            <button class="icon-btn" type="button" data-edit-game data-id="${game.id}" aria-label="แก้ไข ${game.name}" title="แก้ไข">${icon('edit', { size: 16 })}</button>
            <button class="icon-btn icon-btn--danger" type="button" data-delete-game data-id="${game.id}" aria-label="ลบ ${game.name}" title="ลบ">${icon('trash', { size: 16 })}</button>
          </div>
        </div>
      </article>`)}
    </div>` : emptyState({
      icon: 'gamepad',
      title: 'ยังไม่มีเกมในระบบ',
      message: 'เพิ่มเกมแรกก่อนสร้างกิจกรรม',
      action: html`<button class="btn btn--primary" type="button" data-add-game>${icon('plus', { size: 16 })} เพิ่มเกม</button>`,
    })}
  </div>`;

  ctx.render(adminLayout({ content, active: 'games', session, title: 'เกม' }));

  const page = qs('[data-admin-games]');
  const reload = () => ctx.navigate('/admin/games', { replace: true });

  page?.addEventListener('click', async (event) => {
    if (event.target.closest('[data-add-game]')) {
      openGameEditor(null, reload);
      return;
    }
    const editButton = event.target.closest('[data-edit-game]');
    if (editButton) {
      const game = games.find((item) => item.id === editButton.dataset.id);
      if (game) openGameEditor(game, reload);
      return;
    }
    const deleteButton = event.target.closest('[data-delete-game]');
    if (deleteButton) {
      const game = games.find((item) => item.id === deleteButton.dataset.id);
      if (!game) return;
      const ok = await confirmDialog({
        title: 'ลบเกม',
        message: `ต้องการลบ “${game.name}” หรือไม่? จะลบไม่ได้หากมีกิจกรรมใช้งานเกมนี้อยู่`,
        confirmLabel: 'ลบเกม',
        danger: true,
      });
      if (!ok) return;
      try {
        await GameService.delete(game.id, { actor: session });
        toast.success('ลบเกมแล้ว');
        reload();
      } catch (error) {
        toast.error(error.message);
      }
    }
  });

  page?.addEventListener('change', async (event) => {
    const toggle = event.target.closest('[data-game-toggle]');
    if (!toggle) return;
    try {
      await GameService.toggle(toggle.dataset.id, toggle.checked, { actor: session });
      toast.success(toggle.checked ? 'เปิดใช้งานเกมแล้ว' : 'ปิดใช้งานเกมแล้ว');
      reload();
    } catch (error) {
      toast.error(error.message);
      toggle.checked = !toggle.checked;
    }
  });
}
