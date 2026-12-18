import { connection } from "next/server";
import { ElderHeader, EmptyState } from "@/shared/ui";
import { signUpPolicies } from "../server/policy-queries";
import { SignUpFlow } from "./SignUpFlow";

/**
 * /signup: the four steps, or — when either policy has no published version — a screen
 * saying sign-up is not open yet, where nothing can be created.
 */
export async function SignUp() {
  // Which version is in force depends on the clock: decide at request time.
  await connection();
  const policies = await signUpPolicies();
  if (!policies) {
    return (
      <>
        <ElderHeader title="สมัครสมาชิก" backHref="/login" />
        <EmptyState
          title="ยังไม่เปิดรับสมัครสมาชิก"
          description="กรุณาแจ้งเจ้าหน้าที่ศูนย์เพื่อขอความช่วยเหลือ"
          headingLevel={2}
        />
      </>
    );
  }
  return <SignUpFlow privacy={policies.privacy} terms={policies.terms} />;
}
