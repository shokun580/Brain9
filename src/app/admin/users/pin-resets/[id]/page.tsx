import { PinResetDetail } from "@/modules/identity/ui";
import { AdminPageSkeleton, Reveal } from "@/shared/ui";

export const metadata = { title: "คำขอตั้งรหัสใหม่" };

// OWNER: identity. Thin: params go down and are read inside Reveal (issue #26).
export default function PinResetPage({ params }: { params: Promise<{ id: string }> }) {
  return (
    <Reveal fallback={<AdminPageSkeleton />}>
      <PinResetDetail params={params} />
    </Reveal>
  );
}
