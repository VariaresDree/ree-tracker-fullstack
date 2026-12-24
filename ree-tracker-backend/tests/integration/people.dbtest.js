import { describe, it, expect, beforeAll, afterAll } from 'vitest';

// The profile columns on a real database: saved, read back as a card, and
// carried by the lists.
const prisma = require('../../src/config/db');
const people = require('../../src/services/people');
const looks = require('../../src/services/looks');

const U = `ppl${Date.now().toString(36)}`;
beforeAll(async () => {
    await prisma.user.create({ data: { id: U, email: `${U}@example.test`, displayName: 'Ana', avatar: 'pic:owl', bio: 'EE from Cebu', school: 'USC', examDate: '2027-04-18' } });
});
afterAll(async () => { await prisma.user.deleteMany({ where: { id: U } }); await prisma.$disconnect(); });

describe('profiles', () => {
    it('the exam stays private until shown', async () => {
        expect(await people.profileCard(U)).toEqual({ uid: U, displayName: 'Ana', avatar: 'pic:owl', bio: 'EE from Cebu', school: 'USC', examMonth: null, rank: null, frame: null, banner: null, title: null, badges: [] });
        await prisma.user.update({ where: { id: U }, data: { showExam: true } });
        expect((await people.profileCard(U)).examMonth).toBe('2027-04');
    });

    it('wears only what is earned, and shows only the badges put on display', async () => {
        await prisma.userBadge.createMany({ data: [1, 2].map((level) => ({ userId: U, badge: 'mathematics', level })).concat({ userId: U, badge: 'pass-mark', level: 1 }) });
        expect(await people.hasEarned(U, [{ badge: 'mathematics', level: 2 }])).toBe(true);
        expect(await people.hasEarned(U, [{ badge: 'mathematics', level: 3 }])).toBe(false);
        await prisma.user.update({ where: { id: U }, data: { frame: 'mathematics-2', shownBadges: ['mathematics'] } });
        expect(await people.profileCard(U)).toMatchObject({ frame: 'mathematics-2', badges: [{ id: 'mathematics', level: 2 }] });
    });

    it('one given by hand is kept once, and taken back with its title', async () => {
        await people.giveBadge(U, 'given-champion');
        await people.giveBadge(U, 'given-champion');
        expect((await people.givenBadges(U)).filter((b) => b.held).map((b) => b.id)).toEqual(['given-champion']);
        await prisma.user.update({ where: { id: U }, data: { title: 'night-champion' } });
        await people.takeBadge(U, 'given-champion');
        expect(await people.profileCard(U)).toMatchObject({ title: null, frame: 'mathematics-2', badges: [{ id: 'mathematics' }] });
    });

    it('a list gets what they wear', async () => {
        looks._reset();
        expect((await looks.looksFor([U])).get(U)).toEqual({ avatar: 'pic:owl', frame: 'mathematics-2', banner: null, title: null, badge: { id: 'mathematics', level: 2 }, badges: [{ id: 'mathematics', level: 2 }] });
    });
});

describe('photos and reports', () => {
    const jpeg = { id: 'c'.repeat(32), bytes: Buffer.from('not really a jpeg') };

    it('one photo each: a new pick deletes the last, and removing one tells the learner', async () => {
        await people.choosePicture(U, `photo:${jpeg.id}`, { photo: jpeg });
        expect((await people.photoBytes(jpeg.id)).toString()).toBe('not really a jpeg');
        const next = { id: 'd'.repeat(32), bytes: jpeg.bytes };
        await people.choosePicture(U, `photo:${next.id}`, { photo: next });
        expect(await prisma.profilePhoto.findMany({ where: { userId: U }, select: { id: true } })).toEqual([{ id: next.id }]);
        expect(await people.photoBytes(jpeg.id)).toBeNull();

        const R = `${U}-r`;
        await prisma.user.create({ data: { id: R, email: `${R}@example.test` } });
        await prisma.profileReport.create({ data: { userId: R, aboutId: U, about: 'picture' } });
        expect((await people.profilesToCheck()).find((p) => p.uid === U)).toMatchObject({ count: 1, reports: { picture: 1 } });
        await prisma.profileReport.update({ where: { userId_aboutId: { userId: R, aboutId: U } }, data: { about: 'picture' } });
        expect(await people.removePhoto(U, jpeg.id)).toBe(false); // the one it replaced
        expect(await people.removePhoto(U, next.id)).toBe(true);
        expect(await prisma.user.findUnique({ where: { id: U }, select: { avatar: true, photoRemovedAt: true } })).toEqual({ avatar: null, photoRemovedAt: expect.any(Date) });
        expect(await people.photoBytes(next.id)).toBeNull();
        expect(await prisma.profileReport.count({ where: { aboutId: U } })).toBe(0);
        await prisma.user.delete({ where: { id: R } });
    });
});
