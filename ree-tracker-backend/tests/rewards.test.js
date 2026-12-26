import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';

// What a learner wears: only what their badges have earned, and badges on display only
// because they put them there.
const firebaseAuth = require('firebase-admin/auth');
firebaseAuth.getAuth = () => ({ verifyIdToken: async (t) => ({ uid: t, email: `${t}@example.com` }) });

const prisma = require('../src/config/db');
const looks = require('../src/services/looks');
const { BADGES } = require('../src/services/badges');
const { FRAMES, BANNERS, startingBanner, ART, TITLES, ONCE, badgesNeeded, isArt, isPick, levelName, plateOf } = require('@ree/shared/rewards');

let app;
let held; // [badge, level]
let row;
const as = { Authorization: 'Bearer ana' };
const put = (body) => request(app).put('/api/user/profile').set(as).send(body);

beforeEach(() => {
    looks._reset();
    held = [['mathematics', 1], ['mathematics', 2], ['days-studied', 1], ['pass-mark', 1]];
    row = { id: 'ana', displayName: 'Ana', avatar: null, bio: null, school: null, examDate: null, showExam: false, frame: null, banner: null, title: null, shownBadges: [], createdAt: new Date(0), lastActive: new Date(0) };
    app = express();
    app.use(express.json());
    app.use('/api/people', require('../src/routes/peopleRoutes'));
    app.use('/api/user', require('../src/routes/userRoutes'));
    vi.spyOn(prisma.user, 'upsert').mockImplementation(async () => row);
    vi.spyOn(prisma.user, 'findUnique').mockImplementation(async () => row);
    vi.spyOn(prisma.user, 'update').mockImplementation(async ({ data }) => { row = { ...row, ...data }; return row; });
    vi.spyOn(prisma.userBadge, 'findMany').mockImplementation(async () => held.map(([badge, level]) => ({ badge, level })));
    vi.spyOn(prisma.leaderboardEntry, 'findUnique').mockResolvedValue(null);
    vi.spyOn(prisma, '$transaction').mockImplementation((fn) => fn({ user: prisma.user, profilePhoto: { deleteMany: vi.fn() } }));
});
afterEach(() => vi.restoreAllMocks());

describe('the list', () => {
    const all = { frame: FRAMES, banner: BANNERS, art: ART, title: TITLES };
    it('every piece has its own id, and needs a badge and level there is', () => {
        for (const list of Object.values(all)) {
            expect(new Set(list.map((x) => x.id)).size).toBe(list.length);
            for (const x of list.filter((y) => y.needs)) expect(BADGES.find((b) => b.id === x.needs.badge)?.levels.length, x.id).toBeGreaterThanOrEqual(x.needs.level);
        }
    });
    it('starts everyone with something of each kind', () => {
        expect([FRAMES, BANNERS, ART, TITLES].map((l) => l.filter((x) => !x.needs).length)).toEqual([3, 9, 10, 4]);
    });
    it('every level of every badge brings something to wear', () => {
        const brings = (badge, level) => Object.values(all).flat().some((x) => x.needs?.badge === badge && x.needs.level === level);
        expect(BADGES.flatMap((b) => b.levels.map((_, i) => [b.id, i + 1])).filter(([id, level]) => !brings(id, level))).toEqual([]);
    });
    it('says the same as the badges about which have no levels, and what a level is called', () => {
        expect([...ONCE].sort()).toEqual(BADGES.filter((b) => b.single && !b.given).map((b) => b.id).sort());
        expect([levelName('ee', 4), levelName('road', 7)]).toEqual(['Superconductor', 'Stop 7']);
        const plates = new Set(TITLES.map(plateOf));
        expect([...plates].map(String).sort()).toEqual(['copper', 'gold', 'jade', 'null', 'road', 'rose', 'silver', 'superconductor']);
    });
    it('gives everyone a banner to start with: free, always the same one, and not all one picture', () => {
        const free = BANNERS.filter((x) => !x.needs).map((x) => x.id);
        const starters = ['grid', 'waves', 'circuit', 'stars', 'windmills', 'bridge', 'chalkboard', 'field-lines']; // a free one added later isn't dealt out
        const given = Array.from({ length: 200 }, (_, i) => startingBanner(`learner-${i}`));
        expect([...new Set(given)].sort()).toEqual([...starters].sort());
        expect(free).toEqual(expect.arrayContaining(starters));
        expect(startingBanner('learner-7')).toBe(given[7]);
        // Moving a starter would change what people already show.
        expect(['a', 'b', 'c'].map(startingBanner)).toEqual(['circuit', 'stars', 'windmills']);
    });
    it('knows what it offers', () => {
        expect(isArt('art:tarsier')).toBe(true);
        for (const bad of ['art:../x', 'tarsier', 'pic:owl', null]) expect(isArt(bad)).toBe(false);
        expect(isPick('frame', 'laurel-4')).toBe(true);
        expect(isPick('frame', 'laurel-5')).toBe(false);
        expect(badgesNeeded({ avatar: 'pic:owl', banner: 'grid', frame: null })).toEqual([]);
        expect(badgesNeeded({ frame: 'mathematics-2', shownBadges: ['ee'] })).toEqual([{ badge: 'mathematics', level: 2 }, { badge: 'ee', level: 1 }]);
    });
});

describe('PUT /api/user/profile, what they wear', () => {
    it('saves what is earned or free, in one go', async () => {
        const res = await put({ frame: 'mathematics-2', banner: 'terraces', title: 'spiral-keeper', avatar: 'art:tarsier', shownBadges: ['pass-mark', 'mathematics'] });
        expect(res.status).toBe(200);
        expect(res.body.user).toMatchObject({ frame: 'mathematics-2', banner: 'terraces', title: 'spiral-keeper', avatar: 'art:tarsier', shownBadges: ['pass-mark', 'mathematics'] });
    });
    it.each([[{ frame: 'mathematics-3' }], [{ banner: 'lantern-night' }], [{ title: 'mender' }], [{ avatar: 'art:eagle' }], [{ shownBadges: ['ee'] }], [{ bio: 'hi', frame: 'laurel-1' }]])('refuses %j, not earned, and changes nothing', async (body) => {
        const res = await put(body);
        expect(res.status).toBe(403);
        expect(res.body.error).toMatch(/earned/);
        expect(prisma.user.update).not.toHaveBeenCalled();
    });
    it.each([[{ frame: 'gold' }], [{ banner: '../x' }], [{ title: 'Admin' }], [{ avatar: 'art:nobody' }], [{ shownBadges: ['a', 'b', 'c', 'd', 'e', 'f'] }], [{ shownBadges: ['ee', 'ee'] }]])('refuses %j, not offered', async (body) => {
        expect((await put(body)).status).toBe(400);
    });
    it('takes a frame off, and asks nothing of the badges for a change of words', async () => {
        expect((await put({ frame: null })).status).toBe(200);
        expect((await put({ bio: 'hello' })).status).toBe(200);
        expect(prisma.userBadge.findMany).not.toHaveBeenCalled();
    });
});

describe('a badge given by hand', () => {
    const boss = { Authorization: 'Bearer boss' };
    let made;
    beforeEach(() => {
        made = [];
        prisma.user.findUnique.mockImplementation(async ({ where }) => ({ ...row, id: where.id, role: where.id === 'boss' ? 'ADMIN' : 'USER' }));
        vi.spyOn(prisma.userBadge, 'upsert').mockImplementation(async ({ create }) => { made.push(create); return create; });
        vi.spyOn(prisma.userBadge, 'deleteMany').mockResolvedValue({ count: 1 });
    });

    it('is the admin’s to give, and only one that can’t be earned', async () => {
        const give = (as_, badge) => request(app).post('/api/people/ana/badges').set(as_).send({ badge });
        expect((await give({ Authorization: 'Bearer ben' }, 'given-champion')).status).toBe(403);
        expect((await give(boss, 'mathematics')).status).toBe(400);
        expect((await give(boss, 'given-champion')).status).toBe(201);
        expect(made).toEqual([{ userId: 'ana', badge: 'given-champion', level: 1 }]);
        expect((await request(app).get('/api/people/ana/badges').set({ Authorization: 'Bearer ben' })).status).toBe(403);
        held.push(['given-champion', 1]);
        const { body } = await request(app).get('/api/people/ana/badges').set(boss);
        expect(body.items.map((b) => [b.id, b.held])).toEqual([['given-champion', true], ['given-top', false], ['given-helper', false], ['given-passer', false], ['given-improved', false], ['given-attendance', false]]);
    });

    it('taken back, takes its title with it and leaves the rest', async () => {
        row = { ...row, title: 'night-champion', frame: 'mathematics-1', shownBadges: ['given-champion', 'mathematics'] };
        const res = await request(app).delete('/api/people/ana/badges/given-champion').set(boss);
        expect(res.status).toBe(200);
        expect(prisma.userBadge.deleteMany).toHaveBeenCalledWith({ where: { userId: 'ana', badge: 'given-champion' } });
        expect(row).toMatchObject({ title: null, frame: 'mathematics-1', shownBadges: ['mathematics'] });
        expect((await request(app).delete('/api/people/ana/badges/mathematics').set(boss)).status).toBe(400);
    });
});

describe('GET /api/people/:id', () => {
    it('shows what they wear, and only the badges they put on display, at the level held', async () => {
        row = { ...row, frame: 'mathematics-2', banner: 'terraces', title: 'spiral-keeper', shownBadges: ['mathematics', 'ee'] };
        const { body } = await request(app).get('/api/people/ana').set({ Authorization: 'Bearer ben' });
        expect(body).toMatchObject({ frame: 'mathematics-2', banner: 'terraces', title: 'spiral-keeper' });
        expect(body.badges).toEqual([{ id: 'mathematics', name: 'Mathematics', level: 2, single: false }]);
        expect(JSON.stringify(body)).not.toContain('pass-mark');
    });
});
