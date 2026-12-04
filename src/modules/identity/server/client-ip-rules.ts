/** Pure part of clientIp(), testable without a request. */
export const UNKNOWN_CLIENT_IP = "unknown";

/** The first address of an `x-forwarded-for` value, or "unknown" when there is none. */
export function clientIpFromForwardedFor(header: string | null): string {
  const first = header?.split(",")[0]?.trim();
  return first ? first : UNKNOWN_CLIENT_IP;
}
