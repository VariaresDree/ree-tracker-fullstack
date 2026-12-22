// src/services/telemetryHelpers.js
// Pure helpers extracted from recordAttempts so the dedupe/rollup/mapping
// logic is unit-testable without a database.
const { plausibleTimeMs, storableTimeMs } = require('../config/telemetryBounds');
const { normalizeSubject } = require('../utils/subject');
const { itemParams } = require('../engine/irt');

// How far back a client-reported answer timestamp may sit. An offline outbox
// can legitimately hold attempts for days; 90 days covers a full exam cycle of
// dead-zone study without letting a badly-skewed clock rewrite ancient history.
const MAX_BACKDATE_MS = 90 * 24 * 60 * 60 * 1000;
// Small forward tolerance absorbs benign client/server clock skew instead of
// discarding an otherwise-good timestamp.
const MAX_CLOCK_SKEW_MS = 5 * 60 * 1000;

/**
 * Clamp a client-reported answer timestamp to something trustworthy.
 *
 * This value drives the activity calendar, the streak, and (through them) the
 * user's sense of their own history — so a client clock is untrusted input.
 * Anything unparseable, in the future beyond tolerable skew, or older than
 * MAX_BACKDATE_MS falls back to `now`, which is the pre-existing behavior
 * (createdAt) and therefore never worse than before.
 *
 * @param {string|number|Date|null|undefined} raw client-sent timestamp
 * @param {Date} [now] injectable for tests
 * @returns {Date}
 */
function clampAnsweredAt(raw, now = new Date()) {
    if (raw == null) return now;
    const d = raw instanceof Date ? raw : new Date(raw);
    const t = d.getTime();
    if (!Number.isFinite(t)) return now;
    if (t > now.getTime() + MAX_CLOCK_SKEW_MS) return now;
    if (t < now.getTime() - MAX_BACKDATE_MS) return now;
    return d;
}

/** A recorded answer left blank ('' ; null means the choice wasn't recorded). */
const isBlank = (row) => row.selectedAnswer === '';

/**
 * Map a raw client attempt batch onto QuestionAttempt rows using the master
 * questions (qMap by id). Server data is canonical throughout: grading uses
 * the master answer when a userAnswer was sent, and subject/subtopic come
 * from the master question FIRST (Phase 3.3) — a stale offline client may
 * still send a pre-taxonomy label, and trusting it would split the topic's
 * telemetry across two keys. Attempts whose questionId has no master row are
 * dropped (the caller reports them as `skipped`).
 *
 * @returns {{ mapped: Array, gradeDiscrepancies: Array }}
 */
function mapAttemptRows(attempts, qMap, { userId, sessionId = null, mode = 'LEGACY', now = new Date() } = {}) {
    const gradeDiscrepancies = [];
    const mapped = (attempts || [])
        .filter((a) => a.questionId && qMap[a.questionId])
        .map((a) => {
            const m = qMap[a.questionId];
            // Left blank, however it was sent: a mock and a battle say `blank`,
            // the Gauntlet sends an empty answer. Never right, and no evidence
            // of ability, so it isn't graded for θ.
            const blank = a.userAnswer === '' || (a.blank === true && a.userAnswer == null);
            const serverGraded = a.userAnswer != null && !blank;
            // Leaderboard integrity (Phase 4.1): the ranked theta estimator must
            // derive EXCLUSIVELY from server-verifiable evidence. The old
            // `a.offline ? false : !!a.isCorrect` fallback only zeroed attempts
            // tagged offline — so a payload that simply omitted the flag (or the
            // legit self-graded flashcard path, which never sends userAnswer)
            // fed a client-asserted isCorrect straight into theta. We now enforce
            // that invariant DOWNSTREAM instead: `_serverGraded` is stamped on the
            // row and the estimator (telemetryService) consumes server-graded rows
            // only. Self-graded correctness is still recorded on the QuestionAttempt
            // for the user's OWN mastery/confidence-matrix/streak surfaces, but it
            // can never move thetaRating or the leaderboard.
            const isCorrect = serverGraded
                ? m.answer === a.userAnswer
                : !blank && !!a.isCorrect;
            // Discrepancy signal: the client sent both a userAnswer (which we
            // re-grade) AND its own isCorrect, and they disagree → the client's
            // (offline) answer key has drifted from the master. The SERVER score
            // is canonical; we just log the drift so it's visible, not silent.
            if (serverGraded && typeof a.isCorrect === 'boolean' && a.isCorrect !== isCorrect) {
                gradeDiscrepancies.push({ questionId: a.questionId, client: a.isCorrect, server: isCorrect, offline: !!a.offline });
            }
            return {
                userId,
                questionId: a.questionId,
                subject: normalizeSubject(m.subject || a.subject || 'General'),
                subtopic: m.subtopic || a.subtopic || 'General',
                isCorrect,
                // Provenance for the estimator gate (stripped before the DB write):
                // true only when the server re-graded against the master key.
                _serverGraded: serverGraded,
                confidenceLevel: String(a.confidenceLevel || 'UNRATED').toUpperCase(),
                // storableTimeMs, not parseInt: parseInt stringifies its input
                // first, so any value >= 1e21 became exponential notation and
                // parseInt("1e+21") returned 1 — a 1ms answer, silently. It also
                // let values past int4's range through to createMany, where the
                // range error rolled back the whole batch. Schemas clamp at the
                // edge; this is the defence-in-depth copy for the non-HTTP
                // callers (battle socket, scripts) that never pass through Zod.
                timeSpentMs: storableTimeMs(a.timeSpentMs),
                clientAttemptId: a.clientAttemptId || null,
                // The option the learner picked, kept for the sitting review
                // ("your answer"). '' = left blank; null = not recorded (a
                // self-graded flashcard, or a row from before this column).
                // Attempts used to keep only isCorrect, so a past mock could
                // never show what was answered.
                selectedAnswer: blank ? '' : (a.userAnswer != null ? String(a.userAnswer).slice(0, 500) : null),
                // Where the item sat in its sitting (0-based), so the review
                // lists items in the order they were asked.
                itemIndex: Number.isInteger(a.itemIndex) && a.itemIndex >= 0 && a.itemIndex < 1000 ? a.itemIndex : null,
                offline: !!a.offline,
                // When the user actually answered (clamped — see clampAnsweredAt).
                // The calendar/streak roll up on this, so a batch queued offline
                // on Monday and synced Tuesday still counts as Monday.
                answeredAt: clampAnsweredAt(a.createdAt ?? a.answeredAt, now),
                sessionId,
                mode,
                _difficulty: m.difficulty ?? null,
                // 3PL item params for the theta estimator (stripped before the
                // QuestionAttempt write). Uncalibrated items fall back through
                // engine/irt.itemParams — the author's 1/2/3 rating mapped onto
                // the θ scale, never read raw as b.
                _a: m.irtA,
                _b: m.irtB,
                _c: m.irtC,
            };
        });
    return { mapped, gradeDiscrepancies };
}

/**
 * Split a mapped attempt batch into rows that are genuinely new vs rows the
 * server has already recorded (matched by clientAttemptId). Attempts WITHOUT
 * a clientAttemptId can't be deduped and are always treated as new — that
 * preserves legacy-client behavior.
 *
 * A clientAttemptId repeated WITHIN the batch counts once: the first occurrence
 * is new, later ones are duplicates. createMany({ skipDuplicates }) only ever
 * inserts it once, but every counter downstream (BKT fold, topic rollups, θ,
 * ExamSession increments) is derived from `newOnly`, so without this a repeat
 * was written once and counted twice.
 *
 * @param {Set<string>} existingIdSet - clientAttemptIds already in the DB for this user
 * @param {Array<{clientAttemptId?: string}>} mapped
 * @returns {{ newOnly: Array, duplicates: Array }}
 */
function partitionNewAttempts(existingIdSet, mapped) {
    const newOnly = [];
    const duplicates = [];
    const seenInBatch = new Set();
    for (const m of mapped) {
        const id = m.clientAttemptId;
        if (id && (existingIdSet.has(id) || seenInBatch.has(id))) {
            duplicates.push(m);
        } else {
            if (id) seenInBatch.add(id);
            newOnly.push(m);
        }
    }
    return { newOnly, duplicates };
}

/**
 * Aggregate a batch of attempts into per-topic rollups for the
 * UserTopicPerformance upserts that feed the forecast/prescription engine.
 * Times are clamped to plausibility bounds and stored in SECONDS (matching
 * the UserTopicPerformance.totalTime column).
 *
 * @param {Array<{subject, subtopic, isCorrect, timeSpentMs}>} attempts
 * `lastPracticedAt` is the latest answeredAt in the batch for the topic, blanks
 * aside — the clock mastery decay runs from (engine/bkt.decayedMastery).
 *
 * @returns {Array<{subject, topic, attempts, correct, totalTimeSecs, lastPracticedAt}>}
 */
function aggregateTopicRollups(attempts) {
    const byTopic = new Map();
    for (const a of attempts) {
        const topic = a.subtopic || 'General';
        let agg = byTopic.get(topic);
        if (!agg) {
            agg = { subject: a.subject || 'General', topic, attempts: 0, correct: 0, totalTimeSecs: 0, lastPracticedAt: null };
            byTopic.set(topic, agg);
        }
        agg.attempts += 1;
        if (a.isCorrect) agg.correct += 1;
        agg.totalTimeSecs += Math.floor(plausibleTimeMs(a.timeSpentMs) / 1000);
        const at = a.answeredAt && !isBlank(a) ? new Date(a.answeredAt) : null;
        if (at && !Number.isNaN(at.getTime()) && (!agg.lastPracticedAt || at > agg.lastPracticedAt)) {
            agg.lastPracticedAt = at;
        }
    }
    return Array.from(byTopic.values());
}

// Subjects that get a per-subject UserAbility row (Phase 3.4). 'General' and
// stray labels are excluded — they'd dilute the forecast with junk rows.
const ABILITY_SUBJECTS = new Set(['Mathematics', 'ESAS', 'EE']);

/**
 * Mapped attempt row → the {item, correct} pair shape the 3PL estimator
 * consumes, with the same fallbacks the global theta path has always used.
 */
function toEstimatorPair(m) {
    return {
        // One fallback rule for uncalibrated items, shared with the CAT picker,
        // calibration and the θ backfill (see engine/irt.itemParams).
        item: itemParams(m),
        correct: !!m.isCorrect,
    };
}

/**
 * Group a mapped batch into per-subject estimator pairs (canonical subjects
 * only) for the UserAbility incremental updates.
 * @returns {Object<string, Array>} subject -> pairs
 */
function groupPairsBySubject(mapped) {
    const bySubject = {};
    for (const m of mapped || []) {
        if (!ABILITY_SUBJECTS.has(m.subject)) continue;
        (bySubject[m.subject] ||= []).push(toEstimatorPair(m));
    }
    return bySubject;
}

/**
 * Rows in the order they were ANSWERED (answeredAt), arrival order kept for
 * ties and for rows without a time (which sort after timed ones). BKT and SRS
 * are order-sensitive folds; an offline batch synced alongside another queue
 * can arrive with a later answer first. Returns a new array.
 */
function byAnsweredAt(rows) {
    return (rows || [])
        .map((row, i) => ({ row, i, t: row?.answeredAt ? new Date(row.answeredAt).getTime() : NaN }))
        .sort((a, b) => {
            const at = Number.isFinite(a.t);
            const bt = Number.isFinite(b.t);
            if (at && bt && a.t !== b.t) return a.t - b.t;
            if (at !== bt) return at ? -1 : 1;
            return a.i - b.i;
        })
        .map(({ row }) => row);
}

/**
 * Group a mapped batch into per-topic ORDERED correctness observations for the
 * BKT mastery fold (Phase 3.5). Unlike aggregateTopicRollups (which sums
 * counts), BKT is sequential — order within the batch must be preserved, so
 * this keeps the attempts in their original array order per topic.
 *
 * A blank is left out: it says nothing about what the learner knows.
 *
 * @param {Array<{subtopic, subject, isCorrect, selectedAnswer}>} mapped
 * @returns {Map<string, {subject, observations: boolean[]}>} keyed by topic
 */
function orderedObservationsByTopic(mapped) {
    const byTopic = new Map();
    for (const m of byAnsweredAt(mapped)) {
        if (isBlank(m)) continue;
        const topic = m.subtopic || 'General';
        let entry = byTopic.get(topic);
        if (!entry) {
            entry = { subject: m.subject || 'General', observations: [] };
            byTopic.set(topic, entry);
        }
        entry.observations.push(!!m.isCorrect);
    }
    return byTopic;
}

module.exports = { isBlank, byAnsweredAt, mapAttemptRows, partitionNewAttempts, aggregateTopicRollups, toEstimatorPair, groupPairsBySubject, orderedObservationsByTopic, clampAnsweredAt, ABILITY_SUBJECTS, MAX_BACKDATE_MS, MAX_CLOCK_SKEW_MS };
