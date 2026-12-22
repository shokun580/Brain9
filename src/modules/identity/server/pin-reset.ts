import "server-only";
import { cookies } from "next/headers";
import { db } from "@/shared/lib/db";
import { notDeleted } from "@/shared/lib/soft-delete";
import { PIN_RESET_COOKIE, pinResetState } from "./pin-reset-rules";
import { hashSessionToken } from "./session-rules";

/** The shape of a token we issue: 32 random bytes in base64url. Anything else is ignored. */
const TOKEN_FORMAT = /^[A-Za-z0-9_-]{43}$/;

/** The token of this browser's forgotten-PIN request, or null. Never log it. */
export async function pinResetToken(): Promise<string | null> {
  const token = (await cookies()).get(PIN_RESET_COOKIE)?.value;
  return token && TOKEN_FORMAT.test(token) ? token : null;
}

/**
 * The request this browser made, when staff allowed it and it has not expired: the one
 * case in which /login/new-pin opens. Null in every other case.
 */
export async function approvedPinResetForBrowser() {
  const token = await pinResetToken();
  if (!token) return null;
  // One browser token may stand for several requests (it is kept when the browser asks
  // again, even for another number): the approved one is the one that counts.
  const request = await db.pinResetRequest.findFirst({
    where: { tokenHash: hashSessionToken(token), status: "APPROVED", ...notDeleted },
    orderBy: { handledAt: "desc" },
    select: { id: true, userId: true, status: true, expiresAt: true },
  });
  // Read the clock only after the database: a prerender stops at that request-time read.
  if (!request || pinResetState(request, new Date()) !== "APPROVED") return null;
  return request;
}
