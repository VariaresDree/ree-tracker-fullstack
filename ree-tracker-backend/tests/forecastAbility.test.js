import { describe, it, expect } from 'vitest';
const { forecastAbility } = require('../src/services/forecastAbility');
const { buildForecast, buildTccGrid, forecastItemParams } = require('../src/engine/forecast');

const NOW = new Date('2026-12-22T04:00:00Z');
const daysAgo = (d) => new Date(NOW.getTime() - d * 24 * 60 * 60 * 1000);
const W = { Mathematics: 0.25, ESAS: 0.30, EE: 0.45 };
const row = (questionId, over = {}) => ({
    questionId, subject: 'Mathematics', isCorrect: true, at: daysAgo(1),
    irtA: null, irtB: null, irtC: 0.2, calibrationN: 0, difficulty: 2, ...over,
});
// `n` first tries in a subject, `right` of them correct.
const tries = (subject, n, right, over = {}) => Array.from({ length: n }, (_, i) => row(`${subject}-${i}`, { subject, isCorrect: i < right, ...over }));

describe('forecastAbility', () => {
    it('nothing answered: neutral, wide, answered 0', () => {
        const { ability, subjects } = forecastAbility([], NOW, W);
        for (const s of ['Mathematics', 'ESAS', 'EE']) expect(subjects[s]).toEqual({ theta: 0, se: 1, answered: 0 });
        expect(ability.theta).toBe(0);
    });

    it('a strong subject says nothing about one never tried', () => {
        const { subjects } = forecastAbility(tries('Mathematics', 80, 76), NOW, W);
        expect(subjects.Mathematics.theta).toBeGreaterThan(1);
        expect(subjects.Mathematics.answered).toBe(80);
        expect(subjects.EE).toEqual({ theta: 0, se: 1, answered: 0 });
    });

    it('overall is the board-weighted average, with its spread', () => {
        const rows = [...tries('Mathematics', 60, 50), ...tries('ESAS', 40, 20), ...tries('EE', 30, 12)];
        const { ability, subjects: s } = forecastAbility(rows, NOW, W);
        const keys = Object.keys(W);
        expect(ability.theta).toBeCloseTo(keys.reduce((a, k) => a + W[k] * s[k].theta, 0), 9);
        expect(ability.se).toBeCloseTo(Math.sqrt(keys.reduce((a, k) => a + W[k] ** 2 * s[k].se ** 2, 0)), 9);
    });

    it('a repeat doesn’t move it, right or wrong', () => {
        const rows = [...tries('EE', 20, 10, { at: daysAgo(3) })];
        const before = forecastAbility(rows, NOW, W);
        const repeats = [row('EE-15', { subject: 'EE', isCorrect: true, at: daysAgo(1) }), row('EE-2', { subject: 'EE', isCorrect: false, at: daysAgo(1) })];
        expect(forecastAbility([...rows, ...repeats], NOW, W)).toEqual(before);
    });

    it('reads difficulty on the forecast’s own scale: a complex question is only a little harder', () => {
        const on = (difficulty) => forecastAbility(tries('EE', 30, 18, { difficulty }), NOW, W).subjects.EE.theta;
        expect(on(3) - on(1)).toBeGreaterThan(0.1);
        expect(on(3) - on(1)).toBeLessThan(0.5); // about 2 on the shared scale
    });
});

describe('the forecast it feeds', () => {
    // 22% easy, 63% core, 15% complex: about what each subject's bank holds.
    const curve = buildTccGrid([[1, 22], [2, 63], [3, 15]].map(([difficulty, n]) => ({ ...forecastItemParams({ difficulty }), n })));
    const tccBySubject = { Mathematics: curve, ESAS: curve, EE: curve };
    const forecast = (rows) => {
        const { ability, subjects } = forecastAbility(rows, NOW, W);
        return buildForecast({ ability, subjectAbilities: subjects, tccBySubject, weights: W, topicSignals: [], srsDue: 0 });
    };

    it('a learner with nothing counted gets three averages, 55 to 65, and a working forecast', () => {
        const out = forecast([]);
        for (const s of ['Mathematics', 'ESAS', 'EE']) {
            const got = out.subjectForecasts.subjects[s];
            expect(got.answered).toBe(0);
            expect(got.expected).toBeGreaterThanOrEqual(55);
            expect(got.expected).toBeLessThanOrEqual(65);
        }
        expect(Number.isFinite(out.passProbability)).toBe(true);
        expect(Number.isFinite(out.topnotcherProbability)).toBe(true);
        expect(out.subjectForecasts.bindingSubject).toBe('EE');
    });

    it('says how many first tries stand behind each subject', () => {
        const { subjects } = forecast(tries('Mathematics', 12, 8)).subjectForecasts;
        expect([subjects.Mathematics.answered, subjects.ESAS.answered]).toEqual([12, 0]);
    });
});
