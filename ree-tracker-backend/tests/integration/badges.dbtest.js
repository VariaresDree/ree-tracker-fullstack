import { describe, it, expect, beforeAll, afterAll } from 'vitest';

// Badges against a real Postgres: what the counting query leaves out, Manila days and
// weeks, and a level written once however many ask.
const prisma = require('../../src/config/db');
const { badgesFor, countsFor, markSeen } = require('../../src/services/badges');

const RUN = `bd${Date.now().toString(36)}`;
const U = `${RUN}-u`;
const at = (day, hour = 4) => new Date(`2026-12-${String(day).padStart(2, '0')}T${String(hour).padStart(2, '0')}:00:00Z`);

beforeAll(async () => {
    await prisma.user.create({ data: { id: U, email: `${U}@example.test` } });
    const subjects = ['EE', 'ESAS', 'Mathematics'];
    await prisma.question.createMany({ data: subjects.flatMap((subject) => Array.from({ length: 12 }, (_, i) => ({ id: `${RUN}-${subject}-${i}`, subject, subtopic: RUN, text: 'Q', options: ['a', 'b'], answer: 'a' }))) });
    let n = 0;
    const answer = (subject, i, isCorrect, when) => { n += 1; return { userId: U, questionId: `${RUN}-${subject}-${i}`, subject, subtopic: RUN, isCorrect, clientAttemptId: `${RUN}:${n}`, createdAt: when }; };
    await prisma.questionAttempt.createMany({ data: [
        // Monday 14 December, 00:30 in Manila, is still Sunday in UTC: the same week as Tuesday.
        ...subjects.flatMap((s) => Array.from({ length: 10 }, (_, i) => answer(s, i, true, i < 5 ? new Date('2026-12-13T16:30:00Z') : at(15)))),
        answer('EE', 0, true, at(16)), // the same question again: not another
        answer('EE', 11, false, at(16)), answer('EE', 11, true, at(17)), // missed, then right
        answer('ESAS', 11, true, at(16)), answer('ESAS', 11, false, at(17)), // right, then missed
    ] });
    await prisma.activityLog.createMany({ data: ['2026-12-01', '2026-12-14', '2026-12-15', '2026-12-16'].map((date) => ({ userId: U, date, count: 3 })) });
    const sat = (k, mode, totalQuestions, verdict, config) => ({ id: `${RUN}-s${k}`, userId: U, mode, targetSubject: 'EE', score: 1, totalQuestions, timeTakenSecs: 1, verdict, config });
    const done = { finalizedAt: at(16).toISOString() };
    await prisma.examSession.createMany({ data: [
        sat(1, 'BOARD_SIM', 50, 'PASSED', { ...done, kind: 'subject', generalAverage: 72.4 }), sat(2, 'BOARD_SIM', 10, 'PASSED', { ...done, kind: 'custom', generalAverage: 100 }),
        sat(3, 'BOARD_SIM', 50, 'PASSED', { ...done, kind: 'retake', generalAverage: 99 }), sat(4, 'BOARD_SIM', 50, 'IN_PROGRESS', { kind: 'subject' }),
        sat(5, 'BOARD_SIM', 50, 'PASSED', { ...done, kind: 'subject', generalAverage: 95, hiddenFromHistory: true }),
        sat(6, 'BOARD_SIM', 20, 'FAILED', { ...done, kind: 'assigned', assignedExamId: 'x' }), sat(7, 'BATTLE', 20, 'FAILED', { ...done, kind: 'battle', assignedExamId: 'x' }),
        sat(8, 'DIAGNOSTIC', 15, 'COMPLETED', { kind: 'placement' }),
    ] });
});

afterAll(async () => {
    await prisma.user.deleteMany({ where: { id: U } });
    await prisma.question.deleteMany({ where: { subtopic: RUN } });
    await prisma.$disconnect();
});

describe('badges', () => {
    it('counts what each says it counts', async () => {
        const { counts, records } = await countsFor(U);
        expect(counts).toMatchObject({
            ee: 11, esas: 11, mathematics: 10, 'put-right': 1, 'days-studied': 4, 'days-in-a-row': 3, 'balanced-weeks': 1,
            'mock-boards': 1, 'pass-mark': 1, 'assigned-sets': 1, placed: 1, battles: 0, 'battle-nights': 0, comeback: 1, 'good-eye': 0, 'first-lesson': 0,
        });
        // The 15 before midnight UTC and none after are one Manila day of their own.
        expect(records).toEqual({ run: 3, day: 15, mock: 72 });
    });

    it('writes each level once, even when two ask together, and clears New', async () => {
        await Promise.all([badgesFor(U), badgesFor(U)]);
        const rows = await prisma.userBadge.findMany({ where: { userId: U } });
        expect(rows.map((r) => r.badge).sort()).toEqual(['assigned-sets', 'balanced-weeks', 'comeback', 'days-in-a-row', 'days-studied', 'mock-boards', 'pass-mark', 'placed']);
        await markSeen(U);
        expect((await badgesFor(U)).badges.some((b) => b.isNew)).toBe(false);
    });
});
