-- When a second model worked out the answer of a question waiting for review
-- (services/reviewService.js isBulkEligible). Additive; no data changes here.
ALTER TABLE "QuestionPendingReview" ADD COLUMN "answerCheckedAt" TIMESTAMP(3);
