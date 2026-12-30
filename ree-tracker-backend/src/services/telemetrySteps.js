// src/services/telemetrySteps.js
//
// The steps of saving one batch of answers, in the order telemetryService's
// recordAttempts runs them. Each takes the open transaction (`db`), which holds
// the learner's row lock, and `rows`: the batch's answers not recorded before.
// The order matters: see runChunk.
//
// The server is about 200 ms from the database, so a save costs its trips there:
// readSaved reads all it continues from at once, and each step writes at most once,
// however many topics, subjects or days the batch covers.
const { Prisma } = require('@prisma/client');
const { randomUUID } = require('crypto');
const { currentRun } = require('@ree/shared');
// Single canonical ability estimator: the 3PL Bayesian MLE (engine/irt.updateTheta),
// replacing the old Rasch gradient step (utils/irtMath.calculateUpdatedTheta). This
// puts User.thetaRating + standardError on the same scale the CAT prior already
// assumes, and populates the (previously never-written) standardError.
const { updateTheta, PRIOR_SE } = require('../engine/irt');
const { masterySequence } = require('../engine/bkt');
const { foldCardUpdates } = require('../engine/srs');
const { paramsForTopic } = require('../config/bktParams');
const { isBlank, byAnsweredAt, aggregateTopicRollups, toEstimatorPair, groupPairsBySubject, orderedObservationsByTopic } = require('./telemetryHelpers');
const { normalizeSubject: canonicalSubject } = require('../utils/subject');
const { manilaDateOf } = require('../utils/manilaDate');

/**
 * Reduce per-day buckets so they sum to `total`, trimming the most recent days
 * first. Used when createMany's skipDuplicates race means fewer rows landed
 * than we intended to write: the ActivityLog ledger must never claim more
 * activity than the QuestionAttempt table actually holds. Mutates in place.
 *
 * Exact attribution of WHICH rows lost the race isn't recoverable from
 * createMany's count alone, so this keeps the total honest (the property the
 * tally depends on) and accepts imprecision in the day split of a rare race.
 */
function trimBucketsTo(buckets, total) {
    let excess = [...buckets.values()].reduce((s, n) => s + n, 0) - total;
    if (excess <= 0) return buckets;
    for (const day of [...buckets.keys()].sort().reverse()) {
        if (excess <= 0) break;
        const take = Math.min(buckets.get(day), excess);
        buckets.set(day, buckets.get(day) - take);
        excess -= take;
    }
    return buckets;
}

/**
 * What this learner already has that `rows` continue from, in one trip.
 *
 * Only ever after the learner's row is locked, in a statement of its own: one that waits
 * for a lock still reads the other tables as they were before the wait, so read together
 * with the lock, a batch would miss what the one before it had just saved.
 */
async function readSaved(db, { userId, rows, sessionId = null }) {
    const attemptIds = rows.map((m) => m.clientAttemptId).filter(Boolean);
    const topics = [...new Set(rows.map((m) => m.subtopic || 'General'))];
    const questionIds = [...new Set(rows.map((m) => m.questionId).filter(Boolean))];
    const [saved] = await db.$queryRaw`
        SELECT
            EXISTS (SELECT 1 FROM "ExamSession" WHERE "id" = ${sessionId} AND "userId" = ${userId}) AS "hasSession",
            ARRAY(SELECT "clientAttemptId" FROM "QuestionAttempt"
                  WHERE "userId" = ${userId} AND "clientAttemptId" = ANY(${attemptIds}::text[])) AS "recorded",
            ARRAY(SELECT "date" FROM "ActivityLog" WHERE "userId" = ${userId}) AS "calendar",
            (SELECT json_agg(t) FROM (
                SELECT "topic", "pMastery", "masteryN" FROM "UserTopicPerformance"
                WHERE "userId" = ${userId} AND "topic" = ANY(${topics}::text[])) t) AS "mastery",
            (SELECT json_agg(c) FROM (
                SELECT "questionId", "easeFactor", "interval", "repetitions", "nextReviewDate" AT TIME ZONE 'UTC' AS "nextReviewDate"
                FROM "SRSCard" WHERE "userId" = ${userId} AND "questionId" = ANY(${questionIds}::text[])) c) AS "cards",
            (SELECT json_agg(a) FROM (
                SELECT "subject", "theta", "se" FROM "UserAbility" WHERE "userId" = ${userId}) a) AS "abilities",
            (SELECT row_to_json(h) FROM (
                SELECT "id", "recordedAt" AT TIME ZONE 'UTC' AS "recordedAt" FROM "ThetaHistory"
                WHERE "userId" = ${userId} ORDER BY "recordedAt" DESC LIMIT 1) h) AS "lastTheta"`;
    const by = (list, key) => new Map((list || []).map((r) => [r[key], r]));
    return {
        hasSession: saved.hasSession,
        recorded: new Set(saved.recorded),
        calendar: saved.calendar,
        mastery: by(saved.mastery, 'topic'),
        cards: by(saved.cards, 'questionId'),
        abilities: by(saved.abilities, 'subject'),
        lastTheta: saved.lastTheta,
    };
}

/**
 * ExamSession shell, so the QuestionAttempt FK is satisfied.
 * Increments are computed from the NEW rows only — a replayed batch
 * used to re-increment these counters, which is how a 10-item
 * session showed 20/30+ answered.
 */
async function saveSession(db, { userId, sessionId, mode, targetSubject, rows, hasSession }) {
    const batchCorrect = rows.filter((m) => m.isCorrect).length;
    const batchTimeSecs = Math.floor(rows.reduce((s, m) => s + (m.timeSpentMs || 0), 0) / 1000);
    const batchTarget = canonicalSubject(targetSubject || rows[0]?.subject || 'General');
    // Deliberately NOT wrapped in try/catch: inside an interactive
    // transaction a failed statement has already aborted the
    // transaction in Postgres, so swallowing the error and returning
    // sessionId=null produced "current transaction is aborted" on the
    // very next statement. The chunk failed either way — letting it
    // propagate surfaces the real cause instead of a generic 500.
    // OWNER-SCOPED, without needing a compound unique key.
    //
    // This used to be an upsert keyed on `id` alone. sessionId arrives
    // straight from the request body, so a client-supplied id that
    // matched ANOTHER user's row took the UPDATE branch and incremented
    // their score, question count and time — while the attempts written
    // after this were parented to their session via the FK. A cross-tenant
    // write.
    //
    // updateMany carries `userId` in its predicate, so a foreign id
    // simply matches nothing. The create fallback then fails on the
    // PRIMARY KEY, which is the correct outcome: reject the batch rather
    // than silently corrupt someone else's exam history.
    //
    // Not an upsert on @@unique([id, userId]) because that constraint is
    // redundant (id is already the PK) and `prisma db push` refuses to
    // add any unique constraint without --accept-data-loss — a flag this
    // deploy should not be carrying just to satisfy a no-op index.
    //
    // The two statements cannot race: the enclosing transaction has
    // already taken SELECT … FOR UPDATE on this user, so concurrent
    // batches for the same user are serialized.
    //
    // `hasSession` (readSaved, owner-scoped too) only saves the trip of an
    // update that would match nothing: most saves are a sitting's first.
    const { count: sessionUpdated } = hasSession
        ? await db.examSession.updateMany({
            where: { id: sessionId, userId },
            data: {
                score: { increment: batchCorrect },
                totalQuestions: { increment: rows.length },
                timeTakenSecs: { increment: batchTimeSecs },
            },
        })
        : { count: 0 };

    if (sessionUpdated === 0) {
        await db.examSession.create({
            data: {
                id: sessionId,
                userId,
                mode,
                targetSubject: batchTarget,
                score: batchCorrect,
                totalQuestions: rows.length,
                timeTakenSecs: batchTimeSecs,
                verdict: 'IN_PROGRESS',
            },
        });
    }
}

/**
 * Bucket the inserted rows by the Manila day they were ANSWERED, not
 * the day they synced — an offline batch can legitimately span days.
 *
 * `rows` here are the QuestionAttempt rows as written; `insertedCount` is how
 * many really landed. Returns the days that got any: a day trimmed to zero by
 * the skipDuplicates race writes no ActivityLog row, so it is no study day.
 * Items left blank aren't answers: a mock submitted empty used to fill the daily
 * target, keep the streak and open Gauntlet tiers (2026-12-30).
 */
async function saveActivity(db, { userId, rows, insertedCount }) {
    const buckets = new Map();
    const answered = rows.filter((row) => !isBlank(row));
    for (const row of answered) {
        const day = manilaDateOf(row.answeredAt || new Date());
        buckets.set(day, (buckets.get(day) || 0) + 1);
    }
    if (insertedCount < answered.length) {
        trimBucketsTo(buckets, insertedCount);
    }

    const counted = [...buckets].filter(([, count]) => count > 0);
    if (counted.length > 0) {
        const values = counted.map(([day, count]) => Prisma.sql`(${randomUUID()}, ${userId}, ${day}, ${count})`);
        await db.$executeRaw`
            INSERT INTO "ActivityLog" ("id", "userId", "date", "count")
            VALUES ${Prisma.join(values)}
            ON CONFLICT ("userId", "date") DO UPDATE SET "count" = "ActivityLog"."count" + EXCLUDED."count"
        `;
    }
    return counted.map(([day]) => day);
}

/**
 * Global Active Streak: the run of study days ending on the latest one, read
 * from the study calendar whenever a batch adds a day to it. That can be a day
 * already past (a session across midnight, an offline batch), which the old
 * "+1 on the first answer of today" left out. A batch that adds no day leaves
 * the streak untouched (but self-heals to >=1 for legacy rows stuck at 0).
 * Whether it is still alive is decided on read (@ree/shared effectiveStreak).
 *
 * @param {string[]} calendar the study days before this batch, read under the lock
 * @param {string[]} days     the days this batch has answers on
 */
function nextStreak({ user, calendar, days }) {
    if (days.length === 0) return user?.globalStreak ?? 0;
    if (days.every((day) => calendar.includes(day))) return Math.max(user?.globalStreak ?? 0, 1);
    return currentRun([...calendar, ...days]);
}

/**
 * Per-topic rollups feed the forecast/prescription engine, with the mastery
 * fold (engine/bkt.js) in the same upsert. BKT is sequential, so it is folded
 * here from the stored value (`mastery`, read under the user lock, so two
 * batches on one topic can't both start from the same one).
 */
async function saveTopics(db, { userId, rows, topicIdByKey, mastery }) {
    const rollups = aggregateTopicRollups(rows);
    if (rollups.length === 0) return;
    const obsByTopic = orderedObservationsByTopic(rows);
    const now = new Date();
    const valueRows = rollups.map((r) => {
        const topicId = topicIdByKey.get(`${r.subject}\u0000${r.topic}`) ?? null;
        // None when every answer was a blank: that says nothing about mastery, so it is left alone.
        const observations = obsByTopic.get(r.topic)?.observations ?? [];
        const prev = mastery.get(r.topic);
        const params = paramsForTopic(r.topic);
        const pMastery = observations.length
            ? masterySequence(observations, params, prev?.pMastery ?? params.pInit, prev?.pMastery != null ? prev.masteryN : 0).pMastery
            : null;
        return Prisma.sql`(${randomUUID()}, ${userId}, ${r.subject}, ${r.topic}, ${topicId}, ${r.attempts}, ${r.correct}, ${r.totalTimeSecs}, ${pMastery}, ${observations.length}, ${now}, ${r.lastPracticedAt || now})`;
    });
    // lastPracticedAt only moves FORWARD (GREATEST ignores NULLs), so an
    // offline batch synced late cannot rewind it.
    await db.$executeRaw`
        INSERT INTO "UserTopicPerformance" ("id", "userId", "subject", "topic", "topicId", "attempts", "correct", "totalTime", "pMastery", "masteryN", "updatedAt", "lastPracticedAt")
        VALUES ${Prisma.join(valueRows)}
        ON CONFLICT ("userId", "topic") DO UPDATE SET
            "attempts"  = "UserTopicPerformance"."attempts"  + EXCLUDED."attempts",
            "correct"   = "UserTopicPerformance"."correct"   + EXCLUDED."correct",
            "totalTime" = "UserTopicPerformance"."totalTime" + EXCLUDED."totalTime",
            "topicId"   = COALESCE(EXCLUDED."topicId", "UserTopicPerformance"."topicId"),
            "pMastery"  = COALESCE(EXCLUDED."pMastery", "UserTopicPerformance"."pMastery"),
            "masteryN"  = "UserTopicPerformance"."masteryN" + EXCLUDED."masteryN",
            "updatedAt" = EXCLUDED."updatedAt",
            "lastPracticedAt" = GREATEST("UserTopicPerformance"."lastPracticedAt", EXCLUDED."lastPracticedAt")
    `;
}

/**
 * Spaced review (engine/srs). Server-authoritative SM-2, folded from
 * the same evidence: a miss or a low-confidence answer starts a
 * card, any answer to a carded question moves it. ONE bulk upsert per
 * chunk, from the cards it continues from (`cards`, readSaved), in this
 * transaction — so a replayed batch (pure duplicates never reach
 * here) cannot reschedule anything twice. A question left blank wasn't tried,
 * so it neither starts a card nor moves one.
 */
async function saveReviewCards(db, { userId, rows, cards }) {
    // Answer order, not arrival order — SM-2 is a sequential fold.
    const cardUpdates = foldCardUpdates(byAnsweredAt(rows.filter((m) => !isBlank(m))), cards);
    if (cardUpdates.size === 0) return;
    const cardRows = [...cardUpdates].map(([questionId, c]) => Prisma.sql`(${randomUUID()}, ${userId}, ${questionId}, ${c.easeFactor}, ${c.interval}, ${c.repetitions}, ${c.nextReviewDate}, ${c.lastReviewed})`);
    await db.$executeRaw`
        INSERT INTO "SRSCard" ("id", "userId", "questionId", "easeFactor", "interval", "repetitions", "nextReviewDate", "lastReviewed")
        VALUES ${Prisma.join(cardRows)}
        ON CONFLICT ("userId", "questionId") DO UPDATE SET
            "easeFactor"     = EXCLUDED."easeFactor",
            "interval"       = EXCLUDED."interval",
            "repetitions"    = EXCLUDED."repetitions",
            "nextReviewDate" = EXCLUDED."nextReviewDate",
            "lastReviewed"   = EXCLUDED."lastReviewed"
    `;
}

/**
 * Ability, with the streak nextStreak worked out, under the user lock.
 * 3PL estimator input: each SERVER-GRADED attempt's item params (with
 * fallbacks for uncalibrated items) + correctness. updateTheta folds
 * these onto the prior posterior (theta, se) — a proper Bayesian
 * update, not a fixed gradient step. Self-graded rows (flashcard
 * ratings, or any attempt without a server-gradable userAnswer) are
 * excluded here: they still count toward streak/activity/mastery
 * above, but must never move ranked ability or the leaderboard,
 * which is exactly the integrity invariant the mapping comment
 * promises. A flashcard-only batch leaves theta unchanged. Because
 * the update is Bayesian, folding a large batch in chunks converges
 * to the same posterior as folding it whole.
 */
async function saveAbility(db, { userId, user, rows, streak, today, abilities, lastTheta }) {
    const gradedForTheta = rows.filter((m) => m._serverGraded);
    const pairs = gradedForTheta.map(toEstimatorPair);
    const prior = { theta: user?.thetaRating ?? 0.0, se: user?.standardError ?? PRIOR_SE };
    const est = pairs.length ? updateTheta(prior, pairs) : prior;

    await db.user.update({
        where: { id: userId },
        data: { thetaRating: est.theta, standardError: est.se, lastActive: new Date(), globalStreak: streak },
    });

    // theta-history — one point per Manila day, updated in place within the
    // day so the Readiness Velocity chart gets clean daily samples and the
    // table stays bounded (one row/day instead of one/batch).
    if (lastTheta && manilaDateOf(new Date(lastTheta.recordedAt)) === today) {
        await db.thetaHistory.update({ where: { id: lastTheta.id }, data: { theta: est.theta } });
    } else {
        await db.thetaHistory.create({ data: { userId, theta: est.theta } });
    }

    // Per-subject ability (Phase 3.4): the same 3PL estimator, sliced by
    // canonical subject, so the UserAbility rows practice reads stay fresh
    // between nightly recalibrations (which rewrite them batch-consistently).
    // First-ever row for a subject seeds from the global posterior.
    const measured = Object.entries(groupPairsBySubject(gradedForTheta))
        .map(([subject, subjectPairs]) => ({ subject, ...updateTheta(abilities.get(subject) ?? prior, subjectPairs) }));
    if (measured.length > 0) {
        const now = new Date();
        const values = measured.map((m) => Prisma.sql`(${randomUUID()}, ${userId}, ${m.subject}, ${m.theta}, ${m.se}, ${now})`);
        await db.$executeRaw`
            INSERT INTO "UserAbility" ("id", "userId", "subject", "theta", "se", "updatedAt")
            VALUES ${Prisma.join(values)}
            ON CONFLICT ("userId", "subject") DO UPDATE SET
                "theta" = EXCLUDED."theta", "se" = EXCLUDED."se", "updatedAt" = EXCLUDED."updatedAt"
        `;
    }

    return est;
}

module.exports = { trimBucketsTo, readSaved, saveSession, saveActivity, nextStreak, saveTopics, saveReviewCards, saveAbility };
