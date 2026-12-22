import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';

// /api/user/links (CELE round, 2026-10): personal links. Same identity/Prisma
// pattern as
// outsideScoreRoutes.test.js; no Idempotency-Key is sent.

const verifyIdToken = vi.fn();
const firebaseAuth = require('firebase-admin/auth');
firebaseAuth.getAuth = () => ({ verifyIdToken });

const prisma = require('../src/config/db');

const UID = 'uid-links';
const as = (uid) => ({ Authorization: `Bearer ${uid}` });
const ID = '0f8b7c1e-9a3d-4e2f-8b6a-1c2d3e4f5a6b';

const link = (over = {}) => ({ id: ID, title: 'Machines folder', url: 'drive.google.com/drive/folders/abc', subject: 'EE', topicId: null, pinned: true, note: '', ...over });
const withoutId = (o) => { const { id: _id, ...rest } = o; return rest; };

function makeApp(file) {
    delete require.cache[require.resolve(`../src/routes/${file}`)];
    const app = express();
    app.use(express.json());
    app.use('/api/user', require(`../src/routes/${file}`));
    return app;
}

beforeEach(() => {
    verifyIdToken.mockImplementation(async (token) => ({ uid: token, email: `${token}@example.com` }));
    vi.spyOn(prisma.user, 'upsert').mockResolvedValue({ id: UID });
});

afterEach(() => vi.restoreAllMocks());

describe('links', () => {
    const app = () => makeApp('userLinkRoutes');

    it('lists the caller’s links, pinned first', async () => {
        const findMany = vi.spyOn(prisma.userLink, 'findMany').mockResolvedValue([]);
        await request(app()).get('/api/user/links').set(as(UID));
        expect(findMany.mock.calls[0][0]).toMatchObject({ where: { userId: UID }, orderBy: [{ pinned: 'desc' }, { createdAt: 'desc' }] });
    });

    it('stores the address with its https://, and refuses anything but http(s)', async () => {
        vi.spyOn(prisma.userLink, 'count').mockResolvedValue(0);
        const create = vi.spyOn(prisma.userLink, 'create').mockImplementation(async ({ data }) => data);
        let res = await request(app()).post('/api/user/links').set(as(UID)).send(link());
        expect(res.status).toBe(201);
        expect(create.mock.calls[0][0].data).toMatchObject({ userId: UID, url: 'https://drive.google.com/drive/folders/abc', pinned: true, note: null });
        for (const url of ['javascript:alert(1)', 'ftp://example.com/x', '']) {
            res = await request(app()).post('/api/user/links').set(as(UID)).send(link({ url }));
            expect(res.status).toBe(400);
        }
    });

    it('replaces and deletes only the caller’s link', async () => {
        const update = vi.spyOn(prisma.userLink, 'update').mockImplementation(async ({ data }) => ({ id: ID, ...data }));
        await request(app()).put(`/api/user/links/${ID}`).set(as(UID)).send(withoutId(link({ pinned: false })));
        expect(update.mock.calls[0][0].where).toEqual({ id: ID, userId: UID });
        const deleteMany = vi.spyOn(prisma.userLink, 'deleteMany').mockResolvedValue({ count: 1 });
        await request(app()).delete(`/api/user/links/${ID}`).set(as(UID));
        expect(deleteMany).toHaveBeenCalledWith({ where: { id: ID, userId: UID } });
    });
});
