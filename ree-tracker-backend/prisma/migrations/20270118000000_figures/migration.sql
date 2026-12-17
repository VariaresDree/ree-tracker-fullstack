-- CreateTable
CREATE TABLE "Figure" (
    "id" TEXT NOT NULL,
    "mime" TEXT NOT NULL,
    "bytes" BYTEA NOT NULL,
    "width" INTEGER NOT NULL,
    "height" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Figure_pkey" PRIMARY KEY ("id")
);

-- Row-level security, as every table has (migration 20261019000000). The app
-- reaches the database as the owner, which bypasses it; this keeps the
-- Supabase API roles out.
ALTER TABLE "Figure" ENABLE ROW LEVEL SECURITY;
