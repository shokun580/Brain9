import "server-only";
import type { AuthThrottleScope } from "@/generated/prisma/enums";
import { db } from "@/shared/lib/db";
import { recordAudit } from "./audit";
import type { SignInCount } from "./sign-in-rules";
import { clearThrottle, consumeThrottle, refundThrottleHit } from "./throttle";

/**
 * The counters around a sign-in, shared by the elderly door (phone number) and the staff
 * door (username). `idScope` counts one identifier; `LOGIN_IP` counts the address.
 */
export type SignInKeys = { idScope: AuthThrottleScope; id: string; ip: string };

export type CountedSignIn = SignInCount & {
  /** False when either counter was already blocked: refuse before the lookup and bcrypt. */
  allowed: boolean;
  /** When the identifier's block ends, if this attempt set it. */
  identifierBlockedUntil: Date | null;
};

/**
 * Counts this attempt on both counters before any lookup or bcrypt, so the limits hold
 * even when attempts arrive at the same time (review on #57).
 */
export async function countSignInAttempt(keys: SignInKeys): Promise<CountedSignIn> {
  const [byId, byIp] = await Promise.all([
    consumeThrottle(keys.idScope, keys.id),
    consumeThrottle("LOGIN_IP", keys.ip),
  ]);
  return {
    allowed: byId.allowed && byIp.allowed,
    identifierBlockedNow: byId.blockedNow,
    addressBlockedNow: byIp.blockedNow,
    identifierBlockedUntil: byId.blockedNow ? byId.blockedUntil : null,
  };
}

/**
 * After a wrong credential. On a real account `failed_login_count` goes up; when this
 * attempt blocked the identifier, `locked_until` follows the counter so staff can see the
 * lock, and the lockout is audited — once, by the one attempt that crossed the limit. The
 * identifier itself (a phone number or a username) is never written to the log.
 */
export async function recordFailedSignIn(
  keys: SignInKeys,
  accountId: string | null,
  lock: { lockAccount: boolean; until: Date | null },
): Promise<void> {
  const lockedUntil = lock.lockAccount ? lock.until : null;
  if (accountId) {
    await db.user.update({
      where: { id: accountId },
      data: { failedLoginCount: { increment: 1 }, ...(lockedUntil ? { lockedUntil } : {}) },
      select: { id: true },
    });
  }
  if (lock.lockAccount) {
    await recordAudit({
      actorId: null,
      action: "auth.lockout",
      entityType: "auth_throttle",
      targetUserId: accountId ?? undefined,
      metadata: { scope: keys.idScope },
    });
  }
}

/**
 * After a successful sign-in: the identifier's counter and the account's own failure count
 * start over, and this attempt is taken back off the address counter, which counts failed
 * attempts only — otherwise a center where many people sign in from one address would
 * block itself.
 */
export async function recordSuccessfulSignIn(keys: SignInKeys, accountId: string): Promise<void> {
  await Promise.all([clearThrottle(keys.idScope, keys.id), refundThrottleHit("LOGIN_IP", keys.ip)]);
  await db.user.update({
    where: { id: accountId },
    data: { failedLoginCount: 0, lockedUntil: null, lastLoginAt: new Date() },
    select: { id: true },
  });
}
