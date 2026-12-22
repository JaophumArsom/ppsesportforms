import { FIREBASE_SDK_VERSION, firebaseConfig, FUNCTIONS_REGION } from '../config/firebase-config.js';

/**
 * Lazily loads the Firebase modular SDK from the official CDN.
 * Local mode never imports this module, so the offline app keeps working
 * without any network dependency.
 */
const BASE = `https://www.gstatic.com/firebasejs/${FIREBASE_SDK_VERSION}`;

let bundle = null;

export async function getFirebase() {
  if (bundle) return bundle;

  const [
    { initializeApp },
    authMod,
    firestoreMod,
    storageMod,
    functionsMod,
  ] = await Promise.all([
    import(`${BASE}/firebase-app.js`),
    import(`${BASE}/firebase-auth.js`),
    import(`${BASE}/firebase-firestore.js`),
    import(`${BASE}/firebase-storage.js`),
    import(`${BASE}/firebase-functions.js`),
  ]);

  const app = initializeApp(firebaseConfig);
  const auth = authMod.getAuth(app);
  const db = firestoreMod.getFirestore(app);
  const storage = storageMod.getStorage(app);
  const functions = functionsMod.getFunctions(app, FUNCTIONS_REGION);

  bundle = { app, auth, db, storage, functions, authMod, firestoreMod, storageMod, functionsMod };
  return bundle;
}
