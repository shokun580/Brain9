/**
 * The decision of a sign-in attempt, as a pure function so every branch is testable without
 * a database or bcrypt. Rules: src/modules/identity/AGENTS.md ("Login").
 *
 * The attempt has already been counted (`consumeThrottle`) and was allowed to go on; a
 * refused attempt never reaches this function, the lookup or bcrypt.
 */
import type { CredentialType, UserRole, UserStatus } from "@/generated/prisma/enums";

/** What the sign-in screen accepts: a PIN account for the elderly, an ADMIN password for staff. */
export type SignInDoor = { credentialType: CredentialType; role?: UserRole };

export const ELDERLY_DOOR: SignInDoor = { credentialType: "PIN" };
export const STAFF_DOOR: SignInDoor = { credentialType: "PASSWORD", role: "ADMIN" };

/** The account found for the identifier, or null when there is none. */
export type SignInAccount = {
  role: UserRole;
  status: UserStatus;
  credentialType: CredentialType;
  hasCredential: boolean;
};

/** What counting this attempt did: whether its hit blocked the identifier or the address. */
export type SignInCount = { identifierBlockedNow: boolean; addressBlockedNow: boolean };

export type SignInOutcome =
  | { kind: "SUCCESS" }
  /** The credential is right but the account may not sign in (suspended, being erased…). */
  | { kind: "NOT_ACTIVE" }
  /**
   * Unknown identifier, wrong credential, or an account this door does not accept.
   * `tooManyNow`: this attempt blocked a counter, so the reply is "wait 15 minutes".
   * `lockAccount`: this attempt blocked the identifier — set `locked_until` and audit the
   * lockout, once.
   */
  | { kind: "WRONG_CREDENTIAL"; tooManyNow: boolean; lockAccount: boolean };

/**
 * Whether this door accepts the account at all. An account it does not accept is checked
 * against the dummy hash, so it fails like an unknown identifier and in the same time.
 */
export function doorAccepts(door: SignInDoor, account: SignInAccount | null): boolean {
  if (!account || !account.hasCredential) return false;
  if (account.credentialType !== door.credentialType) return false;
  return door.role === undefined || account.role === door.role;
}

/**
 * The outcome of one attempt. `credentialMatches` must already be false for an account the
 * door does not accept (it was checked against the dummy hash). A suspended account is named
 * only after the right credential, so a wrong guess never learns that the account exists.
 * The right credential wins even on the attempt that blocked the identifier: the counter is
 * cleared on success.
 */
export function signInOutcome(input: {
  count: SignInCount;
  door: SignInDoor;
  account: SignInAccount | null;
  credentialMatches: boolean;
}): SignInOutcome {
  if (!input.credentialMatches || !doorAccepts(input.door, input.account)) {
    const { identifierBlockedNow, addressBlockedNow } = input.count;
    return {
      kind: "WRONG_CREDENTIAL",
      tooManyNow: identifierBlockedNow || addressBlockedNow,
      lockAccount: identifierBlockedNow,
    };
  }
  return input.account?.status === "ACTIVE" ? { kind: "SUCCESS" } : { kind: "NOT_ACTIVE" };
}
