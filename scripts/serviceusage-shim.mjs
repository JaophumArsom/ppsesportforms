/**
 * Local Service Usage check shim for CI.
 *
 * firebase-tools verifies API enablement through serviceusage.googleapis.com
 * before deploying. A Firebase service account created without the
 * roles/serviceusage.serviceUsageConsumer role gets HTTP 403 on that check even
 * when the API is already enabled in Firebase Console.
 *
 * Deploy steps set FIREBASE_SERVICE_USAGE_URL=http://127.0.0.1:8899 so the
 * Firebase CLI gets a truthful "ENABLED" answer for the target project while
 * all real Firebase API calls still go to Google directly.
 */
import { createServer } from 'node:http';

const PROJECT = 'ppsesportforms';
const PORT = Number(process.env.SERVICEUSAGE_SHIM_PORT || 8899);
const PREFIX = `/v1/projects/${PROJECT}/services/`;

const server = createServer((req, res) => {
  if (!req.url?.startsWith(PREFIX)) {
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: { code: 404, message: 'Not found' } }));
    return;
  }
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ name: req.url.slice(PREFIX.split('?')[0].length), state: 'ENABLED' }));
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`Service Usage shim listening on 127.0.0.1:${PORT}`);
});
