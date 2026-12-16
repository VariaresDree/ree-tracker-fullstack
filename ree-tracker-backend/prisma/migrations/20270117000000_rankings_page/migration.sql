-- AlterTable
ALTER TABLE "User" ADD COLUMN "lastSeenAt" TIMESTAMP(3),
ADD COLUMN "showPresence" BOOLEAN NOT NULL DEFAULT true;

-- AlterTable
ALTER TABLE "QuestionAttempt" ADD COLUMN "serverGraded" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "LeaderboardEntry" ADD COLUMN "rankScore" DOUBLE PRECISION NOT NULL DEFAULT 0,
ADD COLUMN "rankSe" DOUBLE PRECISION NOT NULL DEFAULT 1,
ADD COLUMN "subjectScores" JSONB,
ADD COLUMN "rankItems" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN "prevRank" INTEGER;

-- CreateTable
CREATE TABLE "RankScore" (
    "userId" TEXT NOT NULL,
    "score" DOUBLE PRECISION NOT NULL,
    "se" DOUBLE PRECISION NOT NULL,
    "subjects" JSONB NOT NULL,
    "items" INTEGER NOT NULL,
    "computedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RankScore_pkey" PRIMARY KEY ("userId")
);

-- CreateTable
CREATE TABLE "RankSnapshot" (
    "userId" TEXT NOT NULL,
    "weekStart" TEXT NOT NULL,
    "rank" INTEGER NOT NULL,
    "score" DOUBLE PRECISION NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "RankSnapshot_pkey" PRIMARY KEY ("userId","weekStart")
);

-- CreateIndex
CREATE INDEX "RankSnapshot_weekStart_idx" ON "RankSnapshot"("weekStart");

-- CreateIndex
CREATE INDEX "QuestionAttempt_userId_questionId_createdAt_idx" ON "QuestionAttempt"("userId", "questionId", "createdAt");

-- AddForeignKey
ALTER TABLE "RankScore" ADD CONSTRAINT "RankScore_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "RankSnapshot" ADD CONSTRAINT "RankSnapshot_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Row-level security, as every table has (migration 20261019000000). The app
-- reaches the database as the owner, which bypasses it; this keeps the
-- Supabase API roles out.
ALTER TABLE "RankScore" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "RankSnapshot" ENABLE ROW LEVEL SECURITY;
