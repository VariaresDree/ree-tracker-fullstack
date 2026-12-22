// src/services/telemetrySteps.js
//
// The steps of saving one batch of answers, in the order telemetryService's
// recordAttempts runs them. Each takes the open transaction (`db`), which holds
// the learner's row lock, and `rows`: the batch's answers not recorded before.
// The order matters: see runChunk.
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
 * ExamSession shell, so the QuestionAttempt FK is satisfied.
 * Increments are computed from the NEW rows only — a replayed batch
 * used to re-increment these counters, which is how a 10-item
 * session showed 20/30+ answered.
 */
async function saveSession(db, { userId, sessionId, mode, targetSubject, rows }) {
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
    const { count: sessionUpdated } = await db.examSession.updateMany({
        where: { id: sessionId, userId },
        data: {
            score: { increment: batchCorrect },
            totalQuestions: { increment: rows.length },
            timeTakenSecs: { increment: batchTimeSecs },
        },
    });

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
 * many really landed. `addedDay`: a day with no answers before now has some.
 */
async function saveActivity(db, { userId, rows, insertedCount }) {
    const buckets = new Map();
    for (const row of rows) {
        const day = manilaDateOf(row.answeredAt || new Date());
        buckets.set(day, (buckets.get(day) || 0) + 1);
    }
    if (insertedCount < rows.length) {
        trimBucketsTo(buckets, insertedCount);
    }

    // Decided INSIDE the user lock — see the ordering note on runChunk. `> 0`,
    // not mere key presence: a day trimmed to zero by the skipDuplicates race
    // writes no ActivityLog row, so it adds no study day.
    const days = [...buckets].filter(([, count]) => count > 0).map(([day]) => day);
    const known = days.length
        ? await db.activityLog.findMany({ where: { userId, date: { in: days } }, select: { date: true } })
        : [];
    const addedDay = days.length > known.length;

    for (const [day, count] of buckets) {
        if (count <= 0) continue;
        await db.activityLog.upsert({
            where: { userId_date: { userId, date: day } },
            update: { count: { increment: count } },
            create: { userId, date: day, count },
        });
    }
    return { addedDay };
}

/**
 * Global Active Streak: the run of study days ending on the latest one, read
 * from the study calendar whenever a batch adds a day to it. That can be a day
 * already past (a session across midnight, an offline batch), which the old
 * "+1 on the first answer of today" left out. A batch that adds no day leaves
 * the streak untouched (but self-heals to >=1 for legacy rows stuck at 0).
 * Whether it is still alive is decided on read (@ree/shared effectiveStreak).
 */
async function nextStreak(db, { userId, user, addedDay }) {
    if (!addedDay) return Math.max(user?.globalStreak ?? 0, 1);
    const calendar = await db.activityLog.findMany({ where: { userId }, select: { date: true } });
    return currentRun(calendar.map((d) => d.date));
}

/**
 * Per-topic rollups feed the forecast/prescription engine. Batched
 * into ONE upsert statement instead of a serial await-loop.
 */
async function saveTopics(db, { userId, rows, topicIdByKey }) {
    const rollups = aggregateTopicRollups(rows);
    if (rollups.length > 0) {
        const now = new Date();
        const withTopicIds = rollups.map((r) => ({
            ...r,
            topicId: topicIdByKey.get(`${r.subject}\u0000${r.topic}`) ?? null,
        }));
        const valueRows = withTopicIds.map((r) => Prisma.sql`(${randomUUID()}, ${userId}, ${r.subject}, ${r.topic}, ${r.topicId}, ${r.attempts}, ${r.correct}, ${r.totalTimeSecs}, ${now}, ${r.lastPracticedAt || now})`);
        // lastPracticedAt only moves FORWARD (GREATEST ignores NULLs), so an
        // offline batch synced late cannot rewind it.
        await db.$executeRaw`
            INSERT INTO "UserTopicPerformance" ("id", "userId", "subject", "topic", "topicId", "attempts", "correct", "totalTime", "updatedAt", "lastPracticedAt")
            VALUES ${Prisma.join(valueRows)}
            ON CONFLICT ("userId", "topic") DO UPDATE SET
                "attempts"  = "UserTopicPerformance"."attempts"  + EXCLUDED."attempts",
                "correct"   = "UserTopicPerformance"."correct"   + EXCLUDED."correct",
                "totalTime" = "UserTopicPerformance"."totalTime" + EXCLUDED."totalTime",
                "topicId"   = COALESCE(EXCLUDED."topicId", "UserTopicPerformance"."topicId"),
                "updatedAt" = EXCLUDED."updatedAt",
                "lastPracticedAt" = GREATEST("UserTopicPerformance"."lastPracticedAt", EXCLUDED."lastPracticedAt")
        `;

        // Mastery fold (engine/bkt.js). Sequential — can't be an additive
        // SQL upsert like the counts, so it's a small read->fold->write per
        // topic. Now under the same user lock, so two concurrent batches
        // touching one topic can no longer both seed from the same stored
        // pMastery and lose one batch's observations while both increment
        // masteryN.
        const obsByTopic = orderedObservationsByTopic(rows);
        const topicNames = [...obsByTopic.keys()];
        const existingMastery = await db.userTopicPerformance.findMany({
            where: { userId, topic: { in: topicNames } },
            select: { topic: true, pMastery: true, masteryN: true },
        });
        const masteryByTopic = new Map(existingMastery.map((r) => [r.topic, r]));
        for (const [topic, { observations }] of obsByTopic) {
            const prev = masteryByTopic.get(topic);
            const params = paramsForTopic(topic);
            const seed = prev && prev.pMastery != null ? prev.pMastery : params.pInit;
            const { pMastery } = masterySequence(observations, params, seed, prev?.pMastery != null ? prev.masteryN : 0);
            // subject/topicId already persisted by the rollup upsert above.
            await db.userTopicPerformance.update({
                where: { userId_topic: { userId, topic } },
                data: { pMastery, masteryN: { increment: observations.length } },
            });
        }
    }
}

/**
 * Spaced review (engine/srs). Server-authoritative SM-2, folded from
 * the same evidence: a miss or a low-confidence answer starts a
 * card, any answer to a carded question moves it. One read of the
 * cards it continues from and ONE bulk upsert per chunk, in this
 * transaction — so a replayed batch (pure duplicates never reach
 * here) cannot reschedule anything twice. A question left blank wasn't tried,
 * so it neither starts a card nor moves one.
 */
async function saveReviewCards(db, { userId, rows }) {
    const answered = rows.filter((m) => !isBlank(m));
    const questionIds = [...new Set(answered.map((m) => m.questionId).filter(Boolean))];
    if (questionIds.length > 0) {
        const storedCards = await db.sRSCard.findMany({
            where: { userId, questionId: { in: questionIds } },
            select: { questionId: true, easeFactor: true, interval: true, repetitions: true, nextReviewDate: true },
        });
        // Answer order, not arrival order — SM-2 is a sequential fold.
        const cardUpdates = foldCardUpdates(byAnsweredAt(answered), new Map(storedCards.map((c) => [c.questionId, c])));
        if (cardUpdates.size > 0) {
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
    }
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
async function saveAbility(db, { userId, user, rows, streak, today }) {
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
    const lastTheta = await db.thetaHistory.findFirst({
        where: { userId },
        orderBy: { recordedAt: 'desc' },
        select: { id: true, recordedAt: true },
    });
    if (lastTheta && manilaDateOf(lastTheta.recordedAt) === today) {
        await db.thetaHistory.update({ where: { id: lastTheta.id }, data: { theta: est.theta } });
    } else {
        await db.thetaHistory.create({ data: { userId, theta: est.theta } });
    }

    // Per-subject ability (Phase 3.4): the same 3PL estimator, sliced by
    // canonical subject, so the UserAbility rows practice reads stay fresh
    // between nightly recalibrations (which rewrite them batch-consistently).
    // First-ever row for a subject seeds from the global posterior.
    const bySubject = groupPairsBySubject(gradedForTheta);
    for (const [subject, subjectPairs] of Object.entries(bySubject)) {
        const existingAbility = await db.userAbility.findUnique({
            where: { userId_subject: { userId, subject } },
            select: { theta: true, se: true },
        });
        const subjectPrior = existingAbility
            ? { theta: existingAbility.theta, se: existingAbility.se }
            : { theta: user?.thetaRating ?? 0, se: user?.standardError ?? PRIOR_SE };
        const subjectEst = updateTheta(subjectPrior, subjectPairs);
        await db.userAbility.upsert({
            where: { userId_subject: { userId, subject } },
            update: { theta: subjectEst.theta, se: subjectEst.se },
            create: { userId, subject, theta: subjectEst.theta, se: subjectEst.se },
        });
    }

    return est;
}

module.exports = { trimBucketsTo, saveSession, saveActivity, nextStreak, saveTopics, saveReviewCards, saveAbility };
