/* PPS ESPORTS · offline-first service worker (classic script) */
/* global self, caches, fetch, Response, URL */

importScripts('./precache-manifest.js');

const BUILD = self.PPS_BUILD || 'dev';
const VERSION = `pps-esports-${BUILD}`;
const CORE_CACHE = `${VERSION}-core`;
const RUNTIME_CACHE = `${VERSION}-runtime`;

const PRECACHE = Array.from(new Set([
  './',
  './index.html',
  './manifest.webmanifest',
  ...(self.PPS_PRECACHE || []),
]));

const toAbsolute = (value) => new URL(value, self.location.href).href;

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CORE_CACHE);
    await Promise.allSettled(PRECACHE.map(async (url) => {
      try {
        const response = await fetch(url, { cache: 'reload' });
        if (response.ok) await cache.put(toAbsolute(url), response);
      } catch {
        /* keep installing even if one optional asset fails */
      }
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => !key.startsWith(VERSION)).map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // App shell: network first, fall back to the cached shell when offline.
  if (request.mode === 'navigate') {
    event.respondWith((async () => {
      try {
        const response = await fetch(request);
        const cache = await caches.open(RUNTIME_CACHE);
        await cache.put(toAbsolute('./index.html'), response.clone());
        return response;
      } catch {
        return (await caches.match(request))
          || (await caches.match(toAbsolute('./index.html')))
          || (await caches.match(toAbsolute('./')))
          || new Response('ออฟไลน์และยังไม่มีแคชของหน้าเว็บ', { status: 503, headers: { 'Content-Type': 'text/plain; charset=utf-8' } });
      }
    })());
    return;
  }

  // Static assets: stale-while-revalidate.
  event.respondWith((async () => {
    const cached = await caches.match(request);
    if (cached) {
      fetch(request).then(async (response) => {
        if (response.ok) {
          const cache = await caches.open(RUNTIME_CACHE);
          await cache.put(request, response);
        }
      }).catch(() => {});
      return cached;
    }
    try {
      const response = await fetch(request);
      if (response.ok) {
        const cache = await caches.open(RUNTIME_CACHE);
        await cache.put(request, response.clone());
      }
      return response;
    } catch {
      return new Response('', { status: 504, statusText: 'Offline' });
    }
  })());
});
