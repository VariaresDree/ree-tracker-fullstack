import { describe, it, expect, vi } from 'vitest';
const { saveActivity, nextStreak, saveReviewCards, saveTopics } = require('../src/services/telemetrySteps');

// The study calendar and the streak read from it, against a calendar held in
// memory. The streak used to be the stored number plus one on the first answer
// of "today", so an answer from before midnight, saved after it, was left out.
function calendar(days) {
    const log = new Map(days.map((d) => [d, 1]));
    const reads = { calendar: 0 };
    const db = {
        activityLog: {
            findMany: vi.fn(async ({ where }) => {
                if (!where.date) reads.calendar += 1;
                return [...log.keys()].filter((d) => !where.date || where.date.in.includes(d)).map((date) => ({ date }));
            }),
            upsert: vi.fn(async ({ where, update, create }) => {
                const { date } = where.userId_date;
                log.set(date, log.has(date) ? log.get(date) + update.count.increment : create.count);
            }),
        },
    };
    const save = async (answeredAt, { streak, insertedCount = answeredAt.length } = {}) => {
        const rows = answeredAt.map((at) => ({ answeredAt: new Date(at) }));
        const { addedDay } = await saveActivity(db, { userId: 'u', rows, insertedCount });
        return nextStreak(db, { userId: 'u', user: { globalStreak: streak }, addedDay });
    };
    return { log, reads, save };
}
// Manila is UTC+8: 15:50Z is 23:50, 16:10Z is ten past midnight the next day.
const LATE_21ST = '2026-12-21T15:50:00Z';
const EARLY_22ND = '2026-12-21T16:10:00Z';

describe('the streak comes from the study calendar', () => {
    it('a session across midnight keeps both days', async () => {
        const c = calendar(['2026-12-20']);
        expect(await c.save([LATE_21ST, EARLY_22ND], { streak: 1 })).toBe(3);
        expect([...c.log.keys()]).toEqual(['2026-12-20', '2026-12-21', '2026-12-22']);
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

    it('more answers on a day already counted leave it alone, without reading the calendar', async () => {
        const c = calendar(['2026-12-21', '2026-12-22']);
        expect(await c.save([EARLY_22ND], { streak: 2 })).toBe(2);
        expect(await c.save([EARLY_22ND], { streak: 0 })).toBe(1); // old rows stuck at 0
        expect(c.reads.calendar).toBe(0);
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

    it('make no review card and move none', async () => {
        const db = { sRSCard: { findMany: vi.fn(async () => []) }, $executeRaw: vi.fn() };
        await saveReviewCards(db, { userId: 'u', rows: [blank('q1'), blank('q2')] });
        expect(db.$executeRaw).not.toHaveBeenCalled();
        await saveReviewCards(db, { userId: 'u', rows: [blank('q1'), answer('q3')] });
        expect(db.sRSCard.findMany.mock.calls.at(-1)[0].where.questionId.in).toEqual(['q3']);
        expect(db.$executeRaw).toHaveBeenCalledTimes(1);
        const saved = db.$executeRaw.mock.calls[0][1].values;
        expect(saved).toContain('q3');
        expect(saved).not.toContain('q1');
    });

    it('count as answered in the topic, and leave its mastery alone', async () => {
        const db = { userTopicPerformance: { findMany: vi.fn(async () => []), update: vi.fn() }, $executeRaw: vi.fn() };
        await saveTopics(db, { userId: 'u', rows: [blank('q1'), answer('q2', { isCorrect: true }), blank('q3', { subtopic: 'Relays' })], topicIdByKey: new Map() });
        const counted = db.$executeRaw.mock.calls[0][1].values;
        expect(counted.slice(5, 7)).toEqual([2, 1]);   // Machines: 2 answered, 1 right
        expect(counted.slice(15, 17)).toEqual([1, 0]); // Relays: 1 answered, 0 right
        expect(db.userTopicPerformance.update).toHaveBeenCalledTimes(1);
        expect(db.userTopicPerformance.update.mock.calls[0][0]).toMatchObject({ where: { userId_topic: { topic: 'Machines' } }, data: { masteryN: { increment: 1 } } });
    });
});
