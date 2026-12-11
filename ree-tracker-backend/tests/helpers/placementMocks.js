// tests/helpers/placementMocks.js
//
// The seeded exam sections (migration 20270115000000_assigned_exam_sections)
// and an empty syllabus, as spies on the real Prisma client, so a test that
// saves or lists sets needs no database. A test that cares about topics
// replaces prisma.topic.findUnique / findMany itself.

'use strict';

const SECTIONS = [
    ['preboard', 'Preboard', 'timed'],
    ['weekly-exam', 'Weekly Exam', 'timed'],
    ['refresher', 'Refresher', 'timed'],
    ['test-or-evaluation', 'Test or Evaluation', 'timed'],
    ['practice-problems', 'Practice Problems', 'practice'],
    ['quizzes', 'Quizzes', 'timed'],
    ['topic-check', 'Topic Check', 'timed'],
].map(([id, name, mode], sortOrder) => ({ id, name, normKey: name.toLowerCase(), mode, sortOrder }));

function mockPlacement(prisma, vi, { sections = SECTIONS } = {}) {
    vi.spyOn(prisma.examSection, 'findUnique').mockImplementation(async ({ where }) => (
        sections.find((s) => (where.id ? s.id === where.id : s.normKey === where.normKey)) ?? null
    ));
    vi.spyOn(prisma.examSection, 'findMany').mockResolvedValue(sections);
    if (!vi.isMockFunction(prisma.topic.findMany)) vi.spyOn(prisma.topic, 'findMany').mockResolvedValue([]);
    // A topic by id comes from whatever the syllabus list is mocked to (read when asked).
    if (!vi.isMockFunction(prisma.topic.findUnique)) {
        vi.spyOn(prisma.topic, 'findUnique').mockImplementation(async ({ where }) => (
            (await prisma.topic.findMany({})).find((t) => t.id === where.id) ?? null
        ));
    }
    return sections;
}

module.exports = { SECTIONS, mockPlacement };
