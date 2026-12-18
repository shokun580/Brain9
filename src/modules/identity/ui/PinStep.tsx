"use client";

import { useState, useTransition } from "react";
import { ElderHeader, Notice, PinPad, Section, StepProgress, TextLink } from "@/shared/ui";
import { PIN_LENGTH } from "../contracts";
import { signInWithPinAction } from "../server/sign-in-actions";

/**
 * Step 2 of sign-in: the PIN. The last digit submits, so there is no button. On success the
 * action redirects; on failure the PIN is cleared and the action's message is shown.
 */
export function PinStep({ phone, onBack }: { phone: string; onBack: () => void }) {
  const [pin, setPin] = useState("");
  const [message, setMessage] = useState<string>();
  const [pending, startTransition] = useTransition();

  function submit(entered: string) {
    startTransition(async () => {
      const result = await signInWithPinAction({ phone, pin: entered });
      // Reached only on failure: success redirects away.
      setPin("");
      if (!result.ok) setMessage(result.message);
    });
  }

  function press(digit: string) {
    if (pin.length >= PIN_LENGTH) return;
    const next = pin + digit;
    setMessage(undefined);
    setPin(next);
    if (next.length === PIN_LENGTH) submit(next);
  }

  return (
    <>
      <ElderHeader title="เข้าสู่ระบบ" onBack={onBack} />
      <Section first>
        <StepProgress current={2} total={2} />
      </Section>
      <Section>
        <div className="flex flex-col items-center gap-4">
          {message ? <Notice tone="danger">{message}</Notice> : null}
          <PinPad
            label="ใส่รหัส 4 หลัก"
            length={PIN_LENGTH}
            filled={pin.length}
            disabled={pending}
            onDigit={press}
            onDelete={() => setPin((current) => current.slice(0, -1))}
          />
          <TextLink href="/login/forgot">ลืมรหัส</TextLink>
        </div>
      </Section>
    </>
  );
}
