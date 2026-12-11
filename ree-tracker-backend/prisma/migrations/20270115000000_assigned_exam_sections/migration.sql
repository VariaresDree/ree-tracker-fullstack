-- Sections and syllabus topics for assigned sets (2026-12-11): every set gets a
-- section (Preboard, Weekly Exam, Refresher, Test or Evaluation, Practice
-- Problems, Quizzes, Topic Check, or the admin's own) and a syllabus topic
-- (null: the whole subject), so the lists follow the syllabus instead of
-- guessing a card from the questions.


-- AlterTable
ALTER TABLE "AssignedExam" ADD COLUMN     "sectionId" TEXT,
ADD COLUMN     "sortOrder" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "topicId" TEXT;

-- CreateTable
CREATE TABLE "ExamSection" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "normKey" TEXT NOT NULL,
    "mode" TEXT NOT NULL DEFAULT 'timed',
    "sortOrder" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ExamSection_pkey" PRIMARY KEY ("id")
);

-- Same as every other table: the app reaches this through its server only.
ALTER TABLE "ExamSection" ENABLE ROW LEVEL SECURITY;

-- CreateIndex
CREATE UNIQUE INDEX "ExamSection_normKey_key" ON "ExamSection"("normKey");

-- CreateIndex
CREATE INDEX "AssignedExam_sectionId_idx" ON "AssignedExam"("sectionId");

-- CreateIndex
CREATE INDEX "AssignedExam_topicId_idx" ON "AssignedExam"("topicId");

-- AddForeignKey
ALTER TABLE "AssignedExam" ADD CONSTRAINT "AssignedExam_sectionId_fkey" FOREIGN KEY ("sectionId") REFERENCES "ExamSection"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AssignedExam" ADD CONSTRAINT "AssignedExam_topicId_fkey" FOREIGN KEY ("topicId") REFERENCES "Topic"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- The default sections, in the lists' order. Fixed ids, so packs and code can name them.
INSERT INTO "ExamSection" ("id", "name", "normKey", "mode", "sortOrder", "updatedAt") VALUES
    ('preboard', 'Preboard', 'preboard', 'timed', 0, CURRENT_TIMESTAMP),
    ('weekly-exam', 'Weekly Exam', 'weekly exam', 'timed', 1, CURRENT_TIMESTAMP),
    ('refresher', 'Refresher', 'refresher', 'timed', 2, CURRENT_TIMESTAMP),
    ('test-or-evaluation', 'Test or Evaluation', 'test or evaluation', 'timed', 3, CURRENT_TIMESTAMP),
    ('practice-problems', 'Practice Problems', 'practice problems', 'practice', 4, CURRENT_TIMESTAMP),
    ('quizzes', 'Quizzes', 'quizzes', 'timed', 5, CURRENT_TIMESTAMP),
    ('topic-check', 'Topic Check', 'topic check', 'timed', 6, CURRENT_TIMESTAMP)
ON CONFLICT ("id") DO NOTHING;

-- Each existing set's section, from its title and kind.
UPDATE "AssignedExam" SET "sectionId" = CASE
    WHEN "title" ~* 'topic check' THEN 'topic-check'
    WHEN "title" ~* 'preboard' THEN 'preboard'
    WHEN "title" ~* 'practice problems|\mterms\M' OR "kind" = 'practice-set' THEN 'practice-problems'
    WHEN "kind" = 'quiz' THEN 'quizzes'
    ELSE 'test-or-evaluation'
END
WHERE "sectionId" IS NULL;

-- Each existing set's topic. A handout's sets ("<Name> - Test", "<Name> -
-- Practice Problems", … in one subject) go together, to the topic most of their
-- items share; a lone titled set to its own biggest topic; any other set to
-- its topic when it holds 70% of the items, else the whole subject.
WITH fam AS (
    SELECT e."id", e."subject",
           CASE WHEN e."title" ~ '^.+?\s+[-–—]\s+\S'
                THEN lower(btrim(substring(e."title" FROM '^(.+?)\s+[-–—]\s+\S'))) END AS prefix
    FROM "AssignedExam" e
),
famsize AS (
    SELECT "subject", prefix, COUNT(*) AS n FROM fam WHERE prefix IS NOT NULL GROUP BY 1, 2
),
counts AS (
    SELECT f."id", f."subject", f.prefix, q."topicId", COUNT(*) AS n
    FROM fam f
    JOIN "AssignedExam" x ON x."id" = f."id"
    CROSS JOIN LATERAL unnest(x."questionIds") AS qid
    JOIN "Question" q ON q."id" = qid
    WHERE q."topicId" IS NOT NULL
    GROUP BY 1, 2, 3, 4
),
pooltop AS (
    SELECT DISTINCT ON (c."subject", c.prefix) c."subject", c.prefix, c."topicId"
    FROM counts c JOIN famsize s ON s."subject" = c."subject" AND s.prefix = c.prefix AND s.n >= 2
    GROUP BY 1, 2, 3
    ORDER BY c."subject", c.prefix, SUM(c.n) DESC, c."topicId"
),
own AS (
    SELECT "id", "topicId", n, SUM(n) OVER (PARTITION BY "id") AS tot,
           ROW_NUMBER() OVER (PARTITION BY "id" ORDER BY n DESC, "topicId") AS rk
    FROM counts
),
placed AS (
    SELECT f."id",
           COALESCE(
               pt."topicId",
               CASE WHEN f.prefix IS NOT NULL AND s.n IS NULL THEN o."topicId" END,
               CASE WHEN o.n::float / o.tot >= 0.7 THEN o."topicId" END
           ) AS tid
    FROM fam f
    LEFT JOIN famsize s ON s."subject" = f."subject" AND s.prefix = f.prefix AND s.n >= 2
    LEFT JOIN pooltop pt ON pt."subject" = f."subject" AND pt.prefix = f.prefix
    LEFT JOIN own o ON o."id" = f."id" AND o.rk = 1
)
UPDATE "AssignedExam" e SET "topicId" = p.tid
FROM placed p
WHERE e."id" = p."id" AND e."topicId" IS NULL AND p.tid IS NOT NULL;
