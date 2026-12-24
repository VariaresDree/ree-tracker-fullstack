import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';

// A learner's profile as others see it. What must never leave: the email, the
// sign-in photo, and the exam's date (its month only, and only if they say so).

const firebaseAuth = require('firebase-admin/auth');
firebaseAuth.getAuth = () => ({ verifyIdToken: async (t) => ({ uid: t, email: `${t}@example.com` }) });

const prisma = require('../src/config/db');
const people = require('../src/services/people');
const { AVATAR_PICTURES, AVATAR_TINTS, isAvatar, oneLine } = require('@ree/shared/profile');

let app;
const as = (uid) => ({ Authorization: `Bearer ${uid}` });
const ana = (over = {}) => ({
    id: 'ana', email: 'ana@example.com', photoURL: 'https://x/ana.jpg', displayName: 'Ana', avatar: 'pic:owl', bio: 'EE from Cebu', school: 'USC',
    examDate: '2027-04-18', showExam: false, role: 'USER', createdAt: new Date(0), lastActive: new Date(0), ...over,
});

beforeEach(() => {
    people._reset();
    app = express();
    app.use(express.json());
    app.use('/api/people', require('../src/routes/peopleRoutes'));
    app.use('/api/user', require('../src/routes/userRoutes'));
    vi.spyOn(prisma.user, 'upsert').mockResolvedValue(ana());
    vi.spyOn(prisma.leaderboardEntry, 'findUnique').mockResolvedValue(null);
    vi.spyOn(prisma.userBadge, 'findMany').mockResolvedValue([]);
    vi.spyOn(prisma, '$transaction').mockImplementation((fn) => fn({ user: prisma.user, profilePhoto: { deleteMany: vi.fn() } }));
    vi.spyOn(prisma.profileReport, 'deleteMany').mockResolvedValue({ count: 0 });
});
afterEach(() => vi.restoreAllMocks());

describe('the shared rules', () => {
    it('offers 24 pictures and 8 colours, and takes nothing else', () => {
        expect(new Set(AVATAR_PICTURES.map((p) => p.id)).size).toBe(24);
        expect(AVATAR_TINTS).toHaveLength(8);
        expect(isAvatar('pic:owl')).toBe(true);
        expect(isAvatar('tint:teal')).toBe(true);
        for (const bad of ['owl', 'pic:../../x', 'pic:', 'tint:owl', 'https://x/y.png', null]) expect(isAvatar(bad)).toBe(false);
    });

    it('keeps text on one line, without characters that hide or turn it around', () => {
        expect(oneLine('  Hello\n\nthere\t you ')).toBe('Hello there you');
        expect(oneLine('abc\u202Edef\u200B')).toBe('abcdef');
        expect(oneLine('Ñoño, 2nd year')).toBe('Ñoño, 2nd year');
        expect(oneLine('👩\u200D🔧 EE')).toBe('👩\u200D🔧 EE'); // a joined emoji stays whole
    });
});

describe('GET /api/people/:id', () => {
    const card = (user) => { vi.spyOn(prisma.user, 'findUnique').mockResolvedValue(user); return request(app).get('/api/people/ana').set(as('ben')); };

    it('is the picture, the words and the place, and nothing private', async () => {
        prisma.leaderboardEntry.findUnique.mockResolvedValue({ rank: 4 });
        const res = await card(ana());
        expect(res.status).toBe(200);
        expect(res.body).toEqual({ uid: 'ana', displayName: 'Ana', avatar: 'pic:owl', bio: 'EE from Cebu', school: 'USC', examMonth: null, rank: 4, frame: null, banner: null, title: null, badges: [] });
        // Only what the card needs is read at all.
        const { select } = prisma.user.findUnique.mock.calls[0][0];
        expect(select).not.toHaveProperty('email');
        expect(select).not.toHaveProperty('photoURL');
    });

    it('gives the exam’s month, never its day, once the learner shows it', async () => {
        expect((await card(ana({ showExam: true }))).body.examMonth).toBe('2027-04');
        expect((await card(ana({ showExam: true, examDate: null }))).body.examMonth).toBeNull();
    });

    it('is 404 for no one, and needs a sign-in', async () => {
        expect((await card(null)).status).toBe(404);
        expect((await request(app).get('/api/people/ana')).status).toBe(401);
    });
});

describe('PUT /api/user/profile', () => {
    const put = (body) => request(app).put('/api/user/profile').set(as('ana')).send(body);
    let update;
    beforeEach(() => { update = vi.spyOn(prisma.user, 'update').mockImplementation(async ({ data }) => ana(data)); });

    it('saves only what is sent, tidied', async () => {
        const res = await put({ avatar: 'pic:cat', bio: ' Hi\nthere ', school: '' });
        expect(res.status).toBe(200);
        expect(update.mock.calls[0][0]).toMatchObject({ where: { id: 'ana' }, data: { avatar: 'pic:cat', bio: 'Hi there', school: null } });
        expect(update.mock.calls[0][0].data).not.toHaveProperty('displayName');
        expect(res.body.user).toMatchObject({ avatar: 'pic:cat', bio: 'Hi there', school: null, showExam: false });
    });

    it('still takes a name by itself, as the app has always sent it', async () => {
        await put({ displayName: 'Ana C.' });
        expect(update.mock.calls[0][0].data).toEqual({ displayName: 'Ana C.' });
    });

    it('refuses a picture that isn’t offered, words too long, and nothing at all', async () => {
        for (const bad of [{ avatar: 'pic:../x' }, { avatar: 'https://x/y.png' }, { bio: 'x'.repeat(161) }, { school: 'x'.repeat(81) }, { showExam: 'yes' }, {}]) {
            expect((await put(bad)).status).toBe(400);
        }
        expect(update).not.toHaveBeenCalled();
    });

    it('shows in lists at once, and on the dashboard', async () => {
        const forget = vi.spyOn(require('../src/services/dashboardCache'), 'invalidate');
        const findMany = vi.spyOn(prisma.user, 'findMany').mockResolvedValue([{ id: 'ana', avatar: 'pic:owl' }]);
        expect((await people.avatarsFor(['ana'])).get('ana')).toBe('pic:owl');
        await put({ avatar: null });
        expect((await people.avatarsFor(['ana'])).get('ana')).toBeNull();
        expect(findMany).toHaveBeenCalledTimes(1);
        expect(forget).toHaveBeenCalledWith('ana');
    });
});

describe('avatarsFor', () => {
    it('reads each learner once, and never breaks the list it’s for', async () => {
        const findMany = vi.spyOn(prisma.user, 'findMany').mockResolvedValue([{ id: 'a', avatar: 'pic:cat' }]);
        await people.avatarsFor(['a', 'b']);
        await people.avatarsFor(['a', 'b']);
        expect(findMany).toHaveBeenCalledTimes(1);
        expect(people.avatarOf('a')).toBe('pic:cat');
        expect(people.avatarOf('b')).toBeNull();
        findMany.mockRejectedValue(new Error('down'));
        const got = await people.avatarsFor(['a', 'c']);
        expect(got.get('a')).toBe('pic:cat');
        expect(got.get('c')).toBeNull();
    });
});

describe('a save while a list is being read', () => {
    it('is not undone by the older read', async () => {
        let land;
        vi.spyOn(prisma.user, 'findMany').mockReturnValue(new Promise((r) => { land = r; }));
        const list = people.avatarsFor(['ana']);
        people.noteAvatar('ana', 'pic:cat');
        land([{ id: 'ana', avatar: 'pic:owl' }]);
        expect((await list).get('ana')).toBe('pic:cat');
    });
});

describe('DELETE /api/people/:id/words', () => {
    // A different caller each time: the admin check remembers a role for a while.
    const clear = (who) => request(app).delete('/api/people/ana/words').set(as(who));

    it('an admin clears the bio and school', async () => {
        vi.spyOn(prisma.user, 'findUnique').mockResolvedValue({ id: 'boss', role: 'ADMIN' });
        const updateMany = vi.spyOn(prisma.user, 'updateMany').mockResolvedValue({ count: 1 });
        expect((await clear('boss')).status).toBe(200);
        expect(updateMany).toHaveBeenCalledWith({ where: { id: 'ana' }, data: { bio: null, school: null } });
    });

    it('no one else can', async () => {
        vi.spyOn(prisma.user, 'findUnique').mockResolvedValue({ id: 'ben', role: 'USER' });
        const updateMany = vi.spyOn(prisma.user, 'updateMany');
        expect((await clear('ben')).status).toBe(403);
        expect(updateMany).not.toHaveBeenCalled();
    });
});
