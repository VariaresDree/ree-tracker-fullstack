import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';

// Smart Drill v2. The old route:
//  • ranked subtopics by raw accuracy on the legacy `subtopic` string;
//  • did not exclude flagged questions from its first query;
//  • stripped `answer` from every item — so the client, which grades practice
//    locally, marked EVERY drill MCQ wrong and flashcards revealed a blank.

const verifyIdToken = vi.fn();
const firebaseAuth = require('firebase-admin/auth');
firebaseAuth.getAuth = () => ({ verifyIdToken });

const prisma = require('../src/config/db');
const smartDrillRoutes = require('../src/routes/smartDrillRoutes');

const UID = 'uid-drill';
const as = (uid) => ({ Authorization: `Bearer ${uid}` });

function makeApp() {
    const app = express();
    app.use(express.json());
    app.use('/api/smart-drill', smartDrillRoutes);
    return app;
}

const full = (id, over = {}) => ({ id, subject: 'EE', subtopic: 'Protection', text: `Q ${id}`, options: ['A', 'B'], answer: 'A', fixedExplanation: 'why', isFlagged: false, ...over });

let questionFindMany;
let attemptFindMany;

beforeEach(() => {
    verifyIdToken.mockImplementation(async (token) => ({ uid: token, email: `${token}@example.com` }));
    vi.spyOn(prisma.user, 'upsert').mockResolvedValue({ id: UID });
    vi.spyOn(prisma.user, 'findUnique').mockResolvedValue({ thetaRating: 0, standardError: 0.5 });
    vi.spyOn(prisma.userAbility, 'findMany').mockResolvedValue([{ subject: 'EE', theta: 0.2, se: 0.4 }]);
    vi.spyOn(prisma.userTopicPerformance, 'findMany').mockResolvedValue([
        { topic: 'Protection', subject: 'EE', topicId: 't-prot', attempts: 12, correct: 4, pMastery: 0.3, masteryN: 12, lastPracticedAt: new Date() },
        { topic: 'Algebra', subject: 'Mathematics', topicId: 't-alg', attempts: 12, correct: 11, pMastery: 0.9, masteryN: 12, lastPracticedAt: new Date() },
    ]);
    vi.spyOn(prisma.syllabusWeight, 'findMany').mockResolvedValue([]);
    vi.spyOn(prisma.topic, 'findUnique').mockResolvedValue({ id: 't-prot', name: 'Protection', subject: 'EE' });
    // The learner's record by tagged subtopic: none by default.
    vi.spyOn(prisma, '$queryRaw').mockResolvedValue([]);
    // Attempts: the recently-seen read (select questionId, createdAt window)
    // and the blind-spot read (confidently wrong).
    attemptFindMany = vi.spyOn(prisma.questionAttempt, 'findMany').mockImplementation(async (args) => {
        if (args.where?.confidenceLevel === 'HIGH') return [{ questionId: 'q-blind' }];
        return [{ questionId: 'q-seen' }];
    });
    // Two shapes of question read: candidate params (select), and the final
    // full rows (no select).
    questionFindMany = vi.spyOn(prisma.question, 'findMany').mockImplementation(async (args) => {
        if (args.select) {
            return ['q1', 'q2', 'q3', 'q-seen', 'q-blind'].map((id) => ({ id, irtA: 1, irtB: 0, irtC: 0.2, difficulty: null }));
        }
        return args.where.id.in.map((id) => full(id));
    });
});

afterEach(() => { vi.restoreAllMocks(); });

describe('GET /api/smart-drill', () => {
    it('serves drill items WITH answers, never flagged, never seen in the last day', async () => {
        const res = await request(makeApp()).get('/api/smart-drill?limit=3').set(as(UID));

        expect(res.status).toBe(200);
        expect(res.body.items.length).toBeGreaterThan(0);
        for (const q of res.body.items) {
            expect(q.answer).toBe('A');
            expect(q.id).not.toBe('q-seen');
        }

        const candidateRead = questionFindMany.mock.calls.find(([a]) => a.select)[0];
        expect(candidateRead.where.isFlagged).toBe(false);
        const finalRead = questionFindMany.mock.calls.find(([a]) => !a.select)[0];
        expect(finalRead.where.isFlagged).toBe(false);

        const recent = attemptFindMany.mock.calls.find(([a]) => a.where?.createdAt)[0];
        expect(recent.where.userId).toBe(UID);
    });

    it('targets the weakest topic by decayed mastery × weight when none is named', async () => {
        const res = await request(makeApp()).get('/api/smart-drill?limit=3').set(as(UID));
        expect(res.body.weakAreas[0]).toMatchObject({ topic: 'Protection', subject: 'EE' });
        const candidateRead = questionFindMany.mock.calls.find(([a]) => a.select)[0];
        expect(candidateRead.where.OR).toEqual(expect.arrayContaining([{ topicId: 't-prot' }, { subtopic: 'Protection' }]));
    });

    it('a topic only ever left blank doesn’t outrank one the learner gets wrong', async () => {
        prisma.userTopicPerformance.findMany.mockResolvedValue([
            { topic: 'Relays', subject: 'EE', topicId: 't-rel', attempts: 2, correct: 0, pMastery: null, masteryN: 0, lastPracticedAt: null },
            { topic: 'Protection', subject: 'EE', topicId: 't-prot', attempts: 20, correct: 6, pMastery: 0.04, masteryN: 20, lastPracticedAt: new Date() },
        ]);
        const res = await request(makeApp()).get('/api/smart-drill?limit=3').set(as(UID));
        expect(res.body.weakAreas[0].topic).toBe('Protection');
    });

    it('drills a named topic', async () => {
        const res = await request(makeApp()).get('/api/smart-drill?limit=3&topicId=t-prot').set(as(UID));
        expect(res.status).toBe(200);
        expect(res.body.weakAreas).toEqual([expect.objectContaining({ topic: 'Protection', topicId: 't-prot' })]);
    });

    it('blind-spot mode leads with the questions answered confidently wrong', async () => {
        const res = await request(makeApp()).get('/api/smart-drill?limit=3&topicId=t-prot&mode=blind-spot').set(as(UID));
        expect(res.body.items.map((q) => q.id)).toContain('q-blind');
        const blindRead = attemptFindMany.mock.calls.find(([a]) => a.where?.confidenceLevel === 'HIGH')[0];
        expect(blindRead.where).toMatchObject({ userId: UID, isCorrect: false });
    });

    // 2026-11-15: about half of a topic's items from its weakest tagged subtopic.
    it('leans on the weakest subtopic in the topic, and says which', async () => {
        prisma.$queryRaw.mockResolvedValue([
            { topicId: 't-prot', subtopicId: 's-relay', name: 'Relays', answered: 9, correct: 2 },
            { topicId: 't-prot', subtopicId: 's-fuse', name: 'Fuses', answered: 6, correct: 5 },
        ]);
        questionFindMany.mockImplementation(async (args) => {
            if (args.select) {
                const ids = args.where.subtopicId === 's-relay' ? ['r1', 'r2', 'r3'] : ['q1', 'q2', 'q3', 'q4'];
                return ids.map((id) => ({ id, irtA: 1, irtB: 0, irtC: 0.2, difficulty: null }));
            }
            return args.where.id.in.map((id) => full(id));
        });
        const res = await request(makeApp()).get('/api/smart-drill?limit=4&topicId=t-prot').set(as(UID));
        expect(res.body.weakAreas[0].subtopic).toEqual({ id: 's-relay', name: 'Relays', answered: 9, correct: 2 });
        const ids = res.body.items.map((q) => q.id);
        expect(ids).toHaveLength(4);
        expect(ids.filter((id) => id.startsWith('r'))).toHaveLength(2);
        const lean = questionFindMany.mock.calls.find(([q]) => q.select && q.where.subtopicId)[0];
        expect(lean.where).toMatchObject({ isFlagged: false, topicId: 't-prot', subtopicId: 's-relay' });
    });

    it('no subtopic below the weak line, or a failed count, drills the whole topic as before', async () => {
        prisma.$queryRaw.mockResolvedValue([{ topicId: 't-prot', subtopicId: 's-fuse', name: 'Fuses', answered: 6, correct: 5 }]);
        let res = await request(makeApp()).get('/api/smart-drill?limit=3&topicId=t-prot').set(as(UID));
        expect(res.body.weakAreas[0].subtopic).toBeNull();
        prisma.$queryRaw.mockRejectedValue(new Error('db down'));
        res = await request(makeApp()).get('/api/smart-drill?limit=3&topicId=t-prot').set(as(UID));
        expect(res.status).toBe(200);
        expect(res.body.items.length).toBeGreaterThan(0);
        expect(questionFindMany.mock.calls.some(([q]) => q.where?.subtopicId)).toBe(false);
    });

    it('a learner with no history gets an empty drill, not an error', async () => {
        prisma.userTopicPerformance.findMany.mockResolvedValue([]);
        const res = await request(makeApp()).get('/api/smart-drill').set(as(UID));
        expect(res.status).toBe(200);
        expect(res.body).toMatchObject({ items: [], weakAreas: [] });
    });
});
