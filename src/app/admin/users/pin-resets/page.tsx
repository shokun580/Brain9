import { PinResetList, PinResetListSkeleton } from "@/modules/identity/ui";
import { AdminSection, PageHeader, Reveal } from "@/shared/ui";

export const metadata = { title: "คำขอตั้งรหัสใหม่" };

// OWNER: identity. Thin: the list authorizes and reads inside Reveal (issue #26).
export default function PinResetsPage() {
  return (
    <>
      <PageHeader
        title="คำขอตั้งรหัสใหม่"
        breadcrumbs={[{ label: "ผู้ใช้", href: "/admin/users" }, { label: "คำขอตั้งรหัสใหม่" }]}
        description="ผู้ใช้ที่กดลืมรหัสและรอเจ้าหน้าที่โทรกลับ"
      />
      <AdminSection
        title="รอโทรกลับ"
        description="โทรไปที่เบอร์ในรายการ แล้วถามชื่อและนามสกุล วันเกิดเมื่อรายการมีข้อมูลนี้ และถามว่าผู้ใช้กดลืมรหัสด้วยตัวเองหรือไม่ ถ้าคำตอบไม่ตรงหรือผู้ใช้ไม่ได้ขอ ให้ปฏิเสธคำขอ"
      >
        <Reveal fallback={<PinResetListSkeleton />}>
          <PinResetList />
        </Reveal>
      </AdminSection>
    </>
  );
}
