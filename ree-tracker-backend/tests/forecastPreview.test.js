import { describe, it, expect } from 'vitest';

// The owner's before-and-after for the forecast (scripts/forecastPreview.js).
// Its figures decide whether a change ships, so the measures are checked by hand.
const { score, replay, compare, report } = require('../scripts/forecastPreview');
const { itemParams, p3pl, updateTheta } = require('../src/engine/irt');
const { forecastItemParams } = require('../src/engine/forecast');

const W = { Mathematics: 0.25, ESAS: 0.30, EE: 0.45 };
const BANK = ['Mathematics', 'ESAS', 'EE'].flatMap((subject) => [[1, 22], [2, 63], [3, 15]]
    .map(([difficulty, n]) => ({ subject, irtA: null, irtB: null, irtC: 0.2, difficulty, n })));
const minute = (iso) => Date.parse(iso) / 60000;
// [question, subject, minutes, correct, difficulty], as the export writes them.
const answers = (day, from, n, right, difficulty = 2) => Array.from({ length: n }, (_, i) => [from + i, 'Mathematics', minute(`${day}T03:00:00Z`) + i, i < right ? 1 : 0, difficulty]);

describe('score', () => {
    const day = (n, right, projected, who = 'a|Mathematics') => ({
        who, projected, answers: Array.from({ length: n }, (_, i) => ({ p: 0.5, correct: i < right })),
    });

    it('measures surprise, error and daily movement', () => {
        const s = score([day(20, 12, 60), day(4, 4, 63)]);
        expect(s.logLoss).toBeCloseTo(0.6931, 4);
        expect(s.averageError).toBeCloseTo(10, 6); // only the 20-answer day: 50% expected, 60% scored
        expect(s.movement).toBeCloseTo(3, 6);
        expect([s.answers, s.errorDays]).toEqual([24, 1]);
    });

    it('a confident miss costs more than a confident hit', () => {
        const one = (correct) => score([{ who: 'a', projected: 50, answers: [{ p: 0.8, correct }] }]).logLoss;
        expect(one(true)).toBeCloseTo(-Math.log(0.8), 9);
        expect(one(false)).toBeCloseTo(-Math.log(0.2), 9);
    });

    it('never counts a move from one learner’s subject to another’s', () => {
        expect(score([day(20, 10, 40), day(20, 10, 41), day(20, 10, 90, 'b|EE'), day(20, 10, 93, 'b|EE')]).movement).toBeCloseTo(2, 6);
    });
});

describe('replay', () => {
    const learner = (secondDay) => ({ name: 'a', rows: [...answers('2026-12-01', 0, 30, 18), ...secondDay] });

    it('predicts a day only once 30 first answers came before it', () => {
        const { before, after } = replay([learner(answers('2026-12-02', 100, 5, 3))]);
        expect([before.length, after.length]).toEqual([1, 1]);
        expect(after[0].answers).toHaveLength(5);
        expect(replay([{ name: 'a', rows: answers('2026-12-01', 0, 29, 18) }, { name: 'a', rows: answers('2026-12-02', 0, 5, 3) }]).after).toHaveLength(0);
    });

    it('never peeks: the day’s own results don’t change what it predicted', () => {
        const [allRight, allWrong] = [5, 0].map((right) => replay([learner(answers('2026-12-02', 100, 5, right))]));
        for (const side of ['before', 'after']) {
            expect(allRight[side][0].answers.map((a) => a.p)).toEqual(allWrong[side][0].answers.map((a) => a.p));
            expect(allRight[side][0].projected).toBe(allWrong[side][0].projected);
        }
    });

    it('repeats are never the thing predicted, and only the old method learns from them', () => {
        const repeats = answers('2026-12-02', 0, 20, 20);
        const plain = replay([learner(answers('2026-12-03', 100, 5, 3))]);
        const drilled = replay([learner([...repeats, ...answers('2026-12-03', 100, 5, 3)])]);
        expect(drilled.after).toHaveLength(1);
        expect(drilled.after[0].projected).toBeCloseTo(plain.after[0].projected, 9);
        expect(drilled.before[0].projected).toBeGreaterThan(plain.before[0].projected + 1);
    });
});

describe('replay keeps each method on its own terms', () => {
    // Day one: 30 complex questions, 15 right. Day two asks one complex question.
    const dayOne = answers('2026-12-01', 0, 30, 15, 3);
    const predict = (rows) => replay([{ name: 'a', rows: [...rows, ...answers('2026-12-02', 100, 1, 1, 3)] }]);

    it('before: the shared scale. After: the forecast’s', () => {
        const { before, after } = predict(dayOne);
        // Half right on complex questions means a strong learner on the shared
        // scale (complex = +1) and an average one on the forecast's (+0.3).
        expect(before[0].projected).toBeGreaterThan(after[0].projected + 5);
        const theta = dayOne.reduce((st, [, , , c]) => updateTheta(st, [{ item: itemParams({ difficulty: 3 }), correct: !!c }]), { theta: 0, se: 1 }).theta;
        expect(before[0].answers[0].p).toBeCloseTo(p3pl(theta, itemParams({ difficulty: 3 })), 9);
        expect(after[0].answers[0].p).toBeCloseTo(p3pl(0, forecastItemParams({ difficulty: 3 })), 1);
    });

    it('answers saved together update the old estimate together, as the server does', () => {
        const at = dayOne[0][2];
        const together = predict(dayOne.map(([q, s, , c, d]) => [q, s, at, c, d]));
        const theta = updateTheta({ theta: 0, se: 1 }, dayOne.map(([, , , c]) => ({ item: itemParams({ difficulty: 3 }), correct: !!c }))).theta;
        expect(together.before[0].answers[0].p).toBeCloseTo(p3pl(theta, itemParams({ difficulty: 3 })), 9);
    });
});

describe('compare', () => {
    it('puts the stored abilities beside the first tries, for one learner', () => {
        const learner = {
            name: 'a', theta: 1, se: 0.35, abilities: { Mathematics: { theta: 1, se: 0.35 } },
            rows: answers('2026-12-01', 0, 40, 20),
        };
        const { before, after } = compare(learner, BANK, W, new Date('2026-12-02T00:00:00Z'));
        // Before: ESAS and EE borrowed the overall ability. After: they start at the average.
        expect(before.subjects.EE.expected).toBeGreaterThan(70);
        expect(after.subjects.EE).toMatchObject({ answered: 0 });
        expect(after.subjects.EE.expected).toBeGreaterThan(55);
        expect(after.subjects.EE.expected).toBeLessThan(65);
        expect(after.subjects.Mathematics.answered).toBe(40);
        for (const side of [before, after]) {
            expect(side.pass).toBeGreaterThanOrEqual(0);
            expect(Number.isFinite(side.average)).toBe(true);
            expect(['Mathematics', 'ESAS', 'EE']).toContain(side.leverage);
        }
    });

    it('reads each side’s projection off its own curve', () => {
        // An all-complex bank and an ability of 1: about 60% on the shared scale
        // (complex = +1), well above that on the forecast's (+0.3).
        const complex = BANK.map((r) => ({ ...r, difficulty: 3 }));
        const learner = { name: 'a', theta: 1, se: 0.35, abilities: { EE: { theta: 1, se: 0.35 } }, rows: [] };
        const { before, after } = compare(learner, complex, W, new Date('2026-12-02T00:00:00Z'));
        expect(before.subjects.EE.expected).toBeGreaterThan(55);
        expect(before.subjects.EE.expected).toBeLessThan(65);
        expect(after.subjects.EE.expected).toBeLessThan(58); // nothing counted: θ 0 on +0.3
    });
});

describe('report', () => {
    const learner = {
        name: 'Ana | B', theta: 1, se: 0.35, abilities: { Mathematics: { theta: 1, se: 0.35 } },
        rows: [...answers('2026-12-01', 0, 40, 20), ...answers('2026-12-02', 100, 20, 10)],
    };
    const text = report({ exportedAt: '2026-12-03T00:00:00Z', bank: BANK, learners: [learner] });

    it('puts before on the left and after on the right', () => {
        const { before, after } = compare(learner, BANK, W, new Date('2026-12-03T00:00:00Z'));
        const ee = (side) => Math.round(side.subjects.EE.expected);
        expect(ee(before)).not.toBe(ee(after));
        expect(text).toContain(`| ${ee(before)}% → ${ee(after)}% \\* |`);
        expect(text).toContain('| Ana   B |'); // a name can't break the table
    });

    it('says what the figures can’t show', () => {
        expect(text).toContain('Mathematics 20 answers on 1 day, ESAS 0 on 0, EE 0 on 0');
        expect(text).toMatch(/once a learner has 30 first tries in that subject/);
        expect(text).toMatch(/chosen from this same history/);
    });
});
