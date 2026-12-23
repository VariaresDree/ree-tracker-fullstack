import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';

// GET /api/config/subtopics: the names are read fresh each time, and the count of
// questions, one scan of the whole bank, is shared by everyone for a few minutes.
const verifyIdToken = vi.fn();
const firebaseAuth = require('firebase-admin/auth');
firebaseAuth.getAuth = () => ({ verifyIdToken });

const prisma = require('../src/config/db');
const questionBankCache = require('../src/services/questionBankCache');
const configRoutes = require('../src/routes/configRoutes');

const ROW = { id: 's1', topicId: 't1', name: 'Ohm’s law', sortOrder: 0, active: true, topic: { name: 'Electric Circuits 1', subject: 'EE' } };
let app;
let names;
let counts;
const ask = () => request(app).get('/api/config/subtopics').set({ Authorization: 'Bearer u1' });

beforeEach(() => {
  questionBankCache.invalidateAll();
  verifyIdToken.mockResolvedValue({ uid: 'u1' });
  names = vi.spyOn(prisma.syllabusSubtopic, 'findMany').mockResolvedValue([ROW]);
  counts = vi.spyOn(prisma.question, 'groupBy').mockResolvedValue([{ subtopicId: 's1', _count: { _all: 12 } }]);
  app = express();
  app.use('/api/config', configRoutes);
});
afterEach(() => { vi.restoreAllMocks(); questionBankCache.invalidateAll(); });

describe('GET /api/config/subtopics', () => {
  it('counts the bank once for everyone, and reads the names each time', async () => {
    const first = await ask();
    expect(first.status).toBe(200);
    expect(first.body.items).toEqual([{ id: 's1', topicId: 't1', name: 'Ohm’s law', sortOrder: 0, active: true, topicName: 'Electric Circuits 1', subject: 'EE', questions: 12 }]);
    names.mockResolvedValue([{ ...ROW, name: 'Ohm’s and Kirchhoff’s laws' }]);
    const second = await ask();
    expect(second.body.items[0]).toMatchObject({ name: 'Ohm’s and Kirchhoff’s laws', questions: 12 });
    expect(counts).toHaveBeenCalledTimes(1);
  });

  it('counts again once the bank changes', async () => {
    await ask();
    questionBankCache.invalidateAll();
    counts.mockResolvedValue([{ subtopicId: 's1', _count: { _all: 13 } }]);
    expect((await ask()).body.items[0].questions).toBe(13);
  });
});
