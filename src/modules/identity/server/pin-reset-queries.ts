import "server-only";
import { db } from "@/shared/lib/db";
import { notDeleted } from "@/shared/lib/soft-delete";
import { recordAudit } from "./audit";

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;

/** What staff see about the person behind a request: enough to call and confirm, no more. */
export type PinResetRow = {
  id: string;
  requestedAt: Date;
  /** The browser's user agent when it asked: staff ask the person which device they used. */
  userAgent: string | null;
  person: {
    firstName: string;
    lastName: string;
    /** Shown in full: staff dial it. ADMIN-only, and the read is audited. */
    phone: string | null;
    birthDate: Date | null;
    homeCenter: string | null;
    accountCreatedAt: Date;
  };
  /** Requests the account made in the last 7 days, this one included. */
  recentRequests: number;
};

const personSelect = {
  id: true,
  firstName: true,
  lastName: true,
  phone: true,
  birthDate: true,
  createdAt: true,
  homeCenter: { select: { name: true, deletedAt: true } },
} as const;

type RequestWithUser = {
  id: string;
  requestedAt: Date;
  userAgent: string | null;
  user: {
    id: string;
    firstName: string;
    lastName: string;
    phone: string | null;
    birthDate: Date | null;
    createdAt: Date;
    homeCenter: { name: string; deletedAt: Date | null } | null;
  };
};

async function recentCounts(userIds: string[], now: Date): Promise<Map<string, number>> {
  if (userIds.length === 0) return new Map();
  const groups = await db.pinResetRequest.groupBy({
    by: ["userId"],
    where: {
      userId: { in: userIds },
      requestedAt: { gte: new Date(now.getTime() - WEEK_MS) },
      ...notDeleted,
    },
    _count: { _all: true },
  });
  return new Map(groups.map((group) => [group.userId, group._count._all]));
}

function toRow(request: RequestWithUser, counts: Map<string, number>): PinResetRow {
  const { user } = request;
  return {
    id: request.id,
    requestedAt: request.requestedAt,
    userAgent: request.userAgent,
    person: {
      firstName: user.firstName,
      lastName: user.lastName,
      phone: user.phone,
      birthDate: user.birthDate,
      // A removed center is as good as none for confirming who the person is.
      homeCenter: user.homeCenter && !user.homeCenter.deletedAt ? user.homeCenter.name : null,
      accountCreatedAt: user.createdAt,
    },
    recentRequests: counts.get(user.id) ?? 1,
  };
}

/**
 * The requests waiting for a call-back, oldest first, for an ADMIN who is already authorized
 * by the caller. Reading it shows other people's personal data, so it is audited.
 */
export async function listPendingPinResets(adminId: string): Promise<PinResetRow[]> {
  const now = new Date();
  const requests = await db.pinResetRequest.findMany({
    where: {
      status: "PENDING",
      expiresAt: { gt: now },
      ...notDeleted,
      user: { ...notDeleted, status: "ACTIVE" },
    },
    orderBy: { requestedAt: "asc" },
    select: { id: true, requestedAt: true, userAgent: true, user: { select: personSelect } },
  });
  const counts = await recentCounts(
    requests.map((request) => request.user.id),
    now,
  );
  await recordAudit({
    actorId: adminId,
    action: "auth.pin_reset.list",
    entityType: "pin_reset_request",
    metadata: { count: requests.length },
  });
  return requests.map((request) => toRow(request, counts));
}

/**
 * One waiting request, for the page where staff allow or refuse it; null when it does not
 * exist, was removed, or is no longer waiting. Audited like the list.
 */
export async function getPendingPinReset(
  adminId: string,
  requestId: string,
): Promise<PinResetRow | null> {
  const now = new Date();
  const request = await db.pinResetRequest.findFirst({
    where: {
      id: requestId,
      status: "PENDING",
      expiresAt: { gt: now },
      ...notDeleted,
      user: { ...notDeleted, status: "ACTIVE" },
    },
    select: { id: true, requestedAt: true, userAgent: true, user: { select: personSelect } },
  });
  if (!request) return null;
  const counts = await recentCounts([request.user.id], now);
  await recordAudit({
    actorId: adminId,
    action: "auth.pin_reset.view",
    entityType: "pin_reset_request",
    entityId: request.id,
    targetUserId: request.user.id,
  });
  return toRow(request, counts);
}
