import { getFirebase } from './client.js';
import { ADMIN_LOGIN_ALIASES } from '../config/firebase-config.js';
import { AuthError } from '../services/auth-service.js';
import { clearSession, readSession, writeSession } from '../services/session.js';
import { validatePassword } from '../utilities/validators.js';

/**
 * Firebase Authentication implementation of the AuthService interface.
 * The admin role comes from the custom claim `admin: true`.
 */
const SESSION_TTL = 7 * 24 * 60 * 60 * 1000;
let cachedSession = null;

function displayNameOf(user) {
  return user.displayName || (user.email ? user.email.split('@')[0] : 'ผู้ดูแล');
}

function usernameForEmail(email) {
  const value = String(email ?? '').toLowerCase();
  const found = Object.entries(ADMIN_LOGIN_ALIASES).find(([, mail]) => String(mail).toLowerCase() === value);
  return found?.[0] ?? email;
}

function emailForIdentifier(identifier) {
  const raw = String(identifier ?? '').trim();
  if (raw.includes('@')) return raw;
  return ADMIN_LOGIN_ALIASES[raw.toLowerCase()] ?? '';
}

function cacheUser(user, usernameOverride = null) {
  cachedSession = writeSession({
    id: user.uid,
    username: usernameOverride || usernameForEmail(user.email) || user.uid,
    displayName: displayNameOf(user),
    role: 'owner',
  }, SESSION_TTL);
  return cachedSession;
}

function mapAuthError(error) {
  const code = String(error?.code ?? '');
  if (code.includes('invalid-credential') || code.includes('wrong-password') || code.includes('user-not-found')) return 'อีเมลหรือรหัสผ่านไม่ถูกต้อง';
  if (code.includes('invalid-email')) return 'อีเมลไม่ถูกต้อง';
  if (code.includes('too-many-requests')) return 'พยายามเข้าสู่ระบบหลายครั้งเกินไป กรุณารอสักครู่';
  if (code.includes('network-request-failed')) return 'เชื่อมต่อเครือข่ายไม่สำเร็จ';
  if (code.includes('requires-recent-login')) return 'กรุณาออกจากระบบแล้วเข้าสู่ระบบใหม่ก่อนเปลี่ยนรหัสผ่าน';
  return error?.message || 'ดำเนินการไม่สำเร็จ';
}

async function assertAdmin(user) {
  const token = await user.getIdTokenResult(true);
  if (token.claims.admin !== true) {
    throw new AuthError('บัญชีนี้ไม่มีสิทธิ์ผู้ดูแลระบบ (admin claim)');
  }
}

export async function initializeFirebaseAuth() {
  const { auth } = await getFirebase();
  if (typeof auth.authStateReady === 'function') await auth.authStateReady();
  if (auth.currentUser) {
    try {
      await assertAdmin(auth.currentUser);
      cacheUser(auth.currentUser);
    } catch {
      // requireSession() will sign out non-admin accounts.
    }
  }
}

export const firebaseAuthService = {
  async ensureDefaultAdmin() {
    return null;
  },

  getSession() {
    return cachedSession ?? readSession();
  },

  isAuthenticated() {
    return Boolean(cachedSession ?? readSession());
  },

  async requireSession() {
    const { auth, authMod } = await getFirebase();
    if (typeof auth.authStateReady === 'function') await auth.authStateReady();
    const user = auth.currentUser;
    if (!user) {
      cachedSession = null;
      clearSession();
      return null;
    }
    try {
      await assertAdmin(user);
    } catch {
      await authMod.signOut(auth);
      cachedSession = null;
      clearSession();
      return null;
    }
    cachedSession = cacheUser(user);
    return {
      session: cachedSession,
      admin: {
        id: user.uid,
        username: user.email ?? user.uid,
        email: user.email ?? '',
        displayName: displayNameOf(user),
        role: 'owner',
      },
    };
  },

  async login(identifier, password) {
    const email = emailForIdentifier(identifier);
    if (!email) {
      throw new AuthError('ไม่พบชื่อผู้ใช้นี้ กรุณาตรวจสอบชื่อผู้ใช้');
    }
    const { auth, authMod } = await getFirebase();
    let credential;
    try {
      credential = await authMod.signInWithEmailAndPassword(auth, email, password);
    } catch (error) {
      throw new AuthError(mapAuthError(error));
    }
    try {
      await assertAdmin(credential.user);
    } catch (error) {
      await authMod.signOut(auth);
      throw error;
    }
    const username = String(identifier).includes('@') ? null : String(identifier).trim().toLowerCase();
    cachedSession = cacheUser(credential.user, username);
    return cachedSession;
  },

  async loginWithPin(pin) {
    const alias = Object.keys(ADMIN_LOGIN_ALIASES)[0] || 'admin';
    return firebaseAuthService.login(alias, pin);
  },

  async logout() {
    const { auth, authMod } = await getFirebase();
    await authMod.signOut(auth);
    cachedSession = null;
    clearSession();
  },

  async changePassword(currentPassword, newPassword, confirmPassword) {
    const { auth, authMod } = await getFirebase();
    const user = auth.currentUser;
    if (!user?.email) throw new AuthError('ไม่พบผู้ใช้ที่เข้าสู่ระบบ');
    const policyError = validatePassword(newPassword);
    if (policyError) throw new AuthError(policyError);
    if (newPassword !== confirmPassword) throw new AuthError('รหัสผ่านใหม่ทั้งสองช่องไม่ตรงกัน');
    const credential = authMod.EmailAuthProvider.credential(user.email, currentPassword);
    try {
      await authMod.reauthenticateWithCredential(user, credential);
      await authMod.updatePassword(user, newPassword);
    } catch (error) {
      throw new AuthError(mapAuthError(error));
    }
    return true;
  },

  async updateProfile({ displayName }) {
    const { auth, authMod } = await getFirebase();
    const user = auth.currentUser;
    if (!user) throw new AuthError('กรุณาเข้าสู่ระบบใหม่');
    const name = String(displayName ?? '').trim();
    if (!name) throw new AuthError('กรุณากรอกชื่อที่แสดง');
    await authMod.updateProfile(user, { displayName: name });
    cachedSession = cacheUser(user);
    return { id: user.uid, username: user.email ?? user.uid, displayName: name };
  },
};
