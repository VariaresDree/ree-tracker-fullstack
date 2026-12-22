// src/services/questionBankCache.js
//
// Cache for GLOBAL, whole-question-bank aggregates. These are not per-user, so
// one entry serves every request.
//
// Two endpoints were doing expensive full-bank work on every call, uncached, on
// a path the app hits at startup:
//
//   GET /api/questions/pack-manifest — THREE sequential full scans of the
//     question bank, each computing a per-row md5 and a string_agg over the
//     whole subject. Its only limit was the global 300-req/15-min IP limiter.
//   GET /api/metadata/vault — a groupBy over the entire Question table (now
//     one of the counts in services/bankCounts, which uses `load` below).
//
// The bank only changes when an admin publishes, edits, deletes, approves or
// flags a question, so a short TTL plus explicit invalidation on those writes is
// both cheap and correct. Single-instance by design, like the sibling caches
// (see SCALING.md); a stale entry is bounded by the TTL even without the
// invalidation hook.

const TTL_MS = 5 * 60 * 1000;

const store = new Map(); // key -> { payload, expiresAt }
const loading = new Map(); // key -> the load under way, for everyone asking meanwhile

function get(key) {
    const hit = store.get(key);
    if (!hit) return null;
    if (hit.expiresAt <= Date.now()) {
        store.delete(key);
        return null;
    }
    return hit.payload;
}

function set(key, payload, ttlMs = TTL_MS) {
    store.set(key, { payload, expiresAt: Date.now() + ttlMs });
}

/**
 * The kept value, or `fn` run once for everyone asking. Its result is kept only
 * if the bank hasn't changed since it started: a scan can read the bank just
 * before an edit and finish just after, and would then keep the old numbers for
 * the whole TTL. A failure reaches the callers and is never kept.
 */
function load(key, ttlMs, fn) {
    const kept = get(key);
    if (kept) return Promise.resolve(kept);
    if (loading.has(key)) return loading.get(key);
    const run = fn()
        .then((payload) => {
            if (loading.get(key) === run) set(key, payload, ttlMs);
            return payload;
        })
        .finally(() => { if (loading.get(key) === run) loading.delete(key); });
    loading.set(key, run);
    return run;
}

/**
 * Drop every cached bank aggregate. Called from the question write paths —
 * publish, edit, delete, approve, flag — since any of them can change both the
 * manifest checksum and the vault counts.
 */
function invalidateAll() {
    store.clear();
    loading.clear(); // a load under way read the bank before this change
}

/**
 * Router middleware: any write through the router drops the cached aggregates.
 * As the handler answers, not once the reply is delivered: an app that gave up
 * waiting (or a phone that closed it) never takes delivery, and the change is
 * saved all the same. A 500 can come after part of the work was saved. Only a
 * refusal (4xx) changed nothing.
 */
function clearOnWrite(req, res, next) {
    if (req.method === 'GET') return next();
    for (const reply of ['json', 'end']) { // `end` alone for a reply with no body
        if (typeof res[reply] !== 'function') continue;
        const send = res[reply].bind(res);
        res[reply] = (...args) => {
            if (res.statusCode < 300 || res.statusCode >= 500) invalidateAll();
            return send(...args);
        };
    }
    return next();
}

module.exports = { get, set, load, clearOnWrite, invalidateAll, _store: store, TTL_MS };
