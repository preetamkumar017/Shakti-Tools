/*
 * Shakti Tools service worker — makes the app load fast and work offline.
 * It only caches the app's own files (HTML, JS, CSS, fonts, icons); user data lives in
 * localStorage and is never touched here.
 *
 * __BUILD__ and __PRECACHE__ are filled in by scripts/prerender.mjs on every build, so each
 * deploy ships a byte-different sw.js and browsers pick up the new version.
 *
 * Strategy
 *   page navigations : network first, fall back to the cached page, then to the cached "/"
 *                      (the app routes on the client, so "/" can show any tool offline)
 *   /assets/*        : cache first (file names are content-hashed, so they never change)
 *   other files      : stale-while-revalidate (icons, manifest, share images)
 *
 * Emergency off switch: replace this file with one that calls self.registration.unregister().
 */
const BUILD = "2026-11-29-9526do";
const PRECACHE = ["/assets/BankStatementTool-_UbOOZta.js","/assets/ChallanTool-B3LTkQEx.js","/assets/DocParts-B9Fu87J-.js","/assets/GstCalculatorTool-amb4csYk.js","/assets/InvoiceTool-Cvne0XVO.js","/assets/LegalPages-2rigV-4Q.js","/assets/QuotationTool-CZavCnkh.js","/assets/ReceiptTool-DaqRDF0V.js","/assets/SalarySlipTool-1xBNE9F3.js","/assets/WordsConverterTool-COPfYbst.js","/assets/index-BpZfet3D.js","/assets/index-CglLLBQy.css"];
const PAGES = `pages-${BUILD}`;
const STATIC = `static-${BUILD}`;
const ASSETS = 'assets-v1';
const MAX_ASSETS = 120;
// Servers/CDNs may send `Vary: Origin`; module imports carry an Origin header and precache
// requests do not, so ignore Vary or cached files would never match.
const MATCH = { ignoreVary: true };

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const pages = await caches.open(PAGES);
      await pages.add(new Request('/', { cache: 'reload' }));
      const assets = await caches.open(ASSETS);
      await Promise.all(PRECACHE.map((url) => assets.add(url).catch(() => undefined)));
      await self.skipWaiting();
    })()
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keep = new Set([PAGES, STATIC, ASSETS]);
      for (const key of await caches.keys()) if (!keep.has(key)) await caches.delete(key);
      await self.clients.claim();
    })()
  );
});

async function trim(cacheName, max) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  for (let i = 0; i < keys.length - max; i++) await cache.delete(keys[i]);
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin || url.pathname === '/sw.js') return;

  if (req.mode === 'navigate') {
    event.respondWith(
      (async () => {
        try {
          const res = await fetch(req);
          if (res.ok) {
            const copy = res.clone();
            caches.open(PAGES).then((c) => c.put(req, copy));
          }
          return res;
        } catch {
          return (await caches.match(req, MATCH)) || (await caches.match('/', MATCH)) || Response.error();
        }
      })()
    );
    return;
  }

  if (url.pathname.startsWith('/assets/')) {
    event.respondWith(
      (async () => {
        const cached = await caches.match(req, MATCH);
        if (cached) return cached;
        const res = await fetch(req);
        if (res.ok) {
          const copy = res.clone();
          caches.open(ASSETS).then((c) => c.put(req, copy).then(() => trim(ASSETS, MAX_ASSETS)));
        }
        return res;
      })()
    );
    return;
  }

  event.respondWith(
    (async () => {
      const cache = await caches.open(STATIC);
      const cached = await cache.match(req, MATCH);
      const network = fetch(req)
        .then((res) => {
          if (res.ok) cache.put(req, res.clone());
          return res;
        })
        .catch(() => cached);
      return cached || network;
    })()
  );
});
