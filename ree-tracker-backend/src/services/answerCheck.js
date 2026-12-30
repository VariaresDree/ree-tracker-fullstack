// src/services/answerCheck.js
//
// Admin › Question bank › Fix: the in-app AI answers live questions nobody has
// checked, a few batches an hour (2026-12-29). 24,015 of 51,850 were waiting,
// and the only way through was "Fix questions with another AI": 25 at a time,
// copied out and pasted back by hand, about 960 rounds.
//
// The AI answers each question without being told the key. Where it picks the
// key, the question is marked checked. Where it doesn't, it is asked again with
// the question's own solution in front of it, since a first answer is wrong more
// often than a key is; only one it still disagrees with is listed in Questions to
// check, with the explanation it would write; one in words goes to another model
// first. Nothing about a question changes until the admin says so.
//
// The riskiest go first: written or pasted by an AI, where a hand count on
// 2026-12-28 found about 1 in 15 wrong against 1 in 150 for the review packs.
// Off unless the `answer-check` switch is on. It runs after the hourly tagging,
// and shares the free AI with learners, so it goes slowly: a pause between
// batches, a longer one when the AI is busy. Its first two runs gave up at the
// first busy model, with 32 questions checked in two hours.

'use strict';

const { Prisma } = require('@prisma/client');
const { hasUnbalancedMath } = require('@ree/shared');
const { parseModelJson } = require('@ree/shared/modelJson');
const prisma = require('../config/db');
const logger = require('../utils/logger');
const { isFlagEnabled } = require('./featureFlags');
const { runTask, AiUnavailableError } = require('./ai/aiRouter');
const { AI_DISAGREES, answerLine, normMath, containsMath, explanationNamesOther } = require('../engine/keyCheck');
const { HASH_SQL } = require('../utils/questionHash');

const FLAG = 'answer-check';
// The second round (2026-12-30): 14,844 calculations an AI wrote were marked by
// pasting them to another AI, which could see the key. Of 1,337 like them that
// this check answered without it, 56 drew a doubt, and most of those were wrong.
const AGAIN_FLAG = 'answer-recheck';
const FIRST_RUN = new Date('2026-12-29T04:00:00Z'); // before it, nothing was checked without the key
const JOB = 'answer-check';
const TASK = 'check'; // patient: nobody waits for the hourly run (config/aiModels)
const BATCHES_PER_RUN = 20; // RUN_MS ends most runs first: the first ten took 5 minutes
// The free server sleeps 15 minutes after its last request, and a batch can take almost 7.
const RUN_MS = 8 * 60_000;
const PAUSE_MS = 15_000;
const BUSY_MS = 60_000;
const BUSY_TRIES = 3;
// A calculation has to be worked out in full; one in words is a short answer.
const SIZE = { calculation: 5, conceptual: 20 };
// With the first two asks inside this, a third still ends before the 4 minutes the admin's screen waits.
const THIRD_ASK_MS = 2 * 60_000;
const LETTERS = 'ABCDEF';

const JSON_RULE = 'Return one JSON object and nothing else. Inside its strings, write every LaTeX backslash twice (\\\\frac).';
const SYSTEM = `You are checking questions for the Philippine Registered Electrical Engineer board exam. Work each one out yourself, carefully, before you look at its choices, and answer exactly what is asked: a line value is not a phase value, and a fault current is not a sequence current. If no choice is right, say so; never pick the nearest one unless it differs only by rounding. ${JSON_RULE}`;

const listOf = (q, i) => `${i + 1}. ${q.text}\n${q.options.map((o, j) => `   ${LETTERS[j]}. ${o}`).join('\n')}`;

/** The first ask: the questions and their choices, and not a word about the key. */
const askPrompt = (items) => `${items.map(listOf).join('\n\n')}

Answer all ${items.length}:
{"items": [{"n": 1, "value": "your own answer, with its unit, before looking at the choices", "choice": "the letter of the right choice, or none", "issue": "empty, or one short sentence if two choices are right or the question can't be answered as written"}]}`;

/** The second: the same question with the bank's answer and solution, for the ones the first didn't agree with. */
const judgePrompt = (items) => `Each question below has an answer in our bank, and another reviewer disagreed with it. Either may be wrong. Work the question out again from the start, then read the bank's solution and decide.

${items.map(({ q, value, issue }, i) => `${listOf(q, i)}
   The bank's answer: ${LETTERS[q.options.indexOf(q.answer)]}. Its solution:
   """${String(q.fixedExplanation || 'none').slice(0, 1500)}"""
   The reviewer's answer: ${value || 'none of these'}${issue ? ` (${issue})` : ''}`).join('\n\n')}

Decide all ${items.length}:
{"items": [{"n": 1, "explanation": "the solution you end on, with no second thoughts in it: **Key idea:** one sentence, a blank line, **Solution:** numbered steps with the numbers put in, a blank line, **Answer:** the right choice's text. Math between single $ signs. Name choices by their text, never by letter. If the bank's answer is right, only: the bank is right", "choice": "the letter of the choice your explanation ends on, or none"}]}`;

// Asked to leave it empty, a model may say so in words.
const NO_ISSUE = /^(?:empty|none|no issues?|n\/?a|null|-)?\.?$/i;

// "**Answer:** A. 34.3 kV": a learner's choices are in another order, so a letter there misleads.
const ANSWER_LETTER = /(\*\*Answer:?\*\*:?\s*)\(?[A-F][.):]\s+/g;

/** { n → { choice: an index, -1 for none, null when it can't be read; ... } } */
function readItems(value, count) {
    const out = new Map();
    // Asked for { items }, a model may send the bare list or name it something else.
    const list = [value, value?.items, ...Object.values(value ?? {})].find(Array.isArray) ?? [];
    const unnumbered = list.length === count && list.every((it) => it?.n === undefined);
    for (const [i, it] of list.entries()) {
        const n = unnumbered ? i + 1 : Number(it?.n);
        if (!Number.isInteger(n) || n < 1 || n > count || out.has(n)) continue;
        const word = String(it.choice ?? '').trim();
        const letter = /^\(?([A-F])\b/i.exec(word)?.[1]?.toUpperCase();
        const text = (v, max) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
        out.set(n, {
            choice: /^none\b/i.test(word) ? -1 : letter ? LETTERS.indexOf(letter) : null,
            value: text(it.value, 200), issue: text(it.issue, 300).replace(NO_ISSUE, ''), explanation: text(it.explanation, 6000).replace(ANSWER_LETTER, '$1'),
        });
    }
    return out;
}

/** A learner has answered it: a wrong key there has already misled someone. */
const SEEN = Prisma.sql`(q."id" IN (SELECT a."questionId" FROM "QuestionAttempt" a JOIN "User" u ON u."id" = a."userId" AND u."role" = 'USER'))`;
/** Marked before this check began, written by an AI, and with numbers to get wrong or answered by a learner. */
const OLDER = Prisma.sql`(q."qualityCheckedAt" < ${FIRST_RUN} AND q."source" IN ('ai', 'external_ai', 'web') AND (q."type" = 'calculation' OR ${SEEN}))`;
/** Live, not checked (or, `again`, one of the older), not already listed, and readable without a picture. */
const waiting = (again) => Prisma.sql`
    q."isFlagged" = false AND (q."qualityCheckedAt" IS NULL${again ? Prisma.sql` OR ${OLDER}` : Prisma.empty}) AND q."answer" = ANY(q."options")
    AND position('![' in q."text" || array_to_string(q."options", ' ')) = 0
    AND NOT EXISTS (SELECT 1 FROM "QuestionCheck" c WHERE c."questionId" = q."id" AND c."reason" = ${AI_DISAGREES} AND c."resolvedAt" IS NULL)`;
const RISK = Prisma.sql`(q."qualityCheckedAt" IS NULL) DESC, ${SEEN} DESC, (q."source" IN ('ai', 'external_ai')) DESC`;

/** The next batch, all of one type, the unchecked before the older, those learners have answered first, then the riskiest. At random within that, so one the AI keeps skipping can't hold up the rest. */
async function nextBatch(again = false) {
    const [first] = await prisma.$queryRaw`SELECT q."type", q."source" IN ('ai', 'external_ai') AS "risky" FROM "Question" q WHERE ${waiting(again)} ORDER BY ${RISK}, random() LIMIT 1`;
    if (!first) return [];
    const calculation = first.type === 'calculation';
    return prisma.$queryRaw`
        SELECT q."id", q."type", q."text", q."options", q."answer", q."fixedExplanation", ${HASH_SQL('q')} AS "hash"
        FROM "Question" q
        WHERE ${waiting(again)} AND (q."type" = 'calculation') = ${calculation}
        ORDER BY ${RISK}, random()
        LIMIT ${calculation ? SIZE.calculation : SIZE.conceptual}`;
}

async function ask(contents, count, { run, task, avoid }) {
    const res = await run({ task, contents, system: SYSTEM, json: true, temperature: 0, ...(avoid && { avoid }) }, { logger });
    const parsed = parseModelJson(res.text);
    if (!parsed.ok) throw new Error(`The AI's reply wasn't JSON (${parsed.message}).`);
    const read = readItems(parsed.value, count);
    if (!read.size) throw new Error(`The AI answered none of ${count} questions.`);
    read.model = res.model;
    return read;
}

/**
 * The choice a reply stands for: null for none of them. Its letter, unless its
 * own working ends on another choice: the first question ever listed was one whose
 * working ended on the bank's answer, under the letter of a wrong one.
 */
function argued(q, { choice, explanation }) {
    // What the prompt asks it to write when it agrees; one wrote it beside a wrong letter.
    if (/^\W*the bank is right\b/i.test(explanation)) return q.answer;
    const option = q.options[choice] ?? null;
    const line = answerLine(explanation);
    if (option === null || !line || containsMath(normMath(line), normMath(option))) return option;
    if (containsMath(normMath(line), normMath(q.answer))) return q.answer;
    return explanationNamesOther({ options: q.options, answer: q.answer, fixedExplanation: explanation }) ?? option;
}

const THINKS_ALOUD = /\b(?:wait,|hmm|let(?:['’]s| us| me) re-?(?:check|calculate|compute|do|examine|evaluate|consider))/i;
/** The AI's explanation, if it can be shown: it ends on the choice it argues for, its math closes, and it doesn't change its mind on the way. */
function usable(explanation, option) {
    if (!explanation || !option || THINKS_ALOUD.test(explanation)) return null;
    const text = answerLine(explanation) ? explanation : `${explanation}\n\n**Answer:** ${option}`;
    return hasUnbalancedMath(text) ? null : text;
}

/** One batch: { asked, checked, listed }. A question the AI skipped is left for another run. */
async function checkBatch(items, { run = runTask, task = TASK } = {}) {
    const started = Date.now();
    const first = await ask(askPrompt(items), items.length, { run, task });
    const agreed = [];
    const doubted = [];
    items.forEach((q, i) => {
        const a = first.get(i + 1);
        if (!a || a.choice === null) return;
        if (q.options[a.choice] === q.answer && !a.issue) agreed.push(q);
        else doubted.push({ q, value: a.value || q.options[a.choice], issue: a.issue });
    });
    let listed = [];
    let cleared = 0;
    let stopped = null;
    if (doubted.length) {
        try {
            const second = await ask(judgePrompt(doubted), doubted.length, { run, task });
            doubted.forEach(({ q, issue, value }, i) => {
                const a = second.get(i + 1);
                if (!a || a.choice === null) return;
                const option = argued(q, a);
                if (option === q.answer) agreed.push(q);
                else listed.push({ q, detail: { option, explanation: usable(a.explanation, option), ...(issue && { issue }), ...(!option && value && { value }) } });
            });
            // One in words is a matter of knowing, and a model that is wrong stays wrong when asked again: of the
            // first 24 listed, 22 keys were right. Another model that gives the key unprompted settles it.
            const words = listed.filter(({ q }) => q.type === 'conceptual');
            if (words.length && Date.now() - started < THIRD_ASK_MS) {
                const other = await ask(askPrompt(words.map(({ q }) => q)), words.length, { run, task, avoid: [first.model, second.model].filter(Boolean) })
                    .catch((error) => { logger.warn('Answer check: no third opinion', { error: error.message }); return new Map(); });
                const right = new Set(words.map(({ q }) => q).filter((q, i) => { const a = other.get(i + 1); return a && !a.issue && q.options[a.choice] === q.answer; }));
                agreed.push(...right);
                listed = listed.filter(({ q }) => !right.has(q));
                cleared = right.size;
            }
        } catch (error) { stopped = error; } // what the first ask settled is still kept
    }
    const now = new Date();
    // By hash too: one edited while the AI was thinking isn't the one it answered.
    const checked = agreed.length ? await prisma.$executeRaw`
        UPDATE "Question" q SET "qualityCheckedAt" = ${now}
        WHERE q."id" = ANY(${agreed.map((q) => q.id)}::text[]) AND ${HASH_SQL('q')} = ANY(${agreed.map((q) => q.hash)}::text[])` : 0;
    for (const { q, detail } of listed) {
        const data = { detail, contentHash: q.hash, resolvedAt: null, resolution: null, resolvedBy: null };
        await prisma.questionCheck.upsert({
            where: { questionId_reason: { questionId: q.id, reason: AI_DISAGREES } },
            create: { questionId: q.id, reason: AI_DISAGREES, ...data },
            update: { ...data, createdAt: now },
        });
    }
    if (stopped) throw Object.assign(stopped, { partial: { asked: items.length, checked, listed: 0 } });
    return { asked: items.length, checked, listed: listed.length, ...(cleared && { cleared }) };
}

/** Takes away the cards of questions corrected since: they argue against a version that is gone, and keep the new one from being checked. */
const closeStale = () => prisma.$executeRaw`
    UPDATE "QuestionCheck" c SET "resolvedAt" = now(), "resolution" = 'gone' FROM "Question" q
    WHERE q."id" = c."questionId" AND c."reason" = ${AI_DISAGREES} AND c."resolvedAt" IS NULL AND c."contentHash" <> ${HASH_SQL('q')}`;

let running = false;
const sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms).unref(); });

/**
 * Up to `batches` batches in RUN_MS. A busy AI is waited for, BUSY_TRIES times in
 * a row at most. `force`: the admin pressed the button, so the switch doesn't
 * matter; with another `task` than the hourly one, someone waits, so the first
 * failure ends it. Never throws.
 */
async function runAnswerCheck({ batches = BATCHES_PER_RUN, force = false, task = TASK, run = runTask, pause = sleep, now = Date.now } = {}) {
    if (running) return { skipped: 'running' };
    if (!force && !(await isFlagEnabled(FLAG).catch(() => false))) return { skipped: 'off' };
    running = true;
    const again = await isFlagEnabled(AGAIN_FLAG).catch(() => false);
    const out = { batches: 0, asked: 0, checked: 0, listed: 0, cleared: 0, done: false };
    const add = (r) => { out.asked += r.asked; out.checked += r.checked; out.listed += r.listed; out.cleared += r.cleared || 0; };
    const until = now() + RUN_MS;
    const tries = task === TASK ? BUSY_TRIES : 1;
    let failures = 0;
    try {
        await closeStale();
        for (;;) {
            const items = await nextBatch(again);
            if (!items.length) { out.done = true; break; }
            try {
                add(await checkBatch(items, { run, task }));
                out.batches += 1;
                failures = 0;
            } catch (error) {
                if (error.partial) add(error.partial);
                failures += 1;
                logger.warn('Answer check batch failed', { error: error.message, failures });
                if (failures >= tries || now() >= until) throw error;
            }
            if (out.batches >= batches || now() >= until) break;
            await pause(failures ? BUSY_MS : PAUSE_MS);
        }
    } catch (error) {
        out.stopped = error instanceof AiUnavailableError ? error.reason || 'unavailable' : 'error';
        if (out.stopped === 'error') out.error = String(error.message || error).slice(0, 200);
    } finally {
        running = false;
    }
    logger.info('Answer check run', out);
    return out;
}

/** The switch, the last run, and how far each subject has got. */
async function answerCheckStatus() {
    const [enabled, again, subjects, lastRun] = await Promise.all([
        isFlagEnabled(FLAG).catch(() => false),
        isFlagEnabled(AGAIN_FLAG).catch(() => false),
        prisma.$queryRaw`
            SELECT q."subject", COUNT(*)::int AS "total",
                   COUNT(q."qualityCheckedAt")::int AS "checked",
                   (COUNT(*) FILTER (WHERE ${OLDER}))::int AS "older",
                   (COUNT(*) FILTER (WHERE ${OLDER} AND ${SEEN}))::int AS "seen"
            FROM "Question" q WHERE q."isFlagged" = false GROUP BY q."subject" ORDER BY COUNT(*) DESC`,
        prisma.jobRun.findFirst({ where: { job: JOB }, orderBy: { startedAt: 'desc' }, select: { startedAt: true, ok: true, summary: true } }),
    ]);
    const sum = (key) => subjects.reduce((n, s) => n + (s[key] || 0), 0);
    return { enabled, running, lastRun, subjects, again: { enabled: again, left: sum('older'), seen: sum('seen') } };
}

module.exports = { JOB, FLAG, runAnswerCheck, answerCheckStatus, __test: { askPrompt, judgePrompt, readItems, usable, nextBatch, checkBatch } };
