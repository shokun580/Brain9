"use client";

import { useState, useTransition } from "react";
import { ElderHeader, Notice, Section, TextLink } from "@/shared/ui";
import { setNewPinAction } from "../server/pin-reset-actions";
import { NewPinStep } from "./NewPinStep";

/** /login/new-pin: staff confirmed, so the person sets a new PIN twice and is signed in. */
export function NewPin() {
  const [failure, setFailure] = useState<string>();
  const [pending, startTransition] = useTransition();

  function save(pin: string) {
    startTransition(async () => {
      const result = await setNewPinAction(pin);
      // Reached only on failure: success redirects to /home.
      if (!result.ok) setFailure(result.message);
    });
  }

  if (failure) {
    return (
      <>
        <ElderHeader title="ตั้งรหัสใหม่" />
        <Section first>
          <div className="flex flex-col items-start gap-4">
            <Notice tone="danger">{failure}</Notice>
            <TextLink href="/login/forgot">ขอให้เจ้าหน้าที่โทรกลับอีกครั้ง</TextLink>
          </div>
        </Section>
      </>
    );
  }

  return (
    <>
      <ElderHeader title="ตั้งรหัสใหม่" />
      <Section first>
        <Notice tone="success">เจ้าหน้าที่ยืนยันแล้ว ตั้งรหัสใหม่ได้</Notice>
      </Section>
      <Section>
        <NewPinStep
          firstLabel="ตั้งรหัสใหม่ 4 หลัก"
          againLabel="ใส่รหัสใหม่อีกครั้ง"
          disabled={pending}
          onDone={save}
        />
      </Section>
    </>
  );
}
