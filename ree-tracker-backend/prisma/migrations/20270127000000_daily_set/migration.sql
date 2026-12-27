-- Today's five: the questions the whole class gets on one Manila day. Additive.
-- CreateTable
CREATE TABLE "DailySet" (
    "day" TEXT NOT NULL,
    "questionIds" TEXT[],
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "DailySet_pkey" PRIMARY KEY ("day")
);


-- Row-level security, as every table has (migration 20261019000000).
ALTER TABLE "DailySet" ENABLE ROW LEVEL SECURITY;
