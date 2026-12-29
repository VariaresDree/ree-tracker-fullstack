// src/services/todayLoop.js
//
// Today's loop (GET /api/user/today-loop): one mixed Practice session of the
// questions due for spaced review and the open mistakes, ordered by board
// weight, plus how many formula cards are due. With `?cards=1` (the app since
// 2026-10; an older installed app never sends it, so its loop is unchanged)
// up to CARD_MAX of those cards come in the session too, spread evenly
// between the questions, each rated in place instead of answered.
//
// Order: a smooth weighted round-robin over the board subjects by their
// syllabus weight (EE 45, ESAS 30, Math 25 by default), so the heaviest
// subject leads and the set mixes in proportion. Within a subject, due
// reviews come first (oldest due first), then open mistakes (newest first).
// A question that is both is listed once, as due.
//
// Every loop also holds a few questions of each board subject (LOOP_FLOOR), new
// ones where there is nothing to review. Built only from what was answered before,
// it kept a Math-only learner on Math: 17 of the 19 learners with 30 answers or more
// had under 10 in EE, 45% of the board, and under 10 in ESAS (2026-12-28).

'use strict';

const crypto = require('crypto');
const prisma = require('../config/db');
const { apportionItems, normalizeSubject } = require('@ree/shared');
const { getSubjectFilter } = require('../utils/subject');
const { manilaDateOf } = require('../utils/manilaDate');
const { getSyllabusWeights, DEFAULT_SYLLABUS_WEIGHTS } = require('./questionPool');
const { loadMistakes } = require('./mistakeList');
const { openBattleQuestionIds } = require('./answerGate');
const { reviewBudget } = require('./reviewBudget');
const { CARD_SELECT, LEARNER_CARD_WHERE } = require('./referenceCardView');

const LOOP_MAX = 25;
const CARD_MAX = 8;
const DUE_SCAN_MAX = 100;
// Questions a loop holds at least, split by the board's weights: 3 EE, 2 ESAS, 1 Mathematics.
const LOOP_FLOOR = 6;
const BOARD_SUBJECTS = ['Mathematics', 'ESAS', 'EE'];
// All that ordering the loop needs of a question. Up to 400 candidates are
// read to show LOOP_MAX, and with their text and explanations that was about
// 0.4 MB out of the database on every Today open; the rest is read for the
// ones shown (loadTodayLoop).
const CANDIDATE_SELECT = { id: true, subject: true, subtopic: true, type: true };

/** A mistake row back into the question shape Practice uses. */
const mistakeToQuestion = (m) => ({
    id: m.questionId, subject: m.subject, subtopic: m.topic, text: m.text, options: m.options,
    answer: m.correctAnswer, fixedExplanation: m.explanation, type: m.type,
});

/** A due formula card as a loop item: rated in Practice, never graded. */
const cardToItem = (card) => ({ id: `card:${card.id}`, kind: 'card', subject: card.subject, card });

/**
 * Cards spread evenly through the questions: card i goes after about
 * (i + 1) / (cards + 1) of them, so the loop never ends on a run of cards.
 */
function interleave(questions, cards) {
    if (cards.length === 0) return questions;
    const out = [];
    let next = 0;
    questions.forEach((q, i) => {
        out.push(q);
        while (next < cards.length && i + 1 >= Math.round(((next + 1) * questions.length) / (cards.length + 1))) out.push(cards[next++]);
    });
    while (next < cards.length) out.push(cards[next++]);
    return out;
}

/**
 * Pure. `due` are questions (oldest due first); `mistakes` are open mistakes
 * as questions (newest first); `cards` are due formula cards (soonest first);
 * `fresh` are new questions, spread through the rest and never dropped for it.
 * @returns {{ items: object[], counts: { due: number, mistakes: number, cards: number, new: number }, more: number }}
 */
function buildTodayLoop({ due = [], mistakes = [], cards = [], fresh = [], weights = DEFAULT_SYLLABUS_WEIGHTS, max = LOOP_MAX } = {}) {
    const seen = new Set();
    const queues = new Map();
    const push = (q, reason) => {
        if (!q?.id || seen.has(q.id)) return;
        seen.add(q.id);
        const subject = BOARD_SUBJECTS.includes(normalizeSubject(q.subject)) ? normalizeSubject(q.subject) : 'Other';
        if (!queues.has(subject)) queues.set(subject, []);
        queues.get(subject).push({ ...q, loop: { reason } });
    };
    for (const q of due) push(q, 'due');
    for (const q of mistakes) push(q, 'mistake');

    const weightOf = (s) => {
        const w = Number(weights?.[s]);
        return s === 'Other' ? 0.05 : (Number.isFinite(w) && w > 0 ? w : 0.05);
    };
    // Smooth weighted round-robin: each turn every subject with items gains
    // its weight, the highest takes the turn and pays back the total.
    const credit = new Map([...queues.keys()].map((s) => [s, 0]));
    const items = [];
    const total = [...queues.values()].reduce((a, q) => a + q.length, 0);
    while (items.length < Math.min(max - fresh.length, total)) {
        const live = [...queues.entries()].filter(([, q]) => q.length > 0).map(([s]) => s);
        const sum = live.reduce((a, s) => a + weightOf(s), 0);
        let best = null;
        for (const s of live) {
            credit.set(s, credit.get(s) + weightOf(s));
            if (best === null || credit.get(s) > credit.get(best)) best = s;
        }
        credit.set(best, credit.get(best) - sum);
        items.push(queues.get(best).shift());
    }
    const counts = { due: 0, mistakes: 0, cards: 0, new: fresh.length };
    for (const q of items) counts[q.loop.reason === 'due' ? 'due' : 'mistakes'] += 1;
    const cardItems = cards.slice(0, CARD_MAX).map((c) => ({ ...cardToItem(c), loop: { reason: 'card' } }));
    counts.cards = cardItems.length;
    const questions = interleave(items, fresh.map((q) => ({ ...q, loop: { reason: 'new' } })));
    return { items: interleave(questions, cardItems), counts, more: total - items.length };
}

/** Pure. How many new questions each board subject needs for the loop to reach its floor. */
function shortOf(items, weights = DEFAULT_SYLLABUS_WEIGHTS) {
    const floor = apportionItems(LOOP_FLOOR, weights);
    return BOARD_SUBJECTS
        .map((subject) => ({ subject, n: (floor[subject] || 0) - items.filter((q) => normalizeSubject(q.subject) === subject).length }))
        .filter((s) => s.n > 0);
}

/**
 * `n` questions of a subject the learner has never answered, on different topics where it can.
 * Read along the ids from a point set by the learner and the day: the same ones all day, however
 * often Today opens, and no sort of the whole bank to find them.
 */
async function newQuestions(userId, { subject, n }, now, taken) {
    const { in: names } = getSubjectFilter(subject);
    const from = crypto.createHash('md5').update(`${userId}|${manilaDateOf(now)}|${subject}`).digest('hex');
    const read = (start) => prisma.$queryRaw`
        SELECT q."id", q."subject", q."subtopic", q."type" FROM "Question" q
        WHERE q."subject" = ANY(${names}) AND q."isFlagged" = false AND q."id" >= ${start}
          AND NOT EXISTS (SELECT 1 FROM "QuestionAttempt" a WHERE a."userId" = ${userId} AND a."questionId" = q."id" AND a."selectedAnswer" <> '')
        ORDER BY q."id" LIMIT ${n * 4}`;
    let rows = (await read(from)).filter((q) => !taken.has(q.id));
    if (rows.length < n) rows = (await read('')).filter((q) => !taken.has(q.id)); // past the last id: from the first
    const topics = new Set();
    const spread = rows.filter((q) => !topics.has(q.subtopic) && topics.add(q.subtopic));
    return [...spread, ...rows.filter((q) => !spread.includes(q))].slice(0, n);
}

async function loadTodayLoop(userId, now = new Date(), { withCards = false } = {}) {
    const [dueCards, mistakes, weights, cardsDue, cardRows, budget, locked] = await Promise.all([
        prisma.sRSCard.findMany({
            where: { userId, nextReviewDate: { lte: now }, question: { isFlagged: false } },
            select: { question: { select: CANDIDATE_SELECT } },
            orderBy: { nextReviewDate: 'asc' },
            take: DUE_SCAN_MAX,
        }),
        loadMistakes(userId, CANDIDATE_SELECT),
        getSyllabusWeights(),
        prisma.cardReview.count({ where: { userId, nextReviewDate: { lte: now }, card: LEARNER_CARD_WHERE } }),
        withCards
            ? prisma.cardReview.findMany({
                where: { userId, nextReviewDate: { lte: now }, card: LEARNER_CARD_WHERE },
                orderBy: { nextReviewDate: 'asc' },
                take: CARD_MAX,
                select: { card: { select: CARD_SELECT } },
            })
            : Promise.resolve([]),
        reviewBudget(userId, now),
        // Never hand a live battle's key to its own player.
        openBattleQuestionIds(userId),
    ]);
    // Today's share of the due reviews (the daily cap); the rest wait for later days.
    const due = dueCards.map((c) => c.question).filter(Boolean).slice(0, budget.today);
    const open = mistakes.items.filter((m) => !m.fixed).map(mistakeToQuestion);
    const parts = {
        due: due.filter((q) => !locked.has(q.id)),
        mistakes: open.filter((q) => !locked.has(q.id)),
        cards: cardRows.map((r) => r.card).filter(Boolean),
        weights,
    };
    let loop = buildTodayLoop(parts);
    // With nothing to review there is no loop: Today leads with something else.
    if (loop.counts.due + loop.counts.mistakes > 0) {
        // One left blank is still unanswered, and may be due as well.
        const taken = new Set([...locked, ...[...parts.due, ...parts.mistakes].map((q) => q.id)]);
        const fresh = (await Promise.all(shortOf(loop.items, weights).map((s) => newQuestions(userId, s, now, taken)))).flat();
        if (fresh.length > 0) loop = buildTodayLoop({ ...parts, fresh });
    }
    // The whole question, for the ones shown: a due review or a new one as its row,
    // a mistake in the shape it always had (mistakeToQuestion).
    const shown = loop.items.filter((i) => i.kind !== 'card').map((i) => i.id);
    const rows = shown.length ? await prisma.question.findMany({ where: { id: { in: shown } } }) : [];
    const rowById = new Map(rows.map((r) => [r.id, r]));
    const items = loop.items.map((item) => {
        if (item.kind === 'card') return item;
        const row = rowById.get(item.id);
        if (!row) return null; // deleted since the first read
        return item.loop.reason !== 'mistake'
            ? { ...row, loop: item.loop }
            : { ...item, text: row.text, options: Array.isArray(row.options) ? row.options : [], answer: row.answer ?? null, fixedExplanation: row.fixedExplanation || null, subtopicId: row.subtopicId ?? null };
    }).filter(Boolean);
    return { ...loop, items, cardsDue, reviewsLater: budget.later };
}

module.exports = { buildTodayLoop, shortOf, loadTodayLoop, interleave, LOOP_MAX, CARD_MAX, LOOP_FLOOR };
