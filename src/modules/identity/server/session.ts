import "server-only";
import { after } from "next/server";
import { cookies, headers } from "next/headers";
import type { Prisma } from "@/generated/prisma/client";
import { db } from "@/shared/lib/db";
import type { SessionEndReason, UsageContext, UserRole } from "@/generated/prisma/enums";
import type { CurrentUser } from "../contracts";
import { clientIpFromHeaders, userAgentFromHeaders } from "./request-info";
import {
  generateSessionToken,
  hashSessionToken,
  isSessionUsable,
  SESSION_COOKIE,
  sessionCookieMaxAge,
  sessionExpiry,
  shouldExtendSession,
} from "./session-rules";

/**
 * Server-side sessions: a random token in an HttpOnly cookie, and only its SHA-256 in
 * `auth_sessions.token_hash`. Never log the token or its hash, and never put either in a
 * response body or an error message (docs/security.md, rule 8).
 */

/** A token longer than this cannot be one of ours; it is refused before hashing. */
const MAX_TOKEN_LENGTH = 128;

/** Cookie attributes shared by setting and clearing, so the browser matches them up. */
function cookieAttributes() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    secure: process.env.NODE_ENV === "production",
  };
}

export type CreateSessionInput = {
  userId: string;
  role: UserRole;
  /**
   * Only HOME sessions exist for now. CENTER sessions need the device token and the booking
   * check of kiosk mode. TODO(identity): accept CENTER with ID-16.
   */
  context: Extract<UsageContext, "HOME">;
};

/**
 * Starts a session for a user who has just proved who they are, and sets the cookie.
 * Call it only from a Server Action or a Route Handler: cookies cannot be set while a
 * Server Component renders.
 */
export async function createSession(input: CreateSessionInput): Promise<void> {
  const token = generateSessionToken();
  const now = new Date();
  const requestHeaders = await headers();

  await db.authSession.create({
    data: {
      userId: input.userId,
      tokenHash: hashSessionToken(token),
      context: input.context,
      ipAddress: clientIpFromHeaders(requestHeaders),
      userAgent: userAgentFromHeaders(requestHeaders),
      createdAt: now,
      lastSeenAt: now,
      expiresAt: sessionExpiry(input.role, now),
    },
    select: { id: true },
  });

  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE, token, {
    ...cookieAttributes(),
    maxAge: sessionCookieMaxAge(input.role),
  });
}

/**
 * The user signed in by this session token, or null when the token does not sign anyone
 * in (unknown, ended, expired, deleted, or the user is not ACTIVE). Used by
 * getCurrentUser(); a USER session is extended here at most once a day.
 */
export async function userFromSessionToken(token: string): Promise<CurrentUser | null> {
  if (token.length === 0 || token.length > MAX_TOKEN_LENGTH) return null;

  // token_hash is unique across every row, live or not, so findUnique is right here.
  const session = await db.authSession.findUnique({
    where: { tokenHash: hashSessionToken(token) },
    select: {
      id: true,
      context: true,
      lastSeenAt: true,
      expiresAt: true,
      endedAt: true,
      deletedAt: true,
      user: {
        select: {
          id: true,
          role: true,
          firstName: true,
          lastName: true,
          status: true,
          deletedAt: true,
        },
      },
    },
  });
  if (!session) return null;

  const now = new Date();
  if (!isSessionUsable(session, session.user, now)) return null;

  // CENTER sessions are created only by kiosk mode, which does not exist yet; refuse any
  // such row rather than return a user without a center. TODO(identity): ID-16.
  if (session.context !== "HOME") return null;

  const { user } = session;
  if (shouldExtendSession(user.role, session.lastSeenAt, now)) {
    extendSessionLater(session.id, session.lastSeenAt, sessionExpiry(user.role, now), now);
  }

  return {
    id: user.id,
    role: user.role,
    firstName: user.firstName,
    lastName: user.lastName,
    context: session.context,
    centerId: null,
    deviceId: null,
  };
}

/**
 * Extends a USER session after the response is sent, so the request neither waits for nor
 * fails because of this write. Matching on the old `last_seen_at` makes concurrent requests
 * write once between them.
 */
function extendSessionLater(sessionId: string, seenAt: Date, expiresAt: Date, now: Date): void {
  after(async () => {
    try {
      await db.authSession.updateMany({
        where: { id: sessionId, lastSeenAt: seenAt, endedAt: null },
        data: { lastSeenAt: now, expiresAt },
      });
    } catch {
      // Deliberately without the error object: it could carry query values.
      console.error("identity: session extension failed");
    }
  });
}

/**
 * Ends the session of this request and clears the cookie. Without a session it does
 * nothing. Call it only from a Server Action or a Route Handler.
 */
export async function endCurrentSession(reason: SessionEndReason): Promise<void> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE)?.value;
  if (!token) return;

  if (token.length <= MAX_TOKEN_LENGTH) {
    await db.authSession.updateMany({
      where: { tokenHash: hashSessionToken(token), endedAt: null },
      data: { endedAt: new Date(), endReason: reason },
    });
  }

  cookieStore.set(SESSION_COOKIE, "", { ...cookieAttributes(), maxAge: 0 });
}

/**
 * Ends every open session of an account, on every device: after a PIN reset is allowed
 * (#26) or a new PIN is set (#25); later on suspension (ID-10) and a reset at a center
 * (ID-12). Pass the transaction client to make it part of a larger change.
 */
export async function endAllSessionsForUser(
  userId: string,
  reason: SessionEndReason,
  client: Prisma.TransactionClient = db,
): Promise<number> {
  const { count } = await client.authSession.updateMany({
    where: { userId, endedAt: null },
    data: { endedAt: new Date(), endReason: reason },
  });
  return count;
}
