import { describe, it, expect, afterAll } from 'vitest';

// Admin's front page over a real database: each thing waiting adds one, and what's
// settled, hidden or an admin's own doesn't. Compared before and after, since the
// database is shared with the other files.
const prisma = require('../../src/config/db');
const questionBankCache = require('../../src/services/questionBankCache');
const { adminNeeds } = require('../../src/services/adminNeeds');

const RUN = `an${Date.now().toString(36)}`;
const id = (s) => `${RUN}-${s}`;
const DAY = 24 * 60 * 60 * 1000;
const ago = (days) => new Date(Date.now() - days * DAY);

afterAll(async () => {
    await prisma.battleNight.deleteMany({ where: { id: { startsWith: RUN } } });
    await prisma.appError.deleteMany({ where: { fingerprint: { startsWith: RUN } } });
    await prisma.questionPendingReview.deleteMany({ where: { subtopic: RUN } });
    await prisma.question.deleteMany({ where: { id: { startsWith: RUN } } });
    await prisma.user.deleteMany({ where: { id: { startsWith: RUN } } });
    await prisma.$disconnect();
});

describe('adminNeeds', () => {
    it('counts what waits, as each screen does', async () => {
        const { counts: before } = await adminNeeds();
        await prisma.user.createMany({ data: ['busy', 'stopped', 'gone', 'boss'].map((n) => ({ id: id(n), email: `${id(n)}@example.test`, role: n === 'boss' ? 'ADMIN' : 'USER' })) });
        const q = (n, over = {}) => ({ id: id(n), subject: 'EE', subtopic: RUN, text: n, options: ['A', 'B'], answer: 'A', ...over });
        await prisma.question.createMany({ data: [q('q1'), q('q2'), q('hidden', { isFlagged: true }), q('worded', { fixedExplanation: 'Because.', explanationStatus: 'PENDING' })] });
        const attempt = (user, days) => ({ userId: id(user), questionId: id('q1'), subject: 'EE', subtopic: RUN, isCorrect: true, timeSpentMs: 1000, createdAt: ago(days) });
        await prisma.questionAttempt.createMany({ data: [attempt('busy', 1), attempt('busy', 20), attempt('stopped', 9), attempt('gone', 40), attempt('boss', 9)] });
        // Two learners on one question is one question; a settled report is none.
        await prisma.questionFlag.createMany({ data: [{ userId: id('busy'), questionId: id('q1') }, { userId: id('stopped'), questionId: id('q1') }, { userId: id('gone'), questionId: id('q2'), resolvedAt: new Date() }] });
        await prisma.profileReport.create({ data: { userId: id('busy'), aboutId: id('stopped'), about: 'name' } });
        await prisma.questionPendingReview.create({ data: { subject: 'EE', subtopic: RUN, text: 't', options: ['A', 'B'], answer: 'A' } });
        // A repeat isn't a sign of a wrong key. Two signs on one question, as its screen counts them, and one on a question already out of the bank.
        await prisma.questionCheck.createMany({ data: [{ questionId: id('q1'), reason: 'duplicate-options', contentHash: 'x' }, { questionId: id('q1'), reason: 'learners-chose-other', contentHash: 'x' }, { questionId: id('hidden'), reason: 'duplicate-options', contentHash: 'x' }, { questionId: id('q2'), reason: 'repeats-another', contentHash: 'x' }] });
        await prisma.appError.createMany({ data: [{ fingerprint: id('new'), source: 'client', message: 'm' }, { fingerprint: id('old'), source: 'client', message: 'm', lastSeenAt: ago(10) }] });
        await prisma.battleNight.createMany({ data: [{ id: id('past'), startsAt: ago(3), weekly: false }, { id: id('next'), startsAt: ago(-3), weekly: false }].map((n) => ({ ...n, createdById: id('boss'), config: {}, timeLimitSecs: 1800 })) });

        questionBankCache.invalidateAll(); // written straight to the database here
        const { counts: after } = await adminNeeds();
        const more = Object.fromEntries(Object.keys(after).map((k) => [k, after[k] - before[k]]));
        expect(more).toEqual({ reports: 1, profiles: 1, questions: 1, cards: 0, explanations: 1, keyChecks: 2, repeats: 1, errors: 1, nights: 1, active: 1, quiet: 2, newlyQuiet: 1 });
    });
});
