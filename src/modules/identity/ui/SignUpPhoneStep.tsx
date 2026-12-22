"use client";

import { useState, useTransition } from "react";
import {
  Button,
  ElderHeader,
  Notice,
  PhonePad,
  Section,
  StepProgress,
  TextLink,
} from "@/shared/ui";
import { checkPhoneAvailableAction } from "../server/sign-up-actions";

/** Sign-up step 1: the phone number. A number that is taken points to sign-in. */
export function SignUpPhoneStep({
  initialPhone,
  onNext,
}: {
  initialPhone: string;
  onNext: (phone: string) => void;
}) {
  const [phone, setPhone] = useState(initialPhone);
  const [error, setError] = useState<string>();
  const [taken, setTaken] = useState(false);
  const [pending, startTransition] = useTransition();

  function next() {
    if (phone.length !== 10) {
      setError("เบอร์โทรศัพท์ต้องมี 10 หลัก กรุณาใส่ให้ครบ");
      return;
    }
    startTransition(async () => {
      const result = await checkPhoneAvailableAction(phone);
      if (result.ok) onNext(phone);
      else if (result.code === "CONFLICT") setTaken(true);
      else setError(result.message);
    });
  }

  return (
    <>
      <ElderHeader title="สมัครสมาชิก" backHref="/login" />
      <Section first>
        <StepProgress current={1} total={4} />
      </Section>
      <Section>
        <div className="flex flex-col gap-4">
          {taken ? (
            <Notice tone="primary" title="เบอร์นี้มีบัญชีอยู่แล้ว">
              กรุณาเข้าสู่ระบบด้วยเบอร์นี้
            </Notice>
          ) : null}
          <PhonePad
            label="เบอร์โทรศัพท์ของคุณ"
            value={phone}
            onChange={(value) => {
              setPhone(value);
              setError(undefined);
              setTaken(false);
            }}
            hint="ใช้เบอร์นี้เข้าสู่ระบบในครั้งต่อไป"
            error={error}
            disabled={pending}
          />
        </div>
      </Section>
      <Section>
        {taken ? (
          <Button fullWidth href="/login/pin">
            ไปหน้าเข้าสู่ระบบ
          </Button>
        ) : (
          <Button fullWidth disabled={pending} onClick={next}>
            ถัดไป
          </Button>
        )}
      </Section>
      {taken ? null : (
        <Section>
          <div className="flex flex-wrap items-center justify-center gap-x-2">
            <span className="text-body text-fg-2">มีบัญชีอยู่แล้ว</span>
            <TextLink href="/login/pin">เข้าสู่ระบบ</TextLink>
          </div>
        </Section>
      )}
    </>
  );
}
