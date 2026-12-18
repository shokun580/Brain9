import { describe, expect, it } from "vitest";
import {
  doorAccepts,
  ELDERLY_DOOR,
  signInOutcome,
  STAFF_DOOR,
  type SignInAccount,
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

describe("signInOutcome — elderly door (#21)", () => {
  const door = ELDERLY_DOOR;

  it("is BLOCKED before anything else, even with the right PIN", () => {
    expect(signInOutcome({ blocked: true, door, account: elder, credentialMatches: true })).toBe(
      "BLOCKED",
    );
    expect(signInOutcome({ blocked: true, door, account: null, credentialMatches: false })).toBe(
      "BLOCKED",
    );
  });

  it("is WRONG_CREDENTIAL for an unknown number", () => {
    expect(signInOutcome({ blocked: false, door, account: null, credentialMatches: false })).toBe(
      "WRONG_CREDENTIAL",
    );
  });

  it("is WRONG_CREDENTIAL for a wrong PIN on a real account", () => {
    expect(signInOutcome({ blocked: false, door, account: elder, credentialMatches: false })).toBe(
      "WRONG_CREDENTIAL",
    );
  });

  it("is WRONG_CREDENTIAL for an admin's number, even if the check matched", () => {
    expect(signInOutcome({ blocked: false, door, account: admin, credentialMatches: true })).toBe(
      "WRONG_CREDENTIAL",
    );
  });

  it("is WRONG_CREDENTIAL for an account without a credential (anonymised)", () => {
    const anonymised = { ...elder, hasCredential: false, status: "ANONYMIZED" as const };
    expect(
      signInOutcome({ blocked: false, door, account: anonymised, credentialMatches: true }),
    ).toBe("WRONG_CREDENTIAL");
  });

  it.each(["SUSPENDED", "PENDING_DELETION"] as const)(
    "is NOT_ACTIVE for the right PIN on a %s account",
    (status) => {
      expect(
        signInOutcome({
          blocked: false,
          door,
          account: { ...elder, status },
          credentialMatches: true,
        }),
      ).toBe("NOT_ACTIVE");
    },
  );

  it("never names a suspended account after a wrong PIN", () => {
    expect(
      signInOutcome({
        blocked: false,
        door,
        account: { ...elder, status: "SUSPENDED" },
        credentialMatches: false,
      }),
    ).toBe("WRONG_CREDENTIAL");
  });

  it("is SUCCESS for the right PIN on an active account", () => {
    expect(signInOutcome({ blocked: false, door, account: elder, credentialMatches: true })).toBe(
      "SUCCESS",
    );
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
});

describe("signInOutcome — staff door (#22)", () => {
  const door = STAFF_DOOR;

  it("is SUCCESS only for the right password on an active ADMIN", () => {
    expect(signInOutcome({ blocked: false, door, account: admin, credentialMatches: true })).toBe(
      "SUCCESS",
    );
  });

  it("is BLOCKED first", () => {
    expect(signInOutcome({ blocked: true, door, account: admin, credentialMatches: true })).toBe(
      "BLOCKED",
    );
  });

  it("is WRONG_CREDENTIAL for an unknown username or a wrong password", () => {
    expect(signInOutcome({ blocked: false, door, account: null, credentialMatches: false })).toBe(
      "WRONG_CREDENTIAL",
    );
    expect(signInOutcome({ blocked: false, door, account: admin, credentialMatches: false })).toBe(
      "WRONG_CREDENTIAL",
    );
  });

  it("is WRONG_CREDENTIAL for an elderly account, or a USER with a password", () => {
    expect(signInOutcome({ blocked: false, door, account: elder, credentialMatches: true })).toBe(
      "WRONG_CREDENTIAL",
    );
    expect(
      signInOutcome({
        blocked: false,
        door,
        account: { ...admin, role: "USER" },
        credentialMatches: true,
      }),
    ).toBe("WRONG_CREDENTIAL");
  });

  it("is NOT_ACTIVE for the right password on a suspended ADMIN", () => {
    expect(
      signInOutcome({
        blocked: false,
        door,
        account: { ...admin, status: "SUSPENDED" },
        credentialMatches: true,
      }),
    ).toBe("NOT_ACTIVE");
  });
});
