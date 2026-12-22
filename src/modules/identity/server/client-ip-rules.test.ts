import { describe, expect, it } from "vitest";
import { clientIpFromRequestHeaders } from "./client-ip-rules";

describe("clientIpFromRequestHeaders", () => {
  it("returns the first address of x-forwarded-for", () => {
    expect(
      clientIpFromRequestHeaders(new Headers({ "x-forwarded-for": "203.0.113.7, 10.0.0.1" })),
    ).toBe("203.0.113.7");
    expect(clientIpFromRequestHeaders(new Headers({ "x-forwarded-for": " 2001:db8::1 " }))).toBe(
      "2001:db8::1",
    );
  });

  it("falls back to x-real-ip", () => {
    expect(clientIpFromRequestHeaders(new Headers({ "x-real-ip": "198.51.100.4" }))).toBe(
      "198.51.100.4",
    );
    expect(
      clientIpFromRequestHeaders(
        new Headers({ "x-forwarded-for": " , 10.0.0.1", "x-real-ip": "198.51.100.4" }),
      ),
    ).toBe("198.51.100.4");
  });

  it('returns "unknown" when neither header has a value', () => {
    expect(clientIpFromRequestHeaders(new Headers())).toBe("unknown");
    expect(clientIpFromRequestHeaders(new Headers({ "x-forwarded-for": "" }))).toBe("unknown");
  });
});
