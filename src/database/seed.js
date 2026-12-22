import { Repositories } from '../repositories/index.js';
import { SettingsService } from '../services/settings-service.js';
import { AuthService } from '../services/auth-service.js';
import { hashPassword, verifyPassword } from '../utilities/crypto.js';

/**
 * First-run bootstrapping: default settings and the default admin account.
 * No sample/demo content is created.
 */
export async function bootstrapData() {
  await SettingsService.ensureDefaults();

  // Migrate the legacy brand mark to the official team logo.
  const site = await SettingsService.get('site');
  if (!site.logo || site.logo === 'assets/logo.svg') {
    await SettingsService.update('site', { logo: 'assets/team-logo-512.png' });
  }

  const system = await SettingsService.get('system');

  if (!system.initialized) {
    try {
      await AuthService.ensureDefaultAdmin();
    } catch (error) {
      console.warn('[PPS] Could not create default admin', error);
    }
    await SettingsService.update('system', { initialized: true, installedAt: new Date().toISOString() });
    return { seeded: true };
  }

  // Recover if a previous boot could not create the admin (e.g. no WebCrypto).
  if ((await Repositories.admin.count()) === 0) {
    try {
      await AuthService.ensureDefaultAdmin();
    } catch (error) {
      console.warn('[PPS] Could not create default admin', error);
    }
  }

  // One-time upgrade from the legacy default PIN to 22114433. Custom PINs
  // are left untouched.
  if ((Number(system.pinVersion) || 1) < 2) {
    try {
      const primary = await Repositories.admin.getPrimaryAdmin();
      if (primary && await verifyPassword('admin1234', primary.passwordHash)) {
        await Repositories.admin.update(primary.id, { passwordHash: await hashPassword('22114433') });
      }
      await SettingsService.update('system', { pinVersion: 2 });
    } catch (error) {
      console.warn('[PPS] PIN migration skipped', error);
    }
  }

  return { seeded: false };
}
