import { ElderAuthSkeleton, SignInEntry, SignInGate } from "@/modules/identity/ui";
import { Reveal } from "@/shared/ui";

export const metadata = { title: "เข้าสู่ระบบ" };

// OWNER: identity. Thin: the gate reads the session inside Reveal.
export default function Page() {
  return (
    <Reveal fallback={<ElderAuthSkeleton />}>
      <SignInGate pinReset>
        <SignInEntry />
      </SignInGate>
    </Reveal>
  );
}
