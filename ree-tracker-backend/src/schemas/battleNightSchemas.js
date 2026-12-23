const { z } = require('zod');
const { battleSettingsSchema } = require('./battleSchemas');

// A night's settings are a battle's own (battleSchemas), with a date and time.
// Not an assigned exam: its questions are fixed, so a weekly one would repeat.
const battleNightSchema = z.object({
    startsAt: z.string().datetime({ offset: true }).transform((v) => new Date(v)),
    weekly: z.boolean().default(true),
}).and(battleSettingsSchema).refine((n) => n.config.mode !== 'assigned', { message: 'A battle night can’t use an assigned exam.', path: ['config'] });

const signupSchema = z.object({ going: z.boolean() });

module.exports = { battleNightSchema, signupSchema };
