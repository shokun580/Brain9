import { notFound } from "next/navigation";
import { AdminSection, PageHeader } from "@/shared/ui";
import { requireAdmin } from "../server/current-user";
import { getPendingPinReset } from "../server/pin-reset-queries";
import { formatBirthDate, formatDateTime, formatDay, formatPhone } from "./admin-format";
import { PinResetDecision } from "./PinResetDecision";

const NOT_FILLED = "ยังไม่ได้กรอก";

/**
 * One waiting request: who to call, then allow or refuse. A request that does not exist or
 * is no longer waiting answers "not found".
 */
export async function PinResetDetail({ params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdmin();
  const { id } = await params;
  const request = /^[0-9a-f-]{36}$/i.test(id) ? await getPendingPinReset(admin.id, id) : null;
  if (!request) notFound();

  const { person } = request;
  const name = `${person.firstName} ${person.lastName}`;
  const fields: { label: string; value: string }[] = [
    { label: "เบอร์โทรที่ต้องโทรกลับ", value: person.phone ? formatPhone(person.phone) : NOT_FILLED },
    { label: "วันเกิด", value: person.birthDate ? formatBirthDate(person.birthDate) : NOT_FILLED },
    { label: "ศูนย์ประจำ", value: person.homeCenter ?? NOT_FILLED },
    { label: "ขอเมื่อ", value: formatDateTime(request.requestedAt) },
    { label: "สร้างบัญชีเมื่อ", value: formatDay(person.accountCreatedAt) },
    { label: "คำขอใน 7 วันที่ผ่านมา", value: `${request.recentRequests} ครั้ง` },
  ];

  return (
    <>
      <PageHeader
        title={name}
        description="คำขอตั้งรหัสใหม่"
        breadcrumbs={[{ label: "คำขอตั้งรหัสใหม่", href: "/admin/users/pin-resets" }, { label: name }]}
      />
      <AdminSection title="ข้อมูลสำหรับโทรกลับ">
        <dl className="flex flex-col gap-4">
          {fields.map((field) => (
            <div key={field.label}>
              <dt className="text-small text-fg-muted">{field.label}</dt>
              <dd className="text-body text-fg">{field.value}</dd>
            </div>
          ))}
        </dl>
      </AdminSection>
      <AdminSection
        title="ตัดสินใจหลังโทรกลับ"
        description="อนุญาตเมื่อผู้ใช้ยืนยันชื่อ วันเกิด (ถ้ามี) และยืนยันว่ากดลืมรหัสด้วยตัวเอง ถ้าคำตอบไม่ตรงหรือผู้ใช้ไม่ได้ขอ ให้ปฏิเสธ"
      >
        <PinResetDecision requestId={request.id} name={name} />
      </AdminSection>
    </>
  );
}
