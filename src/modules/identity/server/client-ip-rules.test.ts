import { describe, expect, it } from "vitest";
import { clientIpFromForwardedFor } from "./client-ip-rules";

describe("clientIpFromForwardedFor", () => {
  it("returns the first address of the header", () => {
    expect(clientIpFromForwardedFor("203.0.113.7, 10.0.0.1")).toBe("203.0.113.7");
    expect(clientIpFromForwardedFor(" 2001:db8::1 ")).toBe("2001:db8::1");
  });

  it('returns "unknown" when the header is missing or empty', () => {
    expect(clientIpFromForwardedFor(null)).toBe("unknown");
    expect(clientIpFromForwardedFor("")).toBe("unknown");
    expect(clientIpFromForwardedFor(" , 10.0.0.1")).toBe("unknown");
  });
});
