import { describe, expect, it } from "vitest";
import { phoneSchema, pinSchema, pinSignInSchema } from "./contracts";

describe("phoneSchema", () => {
  it.each(["0812345678", "0212345678", "0000000000"])("accepts %s", (phone) => {
    expect(phoneSchema.safeParse(phone).success).toBe(true);
  });

  it.each([
    ["9 digits", "081234567"],
    ["11 digits", "08123456789"],
    ["not starting with 0", "8812345678"],
    ["with a dash", "081-234-567"],
    ["with spaces", "081 234 5678"],
    ["empty", ""],
  ])("refuses %s", (_name, phone) => {
    expect(phoneSchema.safeParse(phone).success).toBe(false);
  });

  it("refuses a value that is not a string", () => {
    expect(phoneSchema.safeParse(812345678).success).toBe(false);
    expect(phoneSchema.safeParse(null).success).toBe(false);
  });
});

describe("pinSchema", () => {
  it("accepts four digits", () => {
    expect(pinSchema.safeParse("5820").success).toBe(true);
  });

  it.each(["123", "12345", "12a4", "", " 1234"])("refuses %j", (pin) => {
    expect(pinSchema.safeParse(pin).success).toBe(false);
  });
});

describe("pinSignInSchema", () => {
  it("needs both a phone number and a PIN", () => {
    expect(pinSignInSchema.safeParse({ phone: "0812345678", pin: "5820" }).success).toBe(true);
    expect(pinSignInSchema.safeParse({ phone: "0812345678" }).success).toBe(false);
    expect(pinSignInSchema.safeParse({ pin: "5820" }).success).toBe(false);
  });
});
