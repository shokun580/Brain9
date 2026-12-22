"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Prisma } from "@/generated/prisma/client";
import type { ConsentPurpose } from "@/generated/prisma/enums";
import { fail, failFromZod, ok, type ActionResult } from "@/shared/lib/action-result";
import { db } from "@/shared/lib/db";
import { notDeleted } from "@/shared/lib/soft-delete";
import { AUTH_MESSAGES, CONSENT_POLICY, phoneSchema, signUpSchema } from "../contracts";
import { recordAudit } from "./audit";
import { clientIp } from "./client-ip";
import { hashCredential } from "./credentials";
import { signUpPolicies } from "./policy-queries";
import { clientIpFromHeaders, userAgentFromHeaders } from "./request-info";
import { createSession } from "./session";
import { consumeThrottle } from "./throttle";

const PURPOSES: ConsentPurpose[] = ["TERMS_OF_USE", "PERSONAL_DATA", "COGNITIVE_DATA"];

/**
 * After step 1 of /signup: is this number free? (issue #24)
 *
 * Validate → rate limit (`consumeThrottle("SIGNUP_CHECK_IP")`, one hit per check) → database. Without SMS a
 * taken number cannot be hidden at sign-up (decided 2026-11-26), so this check is limited
 * instead.
 */
export async function checkPhoneAvailableAction(input: unknown): Promise<ActionResult> {
  const parsed = phoneSchema.safeParse(input);
  if (!parsed.success) return failFromZod(parsed.error, AUTH_MESSAGES.phoneFormat);
  const phone = parsed.data;

  // Counted before the lookup, so simultaneous checks cannot pass the limit together.
  if (!(await consumeThrottle("SIGNUP_CHECK_IP", await clientIp())).allowed) {
    return fail("FORBIDDEN", AUTH_MESSAGES.tooManyAttempts);
  }

  const taken = await db.user.findFirst({ where: { phone, ...notDeleted }, select: { id: true } });
  return taken ? fail("CONFLICT", AUTH_MESSAGES.phoneTaken) : ok();
}

/**
 * Creates an elderly account from the four steps of /signup (issue #24), records the three
 * consents against the exact policy versions that were shown, signs the person in and
 * redirects to /home.
 *
 * Validate → rate limit (`consumeThrottle("SIGNUP_IP")`: at most five attempts per address per
 * hour) → database. The PIN, its hash and the phone number are never logged or returned.
 */
export async function signUpAction(input: unknown): Promise<ActionResult> {
  const parsed = signUpSchema.safeParse(input);
  if (!parsed.success) return failFromZod(parsed.error, AUTH_MESSAGES.signUpInvalid);
  const data = parsed.data;

  // Every attempt that goes on to the database counts, not only the ones that create an
  // account, and it is counted first so simultaneous attempts cannot pass the limit together.
  if (!(await consumeThrottle("SIGNUP_IP", await clientIp())).allowed) {
    return fail("FORBIDDEN", AUTH_MESSAGES.tooManySignUps);
  }

  // The versions the person read must still be the ones in force.
  const policies = await signUpPolicies();
  if (!policies) return fail("FORBIDDEN", AUTH_MESSAGES.signUpClosed);
  if (policies.privacy.id !== data.privacyPolicyId || policies.terms.id !== data.termsPolicyId) {
    return fail("CONFLICT", AUTH_MESSAGES.policyChanged);
  }
  const policyFor = {
    PRIVACY_NOTICE: data.privacyPolicyId,
    TERMS_OF_USE: data.termsPolicyId,
  } as const;

  // A taken number is answered before bcrypt; the check inside the transaction and the
  // unique index still catch a number taken in the meantime.
  const taken = await db.user.findFirst({
    where: { phone: data.phone, ...notDeleted },
    select: { id: true },
  });
  if (taken) return fail("CONFLICT", AUTH_MESSAGES.phoneTaken);

  const requestHeaders = await headers();
  const ipAddress = clientIpFromHeaders(requestHeaders);
  const userAgent = userAgentFromHeaders(requestHeaders);
  const credentialHash = await hashCredential(data.pin);
  const now = new Date();

  let userId: string;
  try {
    userId = await db.$transaction(async (tx) => {
      const taken = await tx.user.findFirst({
        where: { phone: data.phone, ...notDeleted },
        select: { id: true },
      });
      if (taken) throw new PhoneTakenError();

      const user = await tx.user.create({
        data: {
          phone: data.phone,
          firstName: data.firstName,
          lastName: data.lastName,
          role: "USER",
          credentialType: "PIN",
          credentialHash,
          credentialUpdatedAt: now,
        },
        select: { id: true },
      });
      await tx.userConsent.createMany({
        data: PURPOSES.map((purpose) => ({
          userId: user.id,
          policyDocumentId: policyFor[CONSENT_POLICY[purpose]],
          purpose,
          action: "GRANTED" as const,
          occurredAt: now,
          context: "HOME" as const,
          ipAddress,
          userAgent,
        })),
      });
      return user.id;
    });
  } catch (error) {
    // A number taken in the meantime: found above, or caught by the partial unique index.
    if (error instanceof PhoneTakenError || isUniqueViolation(error)) {
      return fail("CONFLICT", AUTH_MESSAGES.phoneTaken);
    }
    throw error;
  }

  await recordAudit({
    actorId: userId,
    action: "user.signup",
    entityType: "user",
    entityId: userId,
    targetUserId: userId,
  });
  await createSession({ userId, role: "USER", context: "HOME" });
  redirect("/home");
}

class PhoneTakenError extends Error {}

function isUniqueViolation(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002";
}
