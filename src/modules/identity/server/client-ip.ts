import "server-only";
import { headers } from "next/headers";
import { clientIpFromForwardedFor } from "./client-ip-rules";

/**
 * The client IP address of this request, the key of the `*_IP` throttles. Vercel sets
 * `x-forwarded-for` itself, so its first address is the client. Without the header
 * (local development) every request shares the key "unknown".
 */
export async function clientIp(): Promise<string> {
  const requestHeaders = await headers();
  return clientIpFromForwardedFor(requestHeaders.get("x-forwarded-for"));
}
