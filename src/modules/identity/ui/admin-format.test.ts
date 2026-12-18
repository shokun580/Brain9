import { describe, expect, it } from "vitest";
import { formatBirthDate, formatDateTime, formatPhone } from "./admin-format";

describe("formatPhone", () => {
  it("groups ten digits the way a number is read, with hyphens that never break a line", () => {
    expect(formatPhone("0812345678")).toBe("081\u2011234\u20115678");
  });

  it("leaves anything else as stored", () => {
    expect(formatPhone("021234567")).toBe("021234567");
  });
});

describe("formatBirthDate", () => {
  it("keeps the calendar day of a date stored at UTC midnight", () => {
    expect(formatBirthDate(new Date("1955-04-12T00:00:00.000Z"))).toContain("12");
    expect(formatBirthDate(new Date("1955-04-12T00:00:00.000Z"))).toContain("2498");
  });
});

describe("formatDateTime", () => {
  it("shows Bangkok time", () => {
    // 17:30 UTC is 00:30 the next day in Bangkok.
    expect(formatDateTime(new Date("2026-12-17T17:30:00.000Z"))).toContain("00:30");
  });
});
