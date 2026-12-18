import { ElderHeader, Section } from "@/shared/ui";

export const metadata = { title: "ลืมรหัส" };

// OWNER: identity. Stand-in until the online reset lands.
// TODO(identity): replace with the request screen of issue #25.
export default function Page() {
  return (
    <>
      <ElderHeader title="ลืมรหัส" backHref="/login/pin" />
      <Section first>
        <p className="text-lead text-fg">กรุณาแจ้งเจ้าหน้าที่ศูนย์ เจ้าหน้าที่ช่วยตั้งรหัสใหม่ให้ได้</p>
      </Section>
    </>
  );
}
