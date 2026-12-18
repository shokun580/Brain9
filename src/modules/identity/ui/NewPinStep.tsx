"use client";

import { useState } from "react";
import { Notice, PinPad } from "@/shared/ui";
import { AUTH_MESSAGES, isWeakPin, PIN_LENGTH } from "../contracts";

/**
 * A new PIN entered twice: sign-up step 2 and /login/new-pin. The last digit of each entry
 * moves on by itself, so there is no button. The digits never leave this component except
 * through `onDone`.
 */
export function NewPinStep({
  firstLabel,
  againLabel,
  disabled,
  onDone,
}: {
  firstLabel: string;
  againLabel: string;
  /** Locks the pad, e.g. while the new PIN is being saved. */
  disabled?: boolean;
  onDone: (pin: string) => void;
}) {
  const [first, setFirst] = useState<string>();
  const [entry, setEntry] = useState("");
  const [problem, setProblem] = useState<string>();

  function press(digit: string) {
    if (entry.length >= PIN_LENGTH) return;
    const next = entry + digit;
    setProblem(undefined);
    if (next.length < PIN_LENGTH) {
      setEntry(next);
      return;
    }
    setEntry("");
    if (first === undefined) {
      if (isWeakPin(next)) setProblem(AUTH_MESSAGES.weakPin);
      else setFirst(next);
    } else if (next === first) {
      onDone(next);
    } else {
      setFirst(undefined);
      setProblem("รหัสทั้งสองครั้งไม่ตรงกัน กรุณาตั้งรหัสใหม่อีกครั้ง");
    }
  }

  return (
    <div className="flex flex-col gap-4">
      {problem ? <Notice tone="danger">{problem}</Notice> : null}
      <PinPad
        label={first === undefined ? firstLabel : againLabel}
        hint={first === undefined ? "เลือกเลขที่จำได้ง่าย" : "เพื่อยืนยันว่าจำรหัสได้"}
        length={PIN_LENGTH}
        filled={entry.length}
        disabled={disabled}
        onDigit={press}
        onDelete={() => setEntry((current) => current.slice(0, -1))}
      />
    </div>
  );
}
