-- CreateEnum
CREATE TYPE "PinResetStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'USED', 'CANCELLED');

-- CreateTable
CREATE TABLE "pin_reset_requests" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "status" "PinResetStatus" NOT NULL DEFAULT 'PENDING',
    "token_hash" CHAR(64) NOT NULL,
    "requested_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ip_address" VARCHAR(45),
    "user_agent" VARCHAR(500),
    "handled_by_id" UUID,
    "handled_at" TIMESTAMPTZ(3),
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "used_at" TIMESTAMPTZ(3),
    "deleted_at" TIMESTAMPTZ(3),

    CONSTRAINT "pin_reset_requests_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "pin_reset_requests_token_hash_idx" ON "pin_reset_requests"("token_hash");

-- CreateIndex
CREATE INDEX "pin_reset_requests_status_requested_at_idx" ON "pin_reset_requests"("status", "requested_at");

-- CreateIndex
CREATE INDEX "pin_reset_requests_user_id_requested_at_idx" ON "pin_reset_requests"("user_id", "requested_at");

-- AddForeignKey
ALTER TABLE "pin_reset_requests" ADD CONSTRAINT "pin_reset_requests_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "pin_reset_requests" ADD CONSTRAINT "pin_reset_requests_handled_by_id_fkey" FOREIGN KEY ("handled_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- =====================================================================================
-- Hand-written constraints (cannot be expressed in the Prisma schema).
-- Prisma Migrate ignores CHECK constraints and partial indexes when diffing, so these
-- stay in place. If you rename a column used below, update it in the same migration.
-- =====================================================================================

-- ---- identity ----
-- At most one request waiting for staff per account. A new request while one is waiting creates
-- nothing (decided 2026-12-18); a waiting request that expired is CANCELLED before a new one.
CREATE UNIQUE INDEX "pin_reset_requests_user_pending_key"
  ON "pin_reset_requests" ("user_id")
  WHERE "status" = 'PENDING' AND "deleted_at" IS NULL;

ALTER TABLE "pin_reset_requests"
  ADD CONSTRAINT "pin_reset_requests_token_hash_format_check" CHECK ("token_hash" ~ '^[0-9a-f]{64}$');
