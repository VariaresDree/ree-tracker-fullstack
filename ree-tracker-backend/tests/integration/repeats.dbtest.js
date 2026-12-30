import { describe, it, expect, beforeAll, afterAll } from 'vitest';

// Repeated questions against a real Postgres (2026-12-26): the grouping query,
// the copy it keeps, and a merge that leaves nothing pointing at a hidden copy.

const { Prisma } = require('@prisma/client');
const prisma = require('../../src/config/db');
const { form, digitsOf } = require('../../src/engine/repeats');
const { formSql, digitsSql, alreadyAsked, findSpares, findTwoAnswers, mergeSpares } = require('../../src/services/repeats');
const { scanBank, openChecks, resolveCheck, resolveMany, mergeExact } = require('../../src/services/keyCheck');

const RUN = `rp${Date.now().toString(36)}`;
const Q = (n) => `${RUN}-q${n}`;
const USERS = [`${RUN}-u1`, `${RUN}-u2`];
const EXAM = `${RUN}-exam`;
const base = { subject: 'EE', subtopic: 'Electric Circuits 1', difficulty: 2 };
const amps = [`2 ${RUN}`, `4 ${RUN}`, `6 ${RUN}`, `−8 ${RUN}`];
const day = (n) => new Date(Date.UTC(2020, 0, n));
const mine = (rows) => rows.filter((r) => r.id.startsWith(RUN));

beforeAll(async () => {
    await prisma.user.createMany({ data: USERS.map((id) => ({ id, email: `${id}@example.test` })) });
    await prisma.question.createMany({
        data: [
            { ...base, id: Q(1), text: `What current flows in ${RUN} at 12 V?`, options: amps, answer: amps[3], createdAt: day(1) },
            // The same text typed another way, its choices in another order.
            { ...base, id: Q(2), text: `What current flows in ${RUN} at $12$ V`, options: [`$-8$ ${RUN}`, `6 ${RUN}.`, `4 ${RUN}`, `2 ${RUN}`], answer: `$-8$ ${RUN}`, createdAt: day(2) },
            // Reworded.
            { ...base, id: Q(3), text: `At 12 V, what electric current flows in ${RUN}?`, options: amps, answer: amps[3], createdAt: day(3) },
            // Another number, another key, another subject: not repeats.
            { ...base, id: Q(4), text: `What current flows in ${RUN} at 24 V?`, options: amps, answer: amps[3], createdAt: day(4) },
            { ...base, id: Q(5), text: `What current flows in ${RUN} at 12 V?`, options: amps, answer: amps[0], createdAt: day(5) },
            { ...base, subject: 'ESAS', id: Q(6), text: `What current flows in ${RUN} at 12 V?`, options: amps, answer: amps[3], createdAt: day(6) },
            // Its own text and key, with other wrong choices. "All of these" says nothing without them.
            { ...base, id: Q(11), text: `Name the unit of ${RUN}.`, options: ['volt', 'ohm', 'watt', 'farad'], answer: 'ohm', createdAt: day(1) },
            { ...base, id: Q(12), text: `Name the unit of ${RUN}`, options: ['henry', 'tesla', 'Ohm', 'weber'], answer: 'Ohm', createdAt: day(2) },
            { ...base, id: Q(13), text: `What raises ${RUN}?`, options: ['heat', 'light', 'rain', 'all of these'], answer: 'all of these', createdAt: day(1) },
            { ...base, id: Q(14), text: `What raises ${RUN}?`, options: ['wind', 'snow', 'ice', 'all of these'], answer: 'all of these', createdAt: day(2) },
            // One problem, other words and other wrong choices; the same numbers with another key is another problem.
            { ...base, id: Q(21), text: `A ${RUN} motor of 20 hp at 110 V is 88% efficient with a field of 4 A. What current does its armature take?`, options: ['154 A', '150 A', '160 A', '170 A'], answer: '150 A', createdAt: day(1) },
            { ...base, id: Q(22), text: `Find the armature current of a ${RUN} motor of 20 hp, 110 V and 88% efficiency whose field takes 4.0 A`, options: ['150 A', '15 A', '95 A', '80 A'], answer: '150 A', createdAt: day(2) },
            { ...base, id: Q(23), text: `A ${RUN} motor of 20 hp at 110 V is 88% efficient with a field of 4 A. What current does the line give?`, options: ['154 A', '150 A', '160 A', '170 A'], answer: '154 A', createdAt: day(3) },
        ],
    });
    // The answered copy is the one to keep, though it isn't the oldest.
    await prisma.questionAttempt.create({ data: { userId: USERS[0], questionId: Q(2), subject: 'EE', subtopic: 'Electric Circuits 1', selectedAnswer: 'x', isCorrect: false, mode: 'DRILL' } });
    await prisma.assignedExam.create({ data: { id: EXAM, title: EXAM, subject: 'EE', questionIds: [Q(4), Q(1), Q(5), Q(3)], timeLimitSecs: 60 } });
    await prisma.bookmark.createMany({ data: [{ userId: USERS[0], questionId: Q(1) }, { userId: USERS[0], questionId: Q(3) }, { userId: USERS[1], questionId: Q(1) }, { userId: USERS[1], questionId: Q(2) }] });
    await prisma.sRSCard.create({ data: { userId: USERS[1], questionId: Q(3), nextReviewDate: day(9) } });
});

afterAll(async () => {
    await prisma.assignedExam.deleteMany({ where: { id: EXAM } });
    await prisma.question.deleteMany({ where: { id: { startsWith: RUN } } });
    await prisma.userTopicPerformance.deleteMany({ where: { userId: { in: USERS } } });
    await prisma.user.deleteMany({ where: { id: { in: USERS } } });
    await prisma.$disconnect();
});

describe('repeated questions', () => {
    it('Postgres sets the same typing aside as JS does', async () => {
        const typed = [
            '133.55 m/s', String.raw`$133.55\ \text{m/s}$`, String.raw`$16^{\circ}16'$`, '$3n^{2} - 3n + 1$', '3n² − 3n + 1', String.raw`$\sqrt{5}$`, '√5',
            String.raw`$2\pi \times 10^{-3}$ N`, '2π × 10⁻³ N', '1 µH/m', '1,254 A', '$1{,}254$ A', '(1, 250)', String.raw`₱20 or \$20`,
            String.raw`$\sqrt{x + 1}$`, String.raw`$\sqrt{5} x$`, String.raw`$e^{2} x$`, '{2} ∈ A', String.raw`$\dfrac{1}{2}x\ \text{mm}$`, String.raw`$R_{1}C_{12}\,\mathrm{F}$`, '5 Ω', String.raw`$5\ \Omega$`, 'a\u00a0b . c',
        ];
        const rows = await prisma.$queryRaw`SELECT x."c", ${formSql(Prisma.sql`x."c"`)} AS "form" FROM unnest(${typed}::text[]) AS x("c")`;
        expect(rows.map((r) => [r.c, r.form])).toEqual(typed.map((c) => [c, form(c)]));
        const digits = await prisma.$queryRaw`SELECT ${digitsSql(Prisma.sql`x."c"`)} AS "d" FROM unnest(${typed}::text[]) AS x("c")`;
        expect(digits.map((r) => r.d)).toEqual(typed.map(digitsOf));
    });

    it('finds the copies, however they are typed, and keeps the one learners have answered', async () => {
        expect(mine(await findSpares()).sort((a, b) => a.id.localeCompare(b.id))).toEqual([
            { id: Q(1), keep: Q(2), kind: 'exact' },
            { id: Q(12), keep: Q(11), kind: 'exact', otherChoices: true },
            { id: Q(22), keep: Q(21), kind: 'alike', otherChoices: true },
            { id: Q(3), keep: Q(2), kind: 'alike' },
        ]);
    });

    it('finds the copies with another key, and settling one gives both the right key', async () => {
        // Keyed "2" where the older copies say "−8"; the one at 24 V and the ESAS one ask something else.
        expect(mine(await findTwoAnswers())).toEqual([{ id: Q(5), other: Q(1) }]);
        await scanBank();
        const found = (await openChecks()).items.find((i) => i.reason === 'two-answers' && i.question.id === Q(5));
        expect(found.other).toMatchObject({ id: Q(1), option: amps[3] });
        await prisma.question.update({ where: { id: Q(5) }, data: { fixedExplanation: 'Worked out.' } });
        expect(await resolveCheck(found.id, { action: 'use-option', answer: amps[3] }, USERS[0])).toMatchObject({ status: 200 });
        expect((await prisma.question.findUnique({ where: { id: Q(5) } })).answer).toBe(amps[3]);
        expect(mine(await findTwoAnswers())).toEqual([]);
        // As it was, for the merges below.
        await prisma.question.update({ where: { id: Q(5) }, data: { answer: amps[0], fixedExplanation: null } });
    });

    it('an import finds the problem the bank already asks with other wrong choices, when the words are nearly the same', async () => {
        const item = (text) => ({ subject: 'EE', text, options: ['150 A', '1 A', '2 A', '3 A'], answer: '150 A' });
        const [near, far] = await alreadyAsked([
            item(`A ${RUN} motor of 20 hp at 110 V is 88% efficient, with a field current of 4 A. What current does the armature take?`),
            item(`Rated 20 hp and 110 V, a machine of ${RUN} takes 4 A in its field; how much is left for the armature at 88%?`),
        ]);
        expect(near).toMatchObject({ id: Q(21), otherChoices: true });
        expect(far).toBeNull();
    });

    it('leaves a pair alone that is not the same question any more', async () => {
        expect(await mergeSpares([{ id: Q(4), keep: Q(1) }])).toEqual({ merged: [], stale: [Q(4)], exams: 0 });
        expect((await prisma.question.findUnique({ where: { id: Q(4) } })).isFlagged).toBe(false);
    });

    it('merges the exact ones, then a reworded one, and nothing is left pointing at a hidden copy', async () => {
        await scanBank();
        const list = await openChecks();
        expect(list.byReason['repeats-another']).toBeGreaterThanOrEqual(2);
        const found = list.items.find((i) => i.question.id === Q(3));
        expect(found.keep.id).toBe(Q(2));
        expect(found.apart).toEqual({ stays: [], goes: ['electric'] });

        // Found when only typing counted as exact: the next check moves it, and leaves it open.
        const q1 = { questionId: Q(1), reason: 'repeats-another' };
        await prisma.questionCheck.updateMany({ where: q1, data: { detail: { keep: Q(2), exact: false } } });
        await scanBank();
        expect(await prisma.questionCheck.findFirst({ where: q1 })).toMatchObject({ detail: { keep: Q(2), exact: true }, resolvedAt: null });

        expect((await mergeExact(USERS[0])).settled).toBeGreaterThanOrEqual(1);
        expect(await prisma.question.findUnique({ where: { id: Q(1) } })).toMatchObject({ isFlagged: true, mergedInto: Q(2) });
        expect((await prisma.question.findUnique({ where: { id: Q(3) } })).isFlagged).toBe(false);
        expect(await prisma.question.findUnique({ where: { id: Q(12) } })).toMatchObject({ isFlagged: true, mergedInto: Q(11) });

        expect(await resolveMany([found.id], 'merge', USERS[0])).toMatchObject({ settled: 1, exams: 1, failed: [] });
        const sums = list.items.find((i) => i.question.id === Q(22));
        expect(sums).toMatchObject({ keep: { id: Q(21) }, detail: { exact: false, otherChoices: true } });
        expect(await resolveMany([sums.id], 'merge', USERS[0])).toMatchObject({ settled: 1, failed: [] });
        // In the first one's place, and once.
        expect((await prisma.assignedExam.findUnique({ where: { id: EXAM } })).questionIds).toEqual([Q(4), Q(2), Q(5)]);
        expect(await prisma.bookmark.count({ where: { userId: USERS[0], questionId: Q(2) } })).toBe(1);
        expect(await prisma.bookmark.count({ where: { userId: USERS[1], questionId: Q(2) } })).toBe(1);
        expect((await prisma.sRSCard.findMany({ where: { userId: USERS[1] } })).map((c) => c.questionId)).toEqual([Q(2)]);
        expect(await prisma.questionCheck.count({ where: { question: { id: { startsWith: RUN } }, reason: 'repeats-another', resolvedAt: null } })).toBe(0);
        // Nothing comes back on the next check.
        expect(mine(await findSpares())).toEqual([]);
    });

    it('a copy merged earlier follows its kept question when that one is merged too', async () => {
        await prisma.question.create({ data: { ...base, id: Q(7), text: `What current flows in ${RUN} at 12 V?`, options: amps, answer: amps[3] } });
        expect((await mergeSpares([{ id: Q(2), keep: Q(7) }])).merged).toEqual([Q(2)]);
        const rows = await prisma.question.findMany({ where: { id: { in: [Q(1), Q(2), Q(3)] } }, select: { mergedInto: true } });
        expect(rows.map((r) => r.mergedInto)).toEqual([Q(7), Q(7), Q(7)]);
    });
});
