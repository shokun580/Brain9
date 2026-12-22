import "server-only";
import { db } from "@/shared/lib/db";
import { notDeleted } from "@/shared/lib/soft-delete";
import type { AuthThrottleScope } from "@/generated/prisma/enums";
import type { Prisma } from "@/generated/prisma/client";
import {
  consumeThrottleState,
  hashThrottleKey,
  nextThrottleState,
  refundThrottleState,
  THROTTLE_RULES,
  throttleDecision,
  type ThrottleConsumption,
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
 * In one transaction: creates the row if missing with ON CONFLICT DO NOTHING (the partial
 * unique index makes a duplicate impossible), locks it with SELECT … FOR UPDATE, applies
 * `apply` to the current state and stores the result. Simultaneous hits for one key
 * therefore run one after the other and none is lost.
 */
async function hitLocked<T extends { state: ThrottleState }>(
  scope: AuthThrottleScope,
  key: string,
  apply: (current: ThrottleState, now: Date) => T,
): Promise<T> {
  const keyHash = hashThrottleKey(key);
  return db.$transaction(async (tx: Prisma.TransactionClient) => {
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
    const current: ThrottleState = {
      windowStartedAt: row.window_started_at,
      count: row.count,
      blockedUntil: row.blocked_until,
    };
    const result = apply(current, new Date());
    if (result.state !== current) {
      await tx.authThrottle.update({
        where: { id: row.id },
        data: {
          windowStartedAt: result.state.windowStartedAt,
          count: result.state.count,
          blockedUntil: result.state.blockedUntil,
        },
      });
    }
    return result;
  });
}

/**
 * Counts one hit for the key and says whether it is now blocked. For counting after the
 * work; to guard the work itself, use `consumeThrottle`.
 */
export async function recordThrottleHit(
  scope: AuthThrottleScope,
  key: string,
): Promise<ThrottleDecision> {
  const rule = THROTTLE_RULES[scope];
  const next = await hitLocked(scope, key, (current, now) => nextThrottleState(current, rule, now));
  return { allowed: next.allowed, retryAfterSeconds: next.retryAfterSeconds };
}

/**
 * Records one hit and answers whether this request may go on. Call it **before** the work it
 * guards (bcrypt, a lookup, creating rows): counting first keeps the limit even when
 * requests arrive at the same time. `blockedNow` is true only for the request whose hit
 * blocked the key, so a lockout is recorded once.
 */
export async function consumeThrottle(
  scope: AuthThrottleScope,
  key: string,
): Promise<Omit<ThrottleConsumption, "state"> & { blockedUntil: Date | null }> {
  const rule = THROTTLE_RULES[scope];
  const result = await hitLocked(scope, key, (current, now) =>
    consumeThrottleState(current, rule, now),
  );
  return {
    allowed: result.allowed,
    retryAfterSeconds: result.retryAfterSeconds,
    blockedNow: result.blockedNow,
    blockedUntil: result.state.blockedUntil,
  };
}

/**
 * Takes back the hit of an allowed request that turned out not to count, e.g. a successful
 * sign-in on `LOGIN_IP`, which limits failed attempts. Never call it for a refused request.
 */
export async function refundThrottleHit(scope: AuthThrottleScope, key: string): Promise<void> {
  const rule = THROTTLE_RULES[scope];
  await hitLocked(scope, key, (current) => ({ state: refundThrottleState(current, rule) }));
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
