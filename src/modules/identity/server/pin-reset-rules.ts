/**
 * Forgotten-PIN requests as pure rules, testable without a database or a clock
 * (docs/decisions.md, 2026-11-26). Expiry is decided by comparing `expires_at` with the
 * clock; nothing rewrites a row when it expires.
 */
import type { PinResetStatus } from "@/generated/prisma/enums";

/** Name of the HttpOnly cookie that ties a request to the browser that made it. */
export const PIN_RESET_COOKIE = "brain9_pin_reset";

const HOUR_MS = 60 * 60 * 1000;

/** A request waits this long for staff to call back. Also the cookie's lifetime. */
export const PENDING_TTL_MS = 7 * 24 * HOUR_MS;

/** After staff allow it, the new PIN can be set for this long. */
export const APPROVED_TTL_MS = 24 * HOUR_MS;

export function pendingExpiry(now: Date): Date {
  return new Date(now.getTime() + PENDING_TTL_MS);
}

export function approvedExpiry(now: Date): Date {
  return new Date(now.getTime() + APPROVED_TTL_MS);
}

/** Where a request stands now: its stored status, or EXPIRED once a live one ran out. */
export type PinResetState = PinResetStatus | "EXPIRED";

export function pinResetState(
  request: { status: PinResetStatus; expiresAt: Date },
  now: Date,
): PinResetState {
  const live = request.status === "PENDING" || request.status === "APPROVED";
  if (live && request.expiresAt.getTime() <= now.getTime()) return "EXPIRED";
  return request.status;
}

/**
 * What asking for a reset does, given the account's waiting request, if any (decided
 * 2026-12-18): nothing while a request still waits for staff; once it expired unanswered it
 * is closed and a new one is made; with none waiting a new one is made. The person's screen
 * is the same in every case.
 */
export type PinResetAskPlan = "KEEP_WAITING" | "CLOSE_EXPIRED_THEN_CREATE" | "CREATE";

export function pinResetAskPlan(
  waiting: { status: PinResetStatus; expiresAt: Date } | null,
  now: Date,
): PinResetAskPlan {
  if (!waiting) return "CREATE";
  return pinResetState(waiting, now) === "PENDING" ? "KEEP_WAITING" : "CLOSE_EXPIRED_THEN_CREATE";
}

/** What staff decide after calling back. */
export type PinResetDecision = "APPROVE" | "REJECT";

/**
 * Which status a request may move to when staff decide (issue #26). Only a PENDING request
 * that has not expired can be allowed or refused; anything else answers null, and the action
 * reports a conflict without changing the row.
 */
export function decidedPinResetStatus(
  request: { status: PinResetStatus; expiresAt: Date },
  decision: PinResetDecision,
  now: Date,
): Extract<PinResetStatus, "APPROVED" | "REJECTED"> | null {
  if (pinResetState(request, now) !== "PENDING") return null;
  return decision === "APPROVE" ? "APPROVED" : "REJECTED";
}
