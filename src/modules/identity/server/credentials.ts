import "server-only";
import bcrypt from "bcryptjs";

/** bcrypt cost for new PINs and passwords; the same as the seed, so checks take alike. */
export const BCRYPT_COST = 10;

/**
 * A bcrypt hash (cost 10) of a random value nobody knows. An attempt for an unknown
 * identifier, or for an account the door does not accept, is checked against it, so it
 * costs the same time as a real check and the response time does not reveal which case it
 * was. Nothing can match it.
 */
const DUMMY_HASH = "$2b$10$riQELHACYfuOUDIZIy95O.7YyNxKRZJbAf0e04SiLIcgNkixaGwFu";

/**
 * Checks a PIN or password. Always runs bcrypt once: against the account's hash when the
 * door accepts the account, otherwise against the dummy hash (and then never matches).
 */
export async function verifyCredential(plain: string, hash: string | null): Promise<boolean> {
  const matches = await bcrypt.compare(plain, hash ?? DUMMY_HASH);
  return hash !== null && matches;
}

/** A new bcrypt hash for a PIN or password. Never log the plain value or the hash. */
export function hashCredential(plain: string): Promise<string> {
  return bcrypt.hash(plain, BCRYPT_COST);
}
