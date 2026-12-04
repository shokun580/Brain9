-- CreateEnum
CREATE TYPE "AuthThrottleScope" AS ENUM ('LOGIN_PHONE', 'LOGIN_USERNAME', 'LOGIN_IP', 'SIGNUP_CHECK_IP', 'SIGNUP_IP', 'PIN_RESET_IP');

-- CreateTable
CREATE TABLE "auth_throttles" (
    "id" UUID NOT NULL,
    "scope" "AuthThrottleScope" NOT NULL,
    "key_hash" CHAR(64) NOT NULL,
    "window_started_at" TIMESTAMPTZ(3) NOT NULL,
    "count" INTEGER NOT NULL DEFAULT 0,
    "blocked_until" TIMESTAMPTZ(3),
    "updated_at" TIMESTAMPTZ(3) NOT NULL,
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "auth_throttles_pkey" PRIMARY KEY ("id")
);

-- =====================================================================================
-- Hand-written constraints (cannot be expressed in the Prisma schema).
-- Prisma Migrate ignores CHECK constraints and partial indexes when diffing, so these
-- stay in place. If you rename a column used below, update it in the same migration.
-- =====================================================================================

-- ---- identity ----
-- One live counter per (scope, key). recordThrottleHit() relies on it: concurrent first
-- hits insert with ON CONFLICT DO NOTHING, so no duplicate row can appear.
CREATE UNIQUE INDEX "auth_throttles_scope_key_hash_live_key"
  ON "auth_throttles" ("scope", "key_hash")
  WHERE "deleted_at" IS NULL;

ALTER TABLE "auth_throttles"
  ADD CONSTRAINT "auth_throttles_key_hash_format_check" CHECK ("key_hash" ~ '^[0-9a-f]{64}$'),
  ADD CONSTRAINT "auth_throttles_count_check" CHECK ("count" >= 0);
