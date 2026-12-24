import { describe, it, expect, beforeAll, afterAll } from 'vitest';

// Badges against a real Postgres: what the counting query leaves out, Manila days and
// weeks, and a level written once however many ask.
const prisma = require('../../src/config/db');
const { badgeHolders, badgesFor, countsFor, markSeen } = require('../../src/services/badges');

const RUN = `bd${Date.now().toString(36)}`;
const U = `${RUN}-u`;
const at = (day, hour = 4) => new Date(`2026-12-${String(day).padStart(2, '0')}T${String(hour).padStart(2, '0')}:00:00Z`);

beforeAll(async () => {
    await prisma.user.create({ data: { id: U, email: `${U}@example.test` } });
    const subjects = ['EE', 'ESAS', 'Mathematics'];
    await prisma.question.createMany({ data: subjects.flatMap((subject) => Array.from({ length: 12 }, (_, i) => ({ id: `${RUN}-${subject}-${i}`, subject, subtopic: RUN, text: 'Q', options: ['a', 'b'], answer: 'a' }))) });
    let n = 0;
    const answer = (subject, i, isCorrect, when, more = {}) => { n += 1; return { userId: U, questionId: `${RUN}-${subject}-${i}`, subject, subtopic: RUN, isCorrect, selectedAnswer: 'a', clientAttemptId: `${RUN}:${n}`, answeredAt: when, createdAt: when, ...more }; };
    await prisma.questionAttempt.createMany({ data: [
        // Monday 14 December, 00:30 in Manila, is still Sunday in UTC: the same week as Tuesday.
        ...subjects.flatMap((s) => Array.from({ length: 10 }, (_, i) => answer(s, i, true, i < 5 ? new Date('2026-12-13T16:30:00Z') : at(15)))),
        answer('EE', 0, true, at(16)), // the same question again: not another
        answer('EE', 11, false, at(16)), answer('EE', 11, true, at(17)), // missed, then right
        answer('ESAS', 11, true, at(16)), answer('ESAS', 11, false, at(17)), // right, then missed
        // Missed, then right, both offline: sent together days later.
        answer('Mathematics', 11, false, at(16), { createdAt: at(23) }), answer('Mathematics', 11, true, at(17), { createdAt: at(23) }),
        answer('EE', 10, true, at(17), { selectedAnswer: null }), // a flashcard they rated themself
        // A week that would balance, but ESAS was left blank.
        ...subjects.flatMap((s) => Array.from({ length: 10 }, (_, i) => answer(s, i, s !== 'ESAS', at(s === 'EE' ? 22 : 23), s === 'ESAS' ? { selectedAnswer: '' } : {}))),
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
    // One battle, one from a night since removed, and one where nothing was answered.
    const battle = (k, more = {}) => ({ id: `${RUN}-b${k}`, hostId: U, config: {}, questions: [], timeLimitSecs: 60, status: 'COMPLETED', ...more });
    await prisma.battle.createMany({ data: [battle(1), battle(2, { scheduledFor: at(18) }), battle(3)] });
    await prisma.battleParticipant.createMany({ data: [1, 2, 3].map((k) => ({ battleId: `${RUN}-b${k}`, userId: U, displayName: 'U', finishedAt: at(18), answers: k === 3 ? {} : { q: { userAnswer: 'a' } } })) });
    await prisma.questionFlag.createMany({ data: [{ userId: U, questionId: `${RUN}-EE-0`, resolution: 'fixed' }, { userId: U, questionId: `${RUN}-EE-1`, resolution: 'dismissed' }] });
    // One topic read whole, and one with a subtopic switched off.
    const topics = [`${RUN}-t1`, `${RUN}-t2`];
    await prisma.topic.createMany({ data: topics.map((id) => ({ id, subject: 'EE', name: id, normKey: id })) });
    await prisma.syllabusSubtopic.createMany({ data: topics.flatMap((topicId) => ['a', 'b'].map((x) => ({ id: `${topicId}${x}`, topicId, name: x, normKey: x }))) });
    await prisma.userSubtopic.createMany({ data: topics.flatMap((topicId) => ['a', 'b'].map((x) => ({ userId: U, id: `${topicId}${x}`, topicId, subtopicId: `${topicId}${x}`, done: true, hidden: topicId === topics[1] && x === 'b' }))) });
    // Two names an old record used for one topic.
    await prisma.userTopicPerformance.createMany({ data: ['x', 'y'].map((topic) => ({ userId: U, subject: 'EE', topic, topicId: topics[0], pMastery: 0.95 })) });
});

afterAll(async () => {
    await prisma.user.deleteMany({ where: { id: U } });
    await prisma.battle.deleteMany({ where: { hostId: U } });
    await prisma.topic.deleteMany({ where: { id: { startsWith: RUN } } });
    await prisma.question.deleteMany({ where: { subtopic: RUN } });
    await prisma.$disconnect();
});

describe('badges', () => {
    it('counts what each says it counts', async () => {
        const { counts, records } = await countsFor(U);
        expect(counts).toMatchObject({
            ee: 11, esas: 11, mathematics: 11, 'topics-mastered': 1, 'put-right': 2, 'days-studied': 4, 'days-in-a-row': 3, 'balanced-weeks': 1,
            'mock-boards': 1, 'pass-mark': 1, 'assigned-sets': 1, placed: 1, battles: 2, 'battle-nights': 1, comeback: 1, 'good-eye': 1, 'first-lesson': 3, 'whole-topic': 1,
        });
        // The 15 before midnight UTC and none after are one Manila day of their own.
        expect(records).toEqual({ run: 3, day: 15, mock: 72 });
    });

    it('the admin sees how many reached each level, admins left out', async () => {
        const boss = `${RUN}-boss`;
        await prisma.user.create({ data: { id: boss, email: `${boss}@example.test`, role: 'ADMIN', badges: { create: { badge: 'good-eye', level: 1 } } } });
        const of = (r, id) => r.badges.find((b) => b.id === id).reached;
        const before = await badgeHolders();
        await prisma.userBadge.createMany({ data: [1, 2].map((level) => ({ userId: U, badge: 'ee', level })) });
        const after = await badgeHolders();
        expect(of(after, 'ee').map((n, i) => n - of(before, 'ee')[i])).toEqual([1, 1, 0, 0]);
        expect(of(after, 'good-eye')).toEqual(of(before, 'good-eye'));
        expect(after.holders).toBe(before.holders + 1);
        await prisma.userBadge.deleteMany({ where: { userId: U } });
        await prisma.user.delete({ where: { id: boss } });
    });

    it('writes each level once, even when two ask together, and clears New', async () => {
        await Promise.all([badgesFor(U), badgesFor(U)]);
        const rows = await prisma.userBadge.findMany({ where: { userId: U } });
        expect(rows.map((r) => r.badge).sort()).toEqual(['assigned-sets', 'balanced-weeks', 'battle-nights', 'battles', 'comeback', 'days-in-a-row', 'days-studied', 'first-lesson', 'good-eye', 'mock-boards', 'pass-mark', 'placed', 'topics-mastered', 'whole-topic']);
        await markSeen(U);
        expect((await badgesFor(U)).badges.some((b) => b.isNew)).toBe(false);
    });
});
