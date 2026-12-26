import { describe, it, expect, beforeAll, afterAll } from 'vitest';

// Question bank coverage and the "never answered" draw, on a real database: a
// blank isn't an answer, a flashcard (no option stored) is, the latest answer
// decides "right", and only the first answer to a question counts as new.

const prisma = require('../../src/config/db');
const { loadBankCoverage } = require('../../src/services/bankCoverage');
const { samplePool } = require('../../src/services/questionPool');
const questionBankCache = require('../../src/services/questionBankCache');

const RUN = `cov${Date.now().toString(36)}`;
const TOPIC = `${RUN} Machines`;
const [ME, OTHER] = [`${RUN}-me`, `${RUN}-other`];
const Q = (n) => `${RUN}-q${n}`;
const NOW = new Date('2026-12-27T04:00:00Z');

beforeAll(async () => {
    await prisma.user.createMany({ data: [ME, OTHER].map((id) => ({ id, email: `${id}@example.com` })) });
    await prisma.question.createMany({
        data: [1, 2, 3, 4, 5, 6].map((n) => ({ id: Q(n), subject: 'EE', subtopic: TOPIC, text: `Q${n}`, options: ['A', 'B'], answer: 'A', isFlagged: n === 6 })),
    });
    const a = (n, over = {}) => ({ userId: ME, questionId: Q(n), subject: 'EE', subtopic: TOPIC, isCorrect: true, selectedAnswer: 'A', answeredAt: new Date('2026-12-22T04:00:00Z'), ...over });
    await prisma.questionAttempt.createMany({
        data: [
            a(1, { answeredAt: new Date('2026-12-15T04:00:00Z') }), a(1, { isCorrect: false, selectedAnswer: 'B' }), // again, and wrong now
            a(2, { selectedAnswer: null }), // a flashcard
            a(3, { selectedAnswer: '', isCorrect: false }), // left blank
            a(6), // since hidden
            a(4, { userId: OTHER }),
        ],
    });
    questionBankCache.invalidateAll();
});

afterAll(async () => {
    await prisma.question.deleteMany({ where: { id: { startsWith: RUN } } });
    await prisma.user.deleteMany({ where: { id: { in: [ME, OTHER] } } });
    questionBankCache.invalidateAll();
    await prisma.$disconnect();
});

describe('question bank coverage', () => {
    it('counts what this learner has answered, and new against repeated by week', async () => {
        const { topics, weeks } = await loadBankCoverage(ME, NOW);
        expect(topics.find((t) => t.topic === TOPIC)).toEqual({ subject: 'EE', topic: TOPIC, total: 5, seen: 2, right: 1 });
        expect(weeks).toEqual([{ week: '2026-12-14', answered: 1, fresh: 1 }, { week: '2026-12-21', answered: 3, fresh: 2 }]);
    });

    it('draws only what they have never answered, from one topic, a subject or several topics', async () => {
        const mine = (rows) => rows.map((q) => q.id).filter((id) => id.startsWith(RUN)).sort();
        for (const scope of [{ subject: 'EE', subtopic: TOPIC }, { subtopic: TOPIC }, { subject: 'EE', limit: 2000 }, { limit: 2000 }, { subject: 'EE', topics: [TOPIC, 'Another'] }]) {
            expect(mine(await samplePool({ limit: 10, ...scope, freshFor: ME }))).toEqual([Q(3), Q(4), Q(5)]);
        }
        expect(mine(await samplePool({ subject: 'EE', subtopic: TOPIC, limit: 10 }))).toHaveLength(5);
    });
});
