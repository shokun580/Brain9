import "server-only";
import type { AuthThrottleScope } from "@/generated/prisma/enums";
import { db } from "@/shared/lib/db";
import { recordAudit } from "./audit";
import { checkThrottle, recordThrottleHit } from "./throttle";

/**
 * The counters around a sign-in, shared by the elderly door (phone number) and the staff
 * door (username). `idScope` counts one identifier; `LOGIN_IP` counts the address.
 */
export type SignInKeys = { idScope: AuthThrottleScope; id: string; ip: string };

/** Whether either counter blocks this attempt. Reads only, so it runs before any lookup. */
export async function isSignInBlocked(keys: SignInKeys): Promise<boolean> {
  const [byId, byIp] = await Promise.all([
    checkThrottle(keys.idScope, keys.id),
    checkThrottle("LOGIN_IP", keys.ip),
  ]);
  return !byId.allowed || !byIp.allowed;
}

/**
 * Counts one failed attempt on both counters and returns whether the attempt is now blocked.
 *
 * On a real account `failed_login_count` goes up, and `locked_until` follows the identifier's
 * counter so staff can see the lock. When this failure blocks the identifier, the lockout is
 * audited; the identifier itself (a phone number or a username) is never written to the log.
 */
export async function recordFailedSignIn(
  keys: SignInKeys,
  accountId: string | null,
): Promise<boolean> {
  const [byId, byIp] = await Promise.all([
    recordThrottleHit(keys.idScope, keys.id),
    recordThrottleHit("LOGIN_IP", keys.ip),
  ]);

  const lockedUntil = byId.allowed ? null : new Date(Date.now() + byId.retryAfterSeconds * 1000);
  if (accountId) {
    await db.user.update({
      where: { id: accountId },
      data: {
        failedLoginCount: { increment: 1 },
        ...(lockedUntil ? { lockedUntil } : {}),
      },
      select: { id: true },
    });
  }
  if (lockedUntil) {
    await recordAudit({
      actorId: null,
      action: "auth.lockout",
      entityType: "auth_throttle",
      targetUserId: accountId ?? undefined,
      metadata: { scope: keys.idScope },
    });
  }
  return !byId.allowed || !byIp.allowed;
}

/** After a successful sign-in: the account's own failure count and lock start over. */
export async function recordSuccessfulSignIn(accountId: string): Promise<void> {
  await db.user.update({
    where: { id: accountId },
    data: { failedLoginCount: 0, lockedUntil: null, lastLoginAt: new Date() },
    select: { id: true },
  });
}
