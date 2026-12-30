import { describe, it, expect, vi, beforeAll, beforeEach, afterAll, afterEach } from 'vitest';
import express from 'express';
import request from 'supertest';

// Battle nights over a real database: the date shown, "I'm in", the first
// arrival making the date's battle (and two at once sharing it), a weekly
// night's fresh questions, and who may set or change one.

const verifyIdToken = vi.fn(async (token) => ({ uid: token, email: `${token}@example.test` }));
const firebaseAuth = require('firebase-admin/auth');
firebaseAuth.getAuth = () => ({ verifyIdToken });

const prisma = require('../../src/config/db');
const nights = require('../../src/services/battleNights');
const { WEEK_MS } = require('@ree/shared/battleNights');

const RUN = `bn${Date.now().toString(36)}`;
const ADMIN = `${RUN}-admin`;
const A = `${RUN}-a`;
const B = `${RUN}-b`;
const TOPIC = `${RUN}-topic`;
const MIN = 60_000;
const START = Date.now() + 3 * 24 * 60 * MIN;
const CONFIG = { mode: 'subject', subject: 'EE', subtopic: TOPIC, count: 5, isPrcStandard: false };
const body = (over = {}) => ({ config: CONFIG, timeLimitSecs: 1800, startsAt: new Date(START).toISOString(), weekly: true, ...over });

const app = express();
app.use(express.json());
app.use('/api/battles', require('../../src/routes/battleRoutes'));
const call = (method, path, uid, data) => request(app)[method](`/api/battles/nights${path}`).set({ Authorization: `Bearer ${uid}` }).send(data);

const made = [];
const setNight = async (over) => {
    const res = await call('post', '/', ADMIN, body(over));
    expect(res.status).toBe(201);
    made.push(res.body.night.id);
    return res.body.night;
};

beforeAll(async () => {
    await prisma.user.createMany({
        data: [
            { id: ADMIN, email: `${ADMIN}@example.test`, role: 'ADMIN', displayName: 'Rey' },
            { id: A, email: `${A}@example.test`, displayName: 'Ana' },
            { id: B, email: `${B}@example.test`, displayName: 'Ben' },
        ],
    });
    await prisma.question.createMany({
        data: Array.from({ length: 12 }, (_, n) => ({ id: `${RUN}-q${n}`, subject: 'EE', subtopic: TOPIC, text: `Q${n}`, options: ['A', 'B', 'C', 'D'], answer: 'A' })),
    });
});
let clock;
beforeEach(() => { clock = null; vi.spyOn(nights, 'now').mockImplementation(() => clock ?? Date.now()); });
afterEach(() => vi.restoreAllMocks());
afterAll(async () => {
    await prisma.battle.deleteMany({ where: { hostId: ADMIN } });
    await prisma.battleNight.deleteMany({ where: { id: { in: made } } });
    await prisma.question.deleteMany({ where: { id: { startsWith: RUN } } });
    await prisma.user.deleteMany({ where: { id: { startsWith: RUN } } });
    await prisma.$disconnect();
});

describe('setting a night', () => {
    it('is for admins, and needs a time still to come', async () => {
        expect((await call('post', '/', A, body())).status).toBe(403);
        expect((await call('post', '/', ADMIN, body({ startsAt: new Date(Date.now() - MIN).toISOString() }))).status).toBe(400);
        expect((await call('post', '/', ADMIN, body({ config: { mode: 'assigned', assignedExamId: 'x' } }))).status).toBe(400);
        const n = await setNight();
        expect(n).toMatchObject({ phase: 'upcoming', weekly: true, timeLimitSecs: 1800, goingCount: 0, going: [], mine: false });
        expect(Date.parse(n.startsAt)).toBe(START);
        expect((await call('put', `/${n.id}`, A, body())).status).toBe(403);
        expect((await call('delete', `/${n.id}`, A)).status).toBe(403);
    });

    it('moving the date skips a week and keeps the link; sign-ups are for their own date', async () => {
        const n = await setNight();
        await call('post', `/${n.id}/signup`, A, { going: true });
        const res = await call('put', `/${n.id}`, ADMIN, body({ startsAt: new Date(START + WEEK_MS).toISOString() }));
        expect(res.status).toBe(200);
        expect(res.body.night).toMatchObject({ id: n.id, goingCount: 0 });
        expect(Date.parse(res.body.night.startsAt)).toBe(START + WEEK_MS);
    });

    it('can’t be changed or removed while its lobby is open', async () => {
        const n = await setNight();
        clock = START - 5 * MIN;
        expect((await call('put', `/${n.id}`, ADMIN, body())).status).toBe(409);
        expect((await call('delete', `/${n.id}`, ADMIN)).status).toBe(409);
        clock = null;
        expect((await call('delete', `/${n.id}`, ADMIN)).status).toBe(204);
        expect((await call('get', `/${n.id}`, A)).status).toBe(404);
    });
});

describe('“I’m in”', () => {
    it('shows the names, once each, and can be taken back', async () => {
        const n = await setNight();
        await call('post', `/${n.id}/signup`, A, { going: true });
        await call('post', `/${n.id}/signup`, A, { going: true });
        const res = await call('post', `/${n.id}/signup`, B, { going: true });
        expect(res.body.night.goingCount).toBe(2);
        expect(res.body.night.going.map((p) => p.displayName)).toEqual(['Ana', 'Ben']);
        expect(res.body.night.mine).toBe(true);
        expect((await call('post', `/${n.id}/signup`, B, { going: false })).body.night).toMatchObject({ goingCount: 1, mine: false });
        const list = await call('get', '/', ADMIN);
        expect(list.body.items.find((i) => i.id === n.id)).toMatchObject({ goingCount: 1, mine: false });
        expect(JSON.stringify(list.body)).not.toContain('@example.test');
    });
});

describe('opening the lobby', () => {
    it('not before ten minutes to; then two people at once share one battle, with no questions before the start', async () => {
        const n = await setNight();
        clock = START - 11 * MIN;
        expect((await call('post', `/${n.id}/enter`, A)).status).toBe(409);
        clock = START - 10 * MIN;
        const draws = vi.spyOn(require('../../src/services/battleCreate'), 'createBattle');
        const [a, b] = await Promise.all([call('post', `/${n.id}/enter`, A), call('post', `/${n.id}/enter`, B)]);
        expect(draws).toHaveBeenCalledTimes(1); // the second waits for the first's lobby
        expect([a.status, b.status]).toEqual([200, 200]);
        expect(a.body.battleId).toBe(b.body.battleId);
        // Someone whose look for a lobby came just before it was made: still that one, no new draw.
        const early = vi.spyOn(prisma.battle, 'findMany').mockResolvedValueOnce([]);
        expect((await call('post', `/${n.id}/enter`, B)).body.battleId).toBe(a.body.battleId);
        early.mockRestore();
        expect(draws).toHaveBeenCalledTimes(1);
        const row = await prisma.battle.findUnique({ where: { id: a.body.battleId } });
        expect(row).toMatchObject({ hostId: ADMIN, nightId: n.id, status: 'WAITING', timeLimitSecs: 1800 });
        expect(row.scheduledFor.getTime()).toBe(START);
        expect(row.questions).toHaveLength(5);

        const get = await request(app).get(`/api/battles/${row.id}`).set({ Authorization: `Bearer ${A}` });
        expect(get.body.battle.questions).toEqual([]);
        const view = (await call('get', `/${n.id}`, A)).body;
        expect(view.night.phase).toBe('open');
        expect(JSON.stringify(view)).not.toContain(`${RUN}-q`);
    });

    it('while it runs, says when it ends; once over, the next date, with other questions', async () => {
        const n = await setNight();
        clock = START;
        const first = (await call('post', `/${n.id}/enter`, A)).body.battleId;
        const startedAt = new Date(START);
        await prisma.battle.update({ where: { id: first }, data: { status: 'IN_PROGRESS', startedAt } });
        clock = START + 8 * MIN;
        const live = (await call('get', `/${n.id}`, B)).body.night;
        expect(live).toMatchObject({ phase: 'live', part: null });
        // Whoever is in it already is told so, on the page and in the list; then that their answers are in.
        await prisma.battleParticipant.create({ data: { battleId: first, userId: B, displayName: 'B' } });
        expect((await call('get', `/${n.id}`, B)).body.night.part).toBe('playing');
        expect((await call('get', '/', A)).body.items.find((x) => x.id === n.id).part).toBe(null);
        await prisma.battleParticipant.updateMany({ where: { battleId: first, userId: B }, data: { finishedAt: startedAt } });
        expect((await call('get', '/', B)).body.items.find((x) => x.id === n.id).part).toBe('done');
        expect(Date.parse(live.endsAt)).toBe(START + 30 * MIN);
        expect((await call('post', `/${n.id}/enter`, B)).body.battleId).toBe(first);

        await prisma.battle.update({ where: { id: first }, data: { status: 'COMPLETED' } });
        const next = (await call('get', `/${n.id}`, B)).body.night;
        expect(next.phase).toBe('upcoming');
        expect(Date.parse(next.startsAt)).toBe(START + WEEK_MS);

        clock = START + WEEK_MS;
        const second = (await call('post', `/${n.id}/enter`, A)).body.battleId;
        expect(second).not.toBe(first);
        const ids = async (id) => (await prisma.battle.findUnique({ where: { id } })).questions.map((q) => q.id);
        const [last, now] = [await ids(first), await ids(second)];
        expect(now.filter((id) => last.includes(id))).toEqual([]);
    });

    it('a one-off night called off for want of players is gone from the list', async () => {
        const n = await setNight({ weekly: false });
        clock = START + 9 * MIN;
        expect((await call('get', `/${n.id}`, A)).body.night.phase).toBe('open');
        clock = START + 10 * MIN + 1;
        expect((await call('get', `/${n.id}`, A)).body.night.phase).toBe('over');
        expect((await call('post', `/${n.id}/enter`, A)).status).toBe(409);
        expect((await call('get', '/', A)).body.items.some((i) => i.id === n.id)).toBe(false);
    });

    it('a mix of 20 is 9 EE, 6 ESAS and 5 Math, not a hundred', async () => {
        const questionPool = require('../../src/services/questionPool');
        const mix = vi.spyOn(questionPool, 'sampleBlendedPool');
        const n = await setNight({ config: { mode: 'blended', subject: 'Blended', count: 20, isPrcStandard: false } });
        clock = START;
        await call('post', `/${n.id}/enter`, A);
        expect(mix.mock.calls[0][0]).toBe(20);
        expect(require('@ree/shared').apportionItems(20, questionPool.DEFAULT_SYLLABUS_WEIGHTS)).toEqual({ EE: 9, ESAS: 6, Mathematics: 5 });
    });
});

describe('after it', () => {
    it('says how it went, the first three only, and gives its questions to whoever missed it', async () => {
        const n = await setNight();
        clock = START - 5 * MIN;
        const { battleId } = (await call('post', `/${n.id}/enter`, A)).body;
        expect((await call('get', `/${n.id}/last`, B)).status).toBe(404); // not over: no keys
        const others = ['c', 'd', 'e'].map((x) => `${RUN}-${x}`);
        await prisma.user.createMany({ data: others.map((id, i) => ({ id, email: `${id}@example.test`, displayName: `P${i}` })) });
        const startedAt = new Date(Date.now() - 40 * MIN);
        await prisma.battle.update({ where: { id: battleId }, data: { status: 'COMPLETED', startedAt } });
        const row = (userId, score, placement) => ({ battleId, userId, score, total: 5, timeTakenSecs: 60, placement, eloBefore: 1200, eloAfter: 1200, eloDelta: 0, tierBefore: 'x', tierAfter: 'x' });
        await prisma.battleOutcome.createMany({ data: [row(A, 5, 1), row(others[0], 4, 2), row(others[1], 3, 3), row(others[2], 1, 4)] });

        clock = START + 60 * MIN;
        const missed = (await call('get', `/${n.id}`, B)).body.night;
        expect(missed).toMatchObject({ phase: 'upcoming', last: { at: new Date(START).toISOString(), count: 5, players: 4, average: 3, played: false, answered: 0 } });
        expect(missed.last.top).toEqual([{ displayName: 'Ana', score: 5 }, { displayName: 'P0', score: 4 }, { displayName: 'P1', score: 3 }]);
        expect(JSON.stringify(missed.last)).not.toContain('P2'); // nobody hears who came last
        expect((await call('get', `/${n.id}`, A)).body.night.last.played).toBe(true);
        expect((await call('get', '/', B)).body.items.find((i) => i.id === n.id).last.players).toBe(4);

        const { questions } = (await call('get', `/${n.id}/last`, B)).body;
        expect(questions).toHaveLength(5);
        expect(questions[0]).toMatchObject({ answer: 'A', options: ['A', 'B', 'C', 'D'] });
        // Two answered in Practice: three are left.
        await prisma.questionAttempt.createMany({ data: questions.slice(0, 2).map((q) => ({ userId: B, questionId: q.id, subject: 'EE', subtopic: TOPIC, isCorrect: true, selectedAnswer: 'A', clientAttemptId: `${RUN}:${q.id}` })) });
        expect((await call('get', `/${n.id}`, B)).body.night.last.answered).toBe(2);
        expect((await call('get', `/${n.id}/last`, B)).body.questions.map((q) => q.id)).toEqual(questions.slice(2).map((q) => q.id));

        clock = START + 8 * 24 * 60 * MIN;
        expect((await call('get', `/${n.id}`, B)).body.night.last).toBeNull();
        expect((await call('get', `/${n.id}/last`, B)).status).toBe(404);
    });
});

describe('the reminder before it', () => {
    it('goes once, to those who are in and have a device', async () => {
        const pushService = require('../../src/services/pushService');
        const { sendNightReminders } = require('../../src/services/nightReminders');
        const send = vi.spyOn(pushService, 'sendToUser').mockResolvedValue({ delivered: 1 });
        const n = await setNight();
        await call('post', `/${n.id}/signup`, A, { going: true });
        await call('post', `/${n.id}/signup`, B, { going: true });
        await prisma.deviceToken.create({ data: { userId: A, token: `${RUN}-device`, platform: 'web' } });
        const mine = () => send.mock.calls.filter(([, m]) => m.data.route.endsWith(n.id)).map(([userId]) => userId);
        const now = new Date(START - 55 * MIN);
        await sendNightReminders({ now });
        await sendNightReminders({ now });
        expect(mine()).toEqual([A]);
        send.mockRestore();
    });
});

describe('removing', () => {
    it('an account takes its sign-ups with it; a night leaves its battles', async () => {
        const gone = `${RUN}-gone`;
        await prisma.user.create({ data: { id: gone, email: `${gone}@example.test` } });
        const n = await setNight();
        await call('post', `/${n.id}/signup`, gone, { going: true });
        clock = START;
        const { battleId } = (await call('post', `/${n.id}/enter`, A)).body;
        clock = null;
        await prisma.user.delete({ where: { id: gone } });
        expect(await prisma.battleNightSignup.count({ where: { nightId: n.id } })).toBe(0);
        await prisma.battleNight.delete({ where: { id: n.id } });
        expect(await prisma.battle.findUnique({ where: { id: battleId } })).toMatchObject({ nightId: null });
    });
});
