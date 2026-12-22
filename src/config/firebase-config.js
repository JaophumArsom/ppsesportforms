/**
 * Public Firebase Web Config.
 * This is NOT a secret: Firebase security is enforced by rules, Auth and
 * App Check. Never put service-account keys or admin secrets in this file.
 */
export const firebaseConfig = {
  apiKey: 'AIzaSyATMXGFX0xpasUjSrKOrfjVfbtLybxcV7c',
  authDomain: 'ppsesportforms.firebaseapp.com',
  projectId: 'ppsesportforms',
  storageBucket: 'ppsesportforms.firebasestorage.app',
  messagingSenderId: '632678742491',
  appId: '1:632678742491:web:b9b3ac3e5bef14bb4f0ffe',
  measurementId: 'G-8H5RN8WKL6',
};

/**
 * 'firebase' = Firestore/Auth/Storage everywhere (online, shared realtime data)
 * 'local'    = IndexedDB everywhere (works completely offline)
 * 'auto'     = IndexedDB on localhost, Firestore on a deployed domain
 *
 * Default is online so deployed/shared environments use the same Firestore.
 * Override with ?mode=local or ?mode=firebase in the URL if needed.
 */
export const BACKEND_MODE = 'firebase';

/** Region used by Cloud Functions (only when API_PROVIDER === 'firebase-functions'). */
export const FUNCTIONS_REGION = 'asia-southeast1';

/**
 * Which path powers public submission/tracking in online mode:
 *   'firestore'         = direct Firestore + rules (Spark free, no server, realtime)
 *   'vercel'            = /api routes on Vercel (free Hobby, needs env vars)
 *   'firebase-functions'= Firebase Cloud Functions (requires Blaze)
 */
export const API_PROVIDER = 'firestore';

/**
 * Online login aliases.
 * The login form keeps the familiar "username / password" experience.
 * In Firebase mode a username is resolved to a Firebase Auth email behind
 * the scenes. Create the Firebase Auth user with this email (or replace it
 * with the email of your existing admin account).
 */
export const ADMIN_LOGIN_ALIASES = {
  admin: 'admin@ppsesportforms.local',
};

/** Firebase JS SDK version loaded lazily from the official CDN. */
export const FIREBASE_SDK_VERSION = '13.5.1';

export function resolveBackendMode() {
  const fromUrl = new URLSearchParams(`${location.search}&${location.hash.split('?')[1] ?? ''}`).get('mode');
  if (fromUrl === 'local' || fromUrl === 'firebase') return fromUrl;
  if (BACKEND_MODE !== 'auto') return BACKEND_MODE;
  const host = String(location.hostname || '').toLowerCase();
  const isLocalhost = host === 'localhost' || host === '127.0.0.1' || host === '[::1]' || host.endsWith('.localhost');
  return isLocalhost ? 'local' : 'firebase';
}

export function isFirebaseMode() {
  return resolveBackendMode() === 'firebase';
}
