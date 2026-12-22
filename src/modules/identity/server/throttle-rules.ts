/**
 * Abuse-protection limits and the counting rule, as pure functions so they are testable
 * without a database. Rules: docs/decisions.md (2026-11-26, "Lockout" and "Abuse
 * protection", layer 2). The database side is throttle.ts.
 */
import { createHash } from "node:crypto";
import type { AuthThrottleScope } from "@/generated/prisma/enums";

const MINUTE_MS = 60 * 1000;

/**
 * How long a key stays blocked once it reaches the limit: a fixed time from the hit that
 * reached it, or until the end of the current window.
 */
export type ThrottleBlock = { kind: "fixed"; ms: number } | { kind: "restOfWindow" };

export type ThrottleRule = {
  /** The hit that brings the count to this number blocks the key. */
  limit: number;
  windowMs: number;
  block: ThrottleBlock;
};

/** The limits, all in one place. Change them only with the lead (docs/decisions.md). */
export const THROTTLE_RULES: Record<AuthThrottleScope, ThrottleRule> = {
  /** Failed sign-ins for one phone number. */
  LOGIN_PHONE: { limit: 5, windowMs: 15 * MINUTE_MS, block: { kind: "fixed", ms: 15 * MINUTE_MS } },
  /** Failed staff sign-ins for one username. */
  LOGIN_USERNAME: {
    limit: 5,
    windowMs: 15 * MINUTE_MS,
    block: { kind: "fixed", ms: 15 * MINUTE_MS },
  },
  /** Failed sign-ins from one IP address. */
  LOGIN_IP: { limit: 20, windowMs: 15 * MINUTE_MS, block: { kind: "fixed", ms: 15 * MINUTE_MS } },
  /** "Is this number free?" checks from one IP address. */
  SIGNUP_CHECK_IP: {
    limit: 20,
    windowMs: 15 * MINUTE_MS,
    block: { kind: "fixed", ms: 15 * MINUTE_MS },
  },
  /** Accounts created from one IP address. */
  SIGNUP_IP: { limit: 5, windowMs: 60 * MINUTE_MS, block: { kind: "restOfWindow" } },
  /** PIN reset requests from one IP address. */
  PIN_RESET_IP: { limit: 5, windowMs: 60 * MINUTE_MS, block: { kind: "restOfWindow" } },
};

/** What a throttle row remembers about one key. */
export type ThrottleState = {
  windowStartedAt: Date;
  count: number;
  blockedUntil: Date | null;
};

export type ThrottleDecision = {
  /** False while the key is blocked. */
  allowed: boolean;
  /** Seconds until the key is allowed again, rounded up; 0 when allowed. */
  retryAfterSeconds: number;
};

/** SHA-256 (hex) of a phone number, username or IP address: the value in `key_hash`. */
export function hashThrottleKey(key: string): string {
  return createHash("sha256").update(key, "utf8").digest("hex");
}

function secondsUntil(until: Date, now: Date): number {
  return Math.max(0, Math.ceil((until.getTime() - now.getTime()) / 1000));
}

/** Whether a key may go ahead right now, without counting anything. */
export function throttleDecision(state: ThrottleState | null, now: Date): ThrottleDecision {
  if (state?.blockedUntil && state.blockedUntil.getTime() > now.getTime()) {
    return { allowed: false, retryAfterSeconds: secondsUntil(state.blockedUntil, now) };
  }
  return { allowed: true, retryAfterSeconds: 0 };
}

/**
 * Counts one hit and returns the new state and whether the key is now blocked.
 *
 * - A hit while the key is blocked changes nothing: the block is not lengthened.
 * - Once the window has run out (or a block has ended), counting starts again from this
 *   hit. A window that started exactly `windowMs` ago has run out; a block that ends
 *   exactly now has ended.
 * - The hit that brings the count to `limit` blocks the key, so with a limit of 5 the
 *   fifth failure blocks, and the sixth attempt is refused before it is tried.
 */
export function nextThrottleState(
  state: ThrottleState | null,
  rule: ThrottleRule,
  now: Date,
): { state: ThrottleState } & ThrottleDecision {
  const current = throttleDecision(state, now);
  if (state && !current.allowed) {
    return { state, ...current };
  }

  const nowMs = now.getTime();
  const windowOver = !state || nowMs >= state.windowStartedAt.getTime() + rule.windowMs;
  const blockOver = state?.blockedUntil != null;
  const fresh = windowOver || blockOver;

  const windowStartedAt = fresh ? now : state.windowStartedAt;
  const count = (fresh ? 0 : state.count) + 1;

  if (count < rule.limit) {
    return {
      state: { windowStartedAt, count, blockedUntil: null },
      allowed: true,
      retryAfterSeconds: 0,
    };
  }

  const blockedUntil =
    rule.block.kind === "fixed"
      ? new Date(nowMs + rule.block.ms)
      : new Date(windowStartedAt.getTime() + rule.windowMs);
  return {
    state: { windowStartedAt, count, blockedUntil },
    allowed: false,
    retryAfterSeconds: secondsUntil(blockedUntil, now),
  };
}

/** The answer to a request that counted itself before doing the work it guards. */
export type ThrottleConsumption = ThrottleDecision & {
  /** True only for the request whose hit blocked the key: audit or lock once, here. */
  blockedNow: boolean;
  /** The state after this hit, to store. */
  state: ThrottleState;
};

/**
 * Counts one hit for a request that is about to do the work the limit guards, and answers
 * whether it may go on.
 *
 * A request may go on when the key was not blocked when it arrived. So with a limit of 5
 * the first five attempts are all tried — the fifth blocks the key as it is counted — and
 * the sixth is refused before any work. Counting first is what keeps the limit when
 * requests arrive together: the row lock in `consumeThrottle` orders them, and only the
 * first five see an unblocked key.
 */
export function consumeThrottleState(
  state: ThrottleState | null,
  rule: ThrottleRule,
  now: Date,
): ThrottleConsumption {
  const before = throttleDecision(state, now);
  const next = nextThrottleState(state, rule, now);
  return {
    allowed: before.allowed,
    retryAfterSeconds: before.retryAfterSeconds,
    blockedNow: before.allowed && !next.allowed,
    state: next.state,
  };
}

/**
 * Takes back one hit of a request that was allowed and turned out not to count (a
 * successful sign-in on a counter of failures). If that hit was the one that blocked the
 * key, the block is lifted with it. Only for a request `consumeThrottleState` allowed.
 */
export function refundThrottleState(state: ThrottleState, rule: ThrottleRule): ThrottleState {
  if (state.count === 0) return state;
  const count = state.count - 1;
  return { ...state, count, blockedUntil: count < rule.limit ? null : state.blockedUntil };
}
