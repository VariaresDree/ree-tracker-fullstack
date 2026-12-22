// src/services/referenceFormCache.js
//
// Per-subject test characteristic curves (engine/forecast), for the forecast
// and the placement test. The TCC maps a subject ability to the score a
// candidate would expect on a board-length paper drawn from THIS bank, so it is
// computed from the served item parameters of every live question. The bank is
// read as counts of alike questions, a dozen rows, so the curve is exact and the
// same on every load. (It was a random sample, redrawn every ten minutes, and
// projections moved with it.)
//
// Each question's difficulty is read on two scales: the shared one for the
// placement test, and the forecast's own (forecastItemParams).
//
// Global (identical for every user) and slow-moving, so it is cached for ten
// minutes behind a single-flight load. A failed load falls back to the
// average-item curve rather than failing the forecast, and is not cached, so
// the next request retries.

'use strict';

const prisma = require('../config/db');
const logger = require('../utils/logger');
const { normalizeSubject } = require('@ree/shared');
const { itemParams } = require('../engine/irt');
const { buildTccGrid, forecastItemParams, SUBJECTS } = require('../engine/forecast');

const TTL_MS = 10 * 60 * 1000;

let cache = null;   // { at, value: { shared, forecast } }
let inFlight = null;

/** Pure: grouped rows (`n` = questions in the group) → { subject: tccGrid }. */
function buildForms(rows, params = itemParams) {
    const bySubject = Object.fromEntries(SUBJECTS.map((s) => [s, []]));
    for (const r of rows || []) {
        const s = normalizeSubject(r.subject);
        if (bySubject[s]) bySubject[s].push({ ...params(r), n: r.n });
    }
    return Object.fromEntries(SUBJECTS.map((s) => [s, buildTccGrid(bySubject[s])]));
}

/** The curves on both scales, from the same rows. */
const bothScales = (rows) => ({ shared: buildForms(rows), forecast: buildForms(rows, forecastItemParams) });

async function load() {
    const rows = await prisma.$queryRaw`
        SELECT "subject", "irtA", "irtB", "irtC", "difficulty", COUNT(*)::int AS "n"
        FROM "Question"
        WHERE "isFlagged" = false
        GROUP BY 1, 2, 3, 4, 5
        ORDER BY 1, 2, 3, 4, 5`;
    return bothScales(rows);
}

async function curves() {
    if (cache && Date.now() - cache.at < TTL_MS) return cache.value;
    if (!inFlight) {
        inFlight = load()
            .then((value) => { cache = { at: Date.now(), value }; return value; })
            .catch((err) => {
                logger.warn('reference form load failed; using the average-item curve', { error: err.message });
                return bothScales([]);
            })
            .finally(() => { inFlight = null; });
    }
    return inFlight;
}

/** The curves on the shared difficulty scale (the placement test). */
const getTccBySubject = async () => (await curves()).shared;

/** The curves on the forecast's difficulty scale. */
const getForecastCurves = async () => (await curves()).forecast;

/** Test seam. */
function _reset() { cache = null; inFlight = null; }

module.exports = { getTccBySubject, getForecastCurves, buildForms, _reset };
