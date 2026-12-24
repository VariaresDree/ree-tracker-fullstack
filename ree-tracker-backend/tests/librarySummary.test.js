import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';

const verifyIdToken = vi.fn();
const firebaseAuth = require('firebase-admin/auth');
firebaseAuth.getAuth = () => ({ verifyIdToken });

const prisma = require('../src/config/db');
const { mergeSubtopics, subtopicProgress } = require('@ree/shared/subtopics');
const { lessonProgress } = require('../src/services/librarySummary');
const libraryRoutes = require('../src/routes/libraryRoutes');

const day = (n) => new Date(Date.UTC(2026, 11, n));
const file = (id, over = {}) => ({ id, name: `File ${id}`, type: 'pdf', url: `https://x.test/${id}`, folderId: null, hidden: false, createdAt: day(1), ...over });
let app;
const get = () => request(app).get('/api/user/library').set({ Authorization: 'Bearer ana' });

beforeEach(() => {
    app = express();
    app.use('/api/user', libraryRoutes);
    verifyIdToken.mockImplementation(async (token) => ({ uid: token }));
    vi.spyOn(prisma.folder, 'findMany').mockResolvedValue([{ id: 'open', parentId: null, hidden: false }, { id: 'away', parentId: null, hidden: true }, { id: 'inside', parentId: 'away', hidden: false }]);
    vi.spyOn(prisma.material, 'findMany').mockResolvedValue([file('a', { folderId: 'open' }), file('b', { hidden: true }), file('c', { folderId: 'inside' }), file('site', { type: 'link' })]);
    vi.spyOn(prisma.syllabusSubtopic, 'findMany').mockResolvedValue([{ id: 's1', active: true }, { id: 's2', active: true }]);
    vi.spyOn(prisma.userSubtopic, 'findMany').mockResolvedValue([{ id: 's1', subtopicId: 's1', name: null, hidden: false, done: true }]);
    vi.spyOn(prisma.cardReview, 'count').mockResolvedValue(8);
    vi.spyOn(prisma.userNote, 'count').mockResolvedValue(3);
    vi.spyOn(prisma.bookmark, 'count').mockResolvedValue(18);
});
afterEach(() => vi.restoreAllMocks());

describe('GET /api/user/library', () => {
    it('needs a sign-in', async () => {
        expect((await request(app).get('/api/user/library')).status).toBe(401);
    });

    it('sends the counts, and neither counts nor names what the admin hid', async () => {
        const res = await get();
        expect(res.status).toBe(200);
        expect(res.body).toMatchObject({ handouts: { total: 2 }, lessons: { read: 1, total: 2 }, cardsDue: 8, notes: 3, bookmarks: 18 });
        expect(res.body.handouts.newest.map((m) => m.id)).toEqual(['a', 'site']);
        // Only a website carries its address.
        expect(res.body.handouts.newest.map((m) => m.url)).toEqual([undefined, 'https://x.test/site']);
    });

    it('counts only this learner’s own', async () => {
        await get();
        for (const spy of [prisma.userSubtopic.findMany, prisma.cardReview.count, prisma.userNote.count, prisma.bookmark.count]) expect(spy.mock.calls[0][0].where.userId).toBe('ana');
    });

    it('leaves out retired topics, which Lessons doesn’t list', async () => {
        await get();
        expect(prisma.syllabusSubtopic.findMany.mock.calls[0][0].where).toEqual({ topic: { active: true } });
        expect(prisma.userSubtopic.findMany.mock.calls[0][0].where.topic).toEqual({ active: true });
    });

    it('a failure is a plain 500', async () => {
        prisma.folder.findMany.mockRejectedValue(new Error('secret detail'));
        const res = await get();
        expect(res.status).toBe(500);
        expect(JSON.stringify(res.body)).not.toContain('secret');
    });
});

describe('lessonProgress', () => {
    it('agrees with the list Library › Lessons shows', () => {
        const suggested = [{ id: 'a', name: 'A', active: true }, { id: 'b', name: 'B', active: true }, { id: 'old', name: 'Old', active: false }, { id: 'old-read', name: 'Old', active: false }, { id: 'off', name: 'Off', active: true }];
        const mine = [
            { id: 'a', subtopicId: 'a', name: null, hidden: false, done: true }, { id: 'old-read', subtopicId: 'old-read', name: null, hidden: false, done: true },
            { id: 'off', subtopicId: 'off', name: null, hidden: true, done: true }, { id: 'own', subtopicId: null, name: 'Mine', hidden: false, done: false }, { id: 'blank', subtopicId: null, name: null, hidden: false, done: true },
        ];
        const shown = subtopicProgress(mergeSubtopics(suggested, mine));
        expect(lessonProgress(suggested, mine)).toEqual({ read: 2, total: 4 });
        expect(shown).toMatchObject({ done: 2, total: 4 });
    });
});
