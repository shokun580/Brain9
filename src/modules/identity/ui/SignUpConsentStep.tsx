"use client";

import { useState, useTransition } from "react";
import {
  Button,
  Checkbox,
  ElderHeader,
  Notice,
  Section,
  StepProgress,
  TextLink,
} from "@/shared/ui";
import type { PublishedPolicy } from "../contracts";
import { signUpAction } from "../server/sign-up-actions";

type Account = { phone: string; pin: string; firstName: string; lastName: string };
type Failure = { message: string; fieldErrors?: Record<string, string[]> };

/**
 * Sign-up step 4: the summary of each published policy, a way to read the full text (a
 * screen inside this step, so the ticks are kept), three boxes never ticked in advance, and
 * the button that creates the account.
 */
export function SignUpConsentStep({
  privacy,
  terms,
  account,
  onBack,
}: {
  privacy: PublishedPolicy;
  terms: PublishedPolicy;
  account: Account;
  onBack: () => void;
}) {
  const [reading, setReading] = useState<PublishedPolicy>();
  const [consents, setConsents] = useState({
    terms: false,
    personalData: false,
    cognitiveData: false,
  });
  const [failure, setFailure] = useState<Failure>();
  const [pending, startTransition] = useTransition();

  if (reading) {
    return (
      <>
        <ElderHeader title={reading.title} onBack={() => setReading(undefined)} />
        <Section first>
          <div className="flex flex-col gap-4 text-body text-fg">
            {reading.content.split(/\n{2,}/).map((paragraph, index) => (
              <p key={index}>{paragraph}</p>
            ))}
          </div>
        </Section>
        <Section>
          <Button fullWidth onClick={() => setReading(undefined)}>
            กลับไปสมัครสมาชิกต่อ
          </Button>
        </Section>
      </>
    );
  }

  function submit() {
    startTransition(async () => {
      const result = await signUpAction({
        ...account,
        ...consents,
        privacyPolicyId: privacy.id,
        termsPolicyId: terms.id,
      });
      // Reached only on failure: success redirects to /home.
      if (!result.ok) setFailure(result);
    });
  }

  // Field errors for anything but the three boxes (the earlier steps checked those fields)
  // are shown as one message above the button.
  const boxErrors = failure?.fieldErrors;
  const otherError =
    failure &&
    (!boxErrors ||
      Object.keys(boxErrors).some(
        (key) => !["terms", "personalData", "cognitiveData"].includes(key),
      ));

  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <ElderHeader title="สมัครสมาชิก" onBack={onBack} />
      <Section first>
        <StepProgress current={4} total={4} />
      </Section>
      <Section eyebrow={privacy.title}>
        <p className="text-lead text-fg">{privacy.summary}</p>
        <TextLink onClick={() => setReading(privacy)}>อ่านประกาศฉบับเต็ม</TextLink>
      </Section>
      <Section eyebrow={terms.title}>
        <p className="text-lead text-fg">{terms.summary}</p>
        <TextLink onClick={() => setReading(terms)}>อ่านข้อตกลงฉบับเต็ม</TextLink>
      </Section>
      <Section eyebrow="กรุณาเลือกให้ครบทั้ง 3 ข้อ">
        <div className="flex flex-col gap-2">
          <Checkbox
            label="ยอมรับข้อตกลงการใช้งาน"
            name="terms"
            checked={consents.terms}
            onChange={(event) => setConsents({ ...consents, terms: event.target.checked })}
            errors={boxErrors?.terms}
          />
          <Checkbox
            label="ยินยอมให้เก็บชื่อและเบอร์โทรศัพท์"
            name="personalData"
            checked={consents.personalData}
            onChange={(event) => setConsents({ ...consents, personalData: event.target.checked })}
            errors={boxErrors?.personalData}
          />
          <Checkbox
            label="ยินยอมให้เก็บผลการฝึกสมอง"
            name="cognitiveData"
            checked={consents.cognitiveData}
            onChange={(event) => setConsents({ ...consents, cognitiveData: event.target.checked })}
            errors={boxErrors?.cognitiveData}
          />
        </div>
      </Section>
      <Section>
        <div className="flex flex-col gap-4">
          {otherError ? <Notice tone="danger">{failure.message}</Notice> : null}
          <Button type="submit" fullWidth disabled={pending}>
            {pending ? "กำลังสมัครสมาชิก…" : "สมัครสมาชิก"}
          </Button>
        </div>
      </Section>
    </form>
  );
}
