"use server";

import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { fail, failFromZod, ok, type ActionResult } from "@/shared/lib/action-result";
import { db } from "@/shared/lib/db";
import { notDeleted } from "@/shared/lib/soft-delete";
import { AUTH_MESSAGES, newPinSchema, phoneSchema } from "../contracts";
import { recordAudit } from "./audit";
import { clientIp } from "./client-ip";
import { hashCredential } from "./credentials";
import { approvedPinResetForBrowser } from "./pin-reset";
import { PENDING_TTL_MS, PIN_RESET_COOKIE, pendingExpiry } from "./pin-reset-rules";
import { clientIpFromHeaders, userAgentFromHeaders } from "./request-info";
import { createSession, endAllSessionsForUser } from "./session";
import { generateSessionToken, hashSessionToken } from "./session-rules";
import { checkThrottle, clearThrottle, recordThrottleHit } from "./throttle";

function cookieAttributes() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    path: "/",
    secure: process.env.NODE_ENV === "production",
  };
}

/**
 * /login/forgot: ask staff to call back (issue #25).
 *
 * Validate → rate limit (`PIN_RESET_IP`) → database. Every valid number gets the same
 * answer and the same cookie, so the site never reveals which numbers have an account. Only
 * a number with an ACTIVE PIN account creates a row; that row is what staff see.
 */
export async function requestPinResetAction(input: unknown): Promise<ActionResult> {
  const parsed = phoneSchema.safeParse(input);
  if (!parsed.success) return failFromZod(parsed.error, AUTH_MESSAGES.phoneFormat);
  const phone = parsed.data;

  const ip = await clientIp();
  if (!(await checkThrottle("PIN_RESET_IP", ip)).allowed) {
    return fail("FORBIDDEN", AUTH_MESSAGES.tooManyResetRequests);
  }
  await recordThrottleHit("PIN_RESET_IP", ip);

  const token = generateSessionToken();
  const user = await db.user.findFirst({
    where: { phone, ...notDeleted },
    select: { id: true, status: true, credentialType: true },
  });

  if (user && user.status === "ACTIVE" && user.credentialType === "PIN") {
    const requestHeaders = await headers();
    const now = new Date();
    const request = await db.$transaction(async (tx) => {
      // One request waits for staff at a time: a new one replaces the old.
      await tx.pinResetRequest.updateMany({
        where: { userId: user.id, status: "PENDING", ...notDeleted },
        data: { status: "CANCELLED" },
      });
      return tx.pinResetRequest.create({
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
    });
    await recordAudit({
      actorId: null,
      action: "auth.pin_reset.request",
      entityType: "pin_reset_request",
      entityId: request.id,
      targetUserId: user.id,
    });
  }

  // Set in every case, so the answer looks the same with or without an account.
  (await cookies()).set(PIN_RESET_COOKIE, token, {
    ...cookieAttributes(),
    maxAge: PENDING_TTL_MS / 1000,
  });
  return ok();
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
  const user = await db.$transaction(async (tx) => {
    // Claims the request: a second attempt finds it no longer APPROVED and changes nothing.
    const claimed = await tx.pinResetRequest.updateMany({
      where: { id: request.id, status: "APPROVED", expiresAt: { gt: now } },
      data: { status: "USED", usedAt: now },
    });
    if (claimed.count !== 1) return null;
    const updated = await tx.user.update({
      where: { id: request.userId },
      data: {
        credentialHash,
        credentialUpdatedAt: now,
        failedLoginCount: 0,
        lockedUntil: null,
      },
      select: { id: true, role: true, phone: true, status: true },
    });
    await endAllSessionsForUser(updated.id, "CREDENTIAL_CHANGED", tx);
    return updated;
  });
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
  // The PIN is set either way; an account suspended in the meantime is not signed in.
  if (user.status !== "ACTIVE") return fail("FORBIDDEN", AUTH_MESSAGES.accountNotActive);
  await createSession({ userId: user.id, role: user.role, context: "HOME" });
  redirect("/home");
}
