/**
 * Deterministic Vercel static build using the Build Output API v3.
 *
 * Copies only the public app files into .vercel/output/static so project-level
 * framework presets or SPA rewrites can never turn JS/CSS assets into index.html.
 */
import { cp, mkdir, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const output = path.join(root, '.vercel', 'output');
const staticDir = path.join(output, 'static');

const includes = [
  'index.html',
  'manifest.webmanifest',
  'sw.js',
  'precache-manifest.js',
  'assets',
  'src',
];

await rm(output, { recursive: true, force: true });
await mkdir(staticDir, { recursive: true });

for (const entry of includes) {
  await cp(path.join(root, entry), path.join(staticDir, entry), { recursive: true });
}

const config = {
  version: 3,
  routes: [
    {
      src: '/sw.js',
      headers: { 'Cache-Control': 'no-cache, no-store, must-revalidate' },
      continue: true,
    },
    {
      src: '/precache-manifest.js',
      headers: { 'Cache-Control': 'no-cache' },
      continue: true,
    },
    {
      src: '/.*',
      headers: {
        'X-Content-Type-Options': 'nosniff',
        'Referrer-Policy': 'strict-origin-when-cross-origin',
        'X-Frame-Options': 'DENY',
        'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
      },
      continue: true,
    },
    { handle: 'filesystem' },
  ],
};

await writeFile(path.join(output, 'config.json'), `${JSON.stringify(config, null, 2)}\n`);
console.log('Vercel static output prepared (.vercel/output/static).');
