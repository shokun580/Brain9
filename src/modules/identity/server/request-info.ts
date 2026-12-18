/**
 * Who sent the request, as far as the headers tell: the client IP address and the user
 * agent, cut to the `auth_sessions` columns. Pure, so it is testable without a request.
 * The rate limits (#20) will key on the same IP address.
 */
import { isIP } from "node:net";
import { clientIpFromForwardedFor, UNKNOWN_CLIENT_IP } from "./client-ip-rules";

/** Lengths of `auth_sessions.ip_address` and `auth_sessions.user_agent`. */
export const IP_ADDRESS_MAX_LENGTH = 45;
export const USER_AGENT_MAX_LENGTH = 500;

type HeaderReader = { get(name: string): string | null };

/**
 * The client IP address, or null when the headers carry no valid one.
 *
 * Vercel sets `x-forwarded-for` itself and drops any value the client sent, so its first
 * entry is the client. `x-real-ip` is the fallback some proxies use. Anything that is not
 * a plain IPv4 / IPv6 address is ignored rather than stored.
 */
export function clientIpFromHeaders(headers: HeaderReader): string | null {
  // The same first-address rule as clientIp() (the throttle key), plus a check that the
  // value really is an address before it is stored.
  const forwarded = clientIpFromForwardedFor(headers.get("x-forwarded-for"));
  const candidate = forwarded !== UNKNOWN_CLIENT_IP ? forwarded : headers.get("x-real-ip")?.trim();
  if (!candidate || candidate.length > IP_ADDRESS_MAX_LENGTH) return null;
  return isIP(candidate) === 0 ? null : candidate;
}

/** The user agent cut to the column length, or null when absent. */
export function userAgentFromHeaders(headers: HeaderReader): string | null {
  const userAgent = headers.get("user-agent")?.trim();
  if (!userAgent) return null;
  return userAgent.slice(0, USER_AGENT_MAX_LENGTH);
}
