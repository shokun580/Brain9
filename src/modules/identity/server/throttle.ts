import "server-only";
import { db } from "@/shared/lib/db";
import { notDeleted } from "@/shared/lib/soft-delete";
import type { AuthThrottleScope } from "@/generated/prisma/enums";
import {
  hashThrottleKey,
  nextThrottleState,
  THROTTLE_RULES,
  throttleDecision,
  type ThrottleDecision,
  type ThrottleState,
} from "./throttle-rules";

/**
 * Abuse-protection counters in `auth_throttles`. Every sign-in, sign-up and PIN-reset
 * action runs validate → checkThrottle → database, so a refused request never reaches
 * bcrypt (docs/decisions.md, 2026-11-26). Keys are stored only as SHA-256; never log a
 * key or its hash.
 *
 * `key` is the normalised phone number, the lower-cased username, or clientIp().
 */

/** Whether the key may go ahead now. Reads only. */
export async function checkThrottle(
  scope: AuthThrottleScope,
  key: string,
): Promise<ThrottleDecision> {
  const row = await db.authThrottle.findFirst({
    where: { scope, keyHash: hashThrottleKey(key), ...notDeleted },
    select: { windowStartedAt: true, count: true, blockedUntil: true },
  });
  return throttleDecision(row, new Date());
}

type LockedRow = {
  id: string;
  window_started_at: Date;
  count: number;
  blocked_until: Date | null;
};

/**
 * Counts one hit for the key and says whether it is now blocked.
 *
 * Safe under concurrency, in one transaction: the row is created if missing with
 * ON CONFLICT DO NOTHING (the partial unique index makes a duplicate impossible), then
 * locked with SELECT … FOR UPDATE, so simultaneous hits for one key run one after the
 * other and none is lost.
 */
export async function recordThrottleHit(
  scope: AuthThrottleScope,
  key: string,
): Promise<ThrottleDecision> {
  const keyHash = hashThrottleKey(key);
  const rule = THROTTLE_RULES[scope];

  return db.$transaction(async (tx) => {
    await tx.authThrottle.createMany({
      data: [{ scope, keyHash, windowStartedAt: new Date(), count: 0 }],
      skipDuplicates: true,
    });

    const [row] = await tx.$queryRaw<LockedRow[]>`
      SELECT "id", "window_started_at", "count", "blocked_until"
      FROM "auth_throttles"
      WHERE "scope" = ${scope}::"AuthThrottleScope"
        AND "key_hash" = ${keyHash}
        AND "deleted_at" IS NULL
      FOR UPDATE`;
    if (!row) throw new Error("identity: throttle row missing after insert");

    // Read the clock after the lock, so hits are counted in the order they are applied.
    const now = new Date();
    const current: ThrottleState = {
      windowStartedAt: row.window_started_at,
      count: row.count,
      blockedUntil: row.blocked_until,
    };
    const next = nextThrottleState(current, rule, now);
    if (next.state !== current) {
      await tx.authThrottle.update({
        where: { id: row.id },
        data: {
          windowStartedAt: next.state.windowStartedAt,
          count: next.state.count,
          blockedUntil: next.state.blockedUntil,
        },
      });
    }
    return { allowed: next.allowed, retryAfterSeconds: next.retryAfterSeconds };
  });
}

/**
 * Resets the key: no hits, not blocked. For example after a correct PIN, so earlier
 * mistakes of the same person do not count against them. The row is kept.
 */
export async function clearThrottle(scope: AuthThrottleScope, key: string): Promise<void> {
  await db.authThrottle.updateMany({
    where: { scope, keyHash: hashThrottleKey(key), ...notDeleted },
    data: { windowStartedAt: new Date(), count: 0, blockedUntil: null },
  });
}
