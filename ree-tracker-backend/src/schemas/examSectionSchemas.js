const { z } = require('zod');
const { SECTION_MODES } = require('../services/examPlacement');

// Admin › Assigned exams › Sections.
const name = z.string().trim().min(1, 'Give the section a name.').max(60);
const mode = z.enum(SECTION_MODES);

const examSectionCreateSchema = z.object({ name, mode: mode.default('timed') }).strict();

const examSectionUpdateSchema = z.object({ name: name.optional(), mode: mode.optional() }).strict()
    .refine((p) => p.name !== undefined || p.mode !== undefined, 'Nothing to change.');

const examSectionOrderSchema = z.object({ ids: z.array(z.string().trim().min(1).max(100)).min(1).max(100) }).strict();

module.exports = { examSectionCreateSchema, examSectionUpdateSchema, examSectionOrderSchema };
