const { z } = require('zod');
const { USER_LINK_LIMITS: LINKS, userLinkErrors, linkUrl } = require('@ree/shared');

// Personal links (/api/user/links). The field rules are the shared
// userLinkErrors, the same function the client runs before a change goes into
// the offline queue, so a queued change can't be rejected on replay.

const nullableText = (max) => z.string().trim().max(max).nullable().optional().transform((v) => (v ? v : null));

const issues = (rule) => (value, ctx) => {
    for (const [path, message] of Object.entries(rule(value))) ctx.addIssue({ code: 'custom', path: [path], message });
};

const linkFields = {
    title: z.string().trim().min(1).max(LINKS.title),
    // Stored as the parsed address: "drive.google.com/…" gains its https://.
    url: z.string().trim().max(LINKS.url).transform((v) => linkUrl(v) || v),
    subject: z.string().max(20),
    topicId: z.string().max(LINKS.topicId).nullable().optional().transform((v) => (v ? v : null)),
    pinned: z.boolean().optional().transform((v) => !!v),
    note: nullableText(LINKS.note),
};

const userLinkCreateSchema = z.object({ id: z.string().uuid(), ...linkFields }).strip().superRefine(issues(userLinkErrors));
const userLinkUpdateSchema = z.object(linkFields).strip().superRefine(issues(userLinkErrors));

module.exports = { userLinkCreateSchema, userLinkUpdateSchema };
