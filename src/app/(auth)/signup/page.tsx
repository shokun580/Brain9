import { ElderAuthSkeleton, SignInGate, SignUp } from "@/modules/identity/ui";
import { Reveal } from "@/shared/ui";

export const metadata = { title: "สมัครสมาชิก" };

// OWNER: identity. Thin: the gate (session) and the policies are read inside Reveal.
export default function Page() {
  return (
    <Reveal fallback={<ElderAuthSkeleton />}>
      <SignInGate>
        <SignUp />
      </SignInGate>
    </Reveal>
  );
}
