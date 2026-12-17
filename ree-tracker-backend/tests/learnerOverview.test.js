import { describe, it, expect } from 'vitest';

const { buildOverview } = require('../src/services/learnerOverview');

// Admin › Learners: the counted rows put together, one entry per learner.
describe('buildOverview', () => {
    const at = (d) => new Date(`2026-12-${d}T00:00:00Z`);
    const users = [{ id: 'a', displayName: 'Ana', createdAt: at('01') }, { id: 'b', displayName: null, createdAt: at('01') }, { id: 'c', displayName: 'Cara', createdAt: at('01') }];
    const answers = [
        { userId: 'a', subject: 'Math', total: 10, right: 6, week: 0, last: at('03') },
        { userId: 'a', subject: 'Mathematics', total: 5, right: 5, week: 2, last: at('12') },
        { userId: 'a', subject: 'EE', total: 1, right: 0, week: 0, last: at('02') },
        { userId: 'b', subject: 'ESAS', total: 4, right: 1, week: 4, last: at('16') },
        { userId: 'an-admin', subject: 'EE', total: 99, right: 99, week: 99, last: at('17') },
    ];

    it('adds a learner’s subjects up, both spellings of Math as one', () => {
        const [b, a, c] = buildOverview({ users, answers, exams: [{ userId: 'a', n: 2 }, { userId: 'an-admin', n: 9 }], devices: [{ userId: 'b' }] });
        expect(a).toMatchObject({ displayName: 'Ana', answers: 16, right: 11, week: 2, exams: 2, notifications: false, subjects: { Mathematics: 15, ESAS: 0, EE: 1 }, lastAnsweredAt: at('12') });
        expect(b).toMatchObject({ userId: 'b', notifications: true, week: 4 });
        expect(b.displayName).toBeTruthy();
        // Never answered: last in the list.
        expect(c).toMatchObject({ userId: 'c', answers: 0, lastAnsweredAt: null });
    });

    it('sends no email address', () => {
        expect(JSON.stringify(buildOverview({ users: [{ ...users[0], email: 'a@example.test' }], answers: [], exams: [], devices: [] }))).not.toContain('@');
    });
});
