import { configureRepositories } from '../repositories/index.js';
import { setAuthServiceImplementation } from '../services/auth-service.js';
import { setOnlineGateway } from '../services/backend-bridge.js';
import { API_PROVIDER } from '../config/firebase-config.js';
import { firebaseRepositories } from './repositories.js';
import { firebaseAuthService, initializeFirebaseAuth } from './auth.js';
import { directGateway } from './direct-gateway.js';
import { vercelGateway } from './vercel-gateway.js';
import { firebaseGateway } from './gateway.js';
import { startLiveSync } from './live.js';

/**
 * Installs Firebase implementations into the existing composition points.
 * Called from main.js only when resolveBackendMode() === 'firebase'.
 */
export async function installFirebase() {
  configureRepositories(firebaseRepositories);
  setAuthServiceImplementation(firebaseAuthService);
  setOnlineGateway(
    API_PROVIDER === 'vercel' ? vercelGateway
      : API_PROVIDER === 'firebase-functions' ? firebaseGateway
        : directGateway,
  );
  await initializeFirebaseAuth();
  startLiveSync().catch((error) => console.warn('[PPS live] not started', error));
}
