// Client-safe types and schemas for the identity module (no server imports here).
import { z } from "zod";
import type { UsageContext, UserRole } from "@/generated/prisma/enums";

export type { UsageContext, UserRole };

/**
 * The signed-in person as every other module sees them.
 * Deliberately narrow: no phone, no credential data.
 */
export type CurrentUser = {
  id: string;
  role: UserRole;
  firstName: string;
  lastName: string;
  /** HOME = personal device, CENTER = registered community-center device. */
  context: UsageContext;
  /** Set when context is CENTER. */
  centerId: string | null;
  deviceId: string | null;
};

/** Digits in a PIN. `PinPad` submits on the last one, so this is one fixed value. */
export const PIN_LENGTH = 4;

/**
 * Messages the sign-in and sign-up actions return, in the voice of docs/design-system.md
 * section 10. One place, so every entry point answers a blocked or wrong attempt the same
 * way and never reveals whether a phone number or a username has an account.
 */
export const AUTH_MESSAGES = {
  tooManyAttempts: "มีการลองเข้าสู่ระบบหลายครั้ง กรุณารอ 15 นาทีแล้วลองอีกครั้ง",
  wrongPin: "เบอร์โทรศัพท์หรือรหัสยังไม่ถูกต้อง กรุณาลองอีกครั้ง",
  accountNotActive: "บัญชีนี้ยังใช้งานไม่ได้ กรุณาแจ้งเจ้าหน้าที่ศูนย์",
  phoneFormat: "เบอร์โทรศัพท์ต้องมี 10 หลักและขึ้นต้นด้วย 0 กรุณาตรวจสอบอีกครั้ง",
  pinFormat: "รหัสต้องมี 4 หลัก กรุณาใส่อีกครั้ง",
  wrongPassword: "ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง กรุณาลองอีกครั้ง",
  staffAccountNotActive: "บัญชีนี้ยังใช้งานไม่ได้ กรุณาติดต่อผู้ดูแลระบบ",
  usernameFormat: "ชื่อผู้ใช้ต้องมี 3 ถึง 30 ตัว ขึ้นต้นด้วยตัวอักษรภาษาอังกฤษ และใช้ได้เฉพาะ a-z 0-9 . - _",
  passwordFormat: "กรุณาใส่รหัสผ่านให้ถูกต้อง",
} as const;

/** A Thai mobile or landline number as `PhonePad` sends it: 10 digits starting with 0. */
export const phoneSchema = z
  .string({ error: AUTH_MESSAGES.phoneFormat })
  .regex(/^0\d{9}$/, { error: AUTH_MESSAGES.phoneFormat });

/** A PIN as `PinPad` sends it: exactly 4 digits. Whether it is weak is checked at sign-up. */
export const pinSchema = z
  .string({ error: AUTH_MESSAGES.pinFormat })
  .regex(/^\d{4}$/, { error: AUTH_MESSAGES.pinFormat });

/** Input of `signInWithPinAction`. */
export const pinSignInSchema = z.object({ phone: phoneSchema, pin: pinSchema });
export type PinSignInInput = z.infer<typeof pinSignInSchema>;

/**
 * A staff username: trimmed and lower-cased first, so `Somchai.K` and `somchai.k` are the
 * same account, then 3 to 30 characters starting with a letter.
 */
export const usernameSchema = z
  .string({ error: AUTH_MESSAGES.usernameFormat })
  .trim()
  .toLowerCase()
  .regex(/^[a-z][a-z0-9._-]{2,29}$/, { error: AUTH_MESSAGES.usernameFormat });

/**
 * Input of `signInWithPasswordAction`. The 12-character minimum applies where a password is
 * set, not here; 72 bytes is bcrypt's limit.
 */
export const passwordSignInSchema = z.object({
  username: usernameSchema,
  password: z
    .string({ error: AUTH_MESSAGES.passwordFormat })
    .min(1, { error: AUTH_MESSAGES.passwordFormat })
    // bcrypt reads at most 72 bytes; a Thai character takes 3 in UTF-8.
    .refine((password) => new TextEncoder().encode(password).length <= 72, {
      error: AUTH_MESSAGES.passwordFormat,
    }),
});
export type PasswordSignInInput = z.infer<typeof passwordSignInSchema>;
