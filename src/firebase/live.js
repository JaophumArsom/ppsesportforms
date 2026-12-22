import { getFirebase } from './client.js';
import { AuthService } from '../services/auth-service.js';
import { SettingsService } from '../services/settings-service.js';

/**
 * Firestore realtime sync.
 * onSnapshot listeners refresh the current view automatically whenever
 * another device changes data, so admins and applicants see live updates.
 */
let unsubscribers = [];
let adminUnsubscribers = [];
let refreshTimer = null;
let blockedRetries = 0;
let started = false;

function canRefresh() {
  if (!document.body.classList.contains('app-ready')) return false;
  if (document.querySelector('dialog[open]')) return false;
  const active = document.activeElement;
  if (active && ['INPUT', 'TEXTAREA', 'SELECT'].includes(active.tagName) && !active.readOnly) return false;
  return true;
}

function withTimeout(promise, ms) {
  return Promise.race([
    promise,
    new Promise((_, reject) => setTimeout(() => reject(new Error('Live sync timeout')), ms)),
  ]);
}

async function refreshNow() {
  try {
    await withTimeout(SettingsService.preload(), 6000);
    SettingsService.applyTheme();
  } catch (error) {
    console.warn('[PPS live] settings refresh timed out', error);
  }
  document.dispatchEvent(new CustomEvent('app:data-changed'));
  try {
    await withTimeout(window.__ppsRouter?.handle() ?? Promise.resolve(), 10000);
  } catch (error) {
    console.warn('[PPS live] view refresh timed out', error);
  }
}

function scheduleRefresh() {
  clearTimeout(refreshTimer);
  refreshTimer = setTimeout(async () => {
    if (!canRefresh()) {
      blockedRetries += 1;
      if (blockedRetries <= 8) scheduleRefresh();
      return;
    }
    blockedRetries = 0;
    try {
      await refreshNow();
    } catch (error) {
      console.warn('[PPS live] refresh failed', error);
    }
  }, 350);
}

function watch(snapshotFn, key) {
  let first = true;
  return snapshotFn((snapshot) => {
    if (first) {
      first = false;
      return; // Initial data is already loaded by the router.
    }
    console.info('[PPS live] change detected', key);
    scheduleRefresh();
  }, (error) => {
    console.warn('[PPS live] listener error', key, error?.code || error);
  });
}

async function startAdminLiveSync() {
  if (adminUnsubscribers.length) return;
  const { db, firestoreMod: f } = await getFirebase();
  adminUnsubscribers = [
    watch((next, err) => f.onSnapshot(f.collection(db, 'applications'), next, err), 'applications'),
    watch((next, err) => f.onSnapshot(f.collection(db, 'auditLogs'), next, err), 'auditLogs'),
  ];
}

function stopAdminLiveSync() {
  adminUnsubscribers.forEach((off) => off?.());
  adminUnsubscribers = [];
}

export async function syncLiveAuth() {
  if (!started) return;
  if (!AuthService.isAuthenticated()) {
    stopAdminLiveSync();
    return;
  }
  if (adminUnsubscribers.length) return;
  try {
    const session = await AuthService.requireSession();
    if (session) await startAdminLiveSync();
    else stopAdminLiveSync();
  } catch {
    stopAdminLiveSync();
  }
}

export async function startLiveSync() {
  if (started) return;
  started = true;
  const { db, firestoreMod: f } = await getFirebase();

  unsubscribers = [
    watch((next, err) => f.onSnapshot(
      f.query(f.collection(db, 'activities'), f.where('status', '==', 'published')), next, err,
    ), 'activities'),
    watch((next, err) => f.onSnapshot(f.collection(db, 'games'), next, err), 'games'),
    watch((next, err) => f.onSnapshot(
      f.query(f.collection(db, 'announcements'), f.where('status', '==', 'published')), next, err,
    ), 'announcements'),
    watch((next, err) => f.onSnapshot(f.collection(db, 'settings'), next, err), 'settings'),
    watch((next, err) => f.onSnapshot(f.doc(db, 'stats', 'public'), next, err), 'stats'),
  ];

  document.addEventListener('app:rendered', () => { syncLiveAuth(); });
  await syncLiveAuth();
}

export function stopLiveSync() {
  unsubscribers.forEach((off) => off?.());
  unsubscribers = [];
  stopAdminLiveSync();
  started = false;
}
