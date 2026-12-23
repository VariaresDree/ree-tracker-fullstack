-- A learner's profile, as other learners see it. Additive.
ALTER TABLE "User" ADD COLUMN "avatar" TEXT;
ALTER TABLE "User" ADD COLUMN "bio" TEXT;
ALTER TABLE "User" ADD COLUMN "school" TEXT;
ALTER TABLE "User" ADD COLUMN "showExam" BOOLEAN NOT NULL DEFAULT false;
