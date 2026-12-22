"use server";

import { redirect } from "next/navigation";
import { fail, failFromZod, type ActionResult } from "@/shared/lib/action-result";
import { db } from "@/shared/lib/db";
import { notDeleted } from "@/shared/lib/soft-delete";
import { AUTH_MESSAGES, passwordSignInSchema, pinSignInSchema } from "../contracts";
import { recordAudit } from "./audit";
import { clientIp } from "./client-ip";
import { verifyCredential } from "./credentials";
import { createSession } from "./session";
import { countSignInAttempt, recordFailedSignIn, recordSuccessfulSignIn } from "./sign-in-attempts";
import { doorAccepts, ELDERLY_DOOR, signInOutcome, STAFF_DOOR } from "./sign-in-rules";

/**
 * Elderly sign-in with a phone number and a 4-digit PIN (issue #21).
 *
 * Open to signed-out visitors, so it runs validate → rate limit → database. The attempt is
 * counted first (`consumeThrottle`), so a refused attempt never reaches the lookup or bcrypt
 * and the limits hold even when attempts arrive together. Every failure answers the same way whether or
 * not the number has an account. On success it starts a HOME session and redirects to /home.
 * The PIN, any hash and the phone number are never logged or returned.
 */
export async function signInWithPinAction(input: unknown): Promise<ActionResult> {
  const parsed = pinSignInSchema.safeParse(input);
  if (!parsed.success) return failFromZod(parsed.error, AUTH_MESSAGES.wrongPin);
  const { phone, pin } = parsed.data;

  const keys = { idScope: "LOGIN_PHONE" as const, id: phone, ip: await clientIp() };
  const count = await countSignInAttempt(keys);
  if (!count.allowed) return fail("FORBIDDEN", AUTH_MESSAGES.tooManyAttempts);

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

  const outcome = signInOutcome({ count, door: ELDERLY_DOOR, account, credentialMatches });
  if (outcome.kind === "WRONG_CREDENTIAL") {
    await recordFailedSignIn(keys, user?.id ?? null, {
      lockAccount: outcome.lockAccount,
      until: count.identifierBlockedUntil,
    });
    return outcome.tooManyNow
      ? fail("FORBIDDEN", AUTH_MESSAGES.tooManyAttempts)
      : fail("UNAUTHENTICATED", AUTH_MESSAGES.wrongPin);
  }
  if (outcome.kind === "NOT_ACTIVE" || !user) {
    return fail("FORBIDDEN", AUTH_MESSAGES.accountNotActive);
  }

  await recordSuccessfulSignIn(keys, user.id);
  await createSession({ userId: user.id, role: user.role, context: "HOME" });
  redirect("/home");
}

export type StaffSignInState = ActionResult | null;

/**
 * Staff sign-in with a username and a password (issue #22), for `useActionState`.
 *
 * Validate → count the attempt (`consumeThrottle`) → database, like the elderly door. Only
 * an ADMIN account with a
 * password can succeed; anything else is checked against the dummy hash and answers like a
 * wrong password. On success it starts a 12-hour session, audits the sign-in and redirects
 * to /admin. The password and any hash are never logged or returned.
 */
export async function signInWithPasswordAction(
  _previous: StaffSignInState,
  formData: FormData,
): Promise<StaffSignInState> {
  const parsed = passwordSignInSchema.safeParse({
    username: formData.get("username"),
    password: formData.get("password"),
  });
  if (!parsed.success) return failFromZod(parsed.error, AUTH_MESSAGES.wrongPassword);
  const { username, password } = parsed.data;

  const keys = { idScope: "LOGIN_USERNAME" as const, id: username, ip: await clientIp() };
  const count = await countSignInAttempt(keys);
  if (!count.allowed) return fail("FORBIDDEN", AUTH_MESSAGES.tooManyAttempts);

  const user = await db.user.findFirst({
    where: { username, ...notDeleted },
    select: {
      id: true,
      role: true,
      status: true,
      credentialType: true,
      credentialHash: true,
    },
  });
  const account = user ? { ...user, hasCredential: user.credentialHash !== null } : null;
  const hash = account && doorAccepts(STAFF_DOOR, account) ? account.credentialHash : null;
  const credentialMatches = await verifyCredential(password, hash);

  const outcome = signInOutcome({ count, door: STAFF_DOOR, account, credentialMatches });
  if (outcome.kind === "WRONG_CREDENTIAL") {
    await recordFailedSignIn(keys, user?.id ?? null, {
      lockAccount: outcome.lockAccount,
      until: count.identifierBlockedUntil,
    });
    return outcome.tooManyNow
      ? fail("FORBIDDEN", AUTH_MESSAGES.tooManyAttempts)
      : fail("UNAUTHENTICATED", AUTH_MESSAGES.wrongPassword);
  }
  if (outcome.kind === "NOT_ACTIVE" || !user) {
    return fail("FORBIDDEN", AUTH_MESSAGES.staffAccountNotActive);
  }

  await recordSuccessfulSignIn(keys, user.id);
  await createSession({ userId: user.id, role: user.role, context: "HOME" });
  await recordAudit({
    actorId: user.id,
    action: "auth.admin_login",
    entityType: "user",
    entityId: user.id,
  });
  redirect("/admin");
}
