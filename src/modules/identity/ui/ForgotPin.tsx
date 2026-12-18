"use client";

import { useState, useTransition } from "react";
import { Button, ElderHeader, PhonePad, Section } from "@/shared/ui";
import { requestPinResetAction } from "../server/pin-reset-actions";

/** /login/forgot: ask, then the same answer for every valid number (recipe "Forgotten PIN screens"). */
export function ForgotPin() {
  const [phone, setPhone] = useState("");
  const [error, setError] = useState<string>();
  const [sent, setSent] = useState(false);
  const [pending, startTransition] = useTransition();

  function send() {
    if (phone.length !== 10) {
      setError("เบอร์โทรศัพท์ต้องมี 10 หลัก กรุณาใส่ให้ครบ");
      return;
    }
    startTransition(async () => {
      const result = await requestPinResetAction(phone);
      if (result.ok) setSent(true);
      else setError(result.message);
    });
  }

  if (sent) {
    return (
      <>
        <ElderHeader title="ได้รับคำขอแล้ว" />
        <Section first>
          <div className="flex flex-col gap-4 text-lead text-fg">
            <p>เจ้าหน้าที่จะโทรกลับที่เบอร์นี้ในเวลาทำการ</p>
            <p>หลังคุยกับเจ้าหน้าที่แล้ว กรุณาเปิด Brain9 บนเครื่องนี้อีกครั้งเพื่อตั้งรหัสใหม่</p>
          </div>
        </Section>
        <Section>
          <Button fullWidth href="/login">
            กลับหน้าแรก
          </Button>
        </Section>
      </>
    );
  }

  return (
    <>
      <ElderHeader title="ลืมรหัส" backHref="/login/pin" />
      <Section first>
        <p className="text-lead text-fg">กรุณาใส่เบอร์โทรศัพท์ที่ใช้สมัคร เจ้าหน้าที่จะโทรกลับเพื่อช่วยตั้งรหัสใหม่</p>
      </Section>
      <Section>
        <PhonePad
          label="เบอร์โทรศัพท์ที่ใช้สมัคร"
          value={phone}
          onChange={(value) => {
            setPhone(value);
            setError(undefined);
          }}
          error={error}
          disabled={pending}
        />
      </Section>
      <Section>
        <Button fullWidth disabled={pending} onClick={send}>
          ขอให้เจ้าหน้าที่โทรกลับ
        </Button>
      </Section>
    </>
  );
}
