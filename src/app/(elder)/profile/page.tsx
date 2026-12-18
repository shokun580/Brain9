import { ProfileName, SignOutButton } from "@/modules/identity/ui";
import { ElderHeader, Reveal, Section, SkeletonLine, SkeletonRegion } from "@/shared/ui";

export const metadata = { title: "ข้อมูลของฉัน" };

// OWNER: identity. Thin: the name is read inside Reveal (recipe "Elderly profile and sign-out").
// TODO(identity): the rest of the profile goes in Sections above sign-out (ID-17).
export default function ProfilePage() {
  return (
    <>
      <ElderHeader title="ข้อมูลของฉัน" backHref="/home" />
      <Section first>
        <Reveal
          fallback={
            <SkeletonRegion label="กำลังโหลดชื่อ">
              <SkeletonLine width="sm" text="small" />
              <SkeletonLine width="md" text="heading" />
            </SkeletonRegion>
          }
        >
          <ProfileName />
        </Reveal>
      </Section>
      <Section>
        <SignOutButton />
      </Section>
    </>
  );
}
