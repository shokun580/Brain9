-- AlterTable
ALTER TABLE "users" ADD COLUMN     "username" VARCHAR(30);

-- =====================================================================================
-- Hand-written constraints (cannot be expressed in the Prisma schema).
-- Prisma Migrate ignores CHECK constraints and partial indexes when diffing, so these
-- stay in place. If you rename a column used below, update it in the same migration.
-- =====================================================================================

-- ---- identity ----
-- A staff username is unique among live accounts that have one; elderly accounts have none.
CREATE UNIQUE INDEX "users_username_live_key"
  ON "users" ("username")
  WHERE "deleted_at" IS NULL AND "username" IS NOT NULL;

-- Stored exactly as the sign-in form normalises it: trimmed and lower case.
ALTER TABLE "users"
  ADD CONSTRAINT "users_username_format_check" CHECK ("username" ~ '^[a-z][a-z0-9._-]{2,29}$');
