import { TableCard, TableSkeleton } from "@/shared/ui";
import { pinResetColumns } from "./pin-reset-columns";

export function PinResetListSkeleton() {
  return (
    <TableCard>
      <TableSkeleton label="กำลังโหลดคำขอ" columns={pinResetColumns} />
    </TableCard>
  );
}
