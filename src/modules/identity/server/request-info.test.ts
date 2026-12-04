import { describe, expect, it } from "vitest";
import { clientIpFromHeaders, USER_AGENT_MAX_LENGTH, userAgentFromHeaders } from "./request-info";

describe("clientIpFromHeaders", () => {
  it("takes the first entry of x-forwarded-for", () => {
    const headers = new Headers({ "x-forwarded-for": "203.0.113.7, 10.0.0.1" });
    expect(clientIpFromHeaders(headers)).toBe("203.0.113.7");
  });

  it("accepts IPv6", () => {
    const headers = new Headers({ "x-forwarded-for": "2001:db8::1" });
    expect(clientIpFromHeaders(headers)).toBe("2001:db8::1");
  });

  it("falls back to x-real-ip", () => {
    const headers = new Headers({ "x-real-ip": "198.51.100.4" });
    expect(clientIpFromHeaders(headers)).toBe("198.51.100.4");
  });

  it("returns null without a header, or when the value is not an IP address", () => {
    expect(clientIpFromHeaders(new Headers())).toBeNull();
    expect(clientIpFromHeaders(new Headers({ "x-forwarded-for": "not-an-ip" }))).toBeNull();
    expect(clientIpFromHeaders(new Headers({ "x-forwarded-for": "a".repeat(60) }))).toBeNull();
  });
});

describe("userAgentFromHeaders", () => {
  it("cuts the user agent to the column length", () => {
    const long = "x".repeat(USER_AGENT_MAX_LENGTH + 50);
    expect(userAgentFromHeaders(new Headers({ "user-agent": long }))).toHaveLength(
      USER_AGENT_MAX_LENGTH,
    );
  });

  it("keeps a short user agent and returns null when absent", () => {
    expect(userAgentFromHeaders(new Headers({ "user-agent": "Mozilla/5.0" }))).toBe("Mozilla/5.0");
    expect(userAgentFromHeaders(new Headers())).toBeNull();
  });
});
