import { describe, expect, it } from "vitest";
import {
  CONSENT_POLICY,
  isWeakPin,
  newPinSchema,
  passwordSignInSchema,
  phoneSchema,
  pinSchema,
  pinSignInSchema,
  signUpSchema,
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

describe("isWeakPin", () => {
  it.each(["0000", "1111", "5555", "9999", "1234", "4321"])("%s is weak", (pin) => {
    expect(isWeakPin(pin)).toBe(true);
  });

  it.each(["5927", "1235", "2345", "1122", "0001", "4320"])("%s is not weak", (pin) => {
    expect(isWeakPin(pin)).toBe(false);
  });
});

describe("newPinSchema", () => {
  it("refuses a weak PIN with its own message", () => {
    const result = newPinSchema.safeParse("1111");
    expect(result.success).toBe(false);
    expect(result.error?.issues[0]?.message).toContain("คาดเดาได้ง่าย");
  });

  it("accepts a four-digit PIN that is not weak", () => {
    expect(newPinSchema.safeParse("5927").success).toBe(true);
  });
});

describe("signUpSchema", () => {
  const valid = {
    phone: "0812345678",
    pin: "5927",
    firstName: "  ทดสอบ ",
    lastName: "ระบบ",
    terms: true,
    personalData: true,
    cognitiveData: true,
    privacyPolicyId: "019b0000-0000-7000-8000-000000000001",
    termsPolicyId: "019b0000-0000-7000-8000-000000000002",
  };

  it("accepts a complete sign-up and trims the names", () => {
    const result = signUpSchema.safeParse(valid);
    expect(result.success).toBe(true);
    expect(result.data?.firstName).toBe("ทดสอบ");
  });

  it.each(["terms", "personalData", "cognitiveData"] as const)(
    "needs %s ticked, and names the box that was left empty",
    (box) => {
      const result = signUpSchema.safeParse({ ...valid, [box]: false });
      expect(result.success).toBe(false);
      expect(result.error?.issues.map((issue) => issue.path[0])).toEqual([box]);
    },
  );

  it("refuses a name that is only spaces, or longer than 100 characters", () => {
    expect(signUpSchema.safeParse({ ...valid, firstName: "   " }).success).toBe(false);
    expect(signUpSchema.safeParse({ ...valid, lastName: "ก".repeat(101) }).success).toBe(false);
  });

  it("refuses a weak PIN and a policy id that is not a uuid", () => {
    expect(signUpSchema.safeParse({ ...valid, pin: "4321" }).success).toBe(false);
    expect(signUpSchema.safeParse({ ...valid, termsPolicyId: "latest" }).success).toBe(false);
  });
});

describe("CONSENT_POLICY", () => {
  it("points the terms at the terms of use and both data purposes at the privacy notice", () => {
    expect(CONSENT_POLICY).toEqual({
      TERMS_OF_USE: "TERMS_OF_USE",
      PERSONAL_DATA: "PRIVACY_NOTICE",
      COGNITIVE_DATA: "PRIVACY_NOTICE",
    });
  });
});
