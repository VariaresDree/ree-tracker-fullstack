import { describe, it, expect, vi, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';

const firebaseAuth = require('firebase-admin/auth');
firebaseAuth.getAuth = () => ({ verifyIdToken: async (token) => ({ uid: token, email: `${token}@example.com` }) });

const prisma = require('../src/config/db');
const telemetryService = require('../src/services/telemetryService');
const recordAttempts = vi.fn();
telemetryService.recordAttempts = recordAttempts;
const analyticsRoutes = require('../src/routes/analyticsRoutes');

afterEach(() => { vi.restoreAllMocks(); });

describe('POST /api/analytics/telemetry-bulk', () => {
    it('says how many answers it could not match, so the app can report them', async () => {
        vi.spyOn(prisma.user, 'upsert').mockResolvedValue({ id: 'u1' });
        vi.spyOn(prisma.battleParticipant, 'findMany').mockResolvedValue([]);
        recordAttempts.mockResolvedValue({ written: 1, received: 2, skipped: 1, deduped: 0, updatedTheta: 0.1, sessionId: null, graded: [] });
        const app = express();
        app.use(express.json());
        app.use('/api/analytics', analyticsRoutes);
        const res = await request(app).post('/api/analytics/telemetry-bulk').set('Authorization', 'Bearer u1')
            .send({ attempts: [{ questionId: 'q1', isCorrect: true }, { questionId: 'gone', isCorrect: true }] });
        expect(res.status).toBe(200);
        expect(res.body).toMatchObject({ success: true, skipped: 1, updatedTheta: 0.1 });
    });
});
