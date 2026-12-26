const { z } = require('zod');

// Admin › Assigned exams. The subject isn't sent: the server takes the one
// most of its questions have (@ree/shared mainSubject).
// Any size the admin likes, up to an objective reviewer of 1,000 (taken in parts
// of about 50), and any time up to a day.
const MIN_ITEMS = 1;
const MAX_ITEMS = 1000;
const MAX_SECS = 24 * 3600;
// What kind of set it is, for sorting the admin's and the learners' lists.
const EXAM_KINDS = ['exam', 'quiz', 'problem-set', 'practice-set'];

const questionIds = z.array(z.string().trim().min(1).max(100))
    .min(MIN_ITEMS, 'Pick at least one question.')
    .max(MAX_ITEMS, `An exam holds up to ${MAX_ITEMS} questions.`)
    .refine((ids) => new Set(ids).size === ids.length, 'A question is in the list twice.');

const placeId = z.string().trim().min(1).max(100).nullish();

// An instant from the admin's browser (ISO, with its offset), or none.
const when = z.string().datetime({ offset: true }).nullish().transform((v) => (v ? new Date(v) : null));

const assignedExamSchema = z.object({
    title: z.string().trim().min(1, 'Give the exam a title.').max(120),
    description: z.string().trim().max(500).nullish().transform((v) => v || null),
    questionIds,
    timeLimitSecs: z.coerce.number().int().min(60).max(MAX_SECS),
    status: z.enum(['draft', 'published']).default('draft'),
    kind: z.enum(EXAM_KINDS).default('exam'),
    opensAt: when,
    closesAt: when,
    // Where it sits (left out: as it was, or for a new set the suggestion; null:
    // Unsorted, or the whole subject), and its place among its neighbours.
    sectionId: placeId,
    topicId: placeId,
    sortOrder: z.coerce.number().int().min(0).max(100000).optional(),
}).strict().refine((e) => !e.opensAt || !e.closesAt || e.closesAt > e.opensAt, {
    message: 'It has to close after it opens.', path: ['closesAt'],
});

// Publish or unpublish, lock or unlock, re-sort, without resending the questions.
const assignedExamStatusSchema = z.object({
    status: z.enum(['draft', 'published']).optional(),
    locked: z.boolean().optional(),
    kind: z.enum(EXAM_KINDS).optional(),
}).strict().refine((p) => p.status !== undefined || p.locked !== undefined || p.kind !== undefined, 'Nothing to change.');

// A module's sets published or taken back together (the list's card More).
const assignedExamBulkStatusSchema = z.object({
    ids: z.array(z.string().min(1).max(100)).min(1).max(50),
    status: z.enum(['draft', 'published']),
    // More batches follow: learners hear once, with the last.
    quiet: z.boolean().optional(),
});

// Sets arranged (the list's Arrange): in this order, optionally moved to a
// section and/or a topic (null: Unsorted, or the whole subject).
const assignedExamArrangeSchema = z.object({
    ids: z.array(z.string().trim().min(1).max(100)).min(1).max(MAX_ITEMS)
        .refine((ids) => new Set(ids).size === ids.length, 'A set is in the list twice.'),
    sectionId: placeId,
    topicId: placeId,
    // A move that leaves each set's place as it was (a row's Section or Topic).
    keepOrder: z.boolean().optional(),
}).strict();

module.exports = { assignedExamArrangeSchema, assignedExamSchema, assignedExamStatusSchema, assignedExamBulkStatusSchema, MIN_ITEMS, MAX_ITEMS, MAX_SECS, EXAM_KINDS };
