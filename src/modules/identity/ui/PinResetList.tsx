import { EmptyState, RowActions, TableCard, Table, TBody, Td, Th, THead, Tr } from "@/shared/ui";
import { requireAdmin } from "../server/current-user";
import { listPendingPinResets } from "../server/pin-reset-queries";
import { formatBirthDate, formatDateTime, formatDay, formatPhone } from "./admin-format";
import { pinResetColumns } from "./pin-reset-columns";

const NOT_FILLED = "ยังไม่ได้กรอก";

/**
 * /admin/users/pin-resets: the requests waiting for a call-back, oldest first. Async Server
 * Component: authorizes, then reads (and the read is audited).
 */
export async function PinResetList() {
  const admin = await requireAdmin();
  const requests = await listPendingPinResets(admin.id);

  if (requests.length === 0) {
    return <EmptyState title="ไม่มีคำขอที่รอโทรกลับ" description="คำขอใหม่จะแสดงที่นี่เมื่อมีผู้ใช้กดลืมรหัส" />;
  }

  return (
    <TableCard>
      <Table aria-label="คำขอตั้งรหัสใหม่ที่รอโทรกลับ">
        <THead>
          <Tr>
            {pinResetColumns.map((column, index) => (
              <Th key={index} numeric={column.numeric}>
                {column.label}
              </Th>
            ))}
          </Tr>
        </THead>
        <TBody>
          {requests.map(({ id, requestedAt, person, recentRequests }) => {
            const name = `${person.firstName} ${person.lastName}`;
            return (
              <Tr key={id}>
                <Td primary>
                  {name}
                  <span className="mt-0.5 block text-small font-normal text-fg-muted">
                    สร้างบัญชี {formatDay(person.accountCreatedAt)}
                  </span>
                </Td>
                <Td>{person.phone ? formatPhone(person.phone) : NOT_FILLED}</Td>
                <Td>
                  วันเกิด: {person.birthDate ? formatBirthDate(person.birthDate) : NOT_FILLED}
                  <span className="mt-0.5 block text-small text-fg-muted">
                    ศูนย์ประจำ: {person.homeCenter ?? NOT_FILLED}
                  </span>
                </Td>
                <Td>
                  {formatDateTime(requestedAt)}
                  <span className="mt-0.5 block text-small text-fg-muted">
                    ขอ {recentRequests} ครั้งใน 7 วัน
                  </span>
                </Td>
                <Td>
                  <RowActions
                    primary={{ label: "ตัดสินใจ", href: `/admin/users/pin-resets/${id}` }}
                    rowLabel={name}
                  />
                </Td>
              </Tr>
            );
          })}
        </TBody>
      </Table>
    </TableCard>
  );
}
