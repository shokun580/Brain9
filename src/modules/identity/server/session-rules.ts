/**
 * Session rules as pure functions, so they are testable without a database or a request.
 * Rules: src/modules/identity/AGENTS.md ("Login") and docs/decisions.md (2026-11-26,
 * "Sessions"). The database row, not the cookie, decides whether a session is valid.
 */
import { createHash, randomBytes } from "node:crypto";
import type { UserRole, UserStatus } from "@/generated/prisma/enums";

/** Name of the HttpOnly cookie that carries the opaque session token. */
export const SESSION_COOKIE = "brain9_session";

/** Random bytes in a session token (the issue asks for at least 32). */
export const SESSION_TOKEN_BYTES = 32;

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

/** How long a session row stays valid from its creation or its last extension. */
const SESSION_LIFETIME_MS: Record<UserRole, number> = {
  USER: 30 * DAY_MS,
  ADMIN: 12 * HOUR_MS,
};

/**
 * Cookie lifetime in seconds. A USER cookie outlives its row (400 days is the browser
 * maximum) so that extending the row never needs a new Set-Cookie, which a Server
 * Component cannot send. An ADMIN cookie lives exactly as long as its row.
 */
const SESSION_COOKIE_MAX_AGE_S: Record<UserRole, number> = {
  USER: 400 * 24 * 60 * 60,
  ADMIN: 12 * 60 * 60,
};

/** A USER session is extended at most once per this interval. */
const EXTEND_AFTER_MS = DAY_MS;

/** A new random session token, URL-safe. Never log it or store it in plain text. */
export function generateSessionToken(): string {
  return randomBytes(SESSION_TOKEN_BYTES).toString("base64url");
}

/** SHA-256 of a token as 64 lower-case hex characters: the value kept in `token_hash`. */
export function hashSessionToken(token: string): string {
  return createHash("sha256").update(token, "utf8").digest("hex");
}

/** When a session created (or extended) at `now` for this role stops being valid. */
export function sessionExpiry(role: UserRole, now: Date): Date {
  return new Date(now.getTime() + SESSION_LIFETIME_MS[role]);
}

/** `Max-Age` of the session cookie, in seconds. */
export function sessionCookieMaxAge(role: UserRole): number {
  return SESSION_COOKIE_MAX_AGE_S[role];
}

/**
 * Whether a request should extend the session: only a USER session, and only when it was
 * last extended more than 24 hours ago, so there is at most one write per session per day.
 */
export function shouldExtendSession(role: UserRole, lastSeenAt: Date, now: Date): boolean {
  if (role !== "USER") return false;
  return now.getTime() - lastSeenAt.getTime() > EXTEND_AFTER_MS;
}

export type SessionState = {
  endedAt: Date | null;
  expiresAt: Date;
  deletedAt: Date | null;
};

export type SessionUserState = {
  status: UserStatus;
  deletedAt: Date | null;
};

/**
 * Whether a session found by its token hash may sign the request in: not ended, not
 * expired, not soft-deleted, and its user is ACTIVE and not soft-deleted.
 */
export function isSessionUsable(session: SessionState, user: SessionUserState, now: Date): boolean {
  if (session.endedAt !== null) return false;
  if (session.deletedAt !== null) return false;
  if (session.expiresAt.getTime() <= now.getTime()) return false;
  if (user.deletedAt !== null) return false;
  return user.status === "ACTIVE";
}
