import { APP, SESSION_TTL_MS } from '../config/constants.js';

/**
 * Admin session lives in sessionStorage (cleared when the tab closes) and is
 * intentionally short-lived. This is local authentication only: it protects
 * the admin UI from casual access, not the data on disk.
 */
export function readSession() {
  try {
    const raw = sessionStorage.getItem(APP.sessionKey);
    if (!raw) return null;
    const session = JSON.parse(raw);
    if (!session?.adminId || !session?.expiresAt || Date.now() > Number(session.expiresAt)) {
      sessionStorage.removeItem(APP.sessionKey);
      return null;
    }
    return session;
  } catch {
    return null;
  }
}

export function writeSession(admin, ttl = SESSION_TTL_MS) {
  const now = Date.now();
  const session = {
    adminId: admin.id,
    username: admin.username,
    displayName: admin.displayName || admin.username,
    role: admin.role || 'admin',
    issuedAt: new Date(now).toISOString(),
    expiresAt: now + ttl,
  };
  sessionStorage.setItem(APP.sessionKey, JSON.stringify(session));
  return session;
}

export function clearSession() {
  try {
    sessionStorage.removeItem(APP.sessionKey);
  } catch {
    // ignore storage errors
  }
}

export function sessionTimeLeft() {
  const session = readSession();
  if (!session) return 0;
  return Math.max(0, Number(session.expiresAt) - Date.now());
}
