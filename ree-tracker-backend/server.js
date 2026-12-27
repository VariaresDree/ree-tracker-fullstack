require('dotenv').config();
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const authMiddleware = require('./src/middlewares/authMiddleware');
const { rateLimit, ipKeyGenerator } = require('express-rate-limit');
const fs = require('fs');
const path = require('path');
const { initializeApp, cert } = require('firebase-admin/app');
const { getAuth } = require('firebase-admin/auth');
const aiCatalog = require('./src/services/ai/modelCatalog');

const FIREBASE_JSON_PATH = path.join(__dirname, 'firebase-service-account.json');
const FIREBASE_ENV_KEYS = ['FIREBASE_PROJECT_ID', 'FIREBASE_CLIENT_EMAIL', 'FIREBASE_PRIVATE_KEY'];

// Subsystem readiness — populated during bootstrap, read by /healthz and route
// guards. The HTTP server always comes up; degraded subsystems return a clear
// 503 with remediation copy instead of crashing the whole process.
const readiness = {
    db: 'pending',
    firebase: 'pending',
    gemini: 'pending',
    ai: 'pending',
    startedAt: Date.now(),
};

function checkEnv() {
    const warnings = [];
    if (!process.env.DATABASE_URL) {
        warnings.push('DATABASE_URL is not set — DB-backed routes will return 503.');
        readiness.db = 'unconfigured';
    }
    // AI providers (config/aiModels). Any one key is enough to serve every
    // text feature; GEMINI_API_KEY is the one that reads images.
    const { PROVIDERS, isProviderConfigured } = require('./src/config/aiModels');
    const aiProviders = Object.keys(PROVIDERS).filter((p) => isProviderConfigured(p));
    readiness.gemini = process.env.GEMINI_API_KEY ? 'ok' : 'unconfigured';
    readiness.ai = aiProviders.length ? 'ok' : 'unconfigured';
    readiness.aiProviders = aiProviders;
    if (!aiProviders.length) {
        warnings.push('No AI provider key is set (GROQ_API_KEY, CEREBRAS_API_KEY, OPENROUTER_API_KEY or GEMINI_API_KEY) — /api/ai/generate will return 503.');
    } else if (!process.env.GROQ_API_KEY && !process.env.CEREBRAS_API_KEY) {
        warnings.push('Neither GROQ_API_KEY nor CEREBRAS_API_KEY is set — AI features run on Gemini only; set one for the fast open models.');
    }
    if (process.env.NODE_ENV === 'production' && !process.env.FRONTEND_URL) {
        warnings.push('FRONTEND_URL is not set in production — CORS will accept ANY origin. Set it to your Vercel URL.');
    }
    // The Firebase Auth emulator (the authed Playwright run) accepts UNSIGNED
    // tokens, and firebase-admin switches to it whenever this variable is set,
    // whatever credential it was given. Production never honours it.
    if (process.env.FIREBASE_AUTH_EMULATOR_HOST && process.env.NODE_ENV === 'production') {
        console.error('[BOOT] FIREBASE_AUTH_EMULATOR_HOST is set in production; ignoring it.');
        delete process.env.FIREBASE_AUTH_EMULATOR_HOST;
    }
    const useAuthEmulator = !!process.env.FIREBASE_AUTH_EMULATOR_HOST;
    const hasFirebaseFile = !useAuthEmulator && fs.existsSync(FIREBASE_JSON_PATH);
    const hasFirebaseEnv = !useAuthEmulator && FIREBASE_ENV_KEYS.every((k) => !!process.env[k]);
    if (useAuthEmulator) {
        warnings.push(`Using the Firebase Auth emulator at ${process.env.FIREBASE_AUTH_EMULATOR_HOST} (tests only).`);
    } else if (!hasFirebaseFile && !hasFirebaseEnv) {
        warnings.push('Firebase credentials missing — authenticated routes will return 503.');
        readiness.firebase = 'unconfigured';
    }
    if (warnings.length) {
        console.warn('\n[BOOT] Configuration warnings:');
        warnings.forEach((w) => console.warn(`  - ${w}`));
        console.warn('Server will still start. Set the missing variables to enable the affected features.\n');
    }
    return { hasFirebaseFile, hasFirebaseEnv, useAuthEmulator };
}

function initFirebase({ hasFirebaseFile, hasFirebaseEnv, useAuthEmulator }) {
    try {
        if (useAuthEmulator) {
            // A demo-* project id needs no credential against the emulator.
            initializeApp({ projectId: process.env.FIREBASE_PROJECT_ID || 'demo-ree' });
            readiness.firebase = 'ok';
        } else if (hasFirebaseFile) {
            initializeApp({ credential: cert(require(FIREBASE_JSON_PATH)) });
            readiness.firebase = 'ok';
        } else if (hasFirebaseEnv) {
            initializeApp({
                credential: cert({
                    projectId: process.env.FIREBASE_PROJECT_ID,
                    clientEmail: process.env.FIREBASE_CLIENT_EMAIL,
                    privateKey: process.env.FIREBASE_PRIVATE_KEY.replace(/\\n/g, '\n'),
                }),
            });
            readiness.firebase = 'ok';
        }
    } catch (err) {
        console.error('[BOOT] Firebase init failed:', err.message);
        readiness.firebase = 'fail';
    }
}

async function bootstrap() {
    const envState = checkEnv();
    initFirebase(envState);

    const prisma = require('./src/config/db');
    const { createServer } = require('http');
    const { Server } = require('socket.io');
    const { setupBattleSocket } = require('./src/sockets/battleSocket');
    const battleLifecycle = require('./src/services/battleLifecycle');
    const logger = require('./src/utils/logger');
    const { tooLargeMessage } = require('./src/utils/tooLarge');
    const { countRequest, whenIdle } = require('./src/utils/openWork');
    const ServerErrorCapture = require('./src/services/serverErrorCapture');
    logger.add(new ServerErrorCapture());

    // Probe the DB but never abort boot on failure — degraded mode lets the
    // frontend circuit breaker show a banner instead of seeing every request
    // fail with a connection refused.
    if (readiness.db !== 'unconfigured') {
        try {
            await prisma.$queryRaw`SELECT 1`;
            readiness.db = 'ok';
        } catch (err) {
            console.error('[BOOT] DB connectivity check failed:', err.message);
            readiness.db = 'fail';
        }
    }

    // The probe above opens exactly ONE connection. Open the rest now, while
    // Render's health check still gates traffic, so the first page load does
    // not pay several concurrent trans-Pacific TLS handshakes on the critical
    // path — the dashboard route issues its queries as one concurrent batch.
    // Best-effort: a failure here leaves the pool to open connections on demand
    // exactly as before, so it must not stop the server booting.
    if (readiness.db === 'ok') {
        const warmed = await prisma.warmPool();
        console.log(`[BOOT] pool warmed: ${warmed}/${prisma.WARM_CONNECTIONS} connections`);
    }

    const app = express();
    app.use(countRequest);
    const httpServer = createServer(app);

    app.set('trust proxy', 1);

    const isProd = process.env.NODE_ENV === 'production';

    // FRONTEND_URL is declared `sync: false` in render.yaml, i.e. it has to be
    // pasted into the dashboard by hand. If that step was missed the server
    // still booted — and makeOriginCheck's non-strict mode allows EVERY origin
    // WITH credentials, behind nothing but a startup console warning. Refuse to
    // start instead: a hard failure at deploy time is far cheaper than a
    // silently open credentialed CORS policy in production.
    if (isProd && !process.env.FRONTEND_URL) {
        console.error('[FATAL] FRONTEND_URL is required in production — refusing to start with an open CORS policy.');
        process.exit(1);
    }

    const allowedOrigins = [
        process.env.FRONTEND_URL,
        // Dev origins only. Production used to accept them unconditionally;
        // a page cannot forge its Origin, so the practical risk was low, but
        // there is no reason for production to answer a dev origin at all.
        ...(isProd ? [] : ['http://localhost:5173', 'http://localhost:4173']),
    ].filter(Boolean);

    // Strict when FRONTEND_URL is set (production): unknown origins get no
    // CORS headers, so browsers block them. Permissive only as dev fallback.
    const { makeOriginCheck } = require('./src/utils/corsOrigin');
    app.use(cors({
        origin: makeOriginCheck(allowedOrigins, { strict: !!process.env.FRONTEND_URL }),
        credentials: true,
        // Cache the preflight. Without this every cross-origin call pays a
        // full extra round-trip to Singapore before the real request starts:
        // a production trace showed 272ms + 601ms + 268ms of pure OPTIONS on
        // three calls during one page load. 7200s is Chrome's hard ceiling
        // (it clamps anything larger); Firefox caps at 86400s. This only
        // caches the CORS *decision* per origin/method/header-set — it does
        // not cache any response body, and revoking an origin still takes
        // effect for every new preflight after the window.
        maxAge: 7200,
    }));

    // Security headers. The app previously sent NONE: no nosniff, no
    // frame-ancestors, no HSTS, no referrer policy, no CSP.
    //
    // This process serves JSON and (on the local-disk storage driver)
    // user-uploaded files; it never serves the SPA, which lives on Vercel. So
    // the CSP is deliberately restrictive — nothing here should ever be treated
    // as a document with active content.
    app.use(helmet({
        contentSecurityPolicy: {
            useDefaults: false,
            directives: {
                defaultSrc: ["'none'"],
                frameAncestors: ["'none'"],
                baseUri: ["'none'"],
                formAction: ["'none'"],
                // No `sandbox` here: this policy rides every JSON response, and
                // a sandbox directive is a document-level control that has no
                // business on an API payload. The /uploads mount sets its own
                // sandboxed policy, which is where untrusted bytes actually are.
            },
        },
        // The API is same-origin-irrelevant and is fetched cross-origin by the
        // SPA; COEP would break those fetches without adding anything here.
        crossOriginEmbedderPolicy: false,
        crossOriginResourcePolicy: { policy: 'cross-origin' },
        referrerPolicy: { policy: 'no-referrer' },
        hsts: isProd ? { maxAge: 15552000, includeSubDomains: true } : false,
    }));

    // Static mount for the local-disk storage driver. Harmless when the S3
    // driver is in use — the folder simply stays empty.
    const storage = require('./src/services/storage');
    app.use('/uploads', express.static(storage.LOCAL_DIR, {
        // These are arbitrary admin-uploaded files served from the API origin.
        // express.static infers Content-Type from the extension, so an uploaded
        // .html or .svg was served as an active document on this origin and
        // would execute. Force a download disposition and forbid MIME sniffing;
        // the CSP sandbox above is the second layer.
        setHeaders: (res) => {
            res.setHeader('Content-Disposition', 'attachment');
            res.setHeader('X-Content-Type-Options', 'nosniff');
            res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
        },
    }));

    // The per-address flood guard, before sign-in. Each signed-in learner has
    // their own budget after it (middlewares/userRateLimit.js, 300 per 15
    // minutes by default), so this one is set for a whole class behind one
    // address (a review centre's Wi-Fi), not for one person. It was 300, and
    // the class shared it. RATE_LIMIT_GLOBAL_MAX overrides it.
    const globalMax = Number(process.env.RATE_LIMIT_GLOBAL_MAX) > 0 ? Number(process.env.RATE_LIMIT_GLOBAL_MAX) : 3000;
    const globalLimiter = rateLimit({
        windowMs: 15 * 60 * 1000,
        max: globalMax,
        standardHeaders: true,
        legacyHeaders: false,
        message: { error: 'Too many requests. Try again later.' },
    });
    app.use(globalLimiter);

    // Bodies are read only after the address limit, so a flood of large or
    // malformed ones is turned away before it costs any parsing.
    app.use(express.json({ limit: '2mb' }));

    // Keyed on the caller's identity, not their IP. /api/ai/generate is the only
    // endpoint that spends money (shared provider keys, several fallback
    // attempts per request) and it had the weakest keying:
    // everyone behind one campus or mobile-carrier NAT shared a 10/min budget,
    // while a single user on a rotating IPv6 prefix bypassed it entirely.
    const { isAdminUser } = require('./src/middlewares/roleMiddleware');
    const aiLimiter = rateLimit({
        windowMs: 60 * 1000,
        standardHeaders: true,
        legacyHeaders: false,
        keyGenerator: (req, res) => req.user?.id || req.headers.authorization || ipKeyGenerator(req, res),
        // Admins generate in parallel batches (a 30-question run with the
        // answer check is ~12 requests), so they get a larger budget. The
        // status read is free and polled, so it doesn't count.
        limit: async (req) => (await isAdminUser(req.user?.id).catch(() => false) ? 60 : 10),
        skip: (req) => req.method === 'GET',
        message: { error: 'AI rate limit exceeded. Try again in a minute.' },
    });

    const meRateLimiter = rateLimit({
        windowMs: 60 * 1000,
        max: 60,
        standardHeaders: true,
        legacyHeaders: false,
        keyGenerator: (req, res) => req.headers.authorization || ipKeyGenerator(req, res),
        message: { error: 'Rate limit exceeded for /leaderboard/me.' },
    });

    const battleLimiter = rateLimit({
        windowMs: 60 * 1000,
        max: 60,
        standardHeaders: true,
        legacyHeaders: false,
        keyGenerator: (req, res) => req.headers.authorization || ipKeyGenerator(req, res),
        message: { error: 'Battle rate limit exceeded. Slow down.' },
    });

    // Subsystem guards — return a clear remediation message instead of letting
    // every downstream call blow up.
    const requireDb = (req, res, next) => {
        if (readiness.db === 'ok') return next();
        return res.status(503).json({
            error: 'Database temporarily unavailable.',
            subsystem: 'db',
            status: readiness.db,
            hint: readiness.db === 'unconfigured'
                ? 'DATABASE_URL is not configured on the server.'
                : 'The database connection is down. Retry in a moment.',
        });
    };
    const requireFirebase = (req, res, next) => {
        if (readiness.firebase === 'ok') return next();
        return res.status(503).json({
            error: 'Authentication temporarily unavailable.',
            subsystem: 'firebase',
            status: readiness.firebase,
        });
    };

    // Every protected mount needs both DB + Firebase.
    app.use('/api', requireFirebase, requireDb);

    app.use('/api/exams', require('./src/routes/examRoutes'));
    app.use('/api/analytics', require('./src/routes/analyticsRoutes'));
    // authMiddleware runs INSIDE aiRoutes, so a limiter mounted here would see
    // req.user undefined and silently fall back to the Authorization header —
    // a per-TOKEN budget that resets on Firebase's hourly refresh. Attaching
    // identity first makes the per-user budget real.
    app.use('/api/ai', authMiddleware, aiLimiter, require('./src/routes/aiRoutes'));
    app.use('/api/questions', require('./src/routes/questionRoutes'));
    app.use('/api/figures', require('./src/routes/figureRoutes'));
    app.use('/api/people', require('./src/routes/peopleRoutes'));
    app.use('/api/photos', require('./src/routes/photoRoutes'));
    app.use('/api/materials', require('./src/routes/materialRoutes'));
    app.use('/api/quiz-files', require('./src/routes/quizFileRoutes'));
    app.use('/api/assigned-exams', require('./src/routes/assignedExamRoutes'));
    app.use('/api/metadata', require('./src/routes/metadataRoutes'));
    app.use('/api/leaderboard/me', meRateLimiter);
    app.use('/api/leaderboard', require('./src/routes/leaderboardRoutes'));
    app.use('/api/rankings', require('./src/routes/rankingsRoutes'));
    // The app's heartbeat: authMiddleware has already stamped lastSeenAt.
    app.post('/api/presence', authMiddleware, (req, res) => res.sendStatus(204));
    app.use('/api/bookmarks', require('./src/routes/bookmarkRoutes'));
    app.use('/api/user', require('./src/routes/userRoutes'));
    app.use('/api/config', require('./src/routes/configRoutes'));
    app.use('/api/battles', battleLimiter, require('./src/routes/battleRoutes'));
    app.use('/api/srs', require('./src/routes/srsRoutes'));
    app.use('/api/analytics/study-sessions', require('./src/routes/studySessionRoutes'));
    app.use('/api/user', require('./src/routes/plannerRoutes'));
    app.use('/api/user', require('./src/routes/outsideScoreRoutes'));
    app.use('/api/user', require('./src/routes/keyDateRoutes'));
    app.use('/api/user', require('./src/routes/dataExportRoutes'));
    app.use('/api/user', require('./src/routes/drawPrefsRoutes'));
    app.use('/api/user', require('./src/routes/userLinkRoutes'));
    app.use('/api/user', require('./src/routes/syllabusRoutes'));
    app.use('/api/user', require('./src/routes/userSubtopicRoutes'));
    app.use('/api/user', require('./src/routes/userReportRoutes'));
    app.use('/api/user', require('./src/routes/mistakeRoutes'));
    app.use('/api/user', require('./src/routes/noteRoutes'));
    app.use('/api/user', require('./src/routes/libraryRoutes'));
    app.use('/api/user', require('./src/routes/badgeRoutes'));
    app.use('/api/user', require('./src/routes/cardReviewRoutes'));
    app.use('/api/user', require('./src/routes/focusRoutes'));
    app.use('/api/user', require('./src/routes/printedSetRoutes'));
    app.use('/api/user', require('./src/routes/todayLoopRoutes'));
    app.use('/api/user', require('./src/routes/dailyFiveRoutes'));
    app.use('/api/user', require('./src/routes/reminderRoutes'));
    app.use('/api/user', require('./src/routes/appHealthRoutes'));
    app.use('/api/cron', require('./src/routes/cronRoutes'));
    app.use('/api/smart-drill', require('./src/routes/smartDrillRoutes'));
    app.use('/api/diagnostic', require('./src/routes/diagnosticRoutes'));
    app.use('/api/readiness', require('./src/routes/readinessRoutes'));
    app.use('/api/analytics/deep', require('./src/routes/analyticsDeepRoutes'));
    app.use('/api/forecast', require('./src/routes/forecastRoutes'));
    // Reference flashcard vault (replaced the legacy /api/reference constants+formulas routes).
    app.use('/api/reference-cards', require('./src/routes/referenceCardRoutes'));
    app.use('/api/admin/subtopics', require('./src/routes/adminSubtopicRoutes'));
    app.use('/api/admin/quiz-files', require('./src/routes/adminQuizFileRoutes'));
    app.use('/api/admin/assigned-exams', require('./src/routes/adminAssignedExamRoutes'));
    app.use('/api/admin/exam-sections', require('./src/routes/adminExamSectionRoutes'));
    app.use('/api/admin', require('./src/routes/adminRoutes'));
    app.use('/api/review', require('./src/routes/reviewRoutes'));

    app.get('/health', (req, res) => res.status(200).json({ status: 'Assessment Core is Online' }));

    app.get('/healthz', async (req, res) => {
        const report = {
            db: readiness.db,
            firebase: readiness.firebase,
            gemini: readiness.gemini,
            ai: readiness.ai,
            aiProviders: readiness.aiProviders,
            // Each provider's model list as last fetched, any chain model its
            // provider doesn't offer, each feature's models in the order it
            // tries them (picks resolved), and the chat models Groq and
            // OpenRouter (free) offer to pick from (services/ai/modelCatalog).
            aiCatalog: aiCatalog.summary().providers,
            aiMissingModels: aiCatalog.missingModels(),
            aiChains: aiCatalog.chains(),
            aiOffered: aiCatalog.offered(),
            uptimeSec: Math.floor((Date.now() - readiness.startedAt) / 1000),
        };
        // Live-probe the DB if it was previously down so it can self-heal.
        if (readiness.db !== 'ok' && readiness.db !== 'unconfigured') {
            try { await prisma.$queryRaw`SELECT 1`; readiness.db = 'ok'; report.db = 'ok'; }
            catch { /* keep prior state */ }
        }
        const allGreen = report.db === 'ok' && report.firebase === 'ok'
            && (report.ai === 'ok' || report.ai === 'unconfigured');
        res.status(allGreen ? 200 : 503).json(report);
    });

    // Consistent JSON 404 for unmatched routes (must come before the error handler).
    app.use((req, res) => res.status(404).json({ error: 'Not found.' }));

    app.use((err, req, res, next) => {
        // express.json over its limit: say so, instead of a bare 500 (an
        // admin's photos for image extraction were the usual cause).
        if (err?.type === 'entity.too.large') {
            logger.warn('Request body too large', { path: req.path, length: err.length, limit: err.limit });
            return res.status(413).json({ error: tooLargeMessage(req.path), code: 'TOO_LARGE' });
        }
        // Malformed JSON stays a 500 on purpose: the app always sends valid JSON, so
        // it was garbled on the way. The save queue retries a 500 but sets a 400 aside.
        logger.error('Unhandled error', { error: err.message, stack: err.stack, path: req.path });
        res.status(500).json({ error: 'Internal Server Error' });
    });

    const io = new Server(httpServer, {
        cors: { origin: allowedOrigins.length ? allowedOrigins : 'http://localhost:5173', credentials: true },
    });
    if (readiness.firebase === 'ok' && readiness.db === 'ok') {
        setupBattleSocket(io);
    } else {
        console.warn('[BOOT] Battle socket NOT initialized — firebase or db unavailable.');
    }
    // Battles whose time is up are finished by the sweep (5 s after boot, then
    // every minute) even if nobody reconnects: a restart used to leave them
    // IN_PROGRESS for good, with every player's review shut.
    if (readiness.db === 'ok') {
        battleLifecycle.startBattleSweeper();
    }

    // Phase 4.1: materialized leaderboard — immediate snapshot build + steady
    // interval refresh (default 45s; env LEADERBOARD_REFRESH_MS). Routes fall
    // back to the legacy live query while the snapshot is missing/stale.
    if (readiness.db === 'ok') {
        const { startLeaderboardRefresh } = require('./src/services/leaderboardService');
        startLeaderboardRefresh();
    } else {
        console.warn('[BOOT] Leaderboard refresh NOT started — db unavailable (routes will live-query).');
    }

    // Check every AI chain model against its provider's model list now and
    // every 6 hours; a model the provider no longer offers is skipped.
    if (readiness.ai === 'ok' && process.env.NODE_ENV !== 'test') {
        aiCatalog.startCatalogRefresh({ logger });
    }

    // Node closes idle keep-alive sockets after 5s by default. Render's proxy
    // holds connections open longer than that and reuses them, so a socket the
    // proxy still believes is good can be closed underneath it — which surfaces
    // as an occasional 502 that is impossible to reproduce on demand.
    // headersTimeout must exceed keepAliveTimeout, or a request arriving on a
    // reused socket can trip the header timer instead.
    httpServer.keepAliveTimeout = 65_000;
    httpServer.headersTimeout = 70_000;

    const PORT = process.env.PORT || 5000;
    httpServer.listen(PORT, () => {
        logger.info(`Assessment Engine initialized on port ${PORT}`);
        console.log(`[BOOT] env=${readiness.db === 'ok' ? 'ok' : 'degraded'} db=${readiness.db} firebase=${readiness.firebase} ai=${(readiness.aiProviders || []).join('+') || 'none'} port=${PORT}`);
    });

    const shutdown = async (signal) => {
        console.log(`[SHUTDOWN] received ${signal}, draining...`);
        httpServer.close(() => {});
        battleLifecycle.stopBattleSweeper();
        // Requests in progress finish first. 20 s, plus 3 s for the battles
        // below, is inside the 30 s Render allows before it kills the process.
        if (!await whenIdle(20_000)) console.warn('[SHUTDOWN] some requests did not finish in time');
        // Answers still being saved land before the connection closes.
        try { await battleLifecycle.flushBattleWrites(null, { timeoutMs: 3000 }); } catch {}
        try { await prisma.$disconnect(); } catch {}
        process.exit(0);
    };
    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));
    process.on('unhandledRejection', (reason) => {
        logger.error('unhandledRejection', { reason: String(reason) });
    });
    process.on('uncaughtException', (err) => {
        logger.error('uncaughtException', { error: err.message, stack: err.stack });
    });
}

bootstrap().catch((err) => {
    console.error('[BOOT] Bootstrap failed:', err);
    process.exit(1);
});

module.exports = { readiness };
