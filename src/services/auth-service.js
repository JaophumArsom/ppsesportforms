import { Repositories } from '../repositories/index.js';
import { hashPassword, verifyPassword, CryptoUnavailableError } from '../utilities/crypto.js';
import { patterns, validatePassword } from '../utilities/validators.js';
import { readSession, writeSession, clearSession } from './session.js';
import { AuditService } from './audit-service.js';

export class AuthError extends Error {
  constructor(message, cause) {
    super(message, cause ? { cause } : undefined);
    this.name = 'AuthError';
  }
}

const MAX_FAILED_ATTEMPTS = 5;
const LOCK_DURATION_MS = 60_000;

function normalizeUsername(username) {
  return String(username ?? '').trim().toLowerCase();
}

export const AuthService = {
  /**
   * Creates the first admin account on a fresh install. The default password
   * must be changed from Settings; README explains why this is not a real
   * security boundary.
   */
  async ensureDefaultAdmin({ username = 'admin', password = '22114433', displayName = 'ผู้ดูแลระบบ' } = {}) {
    const count = await Repositories.admin.count();
    if (count > 0) return null;
    try {
      const passwordHash = await hashPassword(password);
      const admin = await Repositories.admin.create({
        username: normalizeUsername(username),
        displayName,
        role: 'owner',
        passwordHash,
        failedAttempts: 0,
        lockedUntil: null,
        lastLoginAt: null,
        isDemo: false,
      });
      await AuditService.log('admin.created', {
        entityType: 'admin',
        entityId: admin.id,
        summary: `สร้างบัญชีผู้ดูแลเริ่มต้น: ${admin.username}`,
        actor: { adminId: 'system', displayName: 'ระบบ' },
      });
      return admin;
    } catch (error) {
      if (error instanceof CryptoUnavailableError) {
        console.warn('[PPS] Cannot create default admin without WebCrypto.', error);
        return null;
      }
      throw error;
    }
  },

  getSession() {
    return readSession();
  },

  isAuthenticated() {
    return Boolean(readSession());
  },

  /** Validate the session against the admin store (used by route guards). */
  async requireSession() {
    const session = readSession();
    if (!session) return null;
    const admin = await Repositories.admin.get(session.adminId);
    if (!admin) {
      clearSession();
      return null;
    }
    return { session, admin };
  },

  async login(username, password) {
    const admin = await Repositories.admin.findByUsername(username);
    // Uniform delay reduces (but cannot eliminate) timing differences.
    await new Promise((resolve) => setTimeout(resolve, 300));

    if (!admin) throw new AuthError('ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง');

    if (admin.lockedUntil) {
      const lockUntil = new Date(admin.lockedUntil).getTime();
      if (Date.now() < lockUntil) {
        const seconds = Math.ceil((lockUntil - Date.now()) / 1000);
        throw new AuthError(`บัญชีถูกล็อกชั่วคราว กรุณาลองใหม่ในอีก ${seconds} วินาที`);
      }
      await Repositories.admin.update(admin.id, { lockedUntil: null, failedAttempts: 0 });
    }

    let ok = false;
    try {
      ok = await verifyPassword(password, admin.passwordHash);
    } catch (error) {
      if (error instanceof CryptoUnavailableError) {
        throw new AuthError('ไม่สามารถตรวจสอบรหัสผ่านได้: ต้องเปิดเว็บผ่าน localhost หรือ HTTPS');
      }
      throw error;
    }

    if (!ok) {
      const failedAttempts = (Number(admin.failedAttempts) || 0) + 1;
      const patch = { failedAttempts, lastFailedAt: new Date().toISOString() };
      if (failedAttempts >= MAX_FAILED_ATTEMPTS) {
        patch.lockedUntil = new Date(Date.now() + LOCK_DURATION_MS).toISOString();
        patch.failedAttempts = 0;
      }
      await Repositories.admin.update(admin.id, patch);
      await AuditService.log('admin.login_failed', {
        entityType: 'admin',
        entityId: admin.id,
        summary: `เข้าสู่ระบบไม่สำเร็จ: ${admin.username}`,
        actor: { adminId: admin.id, username: admin.username, displayName: admin.displayName },
      });
      throw new AuthError('ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง');
    }

    await Repositories.admin.update(admin.id, {
      failedAttempts: 0,
      lockedUntil: null,
      lastLoginAt: new Date().toISOString(),
    });
    const session = writeSession(admin);
    await AuditService.log('admin.login', {
      entityType: 'admin',
      entityId: admin.id,
      summary: `เข้าสู่ระบบ: ${admin.username}`,
      actor: session,
    });
    return session;
  },

  /**
   * Simplified admin login with a single PIN field.
   * The PIN is verified against the primary admin's password hash (the hash
   * can hold either a numeric PIN or a normal password).
   */
  async loginWithPin(pin) {
    const admin = await Repositories.admin.getPrimaryAdmin();
    if (!admin) throw new AuthError('ยังไม่มีบัญชีผู้ดูแลระบบ');
    return AuthService.login(admin.username, pin);
  },

  logout() {
    const session = readSession();
    clearSession();    if (session) {
      void AuditService.log('admin.logout', {
        entityType: 'admin',
        entityId: session.adminId,
        summary: `ออกจากระบบ: ${session.username}`,
        actor: session,
      });
    }
  },

  async changePassword(currentPassword, newPassword, confirmPassword) {
    const session = readSession();
    if (!session) throw new AuthError('เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่');
    const admin = await Repositories.admin.get(session.adminId);
    if (!admin) throw new AuthError('ไม่พบบัญชีผู้ดูแล');

    const currentOk = await verifyPassword(currentPassword, admin.passwordHash);
    if (!currentOk) throw new AuthError('รหัสผ่านปัจจุบันไม่ถูกต้อง');

    const policyError = validatePassword(newPassword);
    if (policyError) throw new AuthError(policyError);
    if (newPassword !== confirmPassword) throw new AuthError('รหัสผ่านใหม่ทั้งสองช่องไม่ตรงกัน');
    if (newPassword === currentPassword) throw new AuthError('รหัสผ่านใหม่ต้องต่างจากรหัสเดิม');

    const passwordHash = await hashPassword(newPassword);
    await Repositories.admin.update(admin.id, { passwordHash, passwordChangedAt: new Date().toISOString() });
    await AuditService.log('admin.password_changed', {
      entityType: 'admin',
      entityId: admin.id,
      summary: 'เปลี่ยนรหัสผ่านผู้ดูแล',
    });
    return true;
  },

  async updateProfile({ displayName, username }) {
    const session = readSession();
    if (!session) throw new AuthError('เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่');
    const admin = await Repositories.admin.get(session.adminId);
    if (!admin) throw new AuthError('ไม่พบบัญชีผู้ดูแล');

    const nextUsername = normalizeUsername(username || admin.username);
    if (!patterns.username.test(nextUsername)) {
      throw new AuthError('ชื่อผู้ใช้ต้องเป็น a-z, 0-9, จุด, ขีดกลาง หรือขีดล่าง 3–32 ตัวอักษร');
    }
    if (nextUsername !== admin.username) {
      const existing = await Repositories.admin.findByUsername(nextUsername);
      if (existing) throw new AuthError('ชื่อผู้ใช้นี้ถูกใช้งานแล้ว');
    }
    const nextDisplayName = String(displayName ?? admin.displayName).trim();
    if (!nextDisplayName) throw new AuthError('กรุณากรอกชื่อที่แสดง');

    const updated = await Repositories.admin.update(admin.id, {
      username: nextUsername,
      displayName: nextDisplayName,
    });
    writeSession(updated);
    await AuditService.log('admin.profile_updated', {
      entityType: 'admin',
      entityId: admin.id,
      summary: 'อัปเดตข้อมูลผู้ดูแล',
    });
    return updated;
  },
};

/**
 * Optional backend swap (Firebase Auth in online mode).
 * Implementations must provide the same method names as AuthService.
 */
export function setAuthServiceImplementation(implementation) {
  Object.assign(AuthService, implementation);
}
