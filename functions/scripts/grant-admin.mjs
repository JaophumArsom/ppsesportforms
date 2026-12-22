/**
 * Grants the `admin: true` custom claim to a Firebase Auth user.
 *
 * Usage:
 *   cd functions
 *   npm install
 *   $env:GOOGLE_APPLICATION_CREDENTIALS="C:\path\to\service-account.json"
 *   $env:FIREBASE_PROJECT_ID="your-firebase-project-id"
 *   node scripts/grant-admin.mjs <uid>
 *
 * The user must sign out and sign in again before the claim appears in tokens.
 */
import admin from 'firebase-admin';

const uid = process.argv[2];
if (!uid) {
  console.error('Usage: node scripts/grant-admin.mjs <uid>');
  process.exit(1);
}

admin.initializeApp({ projectId: process.env.FIREBASE_PROJECT_ID });
await admin.auth().setCustomUserClaims(uid, { admin: true });
console.log(`Admin claim granted to ${uid}. Sign in again to refresh the token.`);
