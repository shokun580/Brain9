import { describe, expect, it } from "vitest";
import {
  doorAccepts,
  ELDERLY_DOOR,
  signInOutcome,
  STAFF_DOOR,
  type SignInAccount,
  type SignInCount,
} from "./sign-in-rules";

const elder: SignInAccount = {
  role: "USER",
  status: "ACTIVE",
  credentialType: "PIN",
  hasCredential: true,
};
const admin: SignInAccount = {
  role: "ADMIN",
  status: "ACTIVE",
  credentialType: "PASSWORD",
  hasCredential: true,
};
const counted: SignInCount = { identifierBlockedNow: false, addressBlockedNow: false };
const wrong = { kind: "WRONG_CREDENTIAL", tooManyNow: false, lockAccount: false } as const;

describe("signInOutcome — elderly door (#21)", () => {
  const door = ELDERLY_DOOR;

  it("is WRONG_CREDENTIAL for an unknown number", () => {
    expect(
      signInOutcome({ count: counted, door, account: null, credentialMatches: false }),
    ).toEqual(wrong);
  });

  it("is WRONG_CREDENTIAL for a wrong PIN on a real account", () => {
    expect(
      signInOutcome({ count: counted, door, account: elder, credentialMatches: false }),
    ).toEqual(wrong);
  });

  it("is WRONG_CREDENTIAL for an admin's number, even if the check matched", () => {
    expect(
      signInOutcome({ count: counted, door, account: admin, credentialMatches: true }),
    ).toEqual(wrong);
  });

  it("is WRONG_CREDENTIAL for an account without a credential (anonymised)", () => {
    const anonymised = { ...elder, hasCredential: false, status: "ANONYMIZED" as const };
    expect(
      signInOutcome({ count: counted, door, account: anonymised, credentialMatches: true }),
    ).toEqual(wrong);
  });

  it.each(["SUSPENDED", "PENDING_DELETION"] as const)(
    "is NOT_ACTIVE for the right PIN on a %s account",
    (status) => {
      expect(
        signInOutcome({
          count: counted,
          door,
          account: { ...elder, status },
          credentialMatches: true,
        }),
      ).toEqual({ kind: "NOT_ACTIVE" });
    },
  );

  it("never names a suspended account after a wrong PIN", () => {
    expect(
      signInOutcome({
        count: counted,
        door,
        account: { ...elder, status: "SUSPENDED" },
        credentialMatches: false,
      }),
    ).toEqual(wrong);
  });

  it("is SUCCESS for the right PIN on an active account", () => {
    expect(
      signInOutcome({ count: counted, door, account: elder, credentialMatches: true }),
    ).toEqual({ kind: "SUCCESS" });
  });
});

describe("signInOutcome — the attempt that blocked a counter", () => {
  const door = ELDERLY_DOOR;

  it("locks the account and says 'wait' when a wrong PIN blocked the number", () => {
    const count = { identifierBlockedNow: true, addressBlockedNow: false };
    expect(signInOutcome({ count, door, account: elder, credentialMatches: false })).toEqual({
      kind: "WRONG_CREDENTIAL",
      tooManyNow: true,
      lockAccount: true,
    });
  });

  it("says 'wait' but locks no account when the wrong PIN blocked only the address", () => {
    const count = { identifierBlockedNow: false, addressBlockedNow: true };
    expect(signInOutcome({ count, door, account: elder, credentialMatches: false })).toEqual({
      kind: "WRONG_CREDENTIAL",
      tooManyNow: true,
      lockAccount: false,
    });
  });

  it("answers an unknown number that became blocked exactly like a real one", () => {
    const count = { identifierBlockedNow: true, addressBlockedNow: false };
    expect(signInOutcome({ count, door, account: null, credentialMatches: false })).toMatchObject({
      kind: "WRONG_CREDENTIAL",
      tooManyNow: true,
    });
  });

  it("lets the right PIN through on the attempt that blocked the number", () => {
    const count = { identifierBlockedNow: true, addressBlockedNow: true };
    expect(signInOutcome({ count, door, account: elder, credentialMatches: true })).toEqual({
      kind: "SUCCESS",
    });
  });
});

describe("doorAccepts", () => {
  it("the elderly door takes PIN accounts of any role", () => {
    expect(doorAccepts(ELDERLY_DOOR, elder)).toBe(true);
    expect(doorAccepts(ELDERLY_DOOR, admin)).toBe(false);
    expect(doorAccepts(ELDERLY_DOOR, null)).toBe(false);
  });

  it("the staff door takes only ADMIN accounts with a password", () => {
    expect(doorAccepts(STAFF_DOOR, admin)).toBe(true);
    expect(doorAccepts(STAFF_DOOR, elder)).toBe(false);
    expect(doorAccepts(STAFF_DOOR, { ...admin, role: "USER" })).toBe(false);
    expect(doorAccepts(STAFF_DOOR, { ...elder, role: "ADMIN" })).toBe(false);
  });

  it("the staff door refuses an ADMIN whose credential is a PIN", () => {
    expect(doorAccepts(STAFF_DOOR, { ...admin, credentialType: "PIN" })).toBe(false);
  });

  it("no door accepts an ADMIN with no credential", () => {
    const noCredential = { ...admin, hasCredential: false };
    expect(doorAccepts(STAFF_DOOR, noCredential)).toBe(false);
    expect(doorAccepts(ELDERLY_DOOR, noCredential)).toBe(false);
  });
});

describe("signInOutcome — staff door (#22)", () => {
  const door = STAFF_DOOR;

  it("is SUCCESS only for the right password on an active ADMIN", () => {
    expect(
      signInOutcome({ count: counted, door, account: admin, credentialMatches: true }),
    ).toEqual({ kind: "SUCCESS" });
  });

  it("is WRONG_CREDENTIAL for an unknown username or a wrong password", () => {
    expect(
      signInOutcome({ count: counted, door, account: null, credentialMatches: false }),
    ).toEqual(wrong);
    expect(
      signInOutcome({ count: counted, door, account: admin, credentialMatches: false }),
    ).toEqual(wrong);
  });

  it("is WRONG_CREDENTIAL for an elderly account, or a USER with a password", () => {
    expect(
      signInOutcome({ count: counted, door, account: elder, credentialMatches: true }),
    ).toEqual(wrong);
    expect(
      signInOutcome({
        count: counted,
        door,
        account: { ...admin, role: "USER" },
        credentialMatches: true,
      }),
    ).toEqual(wrong);
  });

  it("is NOT_ACTIVE for the right password on a suspended ADMIN", () => {
    expect(
      signInOutcome({
        count: counted,
        door,
        account: { ...admin, status: "SUSPENDED" },
        credentialMatches: true,
      }),
    ).toEqual({ kind: "NOT_ACTIVE" });
  });

  it("locks the username when a wrong password blocked it", () => {
    const count = { identifierBlockedNow: true, addressBlockedNow: false };
    expect(signInOutcome({ count, door, account: admin, credentialMatches: false })).toEqual({
      kind: "WRONG_CREDENTIAL",
      tooManyNow: true,
      lockAccount: true,
    });
  });
});
