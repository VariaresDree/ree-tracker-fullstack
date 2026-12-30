// Imported into the generated service worker (vite.config.js importScripts).
//
// Opening the app must not wait for this worker. It used to hand over the page and
// its code, so while it couldn't run (it lives in a Chrome tab's process, which
// Android suspends in the background) the installed app stayed on its logo until
// Chrome was closed. These rules are read by the browser itself, without the worker:
//   - the start page and the app's code: straight from storage, or the network;
//   - any other page: the worker or the network, whichever answers first.
// Chrome 123 and later. Other browsers ask the worker for everything, as before.

// Workbox's name for the shell: cacheId in vite.config.js (check:sw compares them).
const SHELL_CACHE = `ree-2-precache-v2-${self.registration.scope}`;
const START_CACHE = 'ree-start-page';

self.addEventListener('install', (event) => {
  if (!event.addRoutes) return;
  const at = (parts) => new URLPattern({ ...parts, baseURL: self.location.origin });
  event.addRoutes([
    // The rule finds a stored answer by its exact address, so "/?x" is left to the last one.
    { condition: { urlPattern: at({ pathname: '/', search: '' }), requestMode: 'navigate' }, source: { cacheName: START_CACHE } },
    { condition: { urlPattern: at({ pathname: '/assets/*' }) }, source: { cacheName: SHELL_CACHE } },
    { condition: { requestMode: 'navigate' }, source: 'race-network-and-fetch-handler' },
  ]);
});

// The shell stores the page as /index.html?revision. Copied to "/" only now, when all of
// this version's files are in: during install, a download cut off would leave a page
// whose code isn't on the device. The last one is this version's; Workbox may not have
// removed the previous yet.
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const shell = await caches.open(SHELL_CACHE);
    const page = (await shell.keys()).filter((r) => new URL(r.url).pathname === '/index.html').pop();
    const stored = page && await shell.match(page);
    if (stored) await (await caches.open(START_CACHE)).put('/', stored);
  })());
});
