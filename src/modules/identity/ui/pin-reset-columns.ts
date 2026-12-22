/** Header of the PIN-reset table. The real list and its skeleton both render this. */
export const pinResetColumns: { label: string; numeric?: boolean }[] = [
  { label: "ผู้ขอ" },
  { label: "เบอร์ที่ต้องโทรกลับ" },
  { label: "วันเกิด" },
  { label: "ศูนย์ประจำ" },
  { label: "ขอเมื่อ" },
  { label: "อุปกรณ์ที่ใช้ขอ" },
  { label: "คำขอใน 7 วัน", numeric: true },
  { label: "สร้างบัญชีเมื่อ" },
  { label: "" },
];
