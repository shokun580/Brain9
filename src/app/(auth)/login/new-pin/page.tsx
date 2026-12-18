import { ElderAuthSkeleton, NewPin, NewPinGate } from "@/modules/identity/ui";
import { Reveal } from "@/shared/ui";

export const metadata = { title: "ตั้งรหัสใหม่" };

// OWNER: identity. Thin: the gate reads the reset cookie inside Reveal (issue #25).
export default function Page() {
  return (
    <Reveal fallback={<ElderAuthSkeleton />}>
      <NewPinGate>
        <NewPin />
      </NewPinGate>
    </Reveal>
  );
}
