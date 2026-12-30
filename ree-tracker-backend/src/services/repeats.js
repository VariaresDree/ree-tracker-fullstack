// src/services/repeats.js
//
// Repeated questions (Admin › Question bank › Fix › Questions to check,
// 2026-12-26): finds the spare copies of a question (engine/repeats.js) and
// merges them into the one that stays. services/keyCheck.js keeps the findings
// and settles them.
//
// A spare is hidden, never deleted: past sittings, battles and reviews read it
// by id. `Question.mergedInto` names the copy that took its place, which also
// keeps it out of the review queue, where every other hidden question waits.

'use strict';

const { createHash } = require('node:crypto');
const prisma = require('../config/db');
const { Prisma } = require('@prisma/client');
const { NOTATION, LONE, THOUSANDS, STOP, WRAP, form, stemForm, readStem, sameQuestion, sameAsked, digitsOf, sameSums, surelySameSums, twoAnswers, findRepeats } = require('../engine/repeats');
const questionBankCache = require('./questionBankCache');
const { TX_OPTS } = require('../utils/txOpts');

const REASON = 'repeats-another';
const TWO_ANSWERS = 'two-answers';
// Past this many questions, a set of choices ("True ;; False") says nothing about the question.
const GROUP_MAX = 100;
const MERGE_CHUNK = 200;
const SEVERAL = /([0-9]+[^0-9]+){2}[0-9]/; // three numbers or more

/**
 * A choice, its typing set aside, as `form` does in JS. Swaps and a translate,
 * and a pattern only where there is a brace, a comma or a point: over 50,000 keys a
 * translate takes 0.4 s, a regexp 4.5 s. OFFSET 0 works out each step once.
 */
const SET_ASIDE = Prisma.raw(String.raw`E'−–$ \t\n\r\u00a0\u2009\u202f'`);
const swapped = (col) => NOTATION.reduce((sql, [from, to]) => Prisma.sql`replace(${sql}, ${from}, ${to})`, col);
const formSql = (col) => Prisma.sql`(
    SELECT lower(translate(CASE WHEN position('{' IN b."s") > 0 THEN replace(b."s", ${WRAP}, '{') ELSE translate(b."s", ${`${WRAP}}`}, '') END, ${SET_ASIDE}, '--'))
    FROM (SELECT CASE WHEN position('.' IN y."s") > 0 THEN regexp_replace(y."s", ${STOP}, '', 'g') ELSE y."s" END AS "s"
    FROM (SELECT CASE WHEN position(',' IN a."s") > 0 THEN regexp_replace(a."s", ${THOUSANDS}, '\\1', 'g') ELSE a."s" END AS "s"
          FROM (SELECT CASE WHEN position('{' IN z."s") > 0 THEN regexp_replace(z."s", ${LONE}, '\\1\\2', 'g') ELSE z."s" END AS "s"
                FROM (SELECT ${swapped(col)} AS "s" OFFSET 0) z OFFSET 0) a OFFSET 0) y OFFSET 0) b)`;
/** What two copies of a question share: their choices in any order, and the key. */
const sameSql = Prisma.sql`(SELECT md5(string_agg(o."c", '|' ORDER BY o."c" COLLATE "C"))
                    FROM (SELECT ${formSql(Prisma.sql`x."c"`)} AS "c" FROM unnest(q."options") AS x("c")) o)
                   || '>' || ${formSql(Prisma.sql`q."answer"`)}`;

/** A stem, set aside the same way: close enough to find the pairs `sameAsked` then judges. */
const stemSql = (col) => Prisma.sql`rtrim(${formSql(col)}, '?!:_')`;

/** `digitsOf` in SQL: close enough to find the pairs `sameSums` then judges. Written out, since an unnest took 7 s over the bank and this 1.3. */
const digitsSql = (col) => Prisma.sql`(SELECT concat_ws(',', ${Prisma.join([...'123456789'].map((d) => Prisma.sql`length(replace(t."s", ${d}, ''))`))})
    FROM (SELECT regexp_replace(translate(${col}, '¹²³⁴⁵⁶⁷⁸⁹₁₂₃₄₅₆₇₈₉', '123456789123456789'), '[^1-9]+', '', 'g') AS "s" OFFSET 0) t)`;

/**
 * The live questions that share subject and key with another, and the choices in
 * any order (`group`), the text (`asks`) or its digits (`sums`), the copy to keep first:
 * the most answered, then one in an assigned exam, then one with an
 * explanation, then the oldest. Grouped in Postgres, so about one question in
 * seven crosses the network, not the whole bank.
 */
function candidates() {
    return prisma.$queryRaw`
        WITH "live" AS (
            SELECT q."id", q."subject", q."text", q."answer", q."createdAt", q."fixedExplanation" IS NOT NULL AS "explained",
                   ${sameSql} AS "same", md5(${stemSql(Prisma.sql`q."text"`)} || '>' || ${formSql(Prisma.sql`q."answer"`)}) AS "said",
                   ${digitsSql(Prisma.sql`q."text"`)} || '>' || ${formSql(Prisma.sql`q."answer"`)} AS "digits"
            FROM "Question" q WHERE NOT q."isFlagged"
        ), "grouped" AS (
            SELECT *, COUNT(*) OVER (PARTITION BY "subject", "same") BETWEEN 2 AND ${GROUP_MAX} AS "shares",
                   COUNT(*) OVER (PARTITION BY "subject", "said") BETWEEN 2 AND ${GROUP_MAX} AS "echoes",
                   COUNT(*) OVER (PARTITION BY "subject", "digits") BETWEEN 2 AND ${GROUP_MAX} AND "text" ~ ${SEVERAL.source} AS "adds" FROM "live"
        ), "used" AS (SELECT DISTINCT unnest("questionIds") AS "id" FROM "AssignedExam"),
        "tries" AS (SELECT "questionId", COUNT(*) AS "n" FROM "QuestionAttempt" GROUP BY 1)
        SELECT g."id", g."text", g."answer",
               CASE WHEN g."shares" THEN md5(g."subject" || chr(31) || g."same") END AS "group",
               CASE WHEN g."echoes" THEN g."subject" || g."said" END AS "asks",
               CASE WHEN g."adds" THEN md5(g."subject" || g."digits") END AS "sums"
        FROM "grouped" g
        LEFT JOIN "used" u ON u."id" = g."id"
        LEFT JOIN "tries" t ON t."questionId" = g."id"
        WHERE g."shares" OR g."echoes" OR g."adds"
        ORDER BY COALESCE(t."n", 0) DESC, (u."id" IS NOT NULL) DESC, g."explained" DESC, g."createdAt", g."id"`;
}

/** `sameSql` in JS. */
const sameKey = (q) => {
    const [choices, key] = [q.options.map(form).sort().join('|'), form(q.answer)];
    return `${createHash('md5').update(choices).digest('hex')}>${key}`;
};

const groupsOf = (rows, key) => {
    const groups = new Map();
    for (const r of rows) if (r[key]) groups.set(r[key], [...(groups.get(r[key]) || []), r]);
    return [...groups.values()];
};

/** Every spare copy in the live bank: [{ id, keep, kind: 'exact' | 'alike', otherChoices? }]. */
async function findSpares() {
    const rows = await candidates();
    const spares = groupsOf(rows, 'group').flatMap(findRepeats);
    // The same text and key with other wrong choices. A copy another already
    // merges into stays put this time, so no pair names a spare as its keeper.
    const gone = new Set(spares.map((s) => s.id));
    const keeps = new Set(spares.map((s) => s.keep));
    const pair = (id, keep, kind) => { spares.push({ id, keep, kind, otherChoices: true }); gone.add(id); keeps.add(keep); };
    const left = (group) => group.filter((r) => !gone.has(r.id)).sort((a, b) => keeps.has(b.id) - keeps.has(a.id));
    for (const group of groupsOf(rows, 'asks')) {
        const [keep, ...rest] = left(group);
        for (const r of rest) if (!keeps.has(r.id) && sameAsked(keep, r)) pair(r.id, keep.id, 'exact');
    }
    // One problem in other words, with other wrong choices.
    for (const group of groupsOf(rows, 'sums')) {
        const kept = [];
        for (const { id, text, answer } of left(group)) {
            const q = { id, answer, stem: readStem(text) };
            const match = keeps.has(id) ? null : kept.map((k) => [k.id, sameSums(k, q)]).filter(([, kind]) => kind).sort((a, b) => (b[1] === 'exact') - (a[1] === 'exact'))[0];
            if (match) pair(id, ...match); else kept.push(q);
        }
    }
    return spares;
}

/**
 * Live questions that may be one question with two keys: a group shares its
 * subject, two choices that are each the key of one of them, and the digits of
 * the stem in order. Grouped in Postgres (3 s), so about 3,300 rows cross the network.
 */
function rivals() {
    return prisma.$queryRaw`
        WITH "live" AS MATERIALIZED (
            SELECT "id", "subject", "options", ${formSql(Prisma.sql`"answer"`)} COLLATE "C" AS "key" FROM "Question" WHERE NOT "isFlagged"
        ), "pairs" AS MATERIALIZED (
            SELECT l."id", l."key", md5(concat_ws(chr(31), l."subject", LEAST(l."key", o."c"), GREATEST(l."key", o."c"))) AS "pair"
            FROM "live" l CROSS JOIN LATERAL (SELECT DISTINCT ${formSql(Prisma.sql`x."c"`)} COLLATE "C" AS "c" FROM unnest(l."options") AS x("c")) o
            WHERE o."c" <> l."key"
        ), "split" AS (
            SELECT p."id", p."key", p."pair" || regexp_replace(translate(q."text", '⁰¹²³⁴⁵⁶⁷⁸⁹₀₁₂₃₄₅₆₇₈₉', '01234567890123456789'), '[^0-9]', '', 'g') AS "group"
            FROM (SELECT "pair" FROM "pairs" GROUP BY 1 HAVING MIN("key") <> MAX("key")) r
            JOIN "pairs" p ON p."pair" = r."pair" JOIN "Question" q ON q."id" = p."id"
        ), "near" AS (
            SELECT "group" FROM "split" GROUP BY 1 HAVING MIN("key") <> MAX("key") AND COUNT(*) <= ${GROUP_MAX}
        )
        SELECT q."id", q."text", q."options", q."answer", s."groups"
        FROM (SELECT "id", array_agg(md5("group")) AS "groups" FROM "split" JOIN "near" USING ("group") GROUP BY 1) s
        JOIN "Question" q ON q."id" = s."id"
        ORDER BY q."createdAt", q."id"`;
}

/** Every live question an older one contradicts: the same question with another key. [{ id, other }]. */
async function findTwoAnswers() {
    const groups = new Map();
    for (const r of await rivals()) for (const g of r.groups) groups.set(g, [...(groups.get(g) || []), r]);
    const found = new Map();
    for (const rows of groups.values()) {
        rows.forEach((r, i) => {
            const other = found.has(r.id) ? null : rows.slice(0, i).find((o) => twoAnswers(o, r));
            if (other) found.set(r.id, { id: r.id, other: other.id });
        });
    }
    return [...found.values()];
}

const choicesForm = (q) => `${q.options.map(form).sort().join('|')}>${form(q.answer)}`;

/**
 * For each question about to come in ({ subject, text, options, answer }), the
 * one that already asks it, or null: { text } with its `id` in the live bank,
 * its `index` earlier in the same list, or neither in the review queue, and
 * `otherChoices` when only the text and the key match, or the numbers, the key
 * and nearly all the words. Only rows with one of these keys are compared, and
 * only those with the same choices, text or digits cross the network.
 */
async function alreadyAsked(items) {
    if (!items.length) return [];
    const rows = await prisma.$queryRaw`
        WITH q AS (
            SELECT "id", "subject", "text", "options", "answer" FROM "Question" WHERE NOT "isFlagged"
            UNION ALL
            SELECT NULL, "subject", "text", "options", "answer" FROM "QuestionPendingReview" WHERE "status" = 'PENDING'
        ), "near" AS MATERIALIZED (
            SELECT * FROM q WHERE ${formSql(Prisma.sql`q."answer"`)} = ANY(${[...new Set(items.map((i) => form(i.answer)))]}::text[])
        )
        SELECT q."id", q."subject", q."text", q."options", q."answer" FROM "near" q
        WHERE ${sameSql} = ANY(${[...new Set(items.map(sameKey))]}::text[])
           OR ${digitsSql(Prisma.sql`q."text"`)} = ANY(${[...new Set(items.filter((i) => SEVERAL.test(i.text)).map((i) => digitsOf(i.text)))]}::text[])
           OR ${stemSql(Prisma.sql`q."text"`)} = ANY(${[...new Set(items.map((i) => form(i.text).replace(/[?!:_]+$/, '')))]}::text[])
        ORDER BY q."id" NULLS LAST`;
    const known = new Map();
    const keyOf = (q) => `${q.subject}|${choicesForm(q)}`;
    const saidOf = (q) => `${q.subject}>${stemForm(q.text)}>${form(q.answer)}`;
    const sumsOf = (q) => `${q.subject}#${digitsOf(q.text)}#${form(q.answer)}`;
    const put = (key, q) => known.set(key, [...(known.get(key) || []), q]);
    const add = (q) => {
        const seen = { id: q.id, index: q.index, text: q.text, answer: q.answer, stem: readStem(q.text) };
        put(keyOf(q), seen);
        put(saidOf(q), seen);
        put(sumsOf(q), seen);
    };
    rows.forEach(add);
    return items.map((item, index) => {
        // Choices this common ("True ;; False") say nothing about the question.
        const near = known.get(keyOf(item)) || [];
        const stem = readStem(item.text);
        const alike = near.length < GROUP_MAX ? near.filter((k) => sameQuestion(k.stem, stem)) : [];
        const match = alike.find((k) => sameQuestion(k.stem, stem) === 'exact') ?? alike[0];
        if (match) return { id: match.id ?? undefined, index: match.index, text: match.text };
        const said = (known.get(saidOf(item)) || []).find((k) => sameAsked(k, item))
            ?? (known.get(sumsOf(item)) || []).find((k) => surelySameSums(k, { ...item, stem }));
        if (said) return { id: said.id ?? undefined, index: said.index, text: said.text, otherChoices: true };
        add({ ...item, id: undefined, index });
        return null;
    });
}

/** `ids` as an exam holds them once `keepOf` (spare → kept) has merged: in place, and each question once. */
const mergedIds = (ids, keepOf) => [...new Set(ids.map((id) => keepOf.get(id) ?? id))];

/**
 * Merges each { id, keep }: the kept copy takes the spare's place in every
 * assigned exam, learners' bookmarks, review cards and mistake tags move to it
 * (unless they have one there already), and the spare is hidden. A pair that
 * changed since it was found is left alone and named in `stale`.
 * @returns {Promise<{ merged: string[], stale: string[], exams: number }>}
 */
async function mergeSpares(pairs) {
    const merged = [];
    const stale = [];
    const examIds = new Set();
    for (let i = 0; i < pairs.length; i += MERGE_CHUNK) {
        const chunk = pairs.slice(i, i + MERGE_CHUNK);
        await prisma.$transaction(async (tx) => {
            const rows = await tx.question.findMany({
                where: { id: { in: [...new Set(chunk.flatMap((p) => [p.id, p.keep]))] }, isFlagged: false },
                select: { id: true, subject: true, text: true, options: true, answer: true },
            });
            const byId = new Map(rows.map((r) => [r.id, r]));
            const spares = new Set(chunk.map((p) => p.id));
            const ok = chunk.filter(({ id, keep }) => {
                const [a, b] = [byId.get(id), byId.get(keep)];
                const same = a && b && id !== keep && !spares.has(keep) && a.subject === b.subject
                    && (sameAsked(a, b) || sameSums(a, b) || (choicesForm(a) === choicesForm(b) && sameQuestion(readStem(b.text), readStem(a.text))));
                if (!same) stale.push(id);
                return same;
            });
            if (!ok.length) return;
            const ids = ok.map((p) => p.id);
            const keeps = ok.map((p) => p.keep);
            const keepOf = new Map(ok.map((p) => [p.id, p.keep]));

            const exams = await tx.assignedExam.findMany({ where: { questionIds: { hasSome: ids } }, select: { id: true, questionIds: true } });
            if (exams.length) {
                const next = JSON.stringify(Object.fromEntries(exams.map((e) => [e.id, mergedIds(e.questionIds, keepOf)])));
                await tx.$executeRaw`
                    UPDATE "AssignedExam" AS e
                    SET "questionIds" = ARRAY(SELECT x."id" FROM jsonb_array_elements_text(v."value") WITH ORDINALITY AS x("id", "at") ORDER BY x."at"), "updatedAt" = now()
                    FROM jsonb_each(${next}::jsonb) AS v WHERE e."id" = v."key"`;
                exams.forEach((e) => examIds.add(e.id));
            }

            for (const model of [tx.bookmark, tx.sRSCard, tx.mistakeTag]) {
                const mine = await model.findMany({ where: { questionId: { in: ids } }, select: { id: true, userId: true, questionId: true } });
                if (!mine.length) continue;
                const there = await model.findMany({ where: { questionId: { in: keeps }, userId: { in: [...new Set(mine.map((r) => r.userId))] } }, select: { userId: true, questionId: true } });
                const taken = new Set(there.map((r) => `${r.userId}|${r.questionId}`));
                for (const r of mine) {
                    const keep = keepOf.get(r.questionId);
                    if (taken.has(`${r.userId}|${keep}`)) continue;
                    taken.add(`${r.userId}|${keep}`);
                    await model.update({ where: { id: r.id }, data: { questionId: keep } });
                }
            }

            await tx.$executeRaw`
                UPDATE "Question" AS q SET "isFlagged" = true, "mergedInto" = p."keep"
                FROM unnest(${ids}::text[], ${keeps}::text[]) AS p("id", "keep") WHERE q."id" = p."id"`;
            // A copy merged into one of these spares earlier follows it to the kept one.
            await tx.$executeRaw`
                UPDATE "Question" AS q SET "mergedInto" = p."keep"
                FROM unnest(${ids}::text[], ${keeps}::text[]) AS p("id", "keep") WHERE q."mergedInto" = p."id"`;
            merged.push(...ids);
        }, TX_OPTS);
    }
    if (merged.length) questionBankCache.invalidateAll();
    return { merged, stale, exams: examIds.size };
}

module.exports = { formSql, digitsSql, REASON, TWO_ANSWERS, findTwoAnswers, findSpares, alreadyAsked, mergeSpares, mergedIds };
