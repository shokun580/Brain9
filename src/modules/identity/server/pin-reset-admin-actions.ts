"use server";

import { refresh } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { fail, ok, type ActionResult } from "@/shared/lib/action-result";
import { db } from "@/shared/lib/db";
import { notDeleted } from "@/shared/lib/soft-delete";
import { recordAudit } from "./audit";
import { getCurrentUser } from "./current-user";
import { approvedExpiry, decidedPinResetStatus, type PinResetDecision } from "./pin-reset-rules";
import { endAllSessionsForUser } from "./session";

const requestIdSchema = z.uuid();

const NO_LONGER_WAITING = "คำขอนี้ไม่ได้รอการตัดสินใจแล้ว อาจหมดอายุหรือมีผู้ดูแลจัดการไปแล้ว";

/**
 * Staff allow or refuse a forgotten-PIN request after calling the person back (issue #26).
 * Authorize → validate → write (one transaction) → audit → refresh. Allowing ends every open
 * session of the account and gives the asking browser 24 hours to set a new PIN.
 */
async function decide(requestId: unknown, decision: PinResetDecision): Promise<ActionResult> {
  // Not signed in, not an ADMIN, or an id that cannot exist: one answer for all three, like
  // a request that is no longer waiting, so the action reveals nothing about requests.
  const admin = await getCurrentUser();
  const parsed = requestIdSchema.safeParse(requestId);
  if (!admin || admin.role !== "ADMIN" || !parsed.success) {
    return fail("NOT_FOUND", NO_LONGER_WAITING);
  }

  const now = new Date();
  const decided = await db.$transaction(async (tx) => {
    // Only for a live, ACTIVE account, like the list and the detail page.
    const request = await tx.pinResetRequest.findFirst({
      where: { id: parsed.data, ...notDeleted, user: { ...notDeleted, status: "ACTIVE" } },
      select: { id: true, userId: true, status: true, expiresAt: true },
    });
    const next = request ? decidedPinResetStatus(request, decision, now) : null;
    if (!request || !next) return null;

    // Matching on PENDING again makes two staff deciding at once write only once.
    const { count } = await tx.pinResetRequest.updateMany({
      where: { id: request.id, status: "PENDING", expiresAt: { gt: now } },
      data: {
        status: next,
        handledById: admin.id,
        handledAt: now,
        ...(next === "APPROVED" ? { expiresAt: approvedExpiry(now) } : {}),
      },
    });
    if (count !== 1) return null;
    if (next === "APPROVED") await endAllSessionsForUser(request.userId, "REVOKED_BY_ADMIN", tx);
    return { id: request.id, userId: request.userId };
  });

  // No refresh here: the page would re-render as "not found" and hide this message. The
  // message links back to the list, which is read fresh.
  if (!decided) return fail("CONFLICT", NO_LONGER_WAITING);

  await recordAudit({
    actorId: admin.id,
    action: decision === "APPROVE" ? "auth.pin_reset.approve" : "auth.pin_reset.reject",
    entityType: "pin_reset_request",
    entityId: decided.id,
    targetUserId: decided.userId,
  });
  refresh();
  return ok();
}

export async function approvePinResetAction(requestId: unknown): Promise<ActionResult> {
  const result = await decide(requestId, "APPROVE");
  if (result.ok) redirect("/admin/users/pin-resets");
  return result;
}

export async function rejectPinResetAction(requestId: unknown): Promise<ActionResult> {
  const result = await decide(requestId, "REJECT");
  if (result.ok) redirect("/admin/users/pin-resets");
  return result;
}
