import { describe, expect, it } from "vitest";
import {
  APPROVED_TTL_MS,
  decidedPinResetStatus,
  approvedExpiry,
  PENDING_TTL_MS,
  pendingExpiry,
  pinResetAskPlan,
  pinResetState,
} from "./pin-reset-rules";

const NOW = new Date("2026-12-18T07:00:00.000Z");
const HOUR = 60 * 60 * 1000;
const at = (ms: number) => new Date(NOW.getTime() + ms);

describe("expiry times", () => {
  it("gives a PENDING request 7 days and an APPROVED one 24 hours", () => {
    expect(PENDING_TTL_MS).toBe(7 * 24 * HOUR);
    expect(APPROVED_TTL_MS).toBe(24 * HOUR);
    expect(pendingExpiry(NOW)).toEqual(at(7 * 24 * HOUR));
    expect(approvedExpiry(NOW)).toEqual(at(24 * HOUR));
  });
});

describe("pinResetState", () => {
  it.each(["PENDING", "APPROVED"] as const)("keeps a %s request until it expires", (status) => {
    expect(pinResetState({ status, expiresAt: at(1) }, NOW)).toBe(status);
  });

  it.each(["PENDING", "APPROVED"] as const)(
    "turns a %s request EXPIRED exactly at expires_at and after",
    (status) => {
      expect(pinResetState({ status, expiresAt: NOW }, NOW)).toBe("EXPIRED");
      expect(pinResetState({ status, expiresAt: at(-HOUR) }, NOW)).toBe("EXPIRED");
    },
  );

  it.each(["REJECTED", "USED", "CANCELLED"] as const)(
    "leaves a finished %s request as it is, whatever the time",
    (status) => {
      expect(pinResetState({ status, expiresAt: at(-HOUR) }, NOW)).toBe(status);
      expect(pinResetState({ status, expiresAt: at(HOUR) }, NOW)).toBe(status);
    },
  );
});

describe("pinResetAskPlan (decided 2026-12-18)", () => {
  it("creates a request when none is waiting", () => {
    expect(pinResetAskPlan(null, NOW)).toBe("CREATE");
  });

  it("keeps a request that still waits for staff and creates nothing", () => {
    expect(pinResetAskPlan({ status: "PENDING", expiresAt: at(1) }, NOW)).toBe("KEEP_WAITING");
  });

  it("closes a waiting request that expired, also exactly at expires_at, then creates one", () => {
    expect(pinResetAskPlan({ status: "PENDING", expiresAt: NOW }, NOW)).toBe(
      "CLOSE_EXPIRED_THEN_CREATE",
    );
    expect(pinResetAskPlan({ status: "PENDING", expiresAt: at(-HOUR) }, NOW)).toBe(
      "CLOSE_EXPIRED_THEN_CREATE",
    );
  });
});

describe("decidedPinResetStatus", () => {
  const pending = { status: "PENDING" as const, expiresAt: at(HOUR) };

  it("moves a waiting request to APPROVED or REJECTED", () => {
    expect(decidedPinResetStatus(pending, "APPROVE", NOW)).toBe("APPROVED");
    expect(decidedPinResetStatus(pending, "REJECT", NOW)).toBe("REJECTED");
  });

  it("refuses a waiting request that has expired, also exactly at expires_at", () => {
    expect(decidedPinResetStatus({ ...pending, expiresAt: NOW }, "APPROVE", NOW)).toBeNull();
    expect(decidedPinResetStatus({ ...pending, expiresAt: at(-1) }, "REJECT", NOW)).toBeNull();
  });

  it.each(["APPROVED", "REJECTED", "USED", "CANCELLED"] as const)(
    "refuses a request that is already %s",
    (status) => {
      expect(decidedPinResetStatus({ status, expiresAt: at(HOUR) }, "APPROVE", NOW)).toBeNull();
      expect(decidedPinResetStatus({ status, expiresAt: at(HOUR) }, "REJECT", NOW)).toBeNull();
    },
  );
});
