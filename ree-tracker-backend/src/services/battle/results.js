// src/services/battle/results.js
//
// A battle's results: written once everyone is finished, and read back for whoever returns.

'use strict';

const prisma = require('../../config/db');
const { recomputeRatings } = require('../../engine/elo');
const { buildAnswerKey, buildExplanationKey } = require('../../utils/battleSanitizer');
const { rankParticipants, publicAnswers } = require('../../utils/battleLogic');
const { lockedQuestionIds } = require('../answerGate');
const logger = require('../../utils/logger');
const { fallbackDisplayName } = require('@ree/shared');
const { emitterFor, toMs } = require('./room');
const { battleLobbies, joinedLate, serializeParticipants } = require('./lobby');

const LOBBY_RETAIN_AFTER_COMPLETE_MS = 5 * 60 * 1000;

/**
 * Everyone's rating change in one write. The rows are locked in id order first, so two
 * battles completing at once with the same players can't deadlock, and the change is added
 * to the rating as it is then, so neither battle's is lost.
 */
function applyRatings(tx, deltas) {
    if (deltas.length === 0) return 0;
    const [ids, changes, tiers] = [deltas.map((d) => d.userId), deltas.map((d) => d.delta), deltas.map((d) => d.tierAfter)];
    return tx.$executeRaw`
        WITH held AS (SELECT "id" FROM "User" WHERE "id" = ANY(${ids}::text[]) ORDER BY "id" FOR UPDATE)
        UPDATE "User" AS u SET "eloRating" = u."eloRating" + d."change", "tier" = d."tier"
        FROM held JOIN unnest(${ids}::text[], ${changes}::int[], ${tiers}::text[]) AS d("id", "change", "tier") ON d."id" = held."id"
        WHERE u."id" = held."id"`;
}

const tierOf = (d) => ({ before: d.tierBefore, after: d.tierAfter, promoted: d.tierBefore !== d.tierAfter });

/**
 * Outcomes, Elo and the answer-key reveal, once every participant is
 * finished. One transaction: it claims the battle (IN_PROGRESS → COMPLETED),
 * writes the outcomes and applies the Elo deltas, so a crash part-way leaves
 * the battle IN_PROGRESS for the next settle instead of COMPLETED without
 * outcomes, and of two callers racing only the one whose claim succeeds does
 * anything. Emits only after the commit. Returns whether this call completed it.
 */
async function completeBattle(ns, battleId, lobby) {
    // A finish still in flight (a submit racing the settle) lands first, so
    // its score is in the ranking.
    await Promise.allSettled(Array.from(lobby.participants.values()).map((p) => p.finishPromise).filter(Boolean));

    const answerKey = lobby.answerKey || {};
    const total = lobby.questionCount || Object.keys(answerKey).length;
    // Someone joining a battle night as it ends hasn't played it.
    const played = serializeParticipants(lobby).filter((p) => p.finished || !p.late);
    const ranked = rankParticipants(played.map((p) => ({
        ...p,
        score: p.score ?? 0,
        timeTakenSecs: p.timeTakenSecs ?? lobby.timeLimitSecs ?? 0,
    })));

    const committed = await prisma.$transaction(async (tx) => {
        const { count } = await tx.battle.updateMany({
            where: { id: battleId, status: 'IN_PROGRESS' },
            data: { status: 'COMPLETED' },
        });
        if (count !== 1) return null;
        if (ranked.length === 0) return { kept: [], deltaByUser: {} };

        const users = await tx.user.findMany({
            where: { id: { in: ranked.map((r) => r.id) } },
            select: { id: true, eloRating: true, tier: true },
        });
        // A player who deleted their account mid-battle has no row to rate.
        const ratingOf = new Map((users || []).map((u) => [u.id, u.eloRating ?? 1200]));
        const kept = ranked.filter((r) => ratingOf.has(r.id));
        // Late joiners had less time: they get a place, and the ratings are
        // worked out as if they weren't there (a lone player's doesn't move).
        const rate = (rs) => recomputeRatings(rs.map((r, i) => ({ userId: r.id, rating: ratingOf.get(r.id), placement: i + 1 })));
        const deltas = [...rate(kept.filter((r) => !r.late)), ...kept.filter((r) => r.late).flatMap((r) => rate([r]))];
        const deltaByUser = Object.fromEntries(deltas.map((d) => [d.userId, d]));

        // Two writes however many played. One or more per player took 0.55 s each at the
        // database's distance, so about 22 players ran past the time limit below, and a
        // battle that rolls back every time never shows its results (2026-12-27).
        await tx.battleOutcome.createMany({
            skipDuplicates: true,
            data: kept.map((r, i) => {
                const d = deltaByUser[r.id];
                return {
                    battleId,
                    userId: r.id,
                    score: r.score,
                    total,
                    timeTakenSecs: r.timeTakenSecs,
                    placement: i + 1,
                    eloBefore: d.ratingBefore,
                    eloAfter: d.ratingAfter,
                    eloDelta: d.delta,
                    tierBefore: d.tierBefore,
                    tierAfter: d.tierAfter,
                    // [] rather than null: a nullable Json column takes
                    // Prisma.DbNull, not null, and a throw here would roll the
                    // whole completion back on every retry.
                    perQuestion: lobby.participants.get(r.id)?.attempts ?? [],
                };
            }),
        });
        await applyRatings(tx, kept.map((r) => deltaByUser[r.id]));
        return { kept, deltaByUser };
    }, { maxWait: 5000, timeout: 20000 });

    if (!committed) return false;
    if (lobby.deadlineTimer) { clearTimeout(lobby.deadlineTimer); lobby.deadlineTimer = null; }

    const results = committed.kept.map((r, i) => {
        const d = committed.deltaByUser[r.id];
        return {
            ...r,
            total,
            placement: i + 1,
            elo: { before: d.ratingBefore, after: d.ratingAfter, delta: d.delta },
            tier: tierOf(d),
        };
    });

    // Reveal the answer key (and offline explanations) only now — everyone is
    // finished, so the review screen can grade, annotate, and show solutions.
    emitterFor(ns).to(battleId).emit('battle-complete', {
        results,
        answerKey,
        explanationKey: lobby.explanationKey || {},
    });

    setTimeout(() => {
        if (battleLobbies.get(battleId) === lobby) battleLobbies.delete(battleId);
    }, LOBBY_RETAIN_AFTER_COMPLETE_MS).unref?.();

    logger.info('Battle completed', { battleId, participants: results.length });
    return true;
}

/**
 * A completed battle's `battle-complete` payload, rebuilt from its outcomes
 * (for a player who comes back after it ended), and the given player's own
 * `battle-graded` ack. The key holds back what that player may not read yet
 * (answerGate). Null when it isn't completed. The payload carries the
 * battle's rematch, if one was started ({ battleId, status, by }), so a
 * results screen opened later can offer to join it.
 */
async function completionFor(battleId, userId = null) {
    const battle = await prisma.battle.findUnique({
        where: { id: battleId },
        select: { status: true, questions: true, startedAt: true, scheduledFor: true, rematch: { select: { id: true, status: true, hostId: true } } },
    });
    if (!battle || battle.status !== 'COMPLETED') return null;
    const [outcomes, rows] = await Promise.all([
        prisma.battleOutcome.findMany({
            where: { battleId },
            orderBy: { placement: 'asc' },
            include: { user: { select: { displayName: true, avatar: true, frame: true } } },
        }),
        prisma.battleParticipant.findMany({ where: { battleId }, select: { userId: true, displayName: true, joinedAt: true } }),
    ]);
    const lateIds = new Set((rows || []).filter((r) => joinedLate(r, { night: battle.scheduledFor, startedAt: toMs(battle.startedAt) })).map((r) => r.userId));
    const nameOf = new Map((rows || []).map((r) => [r.userId, r.displayName]));
    const results = (outcomes || []).map((o) => ({
        id: o.userId,
        displayName: nameOf.get(o.userId) || o.user?.displayName || fallbackDisplayName(o.userId),
        avatar: o.user?.avatar ?? null,
        frame: o.user?.frame ?? null,
        score: o.score,
        total: o.total,
        timeTakenSecs: o.timeTakenSecs,
        finished: true,
        late: lateIds.has(o.userId),
        placement: o.placement,
        elo: { before: o.eloBefore, after: o.eloAfter, delta: o.eloDelta },
        tier: tierOf(o),
    }));
    const mine = userId ? (outcomes || []).find((o) => o.userId === userId) : null;
    // Whoever started the rematch hosts it.
    const rematch = battle.rematch
        ? {
            battleId: battle.rematch.id,
            status: battle.rematch.status,
            by: { userId: battle.rematch.hostId, displayName: nameOf.get(battle.rematch.hostId) || fallbackDisplayName(battle.rematch.hostId) },
        }
        : null;
    // The key leaves out any question the caller is still answering in
    // another battle (a rematch that had to repeat some of these, say), as
    // the sitting review and the replay do.
    const questions = Array.isArray(battle.questions) ? battle.questions : [];
    const locked = userId ? await lockedQuestionIds(userId, questions.map((q) => q?.id)) : new Set();
    const open = locked.size ? questions.filter((q) => !locked.has(q?.id)) : questions;
    return {
        payload: {
            results,
            answerKey: buildAnswerKey(open),
            explanationKey: buildExplanationKey(open),
            rematch,
        },
        graded: mine ? {
            score: mine.score,
            total: mine.total,
            timeTakenSecs: mine.timeTakenSecs,
            perQuestion: Array.isArray(mine.perQuestion)
                ? mine.perQuestion.map((q) => ({ questionId: q.questionId, isCorrect: !!q.isCorrect }))
                : [],
        } : null,
    };
}

/**
 * A player's own state for resuming: the options they picked (never whether
 * they were right) and whether they have finished. The in-memory lobby is
 * newer than the row when this process holds it. Null for a non-player.
 */
async function participantSnapshot(battleId, userId) {
    const live = battleLobbies.get(battleId)?.participants.get(userId);
    if (live) {
        return {
            answers: publicAnswers(live.answers),
            finished: !!(live.finished || live.finishPromise),
            itemsAnswered: live.itemsAnswered ?? 0,
        };
    }
    const row = await prisma.battleParticipant.findUnique({
        where: { battleId_userId: { battleId, userId } },
        select: { answers: true, finishedAt: true },
    });
    if (!row) return null;
    const answers = publicAnswers(row.answers);
    return { answers, finished: row.finishedAt != null, itemsAnswered: Object.keys(answers).length };
}

module.exports = { completeBattle, completionFor, participantSnapshot };
