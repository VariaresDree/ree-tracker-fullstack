#!/usr/bin/env node
/*
 * Before and after for the forecast (v2-prc against v3-first-tries), for the
 * owner to approve. Reads a file, not the database, and runs the app's own code.
 *
 *   node scripts/forecastPreview.js ../.coachg/forecast-rows.json
 *
 * It writes forecast-preview.md beside the input. Both hold learners' names and
 * results: keep them in .coachg/, which git ignores. Never commit them.
 *
 * The input is the one value this read-only query returns:
 *
 *   WITH g AS (
 *     SELECT qa."userId" u, qa."id", qa."subject" s, qa."isCorrect"::int c, q."difficulty" d,
 *            DENSE_RANK() OVER (ORDER BY qa."questionId") q,
 *            FLOOR(EXTRACT(epoch FROM COALESCE(qa."answeredAt", qa."createdAt")) / 60) m
 *     FROM "QuestionAttempt" qa JOIN "Question" q ON q."id" = qa."questionId"
 *     WHERE qa."serverGraded" = true OR (qa."selectedAnswer" IS NOT NULL AND qa."selectedAnswer" <> '')
 *   )
 *   SELECT json_build_object(
 *     'exportedAt', now(),
 *     'bank', (SELECT json_agg(b) FROM (
 *       SELECT "subject", "irtA", "irtB", "irtC", "difficulty", COUNT(*)::int AS "n"
 *       FROM "Question" WHERE "isFlagged" = false GROUP BY 1, 2, 3, 4, 5) b),
 *     'learners', (SELECT json_agg(json_build_object(
 *       'name', COALESCE(us."displayName", LEFT(us."id", 6)), 'theta', us."thetaRating", 'se', us."standardError",
 *       'abilities', (SELECT json_object_agg("subject", json_build_object('theta', "theta", 'se', "se"))
 *                     FROM "UserAbility" WHERE "userId" = us."id"),
 *       'rows', (SELECT json_agg(json_build_array(q, s, m, c, d) ORDER BY m, "id") FROM g WHERE u = us."id")))
 *       FROM "User" us WHERE EXISTS (SELECT 1 FROM "QuestionAttempt" x WHERE x."userId" = us."id")))
 */

'use strict';

const fs = require('fs');
const path = require('path');
const { normalizeSubject, DEFAULT_SYLLABUS_WEIGHTS, normalizeWeights } = require('@ree/shared');
const { itemParams, p3pl, updateTheta, PRIOR_SE } = require('../src/engine/irt');
const { buildForecast, buildTccGrid, forecastItemParams, tccAt, SUBJECTS } = require('../src/engine/forecast');
const { forecastAbility } = require('../src/services/forecastAbility');
const { buildForms } = require('../src/services/referenceFormCache');
const { manilaDateOf } = require('../src/utils/manilaDate');

// A day is predicted once this many first answers came before it, and its error
// counts once the day itself has this many: fewer is mostly luck.
const MIN_HISTORY = 30;
const MIN_DAY = 20;
// One fixed paper for both methods, close to every subject's bank, so the
// projected score moves only when the ability does.
const PAPER = [[1, 22], [2, 63], [3, 15]];
const paperCurve = (params) => buildTccGrid(PAPER.map(([difficulty, n]) => ({ ...params({ difficulty }), n })));

const TARGETS = { logLoss: 0.67, averageError: 11.5, movement: 3 };

/** The export's compact row → the shape rankScores.firstTries returns. */
const toRow = ([questionId, subject, minutes, correct, difficulty]) => ({
    questionId, subject: normalizeSubject(subject), isCorrect: !!correct, at: new Date(minutes * 60000),
    irtA: null, irtB: null, irtC: null, calibrationN: 0, difficulty,
});
const rowsOf = (learner) => (learner.rows || []).map(toRow).sort((a, b) => a.at - b.at);

/**
 * How well a method did over predicted days.
 * @param {Array<{ who:string, answers:Array<{p:number, correct:boolean}>, projected:number }>} days
 *   in order for each `who`
 */
function score(days) {
    let surprise = 0;
    let answers = 0;
    let error = 0;
    let errorDays = 0;
    let moved = 0;
    let moves = 0;
    const last = new Map();
    for (const day of days) {
        let expected = 0;
        let right = 0;
        for (const { p, correct } of day.answers) {
            surprise -= Math.log(correct ? p : 1 - p);
            expected += p;
            right += correct ? 1 : 0;
        }
        const n = day.answers.length;
        answers += n;
        if (n >= MIN_DAY) {
            error += (100 * Math.abs(expected - right)) / n;
            errorDays += 1;
        }
        if (last.has(day.who)) {
            moved += Math.abs(day.projected - last.get(day.who));
            moves += 1;
        }
        last.set(day.who, day.projected);
    }
    return { logLoss: surprise / answers, averageError: error / errorDays, movement: moved / moves, answers, errorDays };
}

/**
 * Predict each learner's study days, subject by subject, from earlier answers
 * only: the old way (every answer, repeats too, folded in save by save) and the
 * new one. The export has no save ids, so answers in the same minute count as
 * one save, which lands closest to the abilities actually stored.
 */
function replay(learners) {
    const before = [];
    const after = [];
    const papers = { before: paperCurve(itemParams), after: paperCurve(forecastItemParams) };
    const flat = Object.fromEntries(SUBJECTS.map((s) => [s, 1 / SUBJECTS.length]));
    learners.forEach((learner, index) => {
        const rows = rowsOf(learner);
        for (const subject of SUBJECTS) {
            const mine = rows.filter((r) => r.subject === subject);
            const who = `${index}|${subject}`;
            const seen = new Set();
            let running = { theta: 0, se: PRIOR_SE };
            for (let i = 0; i < mine.length;) {
                const date = manilaDateOf(mine[i].at);
                const today = [];
                const first = [];
                const known = seen.size;
                for (; i < mine.length && manilaDateOf(mine[i].at) === date; i += 1) {
                    today.push(mine[i]);
                    if (!seen.has(mine[i].questionId)) first.push(mine[i]);
                    seen.add(mine[i].questionId);
                }
                if (known >= MIN_HISTORY && first.length > 0) {
                    const earlier = mine.slice(0, i - today.length);
                    const now = forecastAbility(earlier, today[0].at, flat).subjects[subject].theta;
                    const day = (theta, params, paper) => ({
                        who,
                        projected: 100 * tccAt(paper, theta),
                        answers: first.map((r) => ({ p: p3pl(theta, params(r)), correct: r.isCorrect })),
                    });
                    before.push(day(running.theta, itemParams, papers.before));
                    after.push(day(now, forecastItemParams, papers.after));
                }
                const saves = new Map();
                for (const r of today) {
                    const pair = { item: itemParams(r), correct: r.isCorrect };
                    const minute = r.at.getTime();
                    if (saves.has(minute)) saves.get(minute).push(pair);
                    else saves.set(minute, [pair]);
                }
                for (const pairs of saves.values()) running = updateTheta(running, pairs);
            }
        }
    });
    return { before, after };
}

const view = (forecast) => ({
    pass: 100 * forecast.passProbability,
    average: forecast.subjectForecasts.projectedGWA.mean,
    subjects: forecast.subjectForecasts.subjects,
    leverage: forecast.subjectForecasts.bindingSubject,
});

/** One learner's forecast as it is today, and as it would be. */
function compare(learner, bank, weights, now) {
    const stored = {};
    for (const [subject, ability] of Object.entries(learner.abilities || {})) stored[normalizeSubject(subject)] = ability;
    const next = forecastAbility(rowsOf(learner), now, weights);
    return {
        name: learner.name,
        before: view(buildForecast({
            ability: { theta: learner.theta, se: learner.se }, subjectAbilities: stored, tccBySubject: buildForms(bank), weights,
        })),
        after: view(buildForecast({
            ability: next.ability, subjectAbilities: next.subjects, tccBySubject: buildForms(bank, forecastItemParams), weights,
        })),
    };
}

const pct = (x) => `${Math.round(x)}%`;
const signed = (x) => `${x > 0 ? '+' : ''}${x.toFixed(1)}`;

function report({ exportedAt, bank, learners }, weights = normalizeWeights(DEFAULT_SYLLABUS_WEIGHTS)) {
    const now = new Date(exportedAt);
    const rows = learners.map((l) => compare(l, bank, weights, now)).sort((a, b) => b.after.pass - a.after.pass);
    const { before, after } = replay(learners);
    const [was, is] = [score(before), score(after)];
    const shifts = rows.map((r) => r.after.average - r.before.average).sort((a, b) => a - b);
    const goal = (name, key, digits, unit) => `| ${name} | ${was[key].toFixed(digits)}${unit} | ${is[key].toFixed(digits)}${unit} | ${TARGETS[key]}${unit} or lower | ${is[key] <= TARGETS[key] ? 'met' : '**missed**'} |`;
    const cell = (r, s) => `${pct(r.before.subjects[s].expected)} → ${pct(r.after.subjects[s].expected)}${r.after.subjects[s].answered === 0 ? ' \\*' : ''}`;
    // Which subject each predicted day was about (`who` ends in it).
    const evidence = SUBJECTS.map((s) => {
        const part = score(after.filter((d) => d.who.endsWith(`|${s}`)));
        return `${s} ${part.answers.toLocaleString('en')}${s === SUBJECTS[0] ? ' answers' : ''} on ${part.errorDays}${s === SUBJECTS[0] ? ` day${part.errorDays === 1 ? '' : 's'}` : ''}`;
    }).join(', ');
    const none = (s) => rows.filter((r) => r.after.subjects[s].answered === 0).length;
    return [
        '# Forecast: before and after', '',
        `Private: holds learners' names. Answers up to ${now.toISOString().slice(0, 16).replace('T', ' ')} UTC.`, '',
        '## Accuracy on the class\'s own history', '',
        `Each study day predicted from earlier answers only: ${is.answers.toLocaleString('en')} first answers, error measured on the ${is.errorDays} days with ${MIN_DAY} or more.`, '',
        '| Measure | Before | After | Target | |', '|---|---|---|---|---|',
        goal('Surprise at the next day\'s answers (a coin flip is 0.693)', 'logLoss', 3, ''),
        goal('Average error on a day\'s score', 'averageError', 1, ' points'),
        goal('Movement of the projected score from day to day', 'movement', 1, ' points'), '',
        'What these figures can\'t show:', '',
        `- Nearly all the evidence is in one subject: ${evidence}.`,
        `- A day counts only once a learner has ${MIN_HISTORY} first tries in that subject. With fewer, one or two answers still move the number a lot.`,
        '- The new difficulty scale was chosen from this same history, so "after" is slightly flattered.', '',
        '## Every learner', '',
        '\\* no first tries counted in that subject: the card says "average assumed".', '',
        '| Learner | Pass chance | Projected average | Math | ESAS | EE | Most leverage |', '|---|---|---|---|---|---|---|',
        ...rows.map((r) => `| ${String(r.name).replace(/[|\n\r]/g, ' ')} | ${pct(r.before.pass)} → **${pct(r.after.pass)}** | ${pct(r.before.average)} → ${pct(r.after.average)} | ${SUBJECTS.map((s) => cell(r, s)).join(' | ')} | ${r.before.leverage === r.after.leverage ? r.after.leverage : `${r.before.leverage} → ${r.after.leverage}`} |`), '',
        '## In short', '',
        `- ${rows.length} learners. The projected average moves by ${signed(shifts[0])} to ${signed(shifts[shifts.length - 1])} points, middle ${signed(shifts[Math.floor(shifts.length / 2)])}.`,
        `- No first tries counted yet: Math ${none('Mathematics')}, ESAS ${none('ESAS')}, EE ${none('EE')} learners.`,
        `- "Most leverage" is EE for ${rows.filter((r) => r.after.leverage === 'EE').length}, from ${rows.filter((r) => r.before.leverage === 'EE').length}.`, '',
    ].join('\n');
}

if (require.main === module) {
    const input = process.argv[2];
    if (!input) {
        console.error('Usage: node scripts/forecastPreview.js <forecast-rows.json>');
        process.exit(1);
    }
    const out = path.join(path.dirname(path.resolve(input)), 'forecast-preview.md');
    const text = report(JSON.parse(fs.readFileSync(input, 'utf8')));
    fs.writeFileSync(out, text);
    // Totals only: the names stay in the file.
    console.log(text.split('## Every learner')[0].split('## Accuracy')[1]);
    console.log(text.split('## In short')[1]);
    console.log(`Every learner: ${out}`);
}

module.exports = { score, replay, compare, report };
