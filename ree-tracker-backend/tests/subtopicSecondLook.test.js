import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

// The second look at questions the tagger found no subtopic for
// (services/subtopicAutoTag.js, 2026-12-28): it offers every topic of the
// subject. A place in the question's own topic is saved like any pick; a sure
// place in another topic waits for the admin, and nothing moves by itself.

const prisma = require('../src/config/db');
const { buildPlacePrompt, readPlaceReply } = require('@ree/shared/subtopicTagPrompt');
const { invalidateFlagCache } = require('../src/services/featureFlags');
const autoTag = require('../src/services/subtopicAutoTag');

const APP = { id: 't-app', name: 'Electrical Apparatus', subtopics: [{ id: 's-fuse', name: 'Fuses' }, { id: 's-cb', name: 'Circuit Breakers' }] };
const MACH = { id: 't-mach', name: 'Electrical Machinery 1', subtopics: [{ id: 's-reg', name: 'Regulation and Efficiency' }] };
const TOPICS = [APP, MACH];
const ITEMS = ['q1', 'q2', 'q3', 'q4'].map((id) => ({ id, text: `Stem ${id}`, options: ['a', 'b'] }));

describe('the prompt and its reply', () => {
    it('numbers every subtopic of every topic, and says where the questions are now', () => {
        const p = buildPlacePrompt({ subject: 'EE', topic: APP.name, topics: TOPICS, items: ITEMS });
        expect(p).toContain('1. Electrical Apparatus\n  1.1 Fuses\n  1.2 Circuit Breakers\n2. Electrical Machinery 1\n  2.1 Regulation and Efficiency');
        expect(p).toContain('filed under "Electrical Apparatus"');
        expect(p).toContain('4. Stem q4\n   Options: a | b');
    });

    const read = (tags, topics = TOPICS) => readPlaceReply({ tags }, ITEMS, topics);

    it('takes a place when its number and name agree, and says what was answered', () => {
        expect(read([{ n: 1, code: '2.1', subtopic: 'Regulation and Efficiency', sure: true }, { n: 3, code: 'none' }])).toEqual([
            { id: 'q1', answered: true, topicId: 't-mach', subtopicId: 's-reg', sure: true, guess: '2.1 Regulation and Efficiency' },
            { id: 'q2', answered: false, topicId: null, subtopicId: null, sure: false, guess: 'none' },
            { id: 'q3', answered: true, topicId: null, subtopicId: null, sure: false, guess: 'none' },
            { id: 'q4', answered: false, topicId: null, subtopicId: null, sure: false, guess: 'none' },
        ]);
    });

    it('still reads a reply that puts the topic or the name in the wrong field', () => {
        const [a, b, c] = read([
            { n: 1, code: '2.1 Regulation and Efficiency', subtopic: 'Electrical Machinery 1 › Regulation and Efficiency', sure: true },
            { n: 2, code: '2.1', sure: true },
            { n: 3, code: '', subtopic: 'Fuses', sure: true },
        ]);
        expect(a).toMatchObject({ subtopicId: 's-reg', sure: true });
        // Only half of the place was given, so it isn't a sure one.
        expect(b).toMatchObject({ subtopicId: 's-reg', sure: false });
        expect(c).toMatchObject({ subtopicId: 's-fuse', sure: false });
    });

    it('goes by the name when the number is another subtopic’s, and takes neither when the name is unknown or shared', () => {
        const twice = [APP, { ...MACH, subtopics: [...MACH.subtopics, { id: 's-fuse2', name: 'Fuses' }] }];
        expect(read([{ n: 1, code: '1.2', subtopic: 'Regulation and Efficiency', sure: true }])[0]).toMatchObject({ subtopicId: 's-reg', sure: false });
        expect(read([{ n: 1, code: '1.2', subtopic: 'Corona', sure: true }])[0]).toMatchObject({ subtopicId: null, guess: '1.2 Corona' });
        expect(read([{ n: 1, code: '1.2', subtopic: 'Fuses', sure: true }], twice)[0]).toMatchObject({ subtopicId: null });
    });
});

const reply = (tags) => vi.fn(async () => ({ text: JSON.stringify({ tags }) }));
let written;

beforeEach(() => {
    invalidateFlagCache();
    vi.spyOn(prisma.featureFlag, 'findMany').mockResolvedValue([{ key: 'subtopic-autotag', enabled: true }]);
    vi.spyOn(prisma, '$queryRaw')
        .mockResolvedValueOnce([]) // the first pass has nothing left
        .mockResolvedValueOnce([{ topicId: APP.id }])
        .mockResolvedValueOnce(ITEMS)
        .mockResolvedValue([]);
    vi.spyOn(prisma.topic, 'findUnique').mockResolvedValue({ id: APP.id, subject: 'EE', name: APP.name });
    vi.spyOn(prisma.topic, 'findMany').mockResolvedValue(TOPICS);
    vi.spyOn(prisma.subtopicSuggestion, 'findMany').mockResolvedValue([]);
    written = [];
    vi.spyOn(prisma, '$executeRaw').mockImplementation(async (_sql, ...values) => { written.push(values); return 4; });
});
afterEach(() => { vi.restoreAllMocks(); invalidateFlagCache(); });

describe('the second look', () => {
    it('starts when the first pass is done; its own topic is a pick, another topic is a move, the rest are only marked', async () => {
        const run = reply([
            { n: 1, code: '1.1', subtopic: 'Fuses', sure: false },
            { n: 2, code: '2.1', subtopic: 'Regulation and Efficiency', sure: true },
            { n: 3, code: '2.1', subtopic: 'Regulation and Efficiency', sure: false },
            { n: 4, code: 'none' },
        ]);
        const out = await autoTag.runAutoTag({ run });
        expect(out).toMatchObject({ batches: 1, placed: 1, moves: 2, done: true });
        const [ids, picks, moves, guesses] = written[0].filter(Array.isArray);
        expect(ids).toEqual(['q1', 'q2', 'q3', 'q4']);
        expect(picks).toEqual(['s-fuse', '', '', '']);
        expect(moves).toEqual(['', 's-reg', 's-reg', '']);
        // Nothing moves without the admin, so an unsure move is listed too, marked so.
        expect(guesses).toEqual(['1.1 Fuses', '2.1 Regulation and Efficiency', 'unsure: 2.1 Regulation and Efficiency', 'none']);
    });

    it('keeps the answers of a reply that skipped most of the batch; the skipped ones are asked again', async () => {
        const out = await autoTag.runAutoTag({ run: reply([{ n: 1, code: '1.1', subtopic: 'Fuses', sure: true }]) });
        expect(out).toMatchObject({ batches: 1, placed: 1 });
        expect(written[0].filter(Array.isArray)[0]).toEqual(['q1']);
    });

    it('a reply that answered nothing marks nothing, and the run says why it stopped', async () => {
        const out = await autoTag.runAutoTag({ run: reply([]) });
        expect(out).toMatchObject({ batches: 0, stopped: 'error', error: 'The AI answered none of 4 questions.' });
        expect(written).toEqual([]);
    });
});

describe('resolveMoves', () => {
    const open = [
        { questionId: 'q1', topicId: 't-app', moveTo: 's-reg', question: { topicId: 't-app', subject: 'EE' } },
        { questionId: 'q2', topicId: 't-app', moveTo: 's-gone', question: { topicId: 't-app', subject: 'EE' } },
        { questionId: 'q3', topicId: 't-app', moveTo: 's-reg', question: { topicId: 't-else', subject: 'EE' } },
    ];
    beforeEach(() => {
        prisma.subtopicSuggestion.findMany.mockResolvedValue(open);
        vi.spyOn(prisma.syllabusSubtopic, 'findMany').mockResolvedValue([{ id: 's-reg', topicId: 't-mach', topic: { name: MACH.name, subject: 'EE' } }]);
        vi.spyOn(prisma.question, 'updateMany').mockImplementation((args) => args);
        vi.spyOn(prisma.subtopicSuggestion, 'updateMany').mockImplementation((args) => args);
        vi.spyOn(prisma, '$transaction').mockImplementation(async (ops) => ops.map((o) => ({ count: o.where.id?.in?.length ?? 0 })));
    });

    it('moves topic, label and tag together, and closes only what moved', async () => {
        expect(await autoTag.resolveMoves({ ids: ['q1', 'q2', 'q3'], move: true })).toEqual({ moved: 1, kept: 0, refused: ['q2', 'q3'] });
        expect(prisma.question.updateMany).toHaveBeenCalledWith({
            where: { id: { in: ['q1'] }, topicId: 't-app', isFlagged: false },
            data: { topicId: 't-mach', subtopic: MACH.name, subtopicId: 's-reg' },
        });
        expect(prisma.subtopicSuggestion.updateMany.mock.calls[0][0].where.questionId.in).toEqual(['q1']);
    });

    it('Leave here drops the move, and the question goes back to those to sort', async () => {
        expect(await autoTag.resolveMoves({ ids: ['q1'], move: false })).toMatchObject({ moved: 0, kept: 1 });
        expect(prisma.question.updateMany).not.toHaveBeenCalled();
        expect(prisma.subtopicSuggestion.updateMany.mock.calls[0][0].data).toEqual({ moveTo: null });
    });
});
