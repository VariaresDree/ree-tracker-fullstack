import { describe, it, expect, vi } from 'vitest';
const { saveActivity, nextStreak, saveReviewCards, saveTopics } = require('../src/services/telemetrySteps');

// The study calendar and the streak read from it, against a calendar held in
// memory. The streak used to be the stored number plus one on the first answer
// of "today", so an answer from before midnight, saved after it, was left out.
function calendar(days) {
    const log = new Map(days.map((d) => [d, 1]));
    // One upsert for all the days: (id, userId, date, count) each.
    const db = {
        $executeRaw: vi.fn(async (_sql, { values }) => {
            for (let i = 0; i < values.length; i += 4) log.set(values[i + 2], (log.get(values[i + 2]) || 0) + values[i + 3]);
        }),
    };
    const save = async (answeredAt, { streak, insertedCount = answeredAt.length } = {}) => {
        const rows = answeredAt.map((at) => ({ answeredAt: new Date(at) }));
        const before = [...log.keys()];
        const saved = await saveActivity(db, { userId: 'u', rows, insertedCount });
        return nextStreak({ user: { globalStreak: streak }, calendar: before, days: saved });
    };
    return { log, db, save };
}
// Manila is UTC+8: 15:50Z is 23:50, 16:10Z is ten past midnight the next day.
const LATE_21ST = '2026-12-21T15:50:00Z';
const EARLY_22ND = '2026-12-21T16:10:00Z';

describe('the streak comes from the study calendar', () => {
    it('a session across midnight keeps both days', async () => {
        const c = calendar(['2026-12-20']);
        expect(await c.save([LATE_21ST, EARLY_22ND], { streak: 1 })).toBe(3);
        expect([...c.log.keys()]).toEqual(['2026-12-20', '2026-12-21', '2026-12-22']);
        expect(c.db.$executeRaw).toHaveBeenCalledTimes(1); // one trip, however many days
    });

    it('answers from before midnight, saved after it, count for their own day', async () => {
        const c = calendar(['2026-12-20']);
        expect(await c.save([LATE_21ST], { streak: 1 })).toBe(2);
    });

    it('a late batch for yesterday joins the run when today is already in', async () => {
        const c = calendar(['2026-12-19', '2026-12-20', '2026-12-22']);
        expect(await c.save([LATE_21ST], { streak: 1 })).toBe(4);
    });

    it('a missed day starts it again', async () => {
        const c = calendar(['2026-12-18', '2026-12-19']);
        expect(await c.save([EARLY_22ND], { streak: 2 })).toBe(1);
    });

    it('more answers on a day already counted leave it alone', async () => {
        const c = calendar(['2026-12-21', '2026-12-22']);
        expect(await c.save([EARLY_22ND], { streak: 2 })).toBe(2);
        expect(await c.save([EARLY_22ND], { streak: 0 })).toBe(1); // old rows stuck at 0
        expect(c.log.get('2026-12-22')).toBe(3);
    });

    it('a batch that lost the race and landed nothing adds no day', async () => {
        const c = calendar(['2026-12-21']);
        expect(await c.save([EARLY_22ND], { streak: 5, insertedCount: 0 })).toBe(5);
        expect([...c.log.keys()]).toEqual(['2026-12-21']);
    });
});

describe('blanks', () => {
    const at = new Date('2026-12-22T04:00:00Z');
    const answer = (questionId, over = {}) => ({ questionId, subject: 'EE', subtopic: 'Machines', isCorrect: false, confidenceLevel: 'UNRATED', timeSpentMs: 5000, selectedAnswer: 'B', answeredAt: at, ...over });
    const blank = (questionId, over) => answer(questionId, { selectedAnswer: '', ...over });

    // An empty mock filled the daily target, kept the streak and opened the Gauntlet.
    it('are no study: a sitting left empty adds no day, and a part-empty one counts what was answered', async () => {
        const c = calendar(['2026-12-21']);
        expect(await saveActivity(c.db, { userId: 'u', rows: [blank('q1'), blank('q2')], insertedCount: 2 })).toEqual([]);
        expect([...c.log.keys()]).toEqual(['2026-12-21']);
        expect(nextStreak({ user: { globalStreak: 4 }, calendar: ['2026-12-21'], days: [] })).toBe(4);
        expect(nextStreak({ user: { globalStreak: 0 }, calendar: [], days: [] })).toBe(0);
        expect(await saveActivity(c.db, { userId: 'u', rows: [blank('q1'), answer('q2'), answer('q3')], insertedCount: 3 })).toEqual(['2026-12-22']);
        expect(c.log.get('2026-12-22')).toBe(2);
    });

    it('make no review card and move none', async () => {
        const db = { $executeRaw: vi.fn() };
        const cards = new Map([['q1', { easeFactor: 2.5, interval: 6, repetitions: 2, nextReviewDate: at }]]);
        await saveReviewCards(db, { userId: 'u', rows: [blank('q1'), blank('q2')], cards });
        expect(db.$executeRaw).not.toHaveBeenCalled();
        await saveReviewCards(db, { userId: 'u', rows: [blank('q1'), answer('q3')], cards });
        expect(db.$executeRaw).toHaveBeenCalledTimes(1);
        const saved = db.$executeRaw.mock.calls[0][1].values;
        expect(saved).toContain('q3');
        expect(saved).not.toContain('q1');
    });

    it('count as answered in the topic, and leave its mastery alone', async () => {
        const db = { $executeRaw: vi.fn() };
        await saveTopics(db, { userId: 'u', rows: [blank('q1'), answer('q2', { isCorrect: true }), blank('q3', { subtopic: 'Relays' })], topicIdByKey: new Map(), mastery: new Map() });
        expect(db.$executeRaw).toHaveBeenCalledTimes(1);
        // (id, userId, subject, topic, topicId, attempts, correct, time, pMastery, masteryN, updatedAt, lastPracticedAt) each
        const counted = db.$executeRaw.mock.calls[0][1].values;
        expect(counted.slice(5, 7)).toEqual([2, 1]);   // Machines: 2 answered, 1 right
        expect(counted[8]).toBeGreaterThan(0);
        expect(counted[9]).toBe(1);                    // one of them says something about mastery
        expect(counted.slice(17, 19)).toEqual([1, 0]); // Relays: 1 answered, 0 right
        expect(counted.slice(20, 22)).toEqual([null, 0]);
    });
});
