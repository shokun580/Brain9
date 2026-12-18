"use server";

import { redirect } from "next/navigation";
import { fail, failFromZod, type ActionResult } from "@/shared/lib/action-result";
import { db } from "@/shared/lib/db";
import { notDeleted } from "@/shared/lib/soft-delete";
import { AUTH_MESSAGES, pinSignInSchema } from "../contracts";
import { clientIp } from "./client-ip";
import { verifyCredential } from "./credentials";
import { createSession } from "./session";
import { isSignInBlocked, recordFailedSignIn, recordSuccessfulSignIn } from "./sign-in-attempts";
import { doorAccepts, ELDERLY_DOOR, signInOutcome } from "./sign-in-rules";
import { clearThrottle } from "./throttle";

/**
 * Elderly sign-in with a phone number and a 4-digit PIN (issue #21).
 *
 * Open to signed-out visitors, so it runs validate → rate limit → database: a blocked
 * attempt never reaches the lookup or bcrypt. Every failure answers the same way whether or
 * not the number has an account. On success it starts a HOME session and redirects to /home.
 * The PIN, any hash and the phone number are never logged or returned.
 */
export async function signInWithPinAction(input: unknown): Promise<ActionResult> {
  const parsed = pinSignInSchema.safeParse(input);
  if (!parsed.success) return failFromZod(parsed.error, AUTH_MESSAGES.wrongPin);
  const { phone, pin } = parsed.data;

  const keys = { idScope: "LOGIN_PHONE" as const, id: phone, ip: await clientIp() };
  if (await isSignInBlocked(keys)) return fail("FORBIDDEN", AUTH_MESSAGES.tooManyAttempts);

  const user = await db.user.findFirst({
    where: { phone, ...notDeleted },
    select: {
      id: true,
      role: true,
      status: true,
      credentialType: true,
      credentialHash: true,
    },
  });
  const account = user ? { ...user, hasCredential: user.credentialHash !== null } : null;
  // An account this door does not take (an admin's number) is checked against the dummy hash.
  const hash = account && doorAccepts(ELDERLY_DOOR, account) ? account.credentialHash : null;
  const credentialMatches = await verifyCredential(pin, hash);

  const outcome = signInOutcome({ blocked: false, door: ELDERLY_DOOR, account, credentialMatches });
  if (outcome === "WRONG_CREDENTIAL") {
    const blockedNow = await recordFailedSignIn(keys, user?.id ?? null);
    return blockedNow
      ? fail("FORBIDDEN", AUTH_MESSAGES.tooManyAttempts)
      : fail("UNAUTHENTICATED", AUTH_MESSAGES.wrongPin);
  }
  if (outcome === "NOT_ACTIVE" || !user) {
    return fail("FORBIDDEN", AUTH_MESSAGES.accountNotActive);
  }

  await clearThrottle("LOGIN_PHONE", phone);
  await recordSuccessfulSignIn(user.id);
  await createSession({ userId: user.id, role: user.role, context: "HOME" });
  redirect("/home");
}
