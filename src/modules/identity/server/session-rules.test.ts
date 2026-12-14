import { describe, expect, it } from "vitest";
import {
  generateSessionToken,
  hashSessionToken,
  isSessionUsable,
  sessionCookieMaxAge,
  sessionExpiry,
  shouldExtendSession,
  type SessionState,
  type SessionUserState,
} from "./session-rules";

const NOW = new Date("2026-12-04T07:00:00.000Z");
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

describe("generateSessionToken", () => {
  it("encodes at least 32 random bytes, URL-safe", () => {
    const token = generateSessionToken();
    expect(Buffer.from(token, "base64url").length).toBeGreaterThanOrEqual(32);
    expect(token).toMatch(/^[A-Za-z0-9_-]+$/);
  });

  it("does not repeat", () => {
    expect(generateSessionToken()).not.toBe(generateSessionToken());
  });
});

describe("hashSessionToken", () => {
  it("is the SHA-256 of the token in lower-case hex", () => {
    // SHA-256("abc"), a published test vector.
    expect(hashSessionToken("abc")).toBe(
      "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad",
    );
  });

  it("fits the 64-character token_hash column and differs from the token", () => {
    const token = generateSessionToken();
    const hash = hashSessionToken(token);
    expect(hash).toMatch(/^[0-9a-f]{64}$/);
    expect(hash).not.toContain(token);
  });
});

describe("sessionExpiry", () => {
  it("gives a USER 30 days", () => {
    expect(sessionExpiry("USER", NOW).getTime() - NOW.getTime()).toBe(30 * DAY);
  });

  it("gives an ADMIN 12 hours", () => {
    expect(sessionExpiry("ADMIN", NOW).getTime() - NOW.getTime()).toBe(12 * HOUR);
  });
});

describe("sessionCookieMaxAge", () => {
  it("is 400 days for a USER and 12 hours for an ADMIN, in seconds", () => {
    expect(sessionCookieMaxAge("USER")).toBe(400 * 24 * 60 * 60);
    expect(sessionCookieMaxAge("ADMIN")).toBe(12 * 60 * 60);
  });
});

describe("shouldExtendSession", () => {
  it("extends a USER session last seen more than 24 hours ago", () => {
    expect(shouldExtendSession("USER", new Date(NOW.getTime() - DAY - 1), NOW)).toBe(true);
  });

  it("does not extend a USER session twice in a day", () => {
    expect(shouldExtendSession("USER", new Date(NOW.getTime() - DAY), NOW)).toBe(false);
    expect(shouldExtendSession("USER", new Date(NOW.getTime() - HOUR), NOW)).toBe(false);
    expect(shouldExtendSession("USER", NOW, NOW)).toBe(false);
  });

  it("never extends an ADMIN session", () => {
    expect(shouldExtendSession("ADMIN", new Date(NOW.getTime() - 10 * DAY), NOW)).toBe(false);
  });
});

describe("isSessionUsable", () => {
  const liveSession: SessionState = {
    endedAt: null,
    expiresAt: new Date(NOW.getTime() + HOUR),
    deletedAt: null,
  };
  const activeUser: SessionUserState = { status: "ACTIVE", deletedAt: null };

  it("accepts a live session of an active user", () => {
    expect(isSessionUsable(liveSession, activeUser, NOW)).toBe(true);
  });

  it("refuses an ended session", () => {
    expect(isSessionUsable({ ...liveSession, endedAt: NOW }, activeUser, NOW)).toBe(false);
  });

  it("refuses an expired session, including one expiring exactly now", () => {
    expect(isSessionUsable({ ...liveSession, expiresAt: NOW }, activeUser, NOW)).toBe(false);
    expect(
      isSessionUsable({ ...liveSession, expiresAt: new Date(NOW.getTime() - 1) }, activeUser, NOW),
    ).toBe(false);
  });

  it("refuses a soft-deleted session", () => {
    expect(isSessionUsable({ ...liveSession, deletedAt: NOW }, activeUser, NOW)).toBe(false);
  });

  it("refuses a soft-deleted user", () => {
    expect(isSessionUsable(liveSession, { ...activeUser, deletedAt: NOW }, NOW)).toBe(false);
  });

  it.each(["SUSPENDED", "PENDING_DELETION", "ANONYMIZED"] as const)(
    "refuses a user who is %s",
    (status) => {
      expect(isSessionUsable(liveSession, { status, deletedAt: null }, NOW)).toBe(false);
    },
  );
});
