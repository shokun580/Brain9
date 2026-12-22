"use client";

import { useActionState, useState } from "react";
import { Button, Checkbox, Notice, PageHeader, TextField, TextLink } from "@/shared/ui";
import { signInWithPasswordAction, type StaffSignInState } from "../server/sign-in-actions";

/** `/admin/login`: username and password typed on the keyboard (recipe "Staff sign-in"). */
export function StaffSignInForm() {
  const [show, setShow] = useState(false);
  const [state, formAction, pending] = useActionState<StaffSignInState, FormData>(
    signInWithPasswordAction,
    null,
  );
  const fieldErrors = state && !state.ok ? state.fieldErrors : undefined;

  return (
    <>
      <PageHeader title="เข้าสู่ระบบ" description="สำหรับเจ้าหน้าที่ศูนย์และผู้ดูแลระบบ" />
      <form action={formAction} className="mt-6 flex flex-col gap-5">
        <TextField
          label="ชื่อผู้ใช้"
          name="username"
          autoComplete="username"
          autoCapitalize="none"
          spellCheck={false}
          required
          maxLength={30}
          errors={fieldErrors?.username}
        />
        <TextField
          label="รหัสผ่าน"
          name="password"
          type={show ? "text" : "password"}
          autoComplete="current-password"
          required
          maxLength={72}
          errors={fieldErrors?.password}
        />
        {/* Only switches the field above; the action reads `username` and `password`. */}
        <Checkbox
          label="แสดงรหัสผ่าน"
          name="showPassword"
          checked={show}
          onChange={(event) => setShow(event.target.checked)}
        />
        {state && !state.ok && !state.fieldErrors ? (
          <Notice tone="danger">{state.message}</Notice>
        ) : null}
        <Button type="submit" fullWidth disabled={pending}>
          {pending ? "กำลังเข้าสู่ระบบ…" : "เข้าสู่ระบบ"}
        </Button>
      </form>
      <div className="mt-4 flex justify-center">
        <TextLink href="/login">ไปหน้าเข้าสู่ระบบของผู้ใช้ทั่วไป</TextLink>
      </div>
    </>
  );
}
