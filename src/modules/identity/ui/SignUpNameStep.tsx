"use client";

import { useState } from "react";
import { Button, ElderHeader, Section, StepProgress, TextField } from "@/shared/ui";
import { AUTH_MESSAGES } from "../contracts";

type Name = { firstName: string; lastName: string };

/** Sign-up step 3: first and last name (the keyboard is expected here). */
export function SignUpNameStep({
  initial,
  onBack,
  onNext,
}: {
  initial: Name;
  onBack: () => void;
  onNext: (name: Name) => void;
}) {
  const [name, setName] = useState(initial);
  const [asked, setAsked] = useState(false);
  const firstName = name.firstName.trim();
  const lastName = name.lastName.trim();

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        setAsked(true);
        if (firstName && lastName) onNext({ firstName, lastName });
      }}
    >
      <ElderHeader title="สมัครสมาชิก" onBack={onBack} />
      <Section first>
        <StepProgress current={3} total={4} />
      </Section>
      <Section>
        <div className="flex flex-col gap-5">
          <TextField
            label="ชื่อ"
            name="firstName"
            autoComplete="given-name"
            maxLength={100}
            value={name.firstName}
            onChange={(event) => setName({ ...name, firstName: event.target.value })}
            errors={asked && !firstName ? [AUTH_MESSAGES.firstName] : undefined}
          />
          <TextField
            label="นามสกุล"
            name="lastName"
            autoComplete="family-name"
            maxLength={100}
            value={name.lastName}
            onChange={(event) => setName({ ...name, lastName: event.target.value })}
            errors={asked && !lastName ? [AUTH_MESSAGES.lastName] : undefined}
          />
        </div>
      </Section>
      <Section>
        <Button type="submit" fullWidth>
          ถัดไป
        </Button>
      </Section>
    </form>
  );
}
