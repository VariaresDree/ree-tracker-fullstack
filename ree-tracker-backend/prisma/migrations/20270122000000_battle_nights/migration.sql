-- Battle nights: a battle set for a date and time, who said "I'm in", and which
-- night and date a battle is for. Additive.
-- AlterTable
ALTER TABLE "Battle" ADD COLUMN     "nightId" TEXT,
ADD COLUMN     "scheduledFor" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "BattleNight" (
    "id" TEXT NOT NULL,
    "createdById" TEXT NOT NULL,
    "config" JSONB NOT NULL,
    "timeLimitSecs" INTEGER NOT NULL,
    "startsAt" TIMESTAMP(3) NOT NULL,
    "weekly" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BattleNight_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "BattleNightSignup" (
    "nightId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "forStart" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BattleNightSignup_pkey" PRIMARY KEY ("nightId","userId","forStart")
);

-- CreateIndex
CREATE INDEX "BattleNightSignup_userId_idx" ON "BattleNightSignup"("userId");

-- CreateIndex
CREATE UNIQUE INDEX "Battle_nightId_scheduledFor_key" ON "Battle"("nightId", "scheduledFor");

-- AddForeignKey
ALTER TABLE "Battle" ADD CONSTRAINT "Battle_nightId_fkey" FOREIGN KEY ("nightId") REFERENCES "BattleNight"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BattleNightSignup" ADD CONSTRAINT "BattleNightSignup_nightId_fkey" FOREIGN KEY ("nightId") REFERENCES "BattleNight"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BattleNightSignup" ADD CONSTRAINT "BattleNightSignup_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Row-level security, as every table has (migration 20261019000000).
ALTER TABLE "BattleNight" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "BattleNightSignup" ENABLE ROW LEVEL SECURITY;
