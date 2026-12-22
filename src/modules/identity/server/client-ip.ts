import "server-only";
import { headers } from "next/headers";
import { clientIpFromForwardedFor } from "./client-ip-rules";

/**
 * The client IP address of this request, the key of the `*_IP` throttles. Vercel sets
 * `x-forwarded-for` itself, so its first address is the client. Without the header
 * (local development) every request shares the key "unknown".
 *
 * Trusting the first `x-forwarded-for` entry is safe only behind Vercel, which overwrites
 * the header with what it saw. Behind any proxy that passes the client's own header along,
 * a client could choose its key and escape the limits: revisit this before hosting
 * anywhere else.
 */
export async function clientIp(): Promise<string> {
  const requestHeaders = await headers();
  return clientIpFromForwardedFor(requestHeaders.get("x-forwarded-for"));
}
