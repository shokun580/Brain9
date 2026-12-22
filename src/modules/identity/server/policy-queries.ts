import "server-only";
import type { PolicyType } from "@/generated/prisma/enums";
import { db } from "@/shared/lib/db";
import { notDeleted } from "@/shared/lib/soft-delete";
import type { PublishedPolicy } from "../contracts";

/**
 * The version of a policy that is in force now: published, effective, not removed, the most
 * recent first. Null when there is none, and then sign-up is closed.
 */
export async function latestPublishedPolicy(
  type: PolicyType,
  now = new Date(),
): Promise<PublishedPolicy | null> {
  const policy = await db.policyDocument.findFirst({
    where: { type, publishedAt: { not: null, lte: now }, effectiveAt: { lte: now }, ...notDeleted },
    orderBy: [{ effectiveAt: "desc" }, { publishedAt: "desc" }],
    select: { id: true, title: true, summary: true, content: true },
  });
  if (!policy) return null;
  return { ...policy, summary: policy.summary ?? "" };
}

/** Both documents sign-up shows, or null when either has no version in force. */
export async function signUpPolicies(): Promise<{
  privacy: PublishedPolicy;
  terms: PublishedPolicy;
} | null> {
  const [privacy, terms] = await Promise.all([
    latestPublishedPolicy("PRIVACY_NOTICE"),
    latestPublishedPolicy("TERMS_OF_USE"),
  ]);
  return privacy && terms ? { privacy, terms } : null;
}
