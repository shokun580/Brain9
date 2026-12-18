/**
 * The decision of a sign-in attempt, as a pure function so every branch is testable without
 * a database or bcrypt. Rules: src/modules/identity/AGENTS.md ("Login").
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

export type SignInOutcome =
  /** A counter is blocked: refuse before any lookup or bcrypt. */
  | "BLOCKED"
  /** Unknown identifier, wrong credential, or an account this door does not accept. */
  | "WRONG_CREDENTIAL"
  /** The credential is right but the account may not sign in (suspended, being erased…). */
  | "NOT_ACTIVE"
  | "SUCCESS";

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
 */
export function signInOutcome(input: {
  blocked: boolean;
  door: SignInDoor;
  account: SignInAccount | null;
  credentialMatches: boolean;
}): SignInOutcome {
  if (input.blocked) return "BLOCKED";
  if (!input.credentialMatches || !doorAccepts(input.door, input.account)) {
    return "WRONG_CREDENTIAL";
  }
  return input.account?.status === "ACTIVE" ? "SUCCESS" : "NOT_ACTIVE";
}
