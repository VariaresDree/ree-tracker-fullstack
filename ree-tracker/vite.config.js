import { defineConfig, loadEnv } from 'vite';
import { fileURLToPath, URL } from 'node:url';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { VitePWA } from 'vite-plugin-pwa';
import { pdfWasmPlugin } from './scripts/pdfWasmPlugin.js';

// The build's identity: the commit on Vercel, else the build time. Inlined as
// __APP_VERSION__ and written to /version.json, which the app compares with
// the build it is running (services/appUpdate) to spot a device left behind.
const APP_VERSION = (process.env.VERCEL_GIT_COMMIT_SHA || '').slice(0, 7) || `b${Date.now().toString(36)}`;
const versionFile = () => ({
  name: 'ree-version-file',
  apply: 'build',
  generateBundle() {
    this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ id: APP_VERSION, builtAt: new Date().toISOString() }) });
  },
});

// An API answer from the service worker's cache isn't the server answering, and
// apiRequest has to know: on Wi-Fi with no internet, one of these told it the server
// was back, so the app kept flipping to Online. A new Response, so the page can read
// the header on a cross-origin answer. Self-contained, since Workbox stringifies it.
const MARK_FROM_CACHE = {
  cachedResponseWillBeUsed: async ({ cachedResponse }) => {
    if (!cachedResponse || cachedResponse.status === 0) return cachedResponse;
    const headers = new Headers(cachedResponse.headers);
    headers.set('x-from-sw-cache', '1');
    return new Response(cachedResponse.body, { status: cachedResponse.status, statusText: cachedResponse.statusText, headers });
  },
};

export default defineConfig(async ({ mode, command }) => {
  // VITE_* values are INLINED at build time, so a missing VITE_BACKEND_URL does
  // not fail — it silently ships a production bundle pointing at
  // http://localhost:5000. Every request then dies as a mixed-content or
  // connection error, the circuit breaker trips, and the app reports itself as
  // "[OFFLINE]" with nothing anywhere indicating it is a configuration problem.
  //
  // Fail the build instead. A red deploy naming the missing variable is far
  // cheaper than a green deploy of an app that cannot reach its API.
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  if (command === 'build' && mode === 'production' && !env.VITE_BACKEND_URL) {
    throw new Error(
      'VITE_BACKEND_URL is not set. A production build without it inlines '
      + 'http://localhost:5000 as the API origin and ships an app that cannot '
      + 'reach its backend. Set it in the Vercel project environment.',
    );
  }

  // Vercel passes these to the API (vercel.json); dev and preview do it here.
  const toApi = { target: env.VITE_BACKEND_URL || 'http://localhost:5000', changeOrigin: true, rewrite: (p) => `/api${p}` };
  const proxy = { '/figures': toApi, '/photos': toApi };

  return {
  server: { proxy },
  preview: { proxy },
  define: {
    __APP_VERSION__: JSON.stringify(APP_VERSION),
  },
  // @ree/shared holds the business rules that must agree with the API (verdict
  // bands, subject naming, syllabus weights, Manila day bucketing). It is a
  // linked workspace package authored in CommonJS so the CJS backend can
  // require() it with no build step.
  //
  // Vite treats linked workspace packages as SOURCE and does not pre-bundle them
  // by default, which would leave `module.exports` unhandled in the browser
  // build. Listing it here forces esbuild to convert it to ESM, so named imports
  // resolve in dev, in vitest, and in the production bundle alike.
  optimizeDeps: {
    include: ['@ree/shared', '@ree/shared/paperSets', '@ree/shared/modelJson', '@ree/shared/explanation', '@ree/shared/questionReplace', '@ree/shared/outsideScores', '@ree/shared/subtopics', '@ree/shared/subtopicTagPrompt', '@ree/shared/boardItems', '@ree/shared/units', '@ree/shared/srs', '@ree/shared/figures', '@ree/shared/profile', '@ree/shared/rewards', '@ree/shared/battleNights'],
  },
  ssr: {
    noExternal: ['@ree/shared'],
  },
  // Two kinds of test. Component tests (*.test.jsx) mount in a simulated browser
  // (jsdom). Logic tests (*.test.js) run in plain node: starting jsdom and Testing
  // Library for each of them took longer than the tests. A logic test that needs a
  // browser (localStorage, document) starts with `// @vitest-environment jsdom`.
  test: {
    projects: [
      { extends: true, test: { name: 'logic', environment: 'node', include: ['src/**/*.test.{js,ts}'] } },
      { extends: true, test: { name: 'components', environment: 'jsdom', include: ['src/**/*.test.{jsx,tsx}'] } },
    ],
    setupFiles: ['./src/test/setup.js'],
    globals: false,
    css: false,
    // The time limits only exist to catch a hang, so they're set for a loaded
    // machine, not an idle one. KaTeX/axe-heavy tests take 3-5 s alone and 2-3x
    // that when the run's workers (or another suite on the same machine, or
    // CI's 4 vCPUs) compete for CPU; vitest's 5 s default failed a different
    // dozen of them every full run. The RTL findBy/waitFor default is raised
    // to match in src/test/setup.js.
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
      '@ui': fileURLToPath(new URL('./src/components/ui', import.meta.url)),
      '@motion': fileURLToPath(new URL('./src/motion', import.meta.url)),
      '@features': fileURLToPath(new URL('./src/features', import.meta.url)),
      '@services': fileURLToPath(new URL('./src/services', import.meta.url)),
      '@store': fileURLToPath(new URL('./src/store', import.meta.url)),
    },
  },
  build: {
    target: 'es2022',
    // A file's name carries its contents' hash, and its contents name the files it
    // imports, so one changed line renamed 182 of the app's 486 stored files and every
    // device fetched them again (963 kB). With the map, files import each other by names
    // that don't change, and only the changed file gets a new one: 4 files, 25 kB. The
    // map is in index.html. Vite marks the option experimental; removing the line is safe.
    chunkImportMap: true,
    rollupOptions: {
      // The first screen imports a few parts from components/ui/index.js, which put
      // every part of it (tables, sliders, charts) in the first download. They do
      // nothing when imported, so one nobody asked for is left to the page that does.
      treeshake: { moduleSideEffects: (id) => !/[\\/]src[\\/]components[\\/]ui[\\/][^\\/]+\.jsx?$/.test(id) },
      output: {
        // "v2-": new addresses for every file. Browsers hold a wrong answer for a
        // chunk (the app page, from before missing assets were a 404) for a year,
        // since /assets/ was marked immutable. Only a new address gets past that.
        entryFileNames: 'assets/v2-[name]-[hash].js',
        chunkFileNames: 'assets/v2-[name]-[hash].js',
        assetFileNames: 'assets/v2-[name]-[hash][extname]',
        // Cleanly split heavy vendor groups so initial bundle stays lean.
        // Rolldown (Vite 8) requires the function form of manualChunks.
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          // react-router (v7's core, which react-router-dom re-exports) too:
          // it used to fall outside the vendor chunk.
          if (/[\\/]react-router(-dom)?[\\/]/.test(id) || /[\\/]react(-dom)?[\\/]/.test(id)) return 'react';
          // NO manual chunk for recharts, for the same reason as jsPDF and pdf.js:
          // naming a chunk makes rolldown emit it as a STATIC import of
          // the entry, even when every consumer sits behind React.lazy().
          // All four do — ThetaVelocityChart and MockBoardAnalytics via
          // Dashboard.jsx, AnalyticsDeepDive via Profile.jsx, CalibrationCurve
          // via AnalyticsDeepDive — yet index.html still modulepreloaded
          // 117 kB (416 kB raw) of charting on every route, 52% of it unused.
          //
          // PR #90 looked at this and concluded the eager load was correct
          // "because recharts is statically imported by several components".
          // That was wrong: those components import it statically, but they
          // are themselves lazy, so the only thing making it eager was this
          // line. Verified by build: without it, recharts leaves the preload
          // list entirely and lands in async-only chunks.
          // Storage is left out of the named chunk: a named chunk is a static
          // import of the entry, and Storage is used only by the handouts
          // uploader (features/materials/useFileManager), which is lazy.
          // Messaging (and the installations module it uses) likewise: only the
          // browser reminder loads it, when it is turned on (services/webPush.js).
          if (id.includes('firebase') && !/[\\/]@?firebase[\\/](storage|messaging|installations)/.test(id)) return 'firebase';
          if (id.includes('socket.io-client')) return 'socket';
          // NO manual chunk for KaTeX + the markdown pipeline. Third time this
          // trap has been found in this file, and by far the most expensive:
          // `latex` was 398 kB of JS plus 29 kB of CSS, modulepreloaded on
          // EVERY route including the dashboard, which renders no maths at all.
          //
          // The old comment here argued the chunk "keeps it out of the shared
          // vendor chunk on the home route" — but naming it is precisely what
          // put it ON the home route, as a static entry import. LatexRenderer
          // is statically imported by 13 modules, yet all of them are reached
          // only through lazy pages, so nothing needed it eagerly.
          //
          // Measured, not reasoned: eager payload (entry + every preload and
          // stylesheet) 1,029,741 -> 611,139 bytes, -40.7%, while total emitted
          // bytes moved by -523 across 73 -> 71 chunks. Same code, just no
          // longer on the boot path. KaTeX now sits in one async
          // LatexRenderer-*.js reached when a maths surface actually renders.
          // NO manual chunk for the PDF/screenshot export path (jspdf,
          // html2canvas). Naming a chunk here forces rolldown to emit it as a
          // STATIC import of the entry, which cancels the `await import()` in
          // pdfEngine/certificateEngine and made index.html
          // modulepreload 183 kB (606 kB raw) of export-only code on EVERY
          // route. Verified against the deployed bundle: with this rule the
          // entry contained `from"./pdf-export-*.js"`; without it the chunk
          // leaves the preload list entirely and splits into two async chunks
          // fetched only when a user actually exports.
          // NO manual chunk for motion, for the same reason — and this one only
          // became visible once `latex` was removed. With `latex` named, motion
          // was reached dynamically; without it, rolldown re-grouped and the
          // `motion` rule promoted 128 kB into a STATIC entry import, silently
          // eating a third of the win above.
          //
          // motion/react has exactly two importers, PrescriptionPanel and
          // TrajectoryCard, both reached only through the lazy Dashboard. So it
          // is lazy-only code and must not be named. Unnamed, it folds into
          // Dashboard-*.js, its single consumer path, with no duplication.
          return undefined;
        },
      },
    },
  },
  plugins: [
    pdfWasmPlugin(),
    react(),
    tailwindcss(),
    // Bundle visualizer only when ANALYZE=1 so devs don't pay the dep cost
    // on every build. To use: `npm i -D rollup-plugin-visualizer && npm run analyze`.
    ...(process.env.ANALYZE
      ? [
          // Indirect dynamic import so Rollup doesn't statically analyze and
          // warn when the plugin isn't installed. To use:
          // `npm i -D rollup-plugin-visualizer && npm run analyze`
          (await new Function('s', 'return import(s)')('rollup-plugin-visualizer'))
            .visualizer({
              filename: 'dist/bundle-report.html',
              gzipSize: true,
              brotliSize: true,
              open: true,
            }),
        ]
      : []),
    versionFile(),
    VitePWA({
      // 'autoUpdate': a new service worker takes over as soon as it installs.
      // 'prompt' (PR #187) left new versions waiting until every tab and
      // installed-app window closed, so devices stayed on old builds for
      // hours. The page reload that autoUpdate used to do the moment it took
      // over is now ours (main.jsx onNeedReload → services/appUpdate): it
      // waits for a safe moment, never mid-exam.
      registerType: 'autoUpdate',
      // The icons are drawn from the mark's geometry by
      // scripts/brand/build-icons.mjs; "any" icons keep their rounded tile,
      // maskable ones fill the square with the mark inside the safe circle.
      includeAssets: ['favicon.ico', 'favicon.svg', 'apple-touch-icon.png', 'badge-96.png'],
      manifest: {
        name: 'REE.ai — Electrical Engineering board review',
        short_name: 'REE.ai',
        description: 'Review for the Philippine Registered Electrical Engineer board exam: practice, mock boards and your readiness.',
        // The default theme's surface (the browser bar) and page.
        theme_color: '#121826',
        background_color: '#0b0f1a',
        display: 'standalone',
        // Follows the device (2026-11-13): 'portrait' locked the installed app
        // upright, so it never turned for a tablet or a phone held sideways.
        orientation: 'any',
        icons: [
          { src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: '/pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
          { src: '/pwa-maskable-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'maskable' },
          { src: '/pwa-maskable-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
        ]
      },
      workbox: {
        // APP SHELL (JS/CSS/HTML/icons/fonts): precached, i.e. CacheFirst with
        // revision-based invalidation — the shell must boot with zero network.
        // mjs and wasm are pdf.js's worker and image decoders: without them, My files'
        // PDFs fail offline, and scanned ones come out blank.
        globPatterns: ['**/*.{js,mjs,wasm,css,html,ico,png,svg,woff2}'],
        // Reward pictures (half a megabyte of badges alone) load where they show, and the
        // image rule below keeps the ones seen.
        globIgnores: ['**/node_modules/**/*', 'rewards/**/*'],
        // Adds a `notificationclick` handler to the generated SW (public/) so a
        // tap on the in-page Pomodoro notification focuses/opens the app. Local
        // notifications only — no push subscription or FCM involved.
        importScripts: ['notifications-sw.js'],
        cleanupOutdatedCaches: true,
        // A new name, so every device downloads its shell afresh. A deploy left
        // some with the app page cached under a chunk's address (a missing asset
        // used to answer 200 with index.html, vercel.json), and the old name would
        // keep that entry for as long as the chunk's hash stayed the same.
        // services/appUpdate clears the old cache.
        cacheId: 'ree-2',
        // Raise the precache size cap above Workbox's 2 MiB default: the heavy
        // vendor chunks (charts/recharts, LatexRenderer/KaTeX, jspdf, pdfjs) can
        // approach it, and any chunk over the cap is SILENTLY excluded from the
        // precache manifest — which breaks the offline app-shell boot. 5 MiB
        // leaves headroom without precaching anything unreasonable.
        maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
        // Explicit per-resource-type runtime strategies (not one blanket policy):
        runtimeCaching: [
          {
            // API content JSON (questions / reference / metadata / config): feels
            // LIVE when online, degrades to cache when the network is slow/absent.
            urlPattern: ({ url }) => /\/api\/(questions|reference|metadata|config)/.test(url.pathname),
            handler: 'NetworkFirst',
            options: {
              cacheName: 'api-content',
              plugins: [MARK_FROM_CACHE],
              networkTimeoutSeconds: 3,
              expiration: { maxEntries: 200, maxAgeSeconds: 7 * 24 * 60 * 60 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            // Per-user analytics: the endpoints that dominate a dashboard load
            // and, until now, matched NO runtime rule at all — so a sleeping
            // free-tier instance produced a blank dashboard after the client's
            // 12s abort. Measured cold: 13,002ms, i.e. the abort, not a slow
            // response. With this rule the same load paints from cache in ~2.5s.
            //
            // NetworkFirst, NOT StaleWhileRevalidate, despite SWR being the
            // usual pick for "instant paint". SWR hands back the cached body and
            // refreshes the cache in the background — but this app reads each of
            // these responses ONCE per mount, so the refreshed body would sit in
            // a cache nothing reads again and the user would keep stale numbers
            // for the whole session. NetworkFirst keeps today's freshness
            // whenever the network answers within the timeout, and only falls
            // back to cache when it does not. 2.5s is under the ~2.9s p50 warm
            // dashboard, so a healthy request is never pre-empted.
            // Self-contained ON PURPOSE. Workbox stringifies this function into
            // sw.js, so it cannot reference an import or a module-scope helper:
            // an earlier version imported a predicate and the built SW emitted
            // `isUserDataApiPath is not defined`, which would have thrown on
            // every fetch event and taken the whole service worker down.
            //
            // Segment equality rather than a regex, because the version before
            // THAT was a regex whose escaping turned `\/` into `\/` — it asked
            // for a literal backslash in the pathname, matched nothing, and
            // looked perfectly correct in review. No backslashes, nothing to
            // mangle. scripts/check-sw-routes.cjs runs this exact function out
            // of the BUILT sw.js against real paths, since neither failure was
            // visible in the source.
            urlPattern: ({ url }) => {
              const seg = url.pathname.split('/');
              return seg[1] === 'api'
                && ['analytics', 'readiness', 'forecast', 'leaderboard'].includes(seg[2]);
            },
            method: 'GET',
            handler: 'NetworkFirst',
            options: {
              cacheName: 'api-user-data',   // asserted equal to services/apiCache.js by check-sw-routes.cjs
              plugins: [MARK_FROM_CACHE],
              networkTimeoutSeconds: 2.5,
              expiration: { maxEntries: 60, maxAgeSeconds: 24 * 60 * 60 },
              // statuses [200] ONLY — deliberately not [0, 200] like the rules
              // around it. A 0 is an opaque cross-origin response, and caching
              // one here would store an unreadable body under a real endpoint's
              // key. These responses are also per-user and two of them carry no
              // uid in the URL, so ownership is enforced separately in
              // services/apiCache.js — see the note there.
              cacheableResponse: { statuses: [200] },
            },
          },
          {
            // Question / explanation images: cache-first with a bounded, expiring
            // cache so storage can't grow without limit on a low-end device.
            // Never a learner's photo: an admin may remove one, and this store
            // would show it for another month.
            urlPattern: ({ request, url }) => request.destination === 'image' && !url.pathname.startsWith('/photos/'),
            handler: 'CacheFirst',
            options: {
              cacheName: 'images',
              expiration: { maxEntries: 300, maxAgeSeconds: 30 * 24 * 60 * 60 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
          {
            // Google Fonts CSS + font files (loaded from index.html) so typography
            // survives offline first-loads instead of falling back to system fonts.
            urlPattern: ({ url }) => url.origin === 'https://fonts.googleapis.com' || url.origin === 'https://fonts.gstatic.com',
            handler: 'CacheFirst',
            options: {
              cacheName: 'google-fonts',
              expiration: { maxEntries: 30, maxAgeSeconds: 365 * 24 * 60 * 60 },
              cacheableResponse: { statuses: [0, 200] },
            },
          },
        ],
      }
    })
  ],
  };
});
