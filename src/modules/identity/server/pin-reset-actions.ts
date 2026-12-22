"use server";

import { cookies, headers } from "next/headers";
import { after } from "next/server";
import { redirect } from "next/navigation";
import { Prisma } from "@/generated/prisma/client";
import { fail, failFromZod, ok, type ActionResult } from "@/shared/lib/action-result";
import { db } from "@/shared/lib/db";
import { notDeleted } from "@/shared/lib/soft-delete";
import { AUTH_MESSAGES, newPinSchema, phoneSchema } from "../contracts";
import { recordAudit } from "./audit";
import { clientIp } from "./client-ip";
import { hashCredential } from "./credentials";
import { approvedPinResetForBrowser, pinResetToken } from "./pin-reset";
import {
  APPROVED_TTL_MS,
  PENDING_TTL_MS,
  PIN_RESET_COOKIE,
  pendingExpiry,
  pinResetAskPlan,
} from "./pin-reset-rules";
import { clientIpFromHeaders, userAgentFromHeaders } from "./request-info";
import { createSession, endAllSessionsForUser } from "./session";
import { generateSessionToken, hashSessionToken } from "./session-rules";
import { clearThrottle, consumeThrottle } from "./throttle";

function cookieAttributes() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    secure: process.env.NODE_ENV === "production",
  };
}

/**
 * The cookie lasts as long as a request can still be used: 7 days waiting for staff, then up
 * to 24 hours after an approval that comes on the last day (review on #61).
 */
const PIN_RESET_COOKIE_MAX_AGE_S = (PENDING_TTL_MS + APPROVED_TTL_MS) / 1000;

/**
 * /login/forgot: ask staff to call back (issue #25).
 *
 * Validate → rate limit (`consumeThrottle("PIN_RESET_IP")`) → database. Every valid number
 * gets the same answer and the same kind of cookie, so the site never reveals which numbers
 * have an account. Only a number with an ACTIVE PIN account and no request already waiting
 * creates a row; that row is what staff see (decided 2026-12-18: asking again while a
 * request waits creates nothing, so the waiting request keeps its time and device).
 */
export async function requestPinResetAction(input: unknown): Promise<ActionResult> {
  const parsed = phoneSchema.safeParse(input);
  if (!parsed.success) return failFromZod(parsed.error, AUTH_MESSAGES.phoneFormat);
  const phone = parsed.data;

  if (!(await consumeThrottle("PIN_RESET_IP", await clientIp())).allowed) {
    return fail("FORBIDDEN", AUTH_MESSAGES.tooManyResetRequests);
  }

  // The browser keeps the token it already has, whatever number it asks for: asking again
  // from the same device must not lose the waiting request, and a fresh token only for some
  // numbers would tell them apart.
  const token = (await pinResetToken()) ?? generateSessionToken();
  const user = await db.user.findFirst({
    where: { phone, ...notDeleted },
    select: { id: true, status: true, credentialType: true },
  });

  if (user && user.status === "ACTIVE" && user.credentialType === "PIN") {
    const requestHeaders = await headers();
    const now = new Date();
    try {
      const outcome = await db.$transaction(async (tx) => {
        const waiting = await tx.pinResetRequest.findFirst({
          where: { userId: user.id, status: "PENDING", ...notDeleted },
          select: { id: true, status: true, expiresAt: true },
        });
        const plan = pinResetAskPlan(waiting, now);
        // A request still waiting for staff stays as it is: no new row.
        if (plan === "KEEP_WAITING") return null;
        // A waiting request that expired unanswered is closed, so a new one can be made.
        if (plan === "CLOSE_EXPIRED_THEN_CREATE" && waiting) {
          await tx.pinResetRequest.update({
            where: { id: waiting.id },
            data: { status: "CANCELLED" },
            select: { id: true },
          });
        }
        // Asking again starts over: an approval not used yet no longer counts. The browser
        // keeps its token, so without this an older approval would still open
        // /login/new-pin after staff refused the new request.
        const superseded = await tx.pinResetRequest.updateMany({
          where: { userId: user.id, status: "APPROVED", ...notDeleted },
          data: { status: "CANCELLED" },
        });
        const created = await tx.pinResetRequest.create({
          data: {
            userId: user.id,
            tokenHash: hashSessionToken(token),
            requestedAt: now,
            ipAddress: clientIpFromHeaders(requestHeaders),
            userAgent: userAgentFromHeaders(requestHeaders),
            expiresAt: pendingExpiry(now),
          },
          select: { id: true },
        });
        return {
          createdId: created.id,
          cancelledId: waiting?.id ?? null,
          supersededApprovals: superseded.count,
        };
      });
      if (outcome) {
        // Audited after the response, so a registered number answers about as fast as any.
        after(async () => {
          if (outcome.cancelledId) {
            await recordAudit({
              actorId: null,
              action: "auth.pin_reset.cancel",
              entityType: "pin_reset_request",
              entityId: outcome.cancelledId,
              targetUserId: user.id,
              metadata: { reason: "expired" },
            });
          }
          if (outcome.supersededApprovals > 0) {
            await recordAudit({
              actorId: null,
              action: "auth.pin_reset.cancel",
              entityType: "pin_reset_request",
              targetUserId: user.id,
              metadata: { reason: "asked_again", count: outcome.supersededApprovals },
            });
          }
          await recordAudit({
            actorId: null,
            action: "auth.pin_reset.request",
            entityType: "pin_reset_request",
            entityId: outcome.createdId,
            targetUserId: user.id,
          });
        });
      }
    } catch (error) {
      // Two requests at once for the same account: the partial unique index lets only one
      // waiting row exist, and the other answers like every other case — never a 500.
      if (!isUniqueViolation(error)) throw error;
    }
  }

  // Set in every case, so the answer looks the same with or without an account.
  (await cookies()).set(PIN_RESET_COOKIE, token, {
    ...cookieAttributes(),
    maxAge: PIN_RESET_COOKIE_MAX_AGE_S,
  });
  return ok();
}

function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}

/**
 * /login/new-pin: set the new PIN once staff allowed it (issue #25).
 *
 * Only the browser that asked can do this, once, within 24 hours of approval. In one
 * transaction the PIN changes, the account's lock clears, the request becomes USED and every
 * open session ends; then the person is signed in on this browser.
 */
export async function setNewPinAction(input: unknown): Promise<ActionResult> {
  const parsed = newPinSchema.safeParse(input);
  if (!parsed.success) return failFromZod(parsed.error, AUTH_MESSAGES.weakPin);

  const request = await approvedPinResetForBrowser();
  if (!request) return fail("FORBIDDEN", AUTH_MESSAGES.resetUnusable);

  const credentialHash = await hashCredential(parsed.data);
  const now = new Date();
  const user = await db
    .$transaction(async (tx) => {
      // Claims the request: a second attempt finds it no longer APPROVED and changes nothing.
      const claimed = await tx.pinResetRequest.updateMany({
        where: { id: request.id, status: "APPROVED", expiresAt: { gt: now } },
        data: { status: "USED", usedAt: now },
      });
      if (claimed.count !== 1) return null;
      // Only a live, ACTIVE account with a PIN gets the new hash (review on #61); otherwise the
      // claim above is rolled back with the rest.
      const changed = await tx.user.updateMany({
        where: { id: request.userId, ...notDeleted, status: "ACTIVE", credentialType: "PIN" },
        data: {
          credentialHash,
          credentialUpdatedAt: now,
          failedLoginCount: 0,
          lockedUntil: null,
        },
      });
      if (changed.count !== 1) throw new AccountNotUsableError();
      await endAllSessionsForUser(request.userId, "CREDENTIAL_CHANGED", tx);
      return tx.user.findUniqueOrThrow({
        where: { id: request.userId },
        select: { id: true, role: true, phone: true },
      });
    })
    .catch((error: unknown) => {
      if (error instanceof AccountNotUsableError) return "NOT_USABLE" as const;
      throw error;
    });
  if (user === "NOT_USABLE") return fail("FORBIDDEN", AUTH_MESSAGES.accountNotActive);
  if (!user) return fail("FORBIDDEN", AUTH_MESSAGES.resetUnusable);

  if (user.phone) await clearThrottle("LOGIN_PHONE", user.phone);
  (await cookies()).set(PIN_RESET_COOKIE, "", { ...cookieAttributes(), maxAge: 0 });
  await recordAudit({
    actorId: user.id,
    action: "auth.pin_reset.complete",
    entityType: "pin_reset_request",
    entityId: request.id,
    targetUserId: user.id,
  });
  await createSession({ userId: user.id, role: user.role, context: "HOME" });
  redirect("/home");
}

class AccountNotUsableError extends Error {}
