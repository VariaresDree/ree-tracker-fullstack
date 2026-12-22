// src/services/dbQueries.js
import { answersSaved, pickedFromAnswers } from './answerSaves';
import { auth } from '../config/firebaseDb';
import { invalidateDashboardSeed } from './dashboardSeed';
import { fnv1a } from '../utils/contentHash';
import { stratifiedSample } from '../utils/shuffle';
import { DEFAULT_SYLLABUS_WEIGHTS, OPTION_ORDER_VERSION, fallbackDisplayName, todayManila } from '@ree/shared';
import { shouldShortCircuit, noteNetworkFailure, noteBackendAnswered } from './connection';
import { getOfflineQuestions, writeOfflinePack, getOfflinePackMeta, getOfflinePack, OFFLINE_SUBJECTS, getPackSize, packSizeOf, getReferenceCardsCache, writeReferenceCardsCache } from './offlinePack';

// ============================================================================
// API CORE: Circuit Breaker + Secure Fetch Wrapper
// ============================================================================
// The breaker's state lives in services/connection.js: after a network
// failure requests fail fast, but one real request may go through every few
// seconds, and the first answer brings the app back without a reload.

// Build a stable idempotency key for a mutating request body. Same body =
// same key — with NO time component, so a retry minutes later still replays
// the server's cached response instead of double-writing. (The old key
// embedded the current minute, which made every >60s retry look like brand
// new data and inflated session tallies.) Falls back to a random UUID if the
// body isn't JSON-serializable.
const idempotencyKey = (method, body) => {
    if (method === 'GET' || !body) return null;
    try {
        return `c-${fnv1a(JSON.stringify(body))}`;
    } catch {
        return (crypto?.randomUUID?.() ?? String(Math.random())).slice(0, 32);
    }
};

// Hard request timeout. Without it a stalled backend leaves loading UIs
// hanging forever. 12s covers slow 3G round-trips; Render free-tier cold
// starts can exceed it, but the circuit breaker (services/connection) and the
// offline queue's retry absorb that — raise toward 25s if cold-start aborts show up
// in practice. Long-running endpoints (AI generation) pass their own
// `timeoutMs`; those aborts do NOT trip the circuit breaker.
const REQUEST_TIMEOUT_MS = 12_000;

// Firebase's token refresh throws a RAW "Firebase: Error
// (auth/network-request-failed)" when the cached ID token has expired and the
// device is offline. That message isn't the '[OFFLINE]' sentinel, so the
// offline-pack fallback and outbox deferral never engaged and users saw the
// Firebase error toasted mid-review. Classify + normalize it here.
export const isNetworkAuthError = (err) => {
    const code = err?.code || '';
    const msg = err?.message || '';
    return code === 'auth/network-request-failed' || msg.includes('network-request-failed');
};

export const getAuthToken = async (user, forceRefresh = false) => {
    try {
        return await user.getIdToken(forceRefresh);
    } catch (err) {
        if (isNetworkAuthError(err)) throw new Error('[OFFLINE]', { cause: err });
        throw err;
    }
};

export const apiRequest = async (endpoint, method = 'GET', body = null, { timeoutMs = REQUEST_TIMEOUT_MS, idempotencyKey: idempotencyKeyOverride = null, freshToken = false, rawBody = null, asBuffer = false } = {}) => {
    const user = auth.currentUser;
    if (!user) throw new Error("You're signed out. Sign in again to continue.");

    // Known-offline: fail fast with the sentinel every offline consumer
    // (pack fallback, outbox) understands — before auth can throw raw.
    if (!navigator.onLine) throw new Error('[OFFLINE]');

    if (shouldShortCircuit()) {
        throw new Error('[OFFLINE]');
    }

    // Practice may have just been left with its last answers still on the way.
    const save = method === 'GET' && pickedFromAnswers(endpoint) ? answersSaved() : null;
    if (save) await save;

    const token = await getAuthToken(user, freshToken);
    const url = `${import.meta.env.VITE_BACKEND_URL || 'http://localhost:5000'}${endpoint}`;

    const headers = {
        'Content-Type': rawBody ? 'application/octet-stream' : 'application/json',
        'Authorization': `Bearer ${token}`,
    };
    // Callers with a stronger notion of request identity than "hash of body"
    // supply their own key. The telemetry flush does: its key is derived from
    // (sessionId + attempt ids), which stays stable across app restarts, where
    // a body hash would not (the body carries a re-derived session id).
    const idemKey = idempotencyKeyOverride || idempotencyKey(method, body);
    if (idemKey) headers['Idempotency-Key'] = idemKey;

    // Any mutation invalidates the boot handoff slot, mirroring what
    // recordAttempts does to the server's dashboardCache. Done here rather
    // than at each write surface because there are four of them (telemetry,
    // exams/grade, exams/submit, battle-submit) and the next one would be
    // easy to forget. Over-invalidating is free — the fallback is the fetch
    // that happens today — while under-invalidating serves stale numbers.
    if (method !== 'GET') invalidateDashboardSeed();

    const controller = new AbortController();
    let didTimeout = false;
    const timeoutHandle = setTimeout(() => { didTimeout = true; controller.abort(); }, timeoutMs);
    const options = { method, headers, signal: controller.signal };

    if (body) options.body = JSON.stringify(body);
    if (rawBody) options.body = rawBody;

    let response;
    try {
        response = await fetch(url, options);
    } catch {
        // A timeout on a LONG-timeout call (AI generation) means "this request
        // was slow", not "the backend is down" — surface it without tripping
        // the circuit breaker, or one slow generation blocks every API call.
        if (didTimeout && timeoutMs > REQUEST_TIMEOUT_MS) {
            throw new Error('[TIMEOUT]');
        }
        // Only trip the circuit breaker on actual network-class failures (DNS,
        // connection refused, default-timeout abort, etc.) — never on HTTP
        // error responses, which we surface to the caller via the normal error
        // path below. Writes are retry-safe thanks to the idempotency key.
        noteNetworkFailure();
        throw new Error('[OFFLINE]');
    } finally {
        clearTimeout(timeoutHandle);
    }

    // From the service worker's cache, the server said nothing (vite.config.js).
    if (!response.headers?.get('x-from-sw-cache')) noteBackendAnswered();

    // An ID token can be refused when it expired while the device slept or
    // was offline (Firebase refreshes it on a timer that may not have run).
    // One more try with a token fetched fresh, then the 401 stands.
    if (response.status === 401 && !freshToken) {
        return apiRequest(endpoint, method, body, { timeoutMs, idempotencyKey: idempotencyKeyOverride || idemKey, freshToken: true, rawBody, asBuffer });
    }

    if (!response.ok) {
        const errorData = await response.json().catch(() => ({}));
        const err = new Error(errorData.error || `Request failed (${response.status}).`);
        err.status = response.status;
        err.body = errorData;
        // A machine-readable reason some routes add (e.g. the sitting review's
        // IN_PROGRESS / SYNCING), so callers needn't match on wording.
        if (typeof errorData.code === 'string') err.code = errorData.code;
        // When a sitting still in progress opens (a running battle's review).
        if (typeof errorData.opensAt === 'string') err.opensAt = errorData.opensAt;
        // What each AI model did when every one of them failed (AI_EXHAUSTED).
        if (Array.isArray(errorData.triedModels)) err.triedModels = errorData.triedModels;
        throw err;
    }

    if (response.status === 204) return null;
    return asBuffer ? response.arrayBuffer() : response.json();
};

const safeApiRequest = async (endpoint, method = 'GET', body = null, fallback = null, opts = {}) => {
    try {
        return await apiRequest(endpoint, method, body, opts);
    } catch (err) {
        if (err.message === '[OFFLINE]' || err.message === '[TIMEOUT]') return fallback;
        throw err;
    }
};

// --- NORMALIZER: Translates PostgreSQL Schema to Legacy React Schema ---
export const normalizeQuestions = (data) => {
    if (!data) return [];
    let items = Array.isArray(data) ? data : (data?.items || []);
    return items.map(q => ({
        ...q,
        question: q.text || q.questionText || q.question || '[Question Text Missing]',
        explanation: q.fixedExplanation || q.cachedExplanation || q.explanation || null,
        text: q.text || q.questionText || q.question || '[Question Text Missing]',
        answer: q.answer || q.correctAnswer || '',
        fixedExplanation: q.fixedExplanation || q.cachedExplanation || q.explanation || null
    }));
};

// ----------------------------------------------------------------------
// 1. Analytics Profile & Telemetry (RESTORED MISSING EXPORTS)
// ----------------------------------------------------------------------
// THE one wrapper for the dashboard aggregate. There were four: this,
// `updateAnalyticsProfile` (byte-identical, zero callers), and
// `syncLeaderboardProfile` (zero callers), plus services/analyticsSync's own
// call — which is why a mobile trace showed the endpoint fetched three times
// on a single load. The two dead ones are deleted; keep it that way. If a
// caller needs the payload hydrated into the store, use
// analyticsSync.syncDashboardStats rather than adding a wrapper here.
// `opts` exists for ONE caller: AuthContext's boot fetch, which passes a longer
// timeoutMs. Everything else keeps the default 12s — a post-submit refresh that
// hangs for 30s would be worse than one that gives up.
export const getAnalyticsProfile = async (uid, opts = {}) => safeApiRequest(`/api/analytics/dashboard/${uid}`, 'GET', null, null, opts);

// A sleeping Render free instance takes tens of seconds to answer its first
// request, so the default 12s abort turns a cold start into a hard failure
// rather than a slow success — a production trace caught exactly that as a
// 13,002ms "response", which was the AbortController, not the server.
//
// Deliberately ABOVE REQUEST_TIMEOUT_MS: apiRequest treats a longer-than-default
// timeout as "this request was slow" and raises [TIMEOUT] instead of tripping
// the circuit breaker. That is the behaviour we want here — a cold instance is
// waking, not down, and tripping the breaker would block every other call for
// the next 30s just as the app is trying to start.
export const BOOT_TIMEOUT_MS = 30_000;

// PRC board TOS blend, read from the server config table so the exam builder and
// the server sampler agree. Never throws — falls back to the default blend.
// Re-exported from @ree/shared so this fallback and the server sampler's cannot
// drift. Previously four separate literals, one of them UPPERCASE-keyed and
// therefore incompatible with the other three.
export const fetchSyllabusWeights = async () => {
    try {
        const r = await apiRequest('/api/config/syllabus-weights');
        return r?.weights || DEFAULT_SYLLABUS_WEIGHTS;
    } catch {
        return DEFAULT_SYLLABUS_WEIGHTS;
    }
};
// The board's items per topic, as Admin set them. Null when out of reach: the
// draw then uses PRC's table, so a paper can always be drawn.
export const fetchBoardGroups = async () => {
    try {
        return (await apiRequest('/api/config/board-blueprint'))?.groups || null;
    } catch {
        return null;
    }
};
export const updateCommandParameters = async (uid, params) => apiRequest('/api/user/settings', 'PUT', params);
// Spaced review. Cards are scheduled server-side from every recorded answer
// (engine/srs via the telemetry transaction) — the client only reads the queue.
// The old logSRSRecord POSTed client-computed intervals and had no callers.
export const fetchSrsDue = async (limit = 20, subject, { subtopic, subtopicId } = {}) => {
    const params = new URLSearchParams({ limit: String(limit) });
    if (subject && subject !== 'All') params.set('subject', subject);
    if (subtopic && subtopic !== 'All') params.set('subtopic', subtopic);
    if (subtopicId) params.set('subtopicId', subtopicId);
    const data = await apiRequest(`/api/srs/due?${params.toString()}`);
    return normalizeQuestions(data);
};
export const fetchSrsSummary = async () => apiRequest('/api/srs/summary');
// Formula cards due for spaced review: { due, total, nextDueAt }.
export const fetchCardReviewSummary = async () => apiRequest('/api/user/card-reviews/summary');
// Today's loop: due reviews and open mistakes as one session, ordered by board
// weight, with the formula cards due: { items, counts, more, cardsDue }.
// `cards=1`: the due formula cards come in the loop too, as `kind: 'card'`
// items (rated in Practice, never graded), so they skip the question shaping.
export const fetchTodayLoop = async () => {
    const data = await apiRequest('/api/user/today-loop?cards=1');
    if (!data) return null;
    const items = (data.items || []).map((i) => (i?.kind === 'card' ? i : normalizeQuestions([i])[0]));
    return { ...data, items };
};
// mode must be one of ACTIVE_REVIEW | BOARD_SIM | GAUNTLET | COMBAT | BATTLE
// — server uses it to break down dashboard analytics per surface.
const MODE_ALIAS = {
    mcq: 'ACTIVE_REVIEW',
    flashcard: 'ACTIVE_REVIEW',
    subject: 'BOARD_SIM',
    blended: 'BOARD_SIM',
    custom: 'BOARD_SIM',
    prc: 'BOARD_SIM',
    gauntlet: 'GAUNTLET',
    combat: 'COMBAT',
    battle: 'BATTLE',
};
const canonicalMode = (m) => {
    if (!m) return 'LEGACY';
    const upper = String(m).toUpperCase();
    if (['ACTIVE_REVIEW', 'BOARD_SIM', 'GAUNTLET', 'COMBAT', 'BATTLE', 'LEGACY'].includes(upper)) return upper;
    return MODE_ALIAS[String(m).toLowerCase()] || 'LEGACY';
};
export const syncTelemetryBatch = async (uid, sessionId, targetSubject, mode, attempts) => {
    return await apiRequest('/api/analytics/telemetry-bulk', 'POST', {
        sessionId,
        targetSubject,
        mode: canonicalMode(mode),
        attempts,
    });
};

// ----------------------------------------------------------------------
// 2. Question Bank & Review Queue
// ----------------------------------------------------------------------
// Questions another AI wrote: { queued: [ids], rejected: [{ index, reasons }] }.
// A press of Send is a new attempt, not a retry to answer from the last response.
export const importQuestions = (items) => apiRequest('/api/questions/import', 'POST', { items }, {
    timeoutMs: 45_000,
    idempotencyKey: crypto?.randomUUID?.() ?? String(Date.now()),
});
// Fixing live questions with another AI: a page to export, the live rows behind
// a reply, and the reviewed replacements (25 at a time).
export const fetchQuestionsForChecking = ({ subject, subtopic, search, unchecked, limit, offset = 0 }) => {
    const params = new URLSearchParams({ subject, subtopic, limit, offset });
    if (search?.trim()) params.set('q', search.trim());
    if (unchecked) params.set('unchecked', '1');
    return apiRequest(`/api/questions/for-checking?${params.toString()}`, 'GET', null, { timeoutMs: 30_000 });
};
export const previewReplacements = (ids) => apiRequest('/api/questions/replace-preview', 'POST', { ids }, { timeoutMs: 30_000 });
export const replaceQuestions = (items) => apiRequest('/api/questions/replace-bulk', 'POST', { items }, {
    timeoutMs: 45_000,
    idempotencyKey: crypto?.randomUUID?.() ?? String(Date.now()),
});
export const saveQuestionToBank = async (questionObject) => {
    const result = await apiRequest('/api/questions', 'POST', questionObject);
    return result.id;
};
export const approveQuarantinedQuestion = async (id, subject, subtopic) => apiRequest(`/api/questions/quarantine/${id}/approve`, 'PUT', { subject, subtopic });

// AI review loop (Phase 3.6). New AI/vision submissions live in the
// pending-review table until an admin approves/edits/rejects them here; the
// queue also carries legacy isFlagged questions (item.legacy === true), which
// keep using the quarantine endpoints above.
export const fetchReviewQueue = async () => {
    const data = await apiRequest('/api/review/queue');
    return Array.isArray(data?.items) ? data.items : [];
};
export const updateReviewItem = async (id, fields) => apiRequest(`/api/review/${id}`, 'PUT', fields);
// `edits` (optional) ride along so a fixed answer/text applies at promotion.
export const approveReviewItem = async (id, edits = {}) => apiRequest(`/api/review/${id}/approve`, 'PUT', edits);
export const rejectReviewItem = async (id, reviewNote) => apiRequest(`/api/review/${id}/reject`, 'PUT', reviewNote ? { reviewNote } : {});
// "Accept All": ONE batched request (never a client loop). Server approves only
// clean PENDING items and returns per-item outcomes so the UI can reconcile:
// { approved: [id], failed: [{ id, reason }] }.
//
// Explicit longer timeout: the server now batches a whole chunk into one
// transaction (see reviewService.approveBulk), which is fast in the normal
// case, but a cold Supabase connection or a large chunk can still run past
// the default 12s. Passing timeoutMs > REQUEST_TIMEOUT_MS also changes WHICH
// error apiRequest throws on abort — [TIMEOUT] instead of [OFFLINE] — which
// does NOT trip the circuit breaker. That's not incidental: it's what fixes
// the reported "Couldn't load the review queue" cascade, where a slow Accept
// All used to take the whole review queue down with it for 30s.
const BULK_APPROVE_TIMEOUT_MS = 45_000;
export const bulkApproveReviewItems = async (ids) => apiRequest('/api/review/approve-bulk', 'POST', { ids }, { timeoutMs: BULK_APPROVE_TIMEOUT_MS });
export const fetchServerStats = async () => safeApiRequest('/api/questions/stats', 'GET', null, null);

// `cursor` is an integer offset (or null for the first page). `sort` is one of
// 'recent' | 'oldest' | 'random'; the admin vault list defaults to 'recent' so
// newly ingested questions surface first, with `nextOffset` driving Load More.
// `search` (admins): a question's id or words in its text.
export const fetchPaginatedQuestions = async (cursor = null, filterSubject = 'All', filterSubtopic = 'All', limitCount = 50, sort = 'recent', search = '') => {
    const offset = typeof cursor === 'number' ? cursor : 0;
    const queryParams = new URLSearchParams({ subject: filterSubject, subtopic: filterSubtopic, limit: limitCount, sort, offset });
    if (search && search.trim()) queryParams.set('q', search.trim());
    const data = await apiRequest(`/api/questions?${queryParams.toString()}`);
    return { items: normalizeQuestions(data), nextOffset: data?.nextOffset ?? null };
};

// Sessions want variety, so this defaults to the server's stratified-random
// order. Callers can request 'recent'/'oldest' for deterministic pulls.
//
// OFFLINE FALLBACK: when the backend is unreachable ([OFFLINE]) we serve from the
// on-device pack instead of throwing, so Active Review and the Board Simulator
// keep working without a connection. Every caller of this function (review setup,
// simulator pool builder, offline-PDF export) inherits offline support for free.
// `focus`: 'calculation' or 'conceptual' draws only those (the server filters).
// `subtopicId`: only questions tagged with that subtopic of the topic.
// `topics`: two or more topics to draw from, evenly (2026-11-16); one topic goes in `subtopic`.
export const fetchVaultQuestions = async (subject, subtopic, limit = 50, sort = 'random', { focus, subtopicId, topics } = {}) => {
    const many = Array.isArray(topics) && topics.length > 1 ? topics : null;
    const queryParams = new URLSearchParams({ subject, subtopic: many ? 'All' : subtopic, limit, sort });
    for (const t of many || []) queryParams.append('topics', t);
    if (focus === 'calculation' || focus === 'conceptual') queryParams.set('focus', focus);
    if (subtopicId && !many) queryParams.set('subtopicId', subtopicId);
    try {
        const data = await apiRequest(`/api/questions?${queryParams.toString()}`);
        return normalizeQuestions(data);
    } catch (err) {
        if (err.message === '[OFFLINE]') {
            // The pack keeps its order, so its first `limit` would be the same
            // questions every session. Sampled from the whole slice instead,
            // spread across topics as the server's answer is.
            const slice = await getOfflineQuestions(subject, many ? 'All' : subtopic, Infinity);
            const inScope = many ? slice.filter((q) => many.includes(q.subtopic)) : subtopicId ? slice.filter((q) => q.subtopicId === subtopicId) : slice;
            const cached = stratifiedSample(inScope, Number(limit) || 50);
            if (cached.length > 0) return cached;
        }
        throw err;
    }
};

// ---- OFFLINE PACK BUILDERS ------------------------------------------------
// Snapshot a bounded, stratified slice of each subject (with answers +
// explanations) into IndexedDB for offline sessions. Called on app load when
// online (see useOfflinePack) and on manual "Download".
//
// A slow subject shouldn't cut the download short (it's in the background).
const PACK_TIMEOUT_MS = 120_000;

// Concurrent callers share one build: the phone header and Account each mount
// a status badge, and both would otherwise download the whole pack at once.
let inFlightPackBuild = null;
export const refreshOfflinePack = (opts) => {
    if (!inFlightPackBuild) {
        inFlightPackBuild = buildOfflinePack(opts).finally(() => { inFlightPackBuild = null; });
    }
    return inFlightPackBuild;
};

const buildOfflinePack = async ({ perSubject = getPackSize() } = {}) => {
    if (!navigator.onLine) return getOfflinePackMeta();

    const existing = (await getOfflinePack()) || {};
    const existingSubjects = existing.subjects || {};
    const existingChecksums = existing.checksums || {};
    const sameSize = packSizeOf(existing) === perSubject;
    let complete = true;

    // Cheap manifest → per-subject content checksums, so we re-download ONLY the
    // subjects whose questions actually changed (delta), not the whole bank. If
    // the manifest is unavailable we fall back to a full refresh.
    let manifest = null;
    try {
        const m = await apiRequest('/api/questions/pack-manifest');
        manifest = m?.subjects || null;
    } catch { /* no manifest → full refresh below */ }

    const subjects = { ...existingSubjects };
    const checksums = { ...existingChecksums };

    // One subject at a time: a Large pack is 6,000 rows, on a 0.1 CPU server.
    // Each catches its own failure, and unchanged subjects are skipped entirely.
    for (const subj of OFFLINE_SUBJECTS) {
        const serverSum = manifest?.[subj]?.checksum;
        const haveCached = Array.isArray(existingSubjects[subj]) && existingSubjects[subj].length > 0;
        // Delta: a subject whose server checksum matches what we already cached
        // is up to date — skip the download.
        if (sameSize && serverSum && haveCached && existingChecksums[subj] === serverSum) continue;
        try {
            const qp = new URLSearchParams({ subject: subj, subtopic: 'All', limit: perSubject, sort: 'random' });
            const data = await apiRequest(`/api/questions?${qp.toString()}`, 'GET', null, { timeoutMs: PACK_TIMEOUT_MS });
            subjects[subj] = normalizeQuestions(data);
            // Store the SERVER checksum so the next refresh can compare. null when
            // no manifest was available → forces a re-check next time (safe).
            checksums[subj] = serverSum || null;
        } catch {
            // Preserve whatever we already cached for this subject on failure.
            subjects[subj] = existingSubjects[subj] || [];
            complete = false;
        }
    }

    // Don't overwrite a good pack with an all-empty one (e.g. auth token not
    // ready, or every request failed) — that would suppress auto-retry for a day.
    const total = OFFLINE_SUBJECTS.reduce((n, s) => n + (subjects[s]?.length || 0), 0);
    if (total === 0) return getOfflinePackMeta();

    await writeOfflinePack({
        version: (existing.version || 0) + 1, // monotonic, so a change is observable
        fetchedAt: Date.now(),
        subjects,
        checksums,
        // Only once every subject is that size, so a failed one is tried again.
        perSubject: complete ? perSubject : packSizeOf(existing),
    });
    return getOfflinePackMeta();
};

// Admin: where the key sits across the live bank, and the rows to fix
// (GET /api/questions/option-audit; features/admin/AnswerPositions.jsx).
export const fetchOptionAudit = async () => apiRequest('/api/questions/option-audit');
// Admin: set each listed key to the option it matches up to form (the audit's
// keyFixes). Returns { fixed, skipped }.
// Admin: one live question by id (Answer positions opens it in the editor).
export const fetchQuestionById = async (id) => normalizeQuestions([await apiRequest(`/api/questions/${encodeURIComponent(id)}`)])[0];
export const fixOptionKeys = async (ids) => apiRequest('/api/questions/option-audit/fix-keys', 'POST', { ids });
export const fetchFlaggedQuestions = async (filterSubject = 'All', filterSubtopic = 'All') => {
    const queryParams = new URLSearchParams({ subject: filterSubject, subtopic: filterSubtopic });
    const data = await apiRequest(`/api/questions/flagged?${queryParams.toString()}`);
    return normalizeQuestions(data);
};

export const deleteQuestionFromBank = async (id) => apiRequest(`/api/questions/${id}`, 'DELETE');

export const updateQuestionInBank = async (id, questionObject) => {
    if (questionObject.isFlagged) return await apiRequest(`/api/questions/${id}/flag`, 'PATCH');
    return await apiRequest(`/api/questions/${id}`, 'PUT', questionObject);
};

// ----------------------------------------------------------------------
// 3. Metadata Handlers
// ----------------------------------------------------------------------
export const fetchVaultMetadata = async () => safeApiRequest('/api/metadata/vault', 'GET', null, null);
export const resyncVaultMetadata = async () => apiRequest('/api/metadata/vault/resync', 'POST');

// ----------------------------------------------------------------------
// 4. The Social Matrix (Leaderboards)
// ----------------------------------------------------------------------

// Normalizes any agent row to the shape the UI expects: { uid, displayName, thetaRating, streak, ... }
const normalizeAgent = (a) => ({
    uid: a.uid || a.id,
    displayName: a.displayName || fallbackDisplayName(a.uid || a.id),
    role: a.role || 'USER',
    thetaRating: typeof a.thetaRating === 'number' ? a.thetaRating : 0,
    streak: typeof a.streak === 'number' ? a.streak : (a.globalStreak || 0),
    globalStreak: a.globalStreak || a.streak || 0,
    // Whether the streak was extended today: true, false, or undefined when
    // the server doesn't say (an older one), which the row treats as no news.
    studiedToday: typeof a.studiedToday === 'boolean' ? a.studiedToday : undefined,
    gauntletLevel: a.gauntletLevel || 1,
    // Ranking stats (Arena). Whitelisted here or they're dropped before the UI.
    activeDays: typeof a.activeDays === 'number' ? a.activeDays : 0,
    questionsAnswered: typeof a.questionsAnswered === 'number' ? a.questionsAnswered : 0,
    accuracy: typeof a.accuracy === 'number' ? a.accuracy : 0,
    lastActive: a.lastActive || null,
    // The server's place for this row in the whole list (null when it has none).
    rank: typeof a.rank === 'number' ? a.rank : null,
    // Your own row, sent beside the first page when you're outside it
    // (`me`), carries the answers left until you have a rank.
    offBoard: !!a.offBoard,
    ...(a.offBoard ? { needed: typeof a.needed === 'number' ? a.needed : null } : {}),
});

// Rankings requests name today's Manila day. The server ignores it; the
// service worker keys its saved copy of each reply by URL and serves that copy
// when the server takes over 2.5 s (a sleeping instance, which the first request
// after midnight often meets). Without the day in the address, yesterday's list
// answered today's request, yesterday's streaks included.
export const fetchPaginatedLeaderboard = async (limitCount = 20, cursor = null) => {
    const qs = new URLSearchParams({ limit: String(limitCount) });
    if (cursor) qs.set('cursor', cursor);
    qs.set('day', todayManila());
    const data = await safeApiRequest(`/api/leaderboard/paginated?${qs}`, 'GET', null, null);
    if (!data) return { agents: [], me: null, nextCursor: null, stale: false, failed: true };
    return {
        agents: (data.items || []).map(normalizeAgent),
        me: data.me ? normalizeAgent(data.me) : null,
        nextCursor: data.nextCursor || null,
        stale: data.stale === true,
        failed: false,
    };
};

// Null when the request fails: the card says the rank isn't available. Its
// old stand-in, { rank: null }, read as "Not ranked yet" whenever the server
// was asleep.
export const fetchLeaderboardMe = async () =>
    safeApiRequest(`/api/leaderboard/me?day=${todayManila()}`, 'GET', null, null);

export const updateUserProfile = async (payload) => apiRequest('/api/user/profile', 'PUT', payload);

// ----------------------------------------------------------------------
// 5. Multiplayer Mock Battles
// ----------------------------------------------------------------------
// The client sends only a pool SPEC (mode/subject/count) — the server samples
// the questions itself so answer keys never reach a battle client. Battle id
// must be exactly 6 uppercase alphanumerics (the join form + backend schema
// both enforce it), so pad the rare short base36 roll.
export const createMultiplayerBattle = async (config, timeLimitSecs) => {
    const battleId = (Math.random().toString(36).substring(2, 8) + 'XXXXXX').substring(0, 6).toUpperCase();
    await apiRequest('/api/battles', 'POST', { battleId, config, timeLimitSecs });
    return battleId;
};
// While it runs, the battle carries the server's clock (`timing`) and, for a
// player, their saved picks (`me`), so a player who left can pick up again.
export const fetchMultiplayerBattle = async (battleId) => apiRequest(`/api/battles/${battleId}`);
// The running battles you're in, for "Return to battle": { items, serverNow }.
export const fetchActiveBattles = async () => apiRequest('/api/battles/me/active');
export const fetchRematchInvites = async () => apiRequest('/api/battles/me/invites');
// Your finished battles, newest first: { items, nextBefore }. Pass the last
// page's `nextBefore` as `before` for the next one (null: nothing older).
export const fetchBattleHistory = async ({ before = null, limit = 20 } = {}) => {
    const params = new URLSearchParams({ limit: String(limit) });
    if (before) params.set('before', before);
    return apiRequest(`/api/battles/me/history?${params}`);
};
// A finished battle as its players saw it: { battle (with its rematch, if
// any), players, picks }, where picks[questionId] is each player's
// { userId, answer, isCorrect, timeMs }.
// For the battle's own players only (404 otherwise).
export const fetchBattleReplay = async (battleId) => apiRequest(`/api/battles/${encodeURIComponent(battleId)}/replay`);
// The same settings again, hosted by you: { battleId, created }. A battle has
// one rematch, so asking again (or after someone else) gives the same lobby.
export const requestRematch = async (battleId) => apiRequest(`/api/battles/${encodeURIComponent(battleId)}/rematch`, 'POST');

// ----------------------------------------------------------------------
// 6. System Configuration & Bookmarks
// ----------------------------------------------------------------------
// The TOS and the flags load at boot beside the profile, which waits out a
// Render cold start (BOOT_TIMEOUT_MS). With the 12 s default they used to
// abort first and trip the breaker, failing the whole first screen.
export const fetchDynamicTOS = async () => {
    try { return await apiRequest('/api/config/tos', 'GET', null, { timeoutMs: BOOT_TIMEOUT_MS }); } catch { return null; }
};
// Feature flags (Phase 4.1): { [key]: { enabled, payload } }. Null on failure —
// callers keep whatever cached flags the store already holds (flags default off).
export const fetchFeatureFlags = async () => {
    try {
        const res = await apiRequest('/api/config/flags', 'GET', null, { timeoutMs: BOOT_TIMEOUT_MS });
        return res?.flags ?? null;
    } catch { return null; }
};
export const updateDynamicTOS = async (newTOS) => apiRequest('/api/config/tos', 'PUT', newTOS);
// FCM device tokens (Phase 4.2) — registered by the Capacitor native app only.
export const registerDeviceToken = async (token, platform, opts) => apiRequest('/api/user/device-token', 'POST', { token, platform }, opts);
export const unregisterDeviceToken = async (token) => apiRequest('/api/user/device-token', 'DELETE', { token });
// (Bookmarks moved to services/bookmarks.js, which queues them offline.)
// (updateBookmarkCache removed — it targeted a /api/bookmarks/:id/cache route
// that never existed. AI explanations stay on the device, keyed by question,
// and never overwrite the shared solution; updateQuestionCache is gone too.)

// ----------------------------------------------------------------------
// 7. Study Materials & Files
// ----------------------------------------------------------------------
export const createFolder = async (name, parentId = null) => apiRequest('/api/materials/folders', 'POST', { name, parentId });
export const deleteMaterial = async (id) => apiRequest(`/api/materials/${id}`, 'DELETE');
export const deleteFolder = async (id) => apiRequest(`/api/materials/folders/${id}`, 'DELETE');
// Persist an already-hosted material (e.g. a Firebase Storage downloadURL) via
// the JSON `url` branch of POST /upload (the route reads JSON; a multipart
// upload helper that it would have rejected was removed, unused).
export const commitMaterialLink = async ({ folderId = null, name, type, url, storagePath = null }) =>
    apiRequest('/api/materials/upload', 'POST', { folderId, name, type, url, storagePath });
export const updateMaterial = async (id, data) => apiRequest(`/api/materials/${id}`, 'PATCH', data);
export const updateFolder = async (id, data) => apiRequest(`/api/materials/folders/${id}`, 'PATCH', data);

// ----------------------------------------------------------------------
// 8. High-Speed Local Simulation Ledger (IndexedDB)
// ----------------------------------------------------------------------
// Mock-exam records are server-authoritative (services/examHistory on the API).
// finalize grades a sitting from its recorded attempts; history serves sittings
// with per-subject scores; hide removes one from history WITHOUT deleting its
// answers (a delete would cascade to the attempts and rewrite every tally).
export const finalizeExamSession = async (sessionId, meta) =>
    apiRequest(`/api/exams/sessions/${encodeURIComponent(sessionId)}/finalize`, 'POST', meta || {});
export const fetchMockHistory = async (limit = 20) => {
    const data = await apiRequest(`/api/analytics/deep/mock-history?limit=${limit}`);
    return data?.items || [];
};
export const hideExamSession = async (sessionId) =>
    apiRequest(`/api/exams/sessions/${encodeURIComponent(sessionId)}/hide`, 'POST', {});
// Undo of hideExamSession (Past sittings' Delete).
export const unhideExamSession = async (sessionId) =>
    apiRequest(`/api/exams/sessions/${encodeURIComponent(sessionId)}/unhide`, 'POST', {});
// One finished sitting item by item (pages/SittingReview.jsx). A 409 carries
// `code`: IN_PROGRESS (still open) or SYNCING (answers still queued).
export const fetchSittingReview = async (sessionId) =>
    apiRequest(`/api/analytics/deep/sittings/${encodeURIComponent(sessionId)}/review`);

// Targeted, adaptive drill. With no target the server drills the weakest
// topics (decayed mastery × syllabus weight); `mode: 'blind-spot'` leads with
// the questions answered confidently wrong.
export const fetchSmartDrillQuestions = async (limit = 10, { topicId, topic, subject, mode } = {}) => {
    const params = new URLSearchParams({ limit: String(limit) });
    if (topicId) params.set('topicId', topicId);
    else if (topic) params.set('topic', topic);
    if (subject && subject !== 'All') params.set('subject', subject);
    if (mode) params.set('mode', mode);
    const data = await apiRequest(`/api/smart-drill?${params.toString()}`);
    return { items: normalizeQuestions(data), weakAreas: data?.weakAreas || [] };
};

// Placement test — server-graded adaptive sitting (routes/diagnosticRoutes.js).
// Answers are never revealed mid-test; each response names the next item, or
// carries the final result.
export const fetchDiagnosticStatus = async () => apiRequest('/api/diagnostic/status');
// optionOrder: this client shows the choices in the order keyed on the
// session id, so the test's review can show them that way.
export const startDiagnostic = async (restart = false) => apiRequest('/api/diagnostic/start', 'POST', { restart, optionOrder: OPTION_ORDER_VERSION });
export const answerDiagnostic = async (body) => apiRequest('/api/diagnostic/answer', 'POST', body);
export const finishDiagnostic = async (sessionId) => apiRequest('/api/diagnostic/finish', 'POST', { sessionId });

export const fetchReadinessScore = async () => safeApiRequest('/api/readiness', 'GET', null, null);
export const fetchReadinessHistory = async () => safeApiRequest('/api/readiness/history', 'GET', null, null);

// Adaptive engine — pass/topnotcher forecast + prescription panel data.
export const fetchForecast = async () => safeApiRequest('/api/forecast', 'GET', null, null);
// Pass chance per Manila day, oldest first: { items: [{ day, passProbability }] }.
export const fetchForecastHistory = async () => safeApiRequest('/api/forecast/history', 'GET', null, null);
export const recomputeForecast = async () => apiRequest('/api/forecast/recompute', 'POST', {});

// CAT — server-side next-item selection (Practice's adaptive set). `body`
// carries the in-session attempts so the picker refines the ability estimate
// before choosing. It asks for the key (`withKey`): Practice grades on the
// device. The session fetches the next one while the learner reads the
// solution, and falls back to the on-device picker on any failure. Returns
// { item|null, ability }.
export const fetchNextItem = async ({ subject, sessionAttempts = [], recentIds = [] } = {}) => {
    const data = await apiRequest('/api/exams/next-item', 'POST', {
        subject: subject && subject !== 'All' ? subject : undefined,
        sessionAttempts,
        recentIds,
        withKey: true,
    });
    const [item] = data?.item ? normalizeQuestions([data.item]) : [];
    return { item: item || null, ability: data?.ability || null };
};

export const fetchAnalyticsDeep = async (type) => safeApiRequest(`/api/analytics/deep/${type}`, 'GET', null, null);

export const fetchPendingExplanations = async () => safeApiRequest('/api/questions/explanations/pending', 'GET', null, null);
export const updateExplanationStatus = async (questionId, status) => apiRequest(`/api/questions/${questionId}/explanation-status`, 'PUT', { status });
// Batched "Accept All" over the pending explanations page; server touches only
// still-PENDING rows and audit-logs each approval. { approved, failed } shape.
export const bulkApproveExplanations = async (ids) => apiRequest('/api/questions/explanations/approve-bulk', 'POST', { ids });

// Planner tasks, each planned one carrying `progress` from the day's answers.
// Null when offline or unreachable: the planner says so, and Today simply
// leaves the plan task out.
export const fetchPlannerTasks = async () => safeApiRequest('/api/user/tasks', 'GET', null, null);
export const generateStudyPlan = async (examDate, topics) => apiRequest('/api/user/tasks/generate-plan', 'POST', { examDate, topics });
export const clearStudyPlan = async () => apiRequest('/api/user/tasks/clear-plan', 'DELETE');

// ----------------------------------------------------------------------
// 9. Reference flashcard vault (replaces the legacy constants/formulas API)
// LIVE-card GET is cached to IndexedDB so the vault renders offline after a
// first online fetch; all writes are admin-only (enforced server-side).
// ----------------------------------------------------------------------
// One read of the live deck serves every screen for ten minutes: Library's
// tabs remount on every switch, and the missed-question card links want it
// too; each read was the whole deck again, and a rewrite of the device copy.
// Overlapping calls share the request. Only a read from the server is kept:
// offline, the device copy answers each time, and coming back online reads
// the server again. A failure isn't kept. Admin passes `fresh`, and every
// card write drops the kept read, so a change shows at once.
const CARDS_KEEP_MS = 10 * 60 * 1000;
let cardsRead = null; // { at, promise }
export const forgetReferenceCards = () => { cardsRead = null; };
export const fetchReferenceCards = ({ fresh = false } = {}) => {
    if (!fresh && cardsRead && Date.now() - cardsRead.at < CARDS_KEEP_MS) return cardsRead.promise;
    const entry = { at: Date.now(), promise: null };
    entry.promise = (async () => {
        try {
            const data = await apiRequest('/api/reference-cards');
            const items = data?.items || [];
            await writeReferenceCardsCache(items);
            return items;
        } catch (err) {
            if (cardsRead === entry) cardsRead = null;
            if (err.message === '[OFFLINE]') return (await getReferenceCardsCache())?.items || [];
            throw err;
        }
    })();
    cardsRead = entry;
    return entry.promise;
};
// A card write, then the kept read is dropped (whether or not the write landed).
const thenForgetCards = (request) => request.finally(forgetReferenceCards);
export const fetchPendingReferenceCards = async () => {
    const data = await apiRequest('/api/reference-cards/pending');
    return data?.items || [];
};
export const fetchReferenceCardDebt = async () => apiRequest('/api/reference-cards/debt');
// Admin: live concept cards, retired from the learner view, to re-type or delete.
export const fetchRetiredReferenceCards = async () => {
    const data = await apiRequest('/api/reference-cards/retired');
    return data?.items || [];
};
export const createReferenceCard = (body) => thenForgetCards(apiRequest('/api/reference-cards', 'POST', body));
export const updateReferenceCard = (id, body) => thenForgetCards(apiRequest(`/api/reference-cards/${id}`, 'PUT', body));
export const approveReferenceCard = (id) => thenForgetCards(apiRequest(`/api/reference-cards/${id}/approve`, 'PUT', {}));
export const rejectReferenceCard = (id, reviewNote) => apiRequest(`/api/reference-cards/${id}/reject`, 'PUT', reviewNote ? { reviewNote } : {});
export const deleteReferenceCard = (id) => thenForgetCards(apiRequest(`/api/reference-cards/${id}`, 'DELETE'));
// { queued: [ids], rejected: [{index, reasons}] } — incomplete AI output never queues.
// `options.idempotencyKey`: queueing the same rows again is a new attempt, not a
// retry to answer from the last response.
export const intakeReferenceCards = (cards, options) => apiRequest('/api/reference-cards/ai-intake', 'POST', { cards }, options);
export const renameReferenceTag = (body) => thenForgetCards(apiRequest('/api/reference-cards/tags/rename', 'POST', body));
// { approved, failed:[{id, reason}] } — same Accept-All contract as questions.
// The server takes at most 200 ids a request, so a queue of hundreds goes in
// chunks, one after another; `onProgress(done, total)` after each. A chunk that
// fails outright marks its ids failed and the rest still go (2026-11-17).
export const CARD_APPROVE_CHUNK = 100;
export const bulkApproveReferenceCards = (ids, { onProgress } = {}) => thenForgetCards((async () => {
    const approved = []; const failed = [];
    for (let i = 0; i < ids.length; i += CARD_APPROVE_CHUNK) {
        const chunk = ids.slice(i, i + CARD_APPROVE_CHUNK);
        try {
            const res = await apiRequest('/api/reference-cards/approve-bulk', 'POST', { ids: chunk }, { timeoutMs: BULK_APPROVE_TIMEOUT_MS });
            approved.push(...(res?.approved || []));
            failed.push(...(res?.failed || []));
        } catch {
            failed.push(...chunk.map((id) => ({ id, reason: 'request-failed' })));
        }
        onProgress?.(Math.min(i + chunk.length, ids.length), ids.length);
    }
    return { approved, failed };
})());
// Rewrites of live cards waiting for an admin (2026-11-16): approving one changes the card in place.
export const fetchCardRevisions = async () => (await apiRequest('/api/reference-cards/revisions'))?.items || [];
export const approveCardRevision = (id) => thenForgetCards(apiRequest(`/api/reference-cards/revisions/${encodeURIComponent(id)}/approve`, 'POST', {}));
export const rejectCardRevision = (id) => apiRequest(`/api/reference-cards/revisions/${encodeURIComponent(id)}/reject`, 'POST', {});
export const bulkApproveCardRevisions = (ids) => thenForgetCards(apiRequest('/api/reference-cards/revisions/approve-bulk', 'POST', { ids }));
export const fetchReferenceSources = async () => {
    const data = await apiRequest('/api/reference-cards/sources');
    return data?.items || [];
};
export const createReferenceSource = (body) => apiRequest('/api/reference-cards/sources', 'POST', body);
export const deleteReferenceSource = (id) => apiRequest(`/api/reference-cards/sources/${id}`, 'DELETE');

// Account deletion. Profile.jsx used to inline a bare fetch for this — the only
// page component in the app doing raw HTTP — which meant no timeout, no
// circuit-breaker participation and no '[OFFLINE]' classification on the single
// most destructive call in the product.
export const deleteAccount = () => apiRequest('/api/user/profile', 'DELETE');