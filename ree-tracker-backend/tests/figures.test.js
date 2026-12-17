import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';

// Pictures in questions: their kind and size read from the bytes, saved by an
// admin, served to anyone with the address, and kept by caches for a year.

const verifyIdToken = vi.fn();
const firebaseAuth = require('firebase-admin/auth');
firebaseAuth.getAuth = () => ({ verifyIdToken });

const prisma = require('../src/config/db');
const { invalidateRole } = require('../src/middlewares/roleMiddleware');
const { readFigure, MAX_FIGURE_BYTES } = require('../src/utils/figures');
const pictures = require('./helpers/pictures');
const routes = require('../src/routes/figureRoutes');

const app = () => { const a = express(); a.use(express.json({ limit: '2mb' })); a.use('/api/figures', routes); return a; };
const post = (body, uid) => request(app()).post('/api/figures').set({ Authorization: `Bearer ${uid}` }).send(body);

beforeEach(() => {
    verifyIdToken.mockImplementation(async (token) => ({ uid: token, email: `${token}@example.com` }));
    vi.spyOn(prisma.user, 'upsert').mockResolvedValue({ id: 'uid-admin' });
    vi.spyOn(prisma.user, 'findUnique').mockImplementation(async ({ where }) => ({ id: where.id, role: where.id === 'uid-admin' ? 'ADMIN' : 'USER' }));
    invalidateRole('uid-admin');
    invalidateRole('uid-user');
});
afterEach(() => vi.restoreAllMocks());

describe('readFigure', () => {
    it('reads each kind from its bytes, whatever the sender calls it', () => {
        for (const [key, mime, ext] of [['png', 'image/png', 'png'], ['jpg', 'image/jpeg', 'jpg'], ['webp', 'image/webp', 'webp'], ['webpLossless', 'image/webp', 'webp']]) {
            const f = readFigure(`data:image/gif;base64,${pictures[key]}`);
            expect(f).toMatchObject({ mime, width: 40, height: 24 });
            expect(f.path).toBe(`/figures/${f.id}-40x24.${ext}`);
        }
        expect(readFigure(pictures.png).id).toBe(readFigure(pictures.png).id);
        expect(readFigure(pictures.png).id).not.toBe(readFigure(pictures.jpg).id);
    });

    it('turns away an SVG, a cut-short file and one over the limit', () => {
        const b64 = (b) => Buffer.from(b).toString('base64');
        expect(readFigure(b64('<svg xmlns="http://www.w3.org/2000/svg" onload="alert(1)"></svg>')).error).toMatch(/isn't a PNG/);
        expect(readFigure(b64(Buffer.from(pictures.jpg, 'base64').subarray(0, 40))).error).toMatch(/isn't a PNG/);
        expect(readFigure('').error).toMatch(/isn't a PNG/);
        const big = Buffer.concat([Buffer.from(pictures.png, 'base64'), Buffer.alloc(MAX_FIGURE_BYTES)]);
        expect(readFigure(b64(big)).error).toMatch(/too large/);
    });
});

describe('/api/figures', () => {
    it('saves an admin’s picture and nobody else’s', async () => {
        const saved = vi.spyOn(prisma.figure, 'createMany').mockResolvedValue({ count: 1 });
        const res = await post({ data: pictures.webp }, 'uid-admin');
        expect(res.status).toBe(201);
        expect(res.body.path).toMatch(/^\/figures\/[0-9a-f]{32}-40x24\.webp$/);
        expect((await post({ data: pictures.webp }, 'uid-user')).status).toBe(403);
        expect((await request(app()).post('/api/figures').send({ data: pictures.webp })).status).toBe(401);
        expect((await post({ data: 'bm90IGEgcGljdHVyZQ==' }, 'uid-admin')).status).toBe(400);
        expect(saved).toHaveBeenCalledTimes(1);
    });

    it('serves it without a sign-in, cached for good; a miss is never cached', async () => {
        const bytes = Buffer.from(pictures.png, 'base64');
        const { id } = readFigure(pictures.png);
        vi.spyOn(prisma.figure, 'findUnique').mockImplementation(async ({ where }) => (where.id === id ? { mime: 'image/png', bytes } : null));
        const hit = await request(app()).get(`/api/figures/${id}-40x24.png`);
        expect(hit.status).toBe(200);
        expect(hit.headers['content-type']).toBe('image/png');
        expect(hit.headers['cache-control']).toContain('immutable');
        expect(Buffer.compare(hit.body, bytes)).toBe(0);
        for (const bad of [`${'b'.repeat(32)}-40x24.png`, 'nonsense.png']) {
            const miss = await request(app()).get(`/api/figures/${bad}`);
            expect(miss.status).toBe(404);
            expect(miss.headers['cache-control']).toBe('no-store');
        }
    });
});
