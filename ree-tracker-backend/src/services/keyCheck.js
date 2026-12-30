// src/services/keyCheck.js
//
// Admin › Question bank › Fix › Questions to check (2026-11-16): signs that a
// live question's key is wrong, found by engine/keyCheck.js, kept as
// QuestionCheck rows, and settled in one tap each. Every question had been
// through "Fix questions with another AI", yet two EE keys were still wrong
// while their own explanations worked out the right option.
//
// A scan reads only what the checks need (the key, the options, the
// explanation's answer line and an md5 of the question, made in Postgres),
// about 5 MB for the whole bank: egress is the free tier's binding limit.
//
// Since 2026-12-26 it also finds repeated questions (services/repeats.js). They
// are kept apart in the list: a repeat isn't a sign of a wrong key. One question in
// the bank twice with two different keys is one (2026-12-28).

'use strict';

const prisma = require('../config/db');
const logger = require('../utils/logger');
const { questionContentHash } = require('@ree/shared');
const { findIssues, learnersChoseOther, MIN_LEARNERS, REASONS, AI_DISAGREES, DOUBT_RE, CONTEXT_RE, APPROX_RE, NEAREST_RE } = require('../engine/keyCheck');
const { HASH_SQL } = require('../utils/questionHash');
const { withJobRun } = require('./jobRuns');
const repeats = require('./repeats');
const { wordsApart, form } = require('../engine/repeats');
const questionReplace = require('./questionReplace');

const JOB = 'key-check';
const PAGE = 1000;
const LIST_MAX = 50;
const ALREADY = 'Someone has already settled this one.';
// Strongest sign first: the explanation itself disagrees with the key.
const ORDER = REASONS;
const KEY_REASONS = ['explanation-names-other', AI_DISAGREES, 'learners-chose-other'];
// The explanation's answer line, as engine/keyCheck.answerLine reads it.
const LINE_RE = '\\*\\*Answer:?\\*\\*:?([^\\n]*)';

/** One page of the live bank, by id, as the checks need it. */
function scanPage(afterId) {
    return prisma.$queryRaw`
        SELECT "id", "answer", "options",
               substring("fixedExplanation" from ${LINE_RE}) AS "line",
               btrim(substring(regexp_replace("fixedExplanation", '\\s+', ' ', 'g') from ${`(?i)${DOUBT_RE}`})) AS "doubt",
               CASE WHEN "fixedExplanation" ~ '≈|\\\\approx' AND "text" !~* ${NEAREST_RE}
                    THEN ARRAY(SELECT m[1] FROM regexp_matches("fixedExplanation", ${APPROX_RE}, 'g') m) END AS "approx",
               CASE WHEN position('![' IN "text" || array_to_string("options", ' ')) = 0
                    THEN substring(regexp_replace("text", '\\s+', ' ', 'g') from ${`(?i)(?:^|[^a-z])${CONTEXT_RE}`}) END AS "context",
               ${HASH_SQL('Question')} AS "hash"
        FROM "Question"
        WHERE NOT "isFlagged" AND "id" > ${afterId}
        ORDER BY "id"
        LIMIT ${PAGE}`;
}

/**
 * Who picked what, per question, by learners (not answers), for questions with
 * at least MIN_LEARNERS learners, or for the given ids.
 */
function learnerPicks(ids = null) {
    return ids
        ? prisma.$queryRaw`
            SELECT a."questionId", a."selectedAnswer" AS "option", COUNT(DISTINCT a."userId")::int AS "learners",
                   bool_or(a."selectedAnswer" = q."answer") AS "isKey"
            FROM "QuestionAttempt" a JOIN "Question" q ON q."id" = a."questionId"
            WHERE a."questionId" = ANY(${ids}::text[]) AND a."selectedAnswer" IS NOT NULL AND btrim(a."selectedAnswer") <> ''
            GROUP BY a."questionId", a."selectedAnswer"`
        : prisma.$queryRaw`
            SELECT a."questionId", a."selectedAnswer" AS "option", COUNT(DISTINCT a."userId")::int AS "learners",
                   bool_or(a."selectedAnswer" = q."answer") AS "isKey"
            FROM "QuestionAttempt" a JOIN "Question" q ON q."id" = a."questionId"
            WHERE NOT q."isFlagged" AND a."selectedAnswer" IS NOT NULL AND btrim(a."selectedAnswer") <> ''
              AND a."questionId" IN (
                  SELECT "questionId" FROM "QuestionAttempt" WHERE "selectedAnswer" IS NOT NULL
                  GROUP BY "questionId" HAVING COUNT(DISTINCT "userId") >= ${MIN_LEARNERS})
            GROUP BY a."questionId", a."selectedAnswer"`;
}

const groupBy = (rows, key) => {
    const out = new Map();
    for (const r of rows) {
        if (!out.has(r[key])) out.set(r[key], []);
        out.get(r[key]).push(r);
    }
    return out;
};

let running = false;

/**
 * Checks the whole live bank and keeps the findings. A finding the admin
 * settled stays settled while the question is unchanged; one that no longer
 * shows (fixed some other way) is closed as "gone".
 * { scanned, open, added, reopened, gone } or { skipped: 'running' }.
 */
async function scanBank() {
    if (running) return { skipped: 'running' };
    running = true;
    try {
        return await withJobRun(JOB, async () => {
            const found = new Map(); // `${questionId}|${reason}` → { questionId, reason, detail, hash }
            const hashOf = new Map();
            let scanned = 0;
            let after = '';
            for (;;) {
                const rows = await scanPage(after);
                for (const r of rows) {
                    hashOf.set(r.id, r.hash);
                    const issues = findIssues({ answer: r.answer, options: r.options, fixedExplanation: r.line ? `**Answer:** ${r.line}` : null, doubt: r.doubt ?? null, approx: r.approx, context: r.context ?? null });
                    for (const i of issues) found.set(`${r.id}|${i.reason}`, { questionId: r.id, ...i, hash: r.hash });
                }
                scanned += rows.length;
                if (rows.length < PAGE) break;
                after = rows[rows.length - 1].id;
            }
            for (const [questionId, picks] of groupBy(await learnerPicks(), 'questionId')) {
                const crowd = learnersChoseOther(picks);
                if (crowd && hashOf.has(questionId)) {
                    found.set(`${questionId}|learners-chose-other`, { questionId, reason: 'learners-chose-other', detail: crowd, hash: hashOf.get(questionId) });
                }
            }

            for (const s of await repeats.findSpares()) {
                // Two that differ stay settled until either changes, or another copy is the one to keep.
                found.set(`${s.id}|${repeats.REASON}`, {
                    questionId: s.id, reason: repeats.REASON, detail: { keep: s.keep, exact: s.kind === 'exact', ...(s.otherChoices && { otherChoices: true }) },
                    hash: `${hashOf.get(s.id)}:${s.keep}:${hashOf.get(s.keep)}`,
                });
            }

            for (const { id, other } of await repeats.findTwoAnswers()) {
                found.set(`${id}|${repeats.TWO_ANSWERS}`, { questionId: id, reason: repeats.TWO_ANSWERS, detail: { other }, hash: `${hashOf.get(id)}:${other}:${hashOf.get(other)}` });
            }

            const existing = await prisma.questionCheck.findMany({
                select: { id: true, questionId: true, reason: true, detail: true, contentHash: true, resolvedAt: true },
            });
            const byKey = new Map(existing.map((e) => [`${e.questionId}|${e.reason}`, e]));
            const fresh = [];
            const nowExact = []; // open repeats judged reworded before, and the same words now
            let reopened = 0;
            for (const [key, f] of found) {
                const ex = byKey.get(key);
                if (!ex) { fresh.push(f); continue; }
                // Settled, and the question is as it was then: leave it settled.
                if (ex.resolvedAt && ex.contentHash === f.hash) continue;
                if (!ex.resolvedAt && ex.contentHash === f.hash && f.reason === repeats.REASON && f.detail.exact && !ex.detail?.exact) {
                    nowExact.push(ex.id);
                    continue;
                }
                // Open and unchanged: nothing to write. Learners' counts move, so those are; and a
                // duplicate found before 2026-11-16 gets which two options it is.
                if (!ex.resolvedAt && ex.contentHash === f.hash && (f.reason.startsWith('explanation-') || ['needs-context', repeats.REASON, repeats.TWO_ANSWERS].includes(f.reason))) continue;
                if (ex.resolvedAt) reopened += 1;
                await prisma.questionCheck.update({
                    where: { id: ex.id },
                    data: { detail: f.detail ?? undefined, contentHash: f.hash, resolvedAt: null, resolution: null, resolvedBy: null },
                });
            }
            if (fresh.length) {
                await prisma.questionCheck.createMany({
                    data: fresh.map((f) => ({ questionId: f.questionId, reason: f.reason, detail: f.detail ?? undefined, contentHash: f.hash })),
                    skipDuplicates: true,
                });
            }
            if (nowExact.length) {
                await prisma.$executeRaw`
                    UPDATE "QuestionCheck" SET "detail" = jsonb_set("detail", '{exact}', 'true') WHERE "id" = ANY(${nowExact}::text[])`;
            }
            // A scan can't find what the AI disagreed with, only that the question has changed since (or left the bank).
            const stands = (e) => found.has(`${e.questionId}|${e.reason}`) || (e.reason === AI_DISAGREES && hashOf.get(e.questionId) === e.contentHash);
            const goneIds = existing.filter((e) => !e.resolvedAt && !stands(e)).map((e) => e.id);
            if (goneIds.length) {
                await prisma.questionCheck.updateMany({ where: { id: { in: goneIds } }, data: { resolvedAt: new Date(), resolution: 'gone' } });
            }
            const open = await prisma.questionCheck.count({ where: { resolvedAt: null } });
            return { scanned, open, added: fresh.length, reopened, gone: goneIds.length };
        });
    } finally {
        running = false;
    }
}

/** The copy with another key, and which choice of `q` that key is (`option`); null once the two no longer disagree. */
function twin(q, other) {
    const option = other && form(other.answer) !== form(q.answer) ? q.options.find((o) => form(o) === form(other.answer)) : null;
    return option ? { id: other.id, text: other.text, fixedExplanation: other.fixedExplanation, option } : null;
}

const OPEN = { resolvedAt: null, question: { isFlagged: false } };
const CHECK_SELECT = {
    id: true, reason: true, detail: true, createdAt: true,
    question: { select: { id: true, subject: true, subtopic: true, text: true, options: true, answer: true, fixedExplanation: true } },
};

/** The first open repeats, each with the copy to keep, and how many there are: up to two thousand, so not all are read. */
async function openRepeats() {
    const where = { ...OPEN, reason: repeats.REASON };
    const [total, exact, rows] = await Promise.all([
        prisma.questionCheck.count({ where }),
        prisma.questionCheck.count({ where: { ...where, detail: { path: ['exact'], equals: true } } }),
        prisma.questionCheck.findMany({ where, orderBy: [{ createdAt: 'asc' }, { id: 'asc' }], take: LIST_MAX, select: CHECK_SELECT }),
    ]);
    const kept = rows.length ? await prisma.question.findMany({
        where: { id: { in: [...new Set(rows.map((r) => r.detail?.keep).filter(Boolean))] } }, select: { id: true, text: true, subtopic: true },
    }) : [];
    const byId = new Map(kept.map((q) => [q.id, q]));
    return {
        total,
        exact,
        items: rows.map((r) => {
            const keep = byId.get(r.detail?.keep) || null;
            const apart = keep ? wordsApart(keep.text, r.question.text) : null;
            // One said to be the same is only worth a line when a copy leaves a word out.
            return { ...r, keep, apart: r.detail?.exact && !apart?.stays.length && !apart?.goes.length ? null : apart };
        }),
    };
}

/** The open findings, strongest first, each with its question and learners' picks; the repeats come last. */
async function openChecks() {
    const [rows, copies, lastScan] = await Promise.all([
        prisma.questionCheck.findMany({
            where: { ...OPEN, reason: { not: repeats.REASON } },
            orderBy: { createdAt: 'asc' },
            select: CHECK_SELECT,
        }),
        openRepeats(),
        prisma.jobRun.findFirst({ where: { job: JOB }, orderBy: { startedAt: 'desc' }, select: { startedAt: true, ok: true, summary: true } }),
    ]);
    const byReason = Object.fromEntries(ORDER.map((r) => [r, rows.filter((x) => x.reason === r).length]));
    const shown = [...rows]
        .sort((a, b) => ORDER.indexOf(a.reason) - ORDER.indexOf(b.reason))
        .slice(0, LIST_MAX);
    const picks = shown.length ? groupBy(await learnerPicks([...new Set(shown.map((s) => s.question.id))]), 'questionId') : new Map();
    const others = shown.map((s) => s.detail?.other).filter(Boolean);
    const otherById = new Map((others.length ? await prisma.question.findMany({
        where: { id: { in: others }, isFlagged: false }, select: { id: true, text: true, answer: true, fixedExplanation: true },
    }) : []).map((q) => [q.id, q]));
    return {
        total: rows.length + copies.total,
        byReason: { ...byReason, [repeats.REASON]: copies.total },
        exactRepeats: copies.exact,
        lastScan,
        items: [
            ...shown.map((s) => ({
                ...s,
                ...(s.reason === repeats.TWO_ANSWERS && { other: twin(s.question, otherById.get(s.detail?.other)) }),
                picks: (picks.get(s.question.id) || []).map(({ option, learners, isKey }) => ({ option, learners, isKey: !!isKey })),
            })),
            ...copies.items,
        ],
    };
}

const REFUSED = {
    stale: 'The question changed since it was checked. Check the bank again.',
    'in-battle': "It's in a running battle. Try again when the battle ends.",
    'unbalanced-math': 'Its math has an unbalanced $. Fix it with another AI or the editor.',
    'missing-explanation': 'It has no explanation. Fix it with another AI or the editor.',
    'explanation-doubts': 'Its explanation doesn’t fit that answer. Fix it with another AI or the editor.',
};

/**
 * Settles one finding: `keep` (the key is right), `use-option` (make the option
 * the explanation names the key, regrading past answers; of two copies with
 * different keys, the one whose key isn't `answer` takes it), `edited` (fixed in the
 * editor; the next scan judges the new version), `remove` (take the question
 * out of the bank) or `merge` (a repeat: keep the other copy). Closes the
 * question's other open key findings too.
 * { status, error? , ...result }.
 */
async function resolveCheck(checkId, { action, answer }, adminId) {
    const check = await prisma.questionCheck.findUnique({
        where: { id: checkId },
        select: { id: true, reason: true, detail: true, contentHash: true, resolvedAt: true, question: { select: { id: true, text: true, options: true, answer: true, fixedExplanation: true, isFlagged: true } } },
    });
    if (!check) return { status: 404, error: 'Not found.' };
    if (check.resolvedAt) return { status: 409, error: ALREADY };
    const q = check.question;
    const close = (resolution, reasons) => prisma.questionCheck.updateMany({
        where: { questionId: q.id, resolvedAt: null, ...(reasons ? { reason: { in: reasons } } : {}) },
        data: { resolvedAt: new Date(), resolution, resolvedBy: adminId },
    });

    if (action === 'merge') {
        const out = await mergeChecks([check], adminId);
        if (!out.settled) return { status: 409, error: out.failed[0].error };
        return { status: 200, closed: out.settled, exams: out.exams };
    }
    if (action === 'keep') {
        const reasons = KEY_REASONS.includes(check.reason) ? KEY_REASONS : [check.reason];
        const { count } = await close('kept', reasons);
        // The admin has looked at it: the AI isn't asked again.
        if (check.reason === AI_DISAGREES) await prisma.question.update({ where: { id: q.id }, data: { qualityCheckedAt: new Date() } });
        return { status: 200, closed: count };
    }
    // Fixed in the editor: closed for now; the next scan judges the new version.
    if (action === 'edited') {
        const { count } = await close('edited');
        return { status: 200, closed: count };
    }
    if (action === 'remove') {
        await prisma.question.update({ where: { id: q.id }, data: { isFlagged: true } });
        const { count } = await close('removed');
        return { status: 200, closed: count };
    }
    // These two argue from the question as it was: a correction made since would be undone.
    if (['explanation-names-other', AI_DISAGREES].includes(check.reason)) {
        const [now] = await prisma.$queryRaw`SELECT ${HASH_SQL('Question')} AS "hash" FROM "Question" WHERE "id" = ${q.id}`;
        if (now?.hash !== check.contentHash) return { status: 409, error: REFUSED.stale };
    }
    // use-option; with no answer given, the option its explanation works out.
    if (answer === undefined && ['explanation-names-other', AI_DISAGREES].includes(check.reason)) answer = check.detail?.option;
    if (typeof answer !== 'string' || !q.options.includes(answer)) return { status: 400, error: 'Pick one of its options.' };
    if (check.reason === repeats.TWO_ANSWERS) return settleTwoAnswers(check, answer, adminId, close);
    if (answer === q.answer) return { status: 400, error: "That's already the key." };
    const out = await questionReplace.replaceQuestions([{
        id: q.id, hash: questionContentHash(q), text: q.text, options: q.options, answer,
        // The AI's own solution goes with its answer: the old one argues for the old key.
        fixedExplanation: (check.reason === AI_DISAGREES && answer === check.detail?.option && check.detail.explanation) || q.fixedExplanation, confirmKeyChange: true,
    }], adminId);
    const refused = out.skipped[0];
    if (refused) return { status: 409, error: REFUSED[refused.reason] || 'It could not be changed.' };
    const { count } = await close('key-changed');
    const applied = out.applied[0] || {};
    logger.info('Key changed from Questions to check', { questionId: q.id, by: adminId, regraded: applied.regraded ?? 0 });
    return { status: 200, closed: count, regraded: applied.regraded ?? 0, unrecorded: applied.unrecorded ?? 0 };
}

/** `answer`, a choice of the finding's question, is right: the copy keyed otherwise takes it, with the other's explanation. */
async function settleTwoAnswers(check, answer, adminId, close) {
    const q = check.question;
    const other = await prisma.question.findUnique({
        where: { id: check.detail?.other ?? '' }, select: { id: true, text: true, options: true, answer: true, fixedExplanation: true, isFlagged: true },
    });
    const option = other && !other.isFlagged && !q.isFlagged ? twin(q, other)?.option : null;
    const own = other?.options.find((o) => form(o) === form(q.answer));
    if (!option || !own) return { status: 409, error: REFUSED.stale };
    if (![q.answer, option].includes(answer)) return { status: 400, error: 'Pick one of the two keys.' };
    const mine = answer === q.answer;
    const [right, wrong, key] = mine ? [q, other, own] : [other, q, option];
    const out = await questionReplace.replaceQuestions([{
        id: wrong.id, hash: questionContentHash(wrong), text: wrong.text, options: wrong.options, answer: key,
        fixedExplanation: right.fixedExplanation || wrong.fixedExplanation, confirmKeyChange: true,
    }], adminId);
    if (out.skipped[0]) return { status: 409, error: REFUSED[out.skipped[0].reason] || 'It could not be changed.' };
    const { count } = await close('key-changed', mine ? [repeats.TWO_ANSWERS] : undefined);
    const { regraded = 0, unrecorded = 0 } = out.applied[0] || {};
    logger.info('Key changed from Questions to check', { questionId: wrong.id, by: adminId, regraded });
    return { status: 200, closed: count, regraded, unrecorded };
}

/**
 * Merges the spare copies these findings name into the copy that stays, and
 * closes every open finding about them. { settled, exams, failed: [{ id, error }] }.
 */
async function mergeChecks(checks, adminId) {
    const failed = [];
    const pairs = new Map();
    for (const c of checks) {
        if (c.reason === repeats.REASON && c.detail?.keep) pairs.set(c.question.id, { id: c.question.id, keep: c.detail.keep, check: c.id });
        else failed.push({ id: c.id, error: 'It doesn’t repeat another question.' });
    }
    if (!pairs.size) return { settled: 0, exams: 0, failed };
    const out = await repeats.mergeSpares([...pairs.values()].map(({ id, keep }) => ({ id, keep })));
    if (out.merged.length) {
        await prisma.questionCheck.updateMany({
            where: { questionId: { in: out.merged }, resolvedAt: null },
            data: { resolvedAt: new Date(), resolution: 'merged', resolvedBy: adminId },
        });
        logger.info('Repeated questions merged', { merged: out.merged.length, exams: out.exams, by: adminId });
    }
    for (const id of out.stale) failed.push({ id: pairs.get(id).check, error: REFUSED.stale });
    return { settled: out.merged.length, exams: out.exams, failed };
}

/** Merges every open repeat that says the same words in the same order. */
async function mergeExact(adminId) {
    const checks = await prisma.questionCheck.findMany({
        where: { ...OPEN, reason: repeats.REASON, detail: { path: ['exact'], equals: true } },
        select: { id: true, reason: true, detail: true, question: { select: { id: true } } },
    });
    return mergeChecks(checks, adminId);
}

const BULK_ACTIONS = ['keep', 'remove', 'use-option', 'merge'];

/**
 * Settles many findings with one action, one after another (2026-11-16): the
 * admin ticks the ones that look the same way and settles them together. A
 * finding already closed by an earlier one of the same question counts as done;
 * the rest that can't be settled come back with why, and stay open.
 * `use-option` makes each one's explanation's answer the key, so it only takes
 * "explanation works out another option" findings, and the AI's with an answer.
 */
async function resolveMany(ids, action, adminId) {
    if (!BULK_ACTIONS.includes(action)) return { status: 400, error: 'Pick what to do with them.' };
    if (action === 'merge') {
        const checks = await prisma.questionCheck.findMany({
            where: { id: { in: ids }, resolvedAt: null }, select: { id: true, reason: true, detail: true, question: { select: { id: true } } },
        });
        return { status: 200, regraded: 0, ...await mergeChecks(checks, adminId) };
    }
    const out = { settled: 0, regraded: 0, failed: [] };
    for (const id of [...new Set(ids)]) {
        const res = await resolveCheck(id, { action }, adminId);
        if (!res.error) { out.settled += 1; out.regraded += res.regraded || 0; continue; }
        if (res.status === 409 && res.error === ALREADY) { out.settled += 1; continue; }
        out.failed.push({ id, error: res.error });
    }
    return { status: 200, ...out };
}

module.exports = { JOB, LIST_MAX, scanBank, openChecks, resolveCheck, resolveMany, mergeExact, __test: { scanPage, learnerPicks } };
