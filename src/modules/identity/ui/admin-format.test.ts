import { describe, expect, it } from "vitest";
import {
  describeDevice,
  formatBirthDate,
  formatDateTime,
  formatDay,
  formatPhone,
} from "./admin-format";

describe("formatPhone", () => {
  it("groups ten digits the way a number is read, with hyphens that never break a line", () => {
    expect(formatPhone("0812345678")).toBe("081\u2011234\u20115678");
  });

  it("leaves anything else as stored", () => {
    expect(formatPhone("021234567")).toBe("021234567");
  });
});

describe("formatBirthDate", () => {
  it("keeps the calendar day of a date stored at UTC midnight, in the Thai calendar", () => {
    expect(formatBirthDate(new Date("1955-04-12T00:00:00.000Z"))).toBe("12 เมษายน 2498");
  });
});

describe("formatDay", () => {
  it("is the day in Bangkok: 17:30 UTC is already the next day there", () => {
    expect(formatDay(new Date("2026-12-17T17:30:00.000Z"))).toBe("18 ธ.ค. 2569");
  });
});

describe("formatDateTime", () => {
  it("shows the date and time in Bangkok", () => {
    expect(formatDateTime(new Date("2026-12-17T17:30:00.000Z"))).toBe("18 ธ.ค. 2569 00:30");
  });
});

describe("describeDevice", () => {
  it.each([
    [
      "Mozilla/5.0 (Linux; Android 14; SM-A146B) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
      "Chrome บน Android",
    ],
    [
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1",
      "Safari บน iPhone",
    ],
    [
      "Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Safari Line/14.10.0",
      "แอป LINE บน iPhone",
    ],
    [
      "Mozilla/5.0 (Linux; Android 13; SM-T220) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Safari/537.36",
      "Samsung Internet บน Android",
    ],
    [
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0",
      "Edge บน Windows",
    ],
    [
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15",
      "Safari บน Mac",
    ],
  ])("%#: %s", (userAgent, expected) => {
    expect(describeDevice(userAgent)).toBe(expected);
  });

  it("says unknown when nothing was sent or nothing is recognised", () => {
    expect(describeDevice(null)).toBe("ไม่ทราบ");
    expect(describeDevice("curl/8.5.0")).toBe("ไม่ทราบ");
  });
});
