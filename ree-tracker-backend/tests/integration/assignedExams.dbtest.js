import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

// Assigned exams against a real Postgres: a finalised sitting is tagged only
// when its answers are the exam's, and the JSON-path reads behind the learner's
// list and the reviewer's results find the tagged sittings.

const prisma = require('../../src/config/db');
const { finalizeSession, hideSession, unhideSession } = require('../../src/services/examHistory');
const assignedExams = require('../../src/services/assignedExams');

const RUN = `ax${Date.now().toString(36)}`;
const U = (n) => `${RUN}-u${n}`;
const Q = (n) => `${RUN}-q${n}`;
const S = (n) => `${RUN}-s${n}`;
let examId;

async function sit(sessionId, userId, questionIds, correct) {
    await prisma.examSession.create({
        data: { id: sessionId, userId, mode: 'BOARD_SIM', targetSubject: 'EE', score: correct, totalQuestions: questionIds.length, timeTakenSecs: 60, verdict: 'IN_PROGRESS', config: {} },
    });
    await prisma.questionAttempt.createMany({
        data: questionIds.map((qid, i) => ({
            userId, sessionId, questionId: qid, subject: 'EE', subtopic: 'Circuits', isCorrect: i < correct,
            selectedAnswer: 'a', itemIndex: i, clientAttemptId: `${sessionId}:${qid}`,
        })),
    });
}

beforeAll(async () => {
    await prisma.user.createMany({ data: [1, 2, 3].map((n) => ({ id: U(n), email: `${U(n)}@example.test`, displayName: `Learner ${n}` })) });
    await prisma.question.createMany({
        data: [1, 2, 3, 4, 5, 6].map((n) => ({ id: Q(n), subject: 'EE', subtopic: 'Circuits', text: `Q${n}`, options: ['a', 'b'], answer: 'a' })),
    });
    ({ id: examId } = await assignedExams.create(
        { title: `${RUN} exam`, description: null, questionIds: [1, 2, 3, 4, 5].map(Q), timeLimitSecs: 600, status: 'published' },
        U(1),
    ));
    const five = [1, 2, 3, 4, 5].map(Q);
    await sit(S(1), U(1), five, 2); // 40%, first
    await sit(S(2), U(1), five, 5); // 100%, a retake
    await sit(S(3), U(2), five, 4); // 80%
    await sit(S(4), U(3), five, 3); // 60%
    await sit(S(5), U(3), [Q(1), Q(6)], 2); // holds a question outside the exam
    for (const [s, u] of [[1, 1], [2, 1], [3, 2], [4, 3], [5, 3]]) {
        await finalizeSession({ userId: U(u), sessionId: S(s), meta: { kind: 'assigned', assignedExamId: examId } });
    }
});

afterAll(async () => {
    await prisma.questionAttempt.deleteMany({ where: { userId: { startsWith: RUN } } });
    await prisma.examSession.deleteMany({ where: { userId: { startsWith: RUN } } });
    await prisma.assignedExam.deleteMany({ where: { title: { startsWith: RUN } } });
    await prisma.question.deleteMany({ where: { id: { startsWith: RUN } } });
    await prisma.user.deleteMany({ where: { id: { startsWith: RUN } } });
    await prisma.$disconnect();
});

describe('what each set covers', () => {
    it('is counted in the database: per subject and label, leaving out questions gone from the bank', async () => {
        const topic = await prisma.topic.create({ data: { name: `${RUN} Relays`, subject: 'EE', normKey: `${RUN}relays`, sortOrder: 7 } });
        await prisma.question.createMany({ data: [
            { id: Q('t1'), subject: 'EE', subtopic: `${RUN} Relays`, topicId: topic.id, text: 'T1', options: ['a', 'b'], answer: 'a' },
            { id: Q('t2'), subject: 'EE', subtopic: `${RUN} Relays`, topicId: topic.id, text: 'T2', options: ['a', 'b'], answer: 'a' },
        ] });
        const set = await prisma.assignedExam.create({ data: { title: `${RUN} mix`, subject: 'EE', questionIds: [Q('t1'), Q(1), Q('t2'), Q('gone')], timeLimitSecs: 600, status: 'draft' } });
        const row = (await assignedExams.listForAdmin()).find((e) => e.id === set.id);
        expect(row.topics).toEqual([
            { subject: 'EE', topic: `${RUN} Relays`, count: 2 },
            { subject: 'EE', topic: 'Circuits', count: 1 },
        ]);
        await prisma.assignedExam.delete({ where: { id: set.id } });
        await prisma.question.deleteMany({ where: { topicId: topic.id } });
        await prisma.topic.delete({ where: { id: topic.id } });
    });
});

describe('assigned exam sittings', () => {
    it('tags a sitting whose answers are all the exam’s, and not one that holds another question', async () => {
        const tagged = await prisma.examSession.findUnique({ where: { id: S(1) }, select: { config: true } });
        expect(tagged.config).toMatchObject({ kind: 'assigned', assignedExamId: examId, assignedExamTitle: `${RUN} exam` });
        const foreign = await prisma.examSession.findUnique({ where: { id: S(5) }, select: { config: true } });
        expect(foreign.config.assignedExamId).toBeUndefined();
    });

    it('gives the learner their tries and the class average of first sittings', async () => {
        const mine = (await assignedExams.listForLearner(U(1))).find((e) => e.id === examId);
        expect(mine).toMatchObject({ itemCount: 5, mine: { attempts: 2, first: 40, best: 100, lastSessionId: S(2) }, class: { average: 60, takers: 3 } });
        expect(mine.topics).toEqual([{ subject: 'EE', topic: 'Circuits', count: 5 }]);
        // Their latest answers: a 40% first try, then all five right.
        expect(mine.practised).toEqual({ answered: 5, right: 5 });
    });

    it('gives the reviewer every learner’s first sitting and the questions from first sittings', async () => {
        const r = await assignedExams.results(examId);
        expect(r).toMatchObject({ takers: 3, average: 60, passed: 1 });
        expect(r.learners.map((l) => [l.displayName, l.first, l.best, l.attempts])).toEqual([
            ['Learner 2', 80, 80, 1], ['Learner 3', 60, 60, 1], ['Learner 1', 40, 100, 2],
        ]);
        // q1 was right in every first sitting; q5 in none of them (the 100% retake doesn't count).
        const pct = Object.fromEntries(r.items.map((i) => [i.questionId, i.pct]));
        expect(pct[Q(1)]).toBe(100);
        expect(pct[Q(5)]).toBe(0);
        expect(r.items[0].question.text).toBe('Q5');
    });

    it('the admin list carries how many took it and their average', async () => {
        const row = (await assignedExams.listForAdmin()).find((e) => e.id === examId);
        expect(row).toMatchObject({ takers: 3, average: 60, topics: [{ subject: 'EE', topic: 'Circuits', count: 5, order: null }] });
    });

    // Delete in Past sittings (a hide) takes a sitting out of the exam's tries
    // and results; Undo puts it back (owner's decision, 2026-11-26).
    it('a deleted sitting is no longer a try, a first score or a taker, until Undo', async () => {
        await hideSession({ userId: U(3), sessionId: S(4) });
        const mine = (await assignedExams.listForLearner(U(3))).find((e) => e.id === examId);
        expect(mine.mine).toBeNull();
        expect((await assignedExams.results(examId)).takers).toBe(2);
        await hideSession({ userId: U(1), sessionId: S(1) });
        const one = (await assignedExams.listForLearner(U(1))).find((e) => e.id === examId);
        // The retake is now the only try: its first, its best, and the try Review last try opens.
        expect(one.mine).toEqual({ attempts: 1, first: 100, best: 100, lastSessionId: S(2), lastAt: expect.any(Date) });

        await unhideSession({ userId: U(3), sessionId: S(4) });
        await unhideSession({ userId: U(1), sessionId: S(1) });
        const row = (await assignedExams.listForAdmin()).find((e) => e.id === examId);
        expect(row).toMatchObject({ takers: 3, average: 60 });
    });
});

describe('sections and arranging, against the migrated tables', () => {
    const sections = require('../../src/services/examSections');

    it('a new set lands in the seeded section its title suggests', async () => {
        const row = await prisma.assignedExam.findUnique({ where: { id: examId }, select: { sectionId: true, kind: true, topicId: true } });
        expect(row).toEqual({ sectionId: 'test-or-evaluation', kind: 'exam', topicId: null });
    });

    it('arranges, then a section’s delete moves its sets first', async () => {
        const added = await sections.create({ name: `${RUN} drills`, mode: 'practice' });
        const [moved] = await assignedExams.arrange({ ids: [examId], sectionId: added.id });
        expect(moved).toMatchObject({ id: examId, sectionId: added.id, kind: 'practice-set', sortOrder: 0 });
        await expect(sections.remove(added.id)).rejects.toMatchObject({ status: 409 });
        expect(await sections.remove(added.id, 'quizzes')).toEqual({ moved: 1 });
        const back = await prisma.assignedExam.findUnique({ where: { id: examId }, select: { sectionId: true, kind: true } });
        expect(back).toEqual({ sectionId: 'quizzes', kind: 'quiz' });
    });
});

describe('migration 20270119000000: no set is Mixed', () => {
    it('puts a Mixed set under the subject most of its questions have, and leaves the rest', async () => {
        const sql = fs.readFileSync(path.join(__dirname, '../../prisma/migrations/20270119000000_assigned_exam_main_subject/migration.sql'), 'utf8');
        const rows = [['m1', 'ESAS'], ['m2', 'ESAS'], ['m3', 'EE'], ['m4', 'Math']];
        await prisma.question.createMany({ data: rows.map(([n, subject]) => ({ id: Q(n), subject, subtopic: 'T', text: `Q${n}`, options: ['a', 'b'], answer: 'a' })) });
        const set = (title, questionIds, subject) => ({ title: `${RUN} ${title}`, subject, questionIds, timeLimitSecs: 600, createdBy: U(1) });
        await prisma.assignedExam.createMany({ data: [
            set('most', [Q('m3'), Q('m1'), Q('m2')], 'Mixed'), set('tie', [Q('m3'), Q('m4')], 'Mixed'), set('own', [Q('m1')], 'EE'),
        ] });
        await prisma.$executeRawUnsafe(sql);
        const now = await prisma.assignedExam.findMany({ where: { title: { in: ['most', 'tie', 'own'].map((t) => `${RUN} ${t}`) } }, select: { title: true, subject: true } });
        expect(Object.fromEntries(now.map((e) => [e.title.slice(RUN.length + 1), e.subject]))).toEqual({ most: 'ESAS', tie: 'Mathematics', own: 'EE' });
    });
});
