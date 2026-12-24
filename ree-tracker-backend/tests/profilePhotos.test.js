import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';

// Learners' own photos: shown at once, removable by an admin, gone when
// replaced. And reports, which never say who sent them.

const firebaseAuth = require('firebase-admin/auth');
firebaseAuth.getAuth = () => ({ verifyIdToken: async (t) => ({ uid: t, email: `${t}@example.com` }) });

const prisma = require('../src/config/db');
const looks = require('../src/services/looks');

// The smallest thing the checks read as a JPEG: its start, any extra block, one
// frame header, then the scan.
const block = (marker, text) => Buffer.concat([Buffer.from([0xff, marker, 0, text.length + 2]), Buffer.from(text, 'latin1')]);
function jpeg({ width = 192, height = 192, size = 9000, extra = Buffer.alloc(0) } = {}) {
    const sof = Buffer.from([0xff, 0xc0, 0, 17, 8, height >> 8, height & 255, width >> 8, width & 255, 3, 1, 0x11, 0, 2, 0x11, 1, 3, 0x11, 1]);
    return Buffer.concat([Buffer.from([0xff, 0xd8]), extra, sof, Buffer.from([0xff, 0xda, 0, 2]), Buffer.alloc(size, 7), Buffer.from([0xff, 0xd9])]);
}
const b64 = (b) => b.toString('base64');

let app;
let db; // what the transaction wrote
const as = (uid) => ({ Authorization: `Bearer ${uid}` });
beforeEach(() => {
    looks._reset();
    app = express();
    app.use(express.json({ limit: '2mb' }));
    app.use('/api/people', require('../src/routes/peopleRoutes'));
    app.use('/api/photos', require('../src/routes/photoRoutes'));
    app.use('/api/user', require('../src/routes/userRoutes'));
    vi.spyOn(prisma.user, 'upsert').mockResolvedValue({ id: 'ana' });
    vi.spyOn(prisma.user, 'findUnique').mockImplementation(async ({ where }) => ({ id: where.id, role: where.id.startsWith('boss') ? 'ADMIN' : 'USER' }));
    db = {
        profilePhoto: { deleteMany: vi.fn(async () => ({ count: 1 })), create: vi.fn(async ({ data }) => data) },
        profileReport: { deleteMany: vi.fn(async () => ({ count: 0 })) },
        user: { update: vi.fn(async ({ data }) => ({ id: 'ana', ...data })), updateMany: vi.fn(async () => ({ count: 1 })) },
    };
    vi.spyOn(prisma, '$transaction').mockImplementation((fn) => fn(db));
});
afterEach(() => vi.restoreAllMocks());

describe('POST /api/people/me/photo', () => {
    const post = (data, who = 'ana') => request(app).post('/api/people/me/photo').set(as(who)).send({ data });

    it('shows at once: no approval, and it replaces the last one', async () => {
        const res = await post(b64(jpeg()));
        expect(res.status).toBe(201);
        expect(res.body.avatar).toMatch(/^photo:[0-9a-f]{32}$/);
        expect(db.profilePhoto.deleteMany).toHaveBeenCalledWith({ where: { userId: 'ana' } });
        expect(db.profilePhoto.create.mock.calls[0][0].data).toMatchObject({ userId: 'ana', id: res.body.avatar.slice(6) });
        expect(db.user.update.mock.calls[0][0]).toMatchObject({ where: { id: 'ana' }, data: { avatar: res.body.avatar, photoRemovedAt: null } });
        expect((await post(b64(jpeg()))).body.avatar).not.toBe(res.body.avatar); // never a guessable address
    });

    // Safari puts a details block even in a picture it drew itself, so they're
    // taken out here, not refused: refusing them refused every iPhone.
    it('takes out camera details and comments, and keeps the picture', async () => {
        const clean = jpeg();
        const res = await post(b64(jpeg({ extra: Buffer.concat([block(0xe1, 'Exif\0\0GPS 10.3N'), block(0xfe, 'my phone')]) })));
        expect(res.status).toBe(201);
        expect(db.profilePhoto.create.mock.calls[0][0].data.bytes.equals(clean)).toBe(true);
    });

    it('takes only what the app makes: a small square JPEG', async () => {
        const bad = [
            b64(jpeg({ width: 400, height: 192 })), b64(jpeg({ size: 41 * 1024 })), b64(jpeg().subarray(0, 21)),
            b64(Buffer.from('<svg onload=alert(1)>'.padEnd(80))), 'not base64!', '',
        ];
        for (const data of bad) expect((await post(data)).status, String(data).slice(0, 20)).toBe(400);
        expect(db.profilePhoto.create).not.toHaveBeenCalled();
    });
});

describe('GET /api/photos/:file', () => {
    const ID = 'a'.repeat(32);
    it('serves the photo for a day, and never from a copy of its own', async () => {
        const find = vi.spyOn(prisma.profilePhoto, 'findUnique').mockResolvedValue({ id: ID, bytes: jpeg() });
        const res = await request(app).get(`/api/photos/${ID}.jpg`);
        expect(res.status).toBe(200);
        expect(res.headers['content-type']).toBe('image/jpeg');
        expect(res.headers['cache-control']).toBe('private, max-age=86400');
        // Removed since: gone at once, whatever was served before.
        find.mockResolvedValue(null);
        expect((await request(app).get(`/api/photos/${ID}.jpg`)).status).toBe(404);
    });

    it('is gone, and never kept as gone, for one that was removed or never was', async () => {
        const find = vi.spyOn(prisma.profilePhoto, 'findUnique').mockResolvedValue(null);
        const res = await request(app).get(`/api/photos/${ID}.jpg`);
        expect(res.status).toBe(404);
        expect(res.headers['cache-control']).toBe('no-store');
        expect((await request(app).get('/api/photos/..%2f..%2fx.jpg')).status).toBe(404);
        expect(find).toHaveBeenCalledTimes(1);
    });
});

describe('an admin', () => {
    const PHOTO = 'b'.repeat(32);
    it('removes the photo they saw: the initial is back, the learner is told, its reports are settled', async () => {
        vi.spyOn(prisma.user, 'findMany').mockResolvedValueOnce([{ id: 'ana', avatar: `photo:${PHOTO}` }]);
        await looks.looksFor(['ana']);
        const res = await request(app).delete(`/api/people/ana/photo/${PHOTO}`).set(as('boss1'));
        expect(res.status).toBe(200);
        expect(db.profilePhoto.deleteMany).toHaveBeenCalledWith({ where: { userId: 'ana', id: PHOTO } });
        expect(db.user.updateMany.mock.calls[0][0]).toMatchObject({ where: { id: 'ana', avatar: `photo:${PHOTO}` }, data: { avatar: null, photoRemovedAt: expect.any(Date) } });
        // A report about the bio still waits.
        expect(db.profileReport.deleteMany).toHaveBeenCalledWith({ where: { aboutId: 'ana', about: 'picture' } });
        // Lists ask again rather than trust memory.
        const find = vi.spyOn(prisma.user, 'findMany').mockResolvedValue([{ id: 'ana', avatar: null }]);
        expect((await looks.looksFor(['ana'])).get('ana').avatar).toBeNull();
        expect(find).toHaveBeenCalled();
    });

    it('never removes a newer photo they haven’t seen', async () => {
        db.profilePhoto.deleteMany.mockResolvedValue({ count: 0 });
        const res = await request(app).delete(`/api/people/ana/photo/${PHOTO}`).set(as('boss5'));
        expect(res.status).toBe(409);
        expect(db.user.updateMany).not.toHaveBeenCalled();
        expect(db.profileReport.deleteMany).not.toHaveBeenCalled();
    });

    it('clearing the words settles only the reports about them', async () => {
        vi.spyOn(prisma.user, 'updateMany').mockResolvedValue({ count: 1 });
        const del = vi.spyOn(prisma.profileReport, 'deleteMany').mockResolvedValue({ count: 1 });
        await request(app).delete('/api/people/ana/words').set(as('boss6'));
        expect(del).toHaveBeenCalledWith({ where: { aboutId: 'ana', about: 'words' } });
    });

    it('sees reported profiles first, then the newest photos, and not who reported', async () => {
        const user = (id, over = {}) => ({ id, displayName: id, avatar: null, bio: null, school: null, photo: null, reportsAbout: [], ...over });
        vi.spyOn(prisma.user, 'findMany').mockResolvedValue([
            user('old', { avatar: 'photo:1', photo: { createdAt: new Date('2026-12-01') } }),
            user('new', { avatar: 'photo:2', photo: { createdAt: new Date('2026-12-20') } }),
            user('rude', { bio: 'x', reportsAbout: [{ about: 'words' }, { about: 'words' }, { about: 'name' }] }),
        ]);
        const res = await request(app).get('/api/people/photos').set(as('boss2'));
        expect(res.body.items.map((i) => i.uid)).toEqual(['rude', 'new', 'old']);
        expect(res.body.items[0]).toMatchObject({ reports: { words: 2, name: 1 }, postedAt: null });
        expect(JSON.stringify(prisma.user.findMany.mock.calls[0][0].select.reportsAbout)).not.toMatch(/userId|reporter/);
    });

    it('keeps a reported one, which settles its reports', async () => {
        const del = vi.spyOn(prisma.profileReport, 'deleteMany').mockResolvedValue({ count: 2 });
        expect((await request(app).delete('/api/people/ana/reports').set(as('boss3'))).status).toBe(200);
        expect(del).toHaveBeenCalledWith({ where: { aboutId: 'ana' } });
    });

    it('is the only one who can', async () => {
        const calls = [['get', '/api/people/photos'], ['delete', `/api/people/ana/photo/${PHOTO}`], ['delete', '/api/people/ana/reports']];
        for (const [method, path] of calls) expect((await request(app)[method](path).set(as('ben'))).status, path).toBe(403);
        expect(db.profilePhoto.deleteMany).not.toHaveBeenCalled();
    });
});

describe('POST /api/people/:id/report', () => {
    const report = (who, id, about) => request(app).post(`/api/people/${id}/report`).set(as(who)).send({ about });
    let upsert;
    beforeEach(() => { upsert = vi.spyOn(prisma.profileReport, 'upsert').mockResolvedValue({}); });

    it('is one per person per profile; the latest reason stands', async () => {
        expect((await report('ben', 'ana', 'picture')).status).toBe(201);
        expect(upsert.mock.calls[0][0]).toMatchObject({ where: { userId_aboutId: { userId: 'ben', aboutId: 'ana' } }, create: { userId: 'ben', aboutId: 'ana', about: 'picture' }, update: { about: 'picture' } });
    });

    it('refuses your own, a reason it doesn’t know, and no one', async () => {
        expect((await report('ana', 'ana', 'picture')).status).toBe(400);
        expect((await report('ben', 'ana', 'vibes')).status).toBe(400);
        upsert.mockRejectedValue(Object.assign(new Error('fk'), { code: 'P2003' }));
        expect((await report('ben', 'nobody', 'name')).status).toBe(404);
    });
});

describe('choosing a drawn picture', () => {
    it('deletes the photo it replaces, and clears the notice that one was removed', async () => {
        const res = await request(app).put('/api/user/profile').set(as('ana')).send({ avatar: 'pic:owl' });
        expect(res.status).toBe(200);
        expect(db.profilePhoto.deleteMany).toHaveBeenCalledWith({ where: { userId: 'ana' } });
        expect(db.user.update.mock.calls[0][0].data).toEqual({ avatar: 'pic:owl', photoRemovedAt: null });
    });

    it('can’t point at someone else’s photo', async () => {
        expect((await request(app).put('/api/user/profile').set(as('ana')).send({ avatar: `photo:${'a'.repeat(32)}` })).status).toBe(400);
    });
});
