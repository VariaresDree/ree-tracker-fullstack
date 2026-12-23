import { describe, it, expect } from 'vitest';

// When a battle night is: worked out from its first start, never stored, so no
// job has to roll a weekly one forward (@ree/shared/battleNights).
const { nightStart, followingStart, usualStart, WEEK_MS, NIGHT_WAIT_MS } = require('@ree/shared/battleNights');

const MIN = 60_000;
const FIRST = Date.parse('2026-12-27T21:00:00+08:00'); // a Sunday
const weekly = { startsAt: new Date(FIRST), weekly: true, timeLimitSecs: 1800 };
const once = { ...weekly, weekly: false };

describe('a battle night’s date', () => {
    it('is the first start until that night is over', () => {
        expect(nightStart(weekly, FIRST - 5 * WEEK_MS)).toBe(FIRST);
        expect(nightStart(weekly, FIRST)).toBe(FIRST);
        // A start ten minutes late still has its full 30 minutes.
        expect(nightStart(weekly, FIRST + NIGHT_WAIT_MS + 30 * MIN)).toBe(FIRST);
    });

    it('then the same hour a week on, however many weeks have passed', () => {
        expect(nightStart(weekly, FIRST + 60 * MIN)).toBe(FIRST + WEEK_MS);
        expect(nightStart(weekly, FIRST + 7.5 * WEEK_MS)).toBe(FIRST + 8 * WEEK_MS);
        expect(new Date(nightStart(weekly, FIRST + 7.5 * WEEK_MS)).toISOString()).toBe('2027-02-21T13:00:00.000Z');
    });

    it('is nothing once a one-off night is over', () => {
        expect(nightStart(once, FIRST + 5 * MIN)).toBe(FIRST);
        expect(nightStart(once, FIRST + 60 * MIN)).toBe(null);
        expect(followingStart(once, FIRST)).toBe(null);
        expect(followingStart(weekly, FIRST)).toBe(FIRST + WEEK_MS);
    });

    it('reads a date sent as text too', () => {
        expect(nightStart({ ...weekly, startsAt: '2026-12-27T13:00:00.000Z' }, FIRST)).toBe(FIRST);
    });

    it('starts the form on the next Sunday at 9 PM, Manila', () => {
        expect(usualStart(Date.parse('2026-12-23T19:00:00+08:00'))).toBe(FIRST);
        expect(usualStart(FIRST - MIN)).toBe(FIRST);
        expect(usualStart(FIRST)).toBe(FIRST + WEEK_MS);
        // Sunday in Manila, still Saturday in UTC.
        expect(usualStart(Date.parse('2026-12-27T01:00:00+08:00'))).toBe(FIRST);
    });
});
