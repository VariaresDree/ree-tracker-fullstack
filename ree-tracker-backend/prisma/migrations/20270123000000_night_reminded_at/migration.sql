-- When a sign-up's battle night reminder was sent, so it goes out once. Additive.
-- AlterTable
ALTER TABLE "BattleNightSignup" ADD COLUMN     "remindedAt" TIMESTAMP(3);
