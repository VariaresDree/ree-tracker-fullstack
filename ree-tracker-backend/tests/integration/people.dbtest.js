import { describe, it, expect, beforeAll, afterAll } from 'vitest';

// The profile columns on a real database: saved, read back as a card, and
// carried by the lists.
const prisma = require('../../src/config/db');
const people = require('../../src/services/people');

const U = `ppl${Date.now().toString(36)}`;
beforeAll(async () => {
    await prisma.user.create({ data: { id: U, email: `${U}@example.test`, displayName: 'Ana', avatar: 'pic:owl', bio: 'EE from Cebu', school: 'USC', examDate: '2027-04-18' } });
});
afterAll(async () => { await prisma.user.deleteMany({ where: { id: U } }); await prisma.$disconnect(); });

describe('profiles', () => {
    it('the exam stays private until shown', async () => {
        expect(await people.profileCard(U)).toEqual({ uid: U, displayName: 'Ana', avatar: 'pic:owl', bio: 'EE from Cebu', school: 'USC', examMonth: null, rank: null });
        await prisma.user.update({ where: { id: U }, data: { showExam: true } });
        expect((await people.profileCard(U)).examMonth).toBe('2027-04');
    });

    it('a list gets the picture', async () => {
        people._reset();
        expect((await people.avatarsFor([U])).get(U)).toBe('pic:owl');
    });
});
