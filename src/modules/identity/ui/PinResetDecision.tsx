"use client";

import { useState, useTransition } from "react";
import { Button, ConfirmDialog, Notice, TextLink } from "@/shared/ui";
import { approvePinResetAction, rejectPinResetAction } from "../server/pin-reset-admin-actions";

const COPY = {
  approve: {
    button: "อนุญาตให้ตั้งรหัสใหม่",
    variant: "primary",
    title: (name: string) => `อนุญาตให้ ${name} ตั้งรหัสใหม่`,
    confirm: "อนุญาต",
    tone: undefined,
    points: [
      "บัญชีนี้จะออกจากระบบทุกเครื่องทันที",
      "เครื่องที่ส่งคำขอตั้งรหัสใหม่ได้ภายใน 24 ชั่วโมง",
      "เจ้าหน้าที่ไม่เห็นรหัสใหม่",
    ],
    action: approvePinResetAction,
  },
  reject: {
    button: "ปฏิเสธคำขอ",
    variant: "danger",
    title: (name: string) => `ปฏิเสธคำขอของ ${name}`,
    confirm: "ปฏิเสธคำขอ",
    tone: "danger",
    points: ["คำขอนี้ใช้ตั้งรหัสใหม่ไม่ได้อีก", "รหัสเดิมและการเข้าใช้งานของบัญชีไม่เปลี่ยน", "ผู้ใช้ส่งคำขอใหม่ได้ภายหลัง"],
    action: rejectPinResetAction,
  },
} as const;

/**
 * One decision on a forgotten-PIN request, behind a ConfirmDialog that says what will
 * happen. On success the action returns to the list; a request that is no longer waiting
 * shows a Notice with the way back.
 */
export function PinResetDecision({
  requestId,
  name,
  decision,
}: {
  requestId: string;
  name: string;
  decision: keyof typeof COPY;
}) {
  const copy = COPY[decision];
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  if (error) {
    return (
      <div className="flex flex-col items-start gap-4">
        <Notice tone="danger">{error}</Notice>
        <TextLink href="/admin/users/pin-resets">กลับไปที่รายการคำขอ</TextLink>
      </div>
    );
  }

  return (
    <>
      <Button variant={copy.variant} disabled={pending} onClick={() => setOpen(true)}>
        {copy.button}
      </Button>
      <ConfirmDialog
        open={open}
        title={copy.title(name)}
        confirmLabel={copy.confirm}
        tone={copy.tone}
        onConfirm={() =>
          startTransition(async () => {
            const result = await copy.action(requestId);
            setOpen(false);
            // Reached only on failure: success returns to the list.
            setError(result.ok ? null : result.message);
          })
        }
        onCancel={() => setOpen(false)}
      >
        <ul className="list-disc pl-5">
          {copy.points.map((point) => (
            <li key={point}>{point}</li>
          ))}
        </ul>
      </ConfirmDialog>
    </>
  );
}
