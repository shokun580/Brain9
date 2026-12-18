import { SignInGate, StaffAuthSkeleton, StaffSignInForm } from "@/modules/identity/ui";
import { Reveal } from "@/shared/ui";

export const metadata = { title: "เข้าสู่ระบบสำหรับผู้ดูแล" };

// OWNER: identity. Thin: the (staff) layout draws the frame, and the gate reads the session
// inside Reveal so a signed-in visitor is sent on.
export default function Page() {
  return (
    <Reveal fallback={<StaffAuthSkeleton />}>
      <SignInGate>
        <StaffSignInForm />
      </SignInGate>
    </Reveal>
  );
}
