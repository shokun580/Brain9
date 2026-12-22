/** Pure part of clientIp(), testable without a request. */
export const UNKNOWN_CLIENT_IP = "unknown";

type HeaderReader = { get(name: string): string | null };

/**
 * The client's address as the headers give it: the first entry of `x-forwarded-for`, then
 * `x-real-ip`, else "unknown". The one source for both the throttle key (`clientIp()`) and
 * the address stored with a session or a consent (`request-info.ts`).
 */
export function clientIpFromRequestHeaders(headers: HeaderReader): string {
  const forwarded = headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const real = headers.get("x-real-ip")?.trim();
  return forwarded || real || UNKNOWN_CLIENT_IP;
}
