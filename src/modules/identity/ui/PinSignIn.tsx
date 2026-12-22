"use client";

import { useState } from "react";
import { PhoneStep } from "./PhoneStep";
import { PinStep } from "./PinStep";

/**
 * `/login/pin`: phone number, then PIN. The step is kept in state, not in the address, so
 * "ย้อนกลับ" on the PIN step returns to the number already entered.
 */
export function PinSignIn() {
  const [phone, setPhone] = useState<string>();
  const [entered, setEntered] = useState("");

  if (phone === undefined) {
    return <PhoneStep initialPhone={entered} onNext={setPhone} />;
  }
  return (
    <PinStep
      phone={phone}
      onBack={() => {
        setEntered(phone);
        setPhone(undefined);
      }}
    />
  );
}
