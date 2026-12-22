import { notFound } from "next/navigation";
import { z } from "zod";
import { AdminSection, PageHeader } from "@/shared/ui";
import { requireAdmin } from "../server/current-user";
import { getPendingPinReset } from "../server/pin-reset-queries";
import {
  describeDevice,
  formatBirthDate,
  formatDateTime,
  formatDay,
  formatPhone,
} from "./admin-format";
import { PIN_RESET_CALL_SCRIPT } from "./pin-reset-call-script";
import { PinResetDecision } from "./PinResetDecision";

const NOT_FILLED = "ยังไม่ได้กรอก";
const requestIdSchema = z.uuid();

/**
 * One waiting request: who to call, then allow or refuse (recipe "Admin detail page": the
 * danger action has the last section). A request that does not exist, is no longer waiting,
 * or an id that is not a uuid answers "not found".
 */
export async function PinResetDetail({ params }: { params: Promise<{ id: string }> }) {
  const admin = await requireAdmin();
  const id = requestIdSchema.safeParse((await params).id);
  if (!id.success) notFound();
  const request = await getPendingPinReset(admin.id, id.data);
  if (!request) notFound();

  const { person } = request;
  const name = `${person.firstName} ${person.lastName}`;
  const fields: { label: string; value: string }[] = [
    { label: "เบอร์โทรที่ต้องโทรกลับ", value: person.phone ? formatPhone(person.phone) : NOT_FILLED },
    { label: "วันเกิด", value: person.birthDate ? formatBirthDate(person.birthDate) : NOT_FILLED },
    { label: "ศูนย์ประจำ", value: person.homeCenter ?? NOT_FILLED },
    { label: "ขอเมื่อ", value: formatDateTime(request.requestedAt) },
    { label: "อุปกรณ์ที่ใช้ขอ", value: describeDevice(request.userAgent) },
    { label: "ข้อมูลอุปกรณ์จากเบราว์เซอร์", value: request.userAgent ?? "ไม่ทราบ" },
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
      <AdminSection title="ข้อมูลสำหรับโทรกลับ" description={PIN_RESET_CALL_SCRIPT}>
        <dl className="flex flex-col gap-4">
          {fields.map((field) => (
            <div key={field.label}>
              <dt className="text-small text-fg-muted">{field.label}</dt>
              <dd className="text-body break-words text-fg">{field.value}</dd>
            </div>
          ))}
        </dl>
      </AdminSection>
      <AdminSection
        title="อนุญาตให้ตั้งรหัสใหม่"
        description="เมื่อคำตอบตรงกับรายการ และผู้ใช้ยืนยันว่ากดลืมรหัสด้วยตัวเอง"
      >
        <PinResetDecision requestId={request.id} name={name} decision="approve" />
      </AdminSection>
      <AdminSection title="ปฏิเสธคำขอ" description="เมื่อคำตอบไม่ตรงกับรายการ หรือผู้ใช้ไม่ได้ขอ">
        <PinResetDecision requestId={request.id} name={name} decision="reject" />
      </AdminSection>
    </>
  );
}
