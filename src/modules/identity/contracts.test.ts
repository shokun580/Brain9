import { describe, expect, it } from "vitest";
import {
  passwordSignInSchema,
  phoneSchema,
  pinSchema,
  pinSignInSchema,
  usernameSchema,
} from "./contracts";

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

describe("usernameSchema", () => {
  it("trims and lower-cases before checking, so case does not make a second account", () => {
    expect(usernameSchema.parse("  Somchai.K ")).toBe("somchai.k");
    expect(usernameSchema.parse("ADMIN")).toBe("admin");
  });

  it.each(["abc", "a1_b-c.d", "a".repeat(30)])("accepts %s", (username) => {
    expect(usernameSchema.safeParse(username).success).toBe(true);
  });

  it.each([
    ["too short", "ab"],
    ["too long", "a".repeat(31)],
    ["starting with a digit", "1admin"],
    ["starting with a dot", ".admin"],
    ["a space inside", "som chai"],
    ["an @", "admin@center"],
    ["Thai letters", "สมชาย"],
    ["empty", ""],
  ])("refuses %s", (_name, username) => {
    expect(usernameSchema.safeParse(username).success).toBe(false);
  });
});

describe("passwordSignInSchema", () => {
  it("takes any password of 1 to 72 characters", () => {
    expect(passwordSignInSchema.safeParse({ username: "admin", password: "x" }).success).toBe(true);
    expect(
      passwordSignInSchema.safeParse({ username: "admin", password: "x".repeat(72) }).success,
    ).toBe(true);
  });

  it("counts bytes, not characters: 25 Thai characters are 75 bytes", () => {
    expect(
      passwordSignInSchema.safeParse({ username: "admin", password: "ก".repeat(24) }).success,
    ).toBe(true);
    expect(
      passwordSignInSchema.safeParse({ username: "admin", password: "ก".repeat(25) }).success,
    ).toBe(false);
  });

  it("refuses an empty or over-long password", () => {
    expect(passwordSignInSchema.safeParse({ username: "admin", password: "" }).success).toBe(false);
    expect(
      passwordSignInSchema.safeParse({ username: "admin", password: "x".repeat(73) }).success,
    ).toBe(false);
  });
});
