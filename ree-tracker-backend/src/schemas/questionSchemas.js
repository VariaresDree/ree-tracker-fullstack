const { z } = require('zod');
const { sanitizeQuestionShape } = require('../utils/sanitizeOptions');

const BLOOM_LEVELS = ['REMEMBER', 'UNDERSTAND', 'APPLY', 'ANALYZE', 'EVALUATE', 'CREATE'];

const baseQuestionSchema = z.object({
    subject: z.string().min(1).default('Unknown'),
    subtopic: z.string().min(1).default('General'),
    text: z.string().min(1),
    options: z.array(z.string()).min(2).max(6),
    answer: z.string().min(1),
    difficulty: z.number().optional().default(0.0),
    fixedExplanation: z.string().nullable().optional(),
    source: z.string().optional().default('manual'),
    type: z.string().optional().default('calculation'),
    isFlagged: z.boolean().optional().default(false),
    // Lifecycle status. AI/vision ingestion sends 'quarantined'; the field used
    // to be dropped here (schema omitted it), so those questions were created
    // LIVE and immediately drawable — a wrong "correct answer" could reach
    // candidates un-reviewed. Now it's accepted and honored (see isPendingReview).
    status: z.enum(['live', 'quarantined']).optional(),
    bloomLevel: z.enum(BLOOM_LEVELS).optional().default('REMEMBER'),
    difficultyTier: z.number().int().min(1).max(3).optional().default(1),
    competencyArea: z.string().nullable().optional(),
    // A note for the reviewer, kept only on pending-review submissions: the
    // admin generator records the AI answer check's disagreement here.
    reviewNote: z.string().max(1000).optional(),
    // The admin generator's second model worked out the answer (pending-review
    // submissions by an admin only).
    answerChecked: z.boolean().optional(),
});

// Strip any baked-in answer-choice labels ("A.", "b)", "(C)") from options and
// the answer AFTER validation, so the exact-match grading invariant holds and
// the quiz UI never renders a duplicate label. Runs on every validated POST.
const questionCreateSchema = baseQuestionSchema.transform(sanitizeQuestionShape);

// TRUE partial for updates — built without .default()s. Zod's .partial() on
// defaulted fields still INJECTS the defaults on parse ({} came back with
// subject:'Unknown', difficulty:0, isFlagged:false, …), so any partial edit
// silently reset fields the caller never sent — including UN-flagging a
// flagged question. Absent must mean absent (Prisma then skips the column).
const questionUpdateSchema = z.object({
    subject: z.string().min(1).optional(),
    subtopic: z.string().min(1).optional(),
    text: z.string().min(1).optional(),
    options: z.array(z.string()).min(2).max(6).optional(),
    answer: z.string().min(1).optional(),
    difficulty: z.number().optional(),
    fixedExplanation: z.string().nullable().optional(),
    source: z.string().optional(),
    type: z.string().optional(),
    isFlagged: z.boolean().optional(),
    status: z.enum(['live', 'quarantined']).optional(),
    bloomLevel: z.enum(BLOOM_LEVELS).optional(),
    difficultyTier: z.number().int().min(1).max(3).optional(),
    competencyArea: z.string().nullable().optional(),
}).transform(sanitizeQuestionShape);

// A question submitted as 'quarantined' (AI/vision ingestion) must not go live.
// Callers flag it so pool sampling (WHERE isFlagged=false) skips it and it lands
// in the existing /quarantine admin review queue for approve/reject.
const isPendingReview = (data) => data?.status === 'quarantined';

// Explanation-cache write (PUT /:id/cache) — a legit per-user AI-explanation
// cache, so it stays authenticated (not admin-gated), but it was the only
// question-mutation route with NO validate(). Constrain it so it can only ever
// touch the explanation, never smuggle other columns, and bound the size.
const questionCacheSchema = z.object({
    cachedExplanation: z.string().max(20000).optional(),
    fixedExplanation: z.string().max(20000).optional(),
}).strip();

// Questions another AI wrote: each item is checked on its own
// (services/questionImport), so one bad item doesn't cost the rest.
const questionImportSchema = z.object({
    items: z.array(z.record(z.string(), z.any())).min(1).max(25),
});

// A corrected copy of a live question (services/questionReplace). Subject, topic
// and type aren't here: a fix never moves a question.
// 20,000 characters of words. A picture typed into them (services/questionReplace keeps
// it as one of ours) has its own limit, 300 KB (utils/figures).
const TYPED_PICTURE = /\]\(data:[^)\s]*\)/g;
const withPictures = (string) => string.refine((s) => s.replace(TYPED_PICTURE, '').length <= 20000, 'Too long: 20,000 characters at most');
const questionReplaceSchema = z.object({
    items: z.array(z.object({
        id: z.string().min(1).max(100),
        hash: z.string().min(1).max(64),
        text: withPictures(z.string().min(1)),
        options: z.array(z.string().min(1)).min(2).max(6),
        answer: z.string().min(1),
        fixedExplanation: withPictures(z.string()).nullable().optional(),
        confirmKeyChange: z.boolean().optional(),
        undo: z.boolean().optional(),
    }).transform(sanitizeQuestionShape)).min(1).max(25),
});
const replacePreviewSchema = z.object({ ids: z.array(z.string().min(1).max(100)).min(1).max(200) });

// Subtopic tags (services/subtopicTagging). null untags.
const tagBulkSchema = z.object({
    items: z.array(z.object({
        id: z.string().min(1).max(100),
        subtopicId: z.string().min(1).max(100).nullable(),
    })).min(1).max(200),
});
const tagClearSchema = z.object({ topicId: z.string().min(1).max(100) });
// The in-page tool's unsure picks, kept for review (services/subtopicAutoTag).
const tagSuggestSchema = z.object({
    topicId: z.string().min(1).max(100),
    items: z.array(z.object({
        id: z.string().min(1).max(100),
        subtopicId: z.string().min(1).max(100).nullable().optional(),
        guess: z.string().max(400).nullable().optional(),
    })).min(1).max(200),
});
// The admin's answers to them: a subtopic tags it, null skips it.
const tagResolveSchema = tagBulkSchema;
// The admin's answer to moves the second look proposed: move them, or leave them where they are.
const tagMovesSchema = z.object({ ids: z.array(z.string().min(1).max(100)).min(1).max(200), move: z.boolean() });

// Closing a question's reports (services/questionReports).
// Questions to check (services/keyCheck.resolveCheck).
const keyCheckResolveSchema = z.object({
    action: z.enum(['keep', 'use-option', 'remove', 'edited', 'merge']),
    answer: z.string().min(1).max(2000).optional(),
});

// Many at once (Questions to check, 2026-11-16); as many as the list shows: 50 findings and 50 repeats.
const keyCheckBulkSchema = z.object({
    ids: z.array(z.string().min(1).max(64)).min(1).max(100),
    action: z.enum(['keep', 'use-option', 'remove', 'merge']),
});

const reportResolveSchema = z.object({
    resolution: z.enum(['fixed', 'dismissed', 'removed']),
    // Shown to the learners who reported it (Library › Notebook › Reports).
    note: z.string().trim().max(300).optional(),
});

module.exports = { keyCheckResolveSchema, keyCheckBulkSchema, reportResolveSchema, tagBulkSchema, tagClearSchema, tagSuggestSchema, tagResolveSchema, tagMovesSchema, questionReplaceSchema, replacePreviewSchema, questionImportSchema, questionCreateSchema, questionUpdateSchema, questionCacheSchema, isPendingReview };
