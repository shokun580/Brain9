"use client";

import { useState } from "react";
import { Button, ElderHeader, PhonePad, Section, StepProgress, TextLink } from "@/shared/ui";
import { AUTH_MESSAGES, phoneSchema } from "../contracts";

/** Step 1 of sign-in: the phone number on our own pad, so the phone's keyboard never opens. */
export function PhoneStep({
  initialPhone,
  onNext,
}: {
  initialPhone: string;
  onNext: (phone: string) => void;
}) {
  const [phone, setPhone] = useState(initialPhone);
  const [error, setError] = useState<string>();

  return (
    <>
      <ElderHeader title="เข้าสู่ระบบ" backHref="/login" />
      <Section first>
        <StepProgress current={1} total={2} />
      </Section>
      <Section>
        <PhonePad
          label="เบอร์โทรศัพท์"
          value={phone}
          onChange={(next) => {
            setPhone(next);
            setError(undefined);
          }}
          hint="กดตัวเลขทีละตัว ใช้เวลาได้ตามสะดวก"
          error={error}
        />
      </Section>
      <Section>
        <Button
          fullWidth
          onClick={() => {
            // A convenience only: the server checks the number again with Zod. Checked here so
            // a bad number is not answered later as a wrong PIN.
            const parsed = phoneSchema.safeParse(phone);
            if (parsed.success) onNext(parsed.data);
            else setError(AUTH_MESSAGES.phoneFormat);
          }}
        >
          ถัดไป
        </Button>
      </Section>
      <Section>
        <div className="flex flex-wrap items-center justify-center gap-x-2">
          <span className="text-body text-fg-2">ยังไม่มีบัญชี</span>
          <TextLink href="/signup">สมัครสมาชิก</TextLink>
        </div>
      </Section>
    </>
  );
}
