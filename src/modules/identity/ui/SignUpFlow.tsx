"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { ElderHeader, Section, StepProgress } from "@/shared/ui";
import type { PublishedPolicy } from "../contracts";
import { NewPinStep } from "./NewPinStep";
import { SignUpConsentStep } from "./SignUpConsentStep";
import { SignUpNameStep } from "./SignUpNameStep";
import { SignUpPhoneStep } from "./SignUpPhoneStep";

type Step = "phone" | "pin" | "name" | "consent";

/**
 * /signup: owns the step and everything typed so far, so going back one step loses nothing
 * except the PIN, which is typed again (recipe "Elderly sign-up steps").
 */
export function SignUpFlow({
  privacy,
  terms,
}: {
  privacy: PublishedPolicy;
  terms: PublishedPolicy;
}) {
  const [step, setStep] = useState<Step>("phone");
  const [phone, setPhone] = useState("");
  const [pin, setPin] = useState("");
  const [name, setName] = useState({ firstName: "", lastName: "" });
  const [policyNotice, setPolicyNotice] = useState<string>();
  const router = useRouter();

  if (step === "phone") {
    return (
      <SignUpPhoneStep
        initialPhone={phone}
        onNext={(value) => {
          setPhone(value);
          setStep("pin");
        }}
      />
    );
  }
  if (step === "pin") {
    return (
      <>
        <ElderHeader title="สมัครสมาชิก" onBack={() => setStep("phone")} />
        <Section first>
          <StepProgress current={2} total={4} />
        </Section>
        <Section>
          <NewPinStep
            firstLabel="ตั้งรหัส 4 หลัก"
            againLabel="ใส่รหัสเดิมอีกครั้ง"
            onDone={(value) => {
              setPin(value);
              setStep("name");
            }}
          />
        </Section>
      </>
    );
  }
  if (step === "name") {
    return (
      <SignUpNameStep
        initial={name}
        onBack={() => {
          setPin(""); // going back to the PIN step means typing it again
          setStep("pin");
        }}
        onNext={(value) => {
          setName(value);
          setStep("consent");
        }}
      />
    );
  }
  return (
    // Keyed by the versions shown: when the policies are reloaded the step starts again
    // with every box unticked, so consent is always given to the text on the screen.
    <SignUpConsentStep
      key={`${privacy.id}:${terms.id}`}
      privacy={privacy}
      terms={terms}
      account={{ phone, pin, ...name }}
      notice={policyNotice}
      onBack={() => setStep("name")}
      onPolicyChanged={(message) => {
        setPolicyNotice(message);
        router.refresh(); // the server sends the versions in force as new props
      }}
    />
  );
}
