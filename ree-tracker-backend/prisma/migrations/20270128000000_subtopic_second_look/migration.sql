-- The second look at questions the tagger found no subtopic for: when it was
-- done, and the subtopic of another topic the question belongs to, for the admin
-- to approve (services/subtopicAutoTag.js). Additive; no data changes here.
ALTER TABLE "SubtopicSuggestion" ADD COLUMN "lookedAgainAt" TIMESTAMP(3),
ADD COLUMN "moveTo" TEXT;
