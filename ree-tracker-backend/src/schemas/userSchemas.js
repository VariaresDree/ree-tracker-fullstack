const { z } = require('zod');
const { DISPLAY_NAME_MAX } = require('@ree/shared');
const { BIO_MAX, SCHOOL_MAX, isAvatar, oneLine } = require('@ree/shared/profile');
const { SHOWN_MAX, isArt, isPick } = require('@ree/shared/rewards');

// One line of plain text others will read; empty clears it.
const words = (max) => z.string().max(max * 4).transform(oneLine).pipe(z.string().max(max)).transform((v) => v || null).nullable().optional();

const pick = (kind) => z.string().refine((id) => isPick(kind, id), `Pick a ${kind} from the list.`).nullable().optional();

// PUT /api/user/profile: only what is sent changes. The route checks that what they wear is earned.
const profileUpdateSchema = z.object({
    displayName: z.string().trim().min(1).max(DISPLAY_NAME_MAX).optional(),
    avatar: z.string().refine((v) => isAvatar(v) || isArt(v), 'Pick one of the pictures.').nullable().optional(),
    bio: words(BIO_MAX),
    school: words(SCHOOL_MAX),
    showExam: z.boolean().optional(),
    frame: pick('frame'),
    banner: pick('banner'),
    title: pick('title'),
    shownBadges: z.array(z.string().max(40)).max(SHOWN_MAX).refine((ids) => new Set(ids).size === ids.length, 'Pick each badge once.').optional(),
}).refine((d) => Object.values(d).some((v) => v !== undefined), { message: 'Nothing to save.' });

// PUT /api/user/settings — partial update; at least one field required.
const settingsUpdateSchema = z.object({
    examDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'examDate must be YYYY-MM-DD').nullable().optional(),
    dailyTarget: z.number().int().min(1).max(500).optional(),
    // Getting started: true when finished or skipped, false to show it again.
    tourDone: z.boolean().optional(),
    // Rankings: false hides the learner's online dot and "active today".
    showPresence: z.boolean().optional(),
}).refine(
    (d) => d.examDate !== undefined || d.dailyTarget !== undefined || d.tourDone !== undefined || d.showPresence !== undefined,
    { message: 'No valid settings provided.' },
);

// POST/DELETE /api/user/device-token — FCM registration tokens are opaque
// strings (~150-300 chars today); bound generously but firmly.
const deviceTokenSchema = z.object({
    token: z.string().trim().min(20).max(4096),
    platform: z.enum(['android', 'ios', 'web']).optional().default('android'),
});

// PUT /api/user/draw-prefs: both fields, always. A topic is its name, because
// that's what a question carries; a renamed topic's count just stops applying.
const ownCounts = z.record(z.string().min(1).max(160), z.number().int().min(0).max(1000))
    .refine((o) => Object.keys(o).length <= 100, 'Too many topics.');
const ownCountsBySubject = z.object({ Mathematics: ownCounts.optional(), ESAS: ownCounts.optional(), EE: ownCounts.optional() });

const drawPrefsSchema = z.object({
    drawMode: z.enum(['even', 'board', 'own']),
    ownCounts: ownCountsBySubject.strict(),
}).strict();

module.exports = { ownCountsBySubject, drawPrefsSchema, profileUpdateSchema, settingsUpdateSchema, deviceTokenSchema };
