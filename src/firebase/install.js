import { configureRepositories } from '../repositories/index.js';
import { setAuthServiceImplementation } from '../services/auth-service.js';
import { setOnlineGateway } from '../services/backend-bridge.js';
import { firebaseRepositories } from './repositories.js';
import { firebaseAuthService, initializeFirebaseAuth } from './auth.js';
import { directGateway } from './direct-gateway.js';
import { startLiveSync } from './live.js';

/**
 * Installs Firebase implementations into the existing composition points.
 * Called from main.js only when resolveBackendMode() === 'firebase'.
 */
export async function installFirebase() {
  configureRepositories(firebaseRepositories);
  setAuthServiceImplementation(firebaseAuthService);
  setOnlineGateway(directGateway);
  await initializeFirebaseAuth();
  startLiveSync().catch((error) => console.warn('[PPS live] not started', error));
}
