import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const prisma = require('../src/config/db');
const { buildForms, getTccBySubject, getForecastCurves, _reset } = require('../src/services/referenceFormCache');
const { tccAt, buildTccGrid, forecastItemParams } = require('../src/engine/forecast');
const { itemParams } = require('../src/engine/irt');

const group = (subject, difficulty, n) => ({ subject, irtA: null, irtB: null, irtC: 0.2, difficulty, n });

describe('referenceFormCache.buildForms', () => {
    it('builds one curve per board subject from the bank, merging spellings', () => {
        const forms = buildForms([
            { subject: 'Math', irtA: 1, irtB: 1, irtC: 0.2, difficulty: null },
            { subject: 'Mathematics', irtA: 1, irtB: 1, irtC: 0.2, difficulty: null },
            { subject: 'EE', irtA: null, irtB: null, irtC: null, difficulty: 3 }, // author "Complex" → b = +1
        ]);
        expect(Object.keys(forms)).toEqual(['Mathematics', 'ESAS', 'EE']);
        // b = +1 items: P(θ = 1) = c + (1 − c)/2 = 0.6
        expect(tccAt(forms.Mathematics, 1)).toBeCloseTo(0.6, 6);
        expect(tccAt(forms.EE, 1)).toBeCloseTo(0.6, 6);
        // ESAS had no items: the average-item curve.
        expect(tccAt(forms.ESAS, 0)).toBeCloseTo(0.6, 6);
    });

    it('counts every question: nothing is cut off at a few hundred', () => {
        const curve = buildForms([group('Mathematics', 1, 900), group('Mathematics', 3, 100)]).Mathematics;
        const easy = tccAt(buildTccGrid([itemParams({ difficulty: 1 })]), 0.4);
        const complex = tccAt(buildTccGrid([itemParams({ difficulty: 3 })]), 0.4);
        expect(tccAt(curve, 0.4)).toBeCloseTo(0.9 * easy + 0.1 * complex, 9);
    });
});

describe('the kept curves', () => {
    const bank = [group('EE', 1, 200), group('EE', 2, 700), group('EE', 3, 100), group('Mathematics', 2, 50)];
    let query;

    beforeEach(() => {
        _reset();
        query = vi.spyOn(prisma, '$queryRaw').mockResolvedValue(bank);
    });
    afterEach(() => {
        vi.restoreAllMocks();
        _reset();
    });

    it('one query serves both scales: the placement test’s and the forecast’s', async () => {
        const [placement, forecast] = await Promise.all([getTccBySubject(), getForecastCurves()]);
        await getForecastCurves();
        expect(query).toHaveBeenCalledTimes(1);
        expect(placement).toEqual(buildForms(bank));
        expect(forecast).toEqual(buildForms(bank, forecastItemParams));
        expect(tccAt(forecast.EE, 0)).not.toBeCloseTo(tccAt(placement.EE, 0), 3);
    });

    it('reads the bank in groups, never a random sample', async () => {
        await getForecastCurves();
        const sql = query.mock.calls[0][0].join('?');
        expect(sql).toMatch(/GROUP BY/);
        expect(sql).not.toMatch(/random\(\)|LIMIT/i);
        expect(sql).toMatch(/"isFlagged" = false/);
    });

    it('two loads give the same numbers', async () => {
        const first = await getForecastCurves();
        _reset();
        expect(await getForecastCurves()).toEqual(first);
        expect(query).toHaveBeenCalledTimes(2);
    });

    it('a failed load falls back to an average item and is not kept', async () => {
        query.mockRejectedValueOnce(new Error('db down'));
        expect(tccAt((await getForecastCurves()).EE, 0)).toBeCloseTo(0.6, 6);
        expect(await getForecastCurves()).toEqual(buildForms(bank, forecastItemParams));
        expect(query).toHaveBeenCalledTimes(2);
    });
});
