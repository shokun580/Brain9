import "server-only";
import { cookies } from "next/headers";
import { db } from "@/shared/lib/db";
import { notDeleted } from "@/shared/lib/soft-delete";
import { PIN_RESET_COOKIE, pinResetState } from "./pin-reset-rules";
import { hashSessionToken } from "./session-rules";

/** A token longer than this cannot be one of ours; it is refused before hashing. */
const MAX_TOKEN_LENGTH = 128;

/** The token of this browser's forgotten-PIN request, or null. Never log it. */
export async function pinResetToken(): Promise<string | null> {
  const token = (await cookies()).get(PIN_RESET_COOKIE)?.value;
  return token && token.length <= MAX_TOKEN_LENGTH ? token : null;
}

/**
 * The request this browser made, when staff allowed it and it has not expired: the one
 * case in which /login/new-pin opens. Null in every other case.
 */
export async function approvedPinResetForBrowser() {
  const token = await pinResetToken();
  if (!token) return null;
  const request = await db.pinResetRequest.findFirst({
    where: { tokenHash: hashSessionToken(token), ...notDeleted },
    select: { id: true, userId: true, status: true, expiresAt: true },
  });
  // Read the clock only after the database: a prerender stops at that request-time read.
  if (!request || pinResetState(request, new Date()) !== "APPROVED") return null;
  return request;
}
