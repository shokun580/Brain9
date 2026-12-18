"use client";

import { useState, useTransition } from "react";
import { Button, ConfirmDialog, Notice, TextLink } from "@/shared/ui";
import { approvePinResetAction, rejectPinResetAction } from "../server/pin-reset-admin-actions";

type Dialog = "approve" | "reject" | null;

/**
 * Allow or refuse a forgotten-PIN request, each behind a ConfirmDialog that says what will
 * happen. On success the action returns to the list; a request that is no longer waiting
 * shows a Notice with the way back.
 */
export function PinResetDecision({ requestId, name }: { requestId: string; name: string }) {
  const [dialog, setDialog] = useState<Dialog>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function run(action: typeof approvePinResetAction) {
    startTransition(async () => {
      const result = await action(requestId);
      setDialog(null);
      // Reached only on failure: success returns to the list.
      setError(result.ok ? null : result.message);
    });
  }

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
      <div className="flex flex-wrap gap-3">
        <Button disabled={pending} onClick={() => setDialog("approve")}>
          อนุญาตให้ตั้งรหัสใหม่
        </Button>
        <Button variant="danger" disabled={pending} onClick={() => setDialog("reject")}>
          ปฏิเสธคำขอ
        </Button>
      </div>
      <ConfirmDialog
        open={dialog === "approve"}
        title={`อนุญาตให้ ${name} ตั้งรหัสใหม่`}
        confirmLabel="อนุญาต"
        onConfirm={() => run(approvePinResetAction)}
        onCancel={() => setDialog(null)}
      >
        <ul className="list-disc pl-5">
          <li>บัญชีนี้จะออกจากระบบทุกเครื่องทันที</li>
          <li>เครื่องที่ส่งคำขอตั้งรหัสใหม่ได้ภายใน 24 ชั่วโมง</li>
          <li>เจ้าหน้าที่ไม่เห็นรหัสใหม่</li>
        </ul>
      </ConfirmDialog>
      <ConfirmDialog
        open={dialog === "reject"}
        title={`ปฏิเสธคำขอของ ${name}`}
        confirmLabel="ปฏิเสธคำขอ"
        tone="danger"
        onConfirm={() => run(rejectPinResetAction)}
        onCancel={() => setDialog(null)}
      >
        <ul className="list-disc pl-5">
          <li>คำขอนี้ใช้ตั้งรหัสใหม่ไม่ได้อีก</li>
          <li>รหัสเดิมและการเข้าใช้งานของบัญชีไม่เปลี่ยน</li>
          <li>ผู้ใช้ส่งคำขอใหม่ได้ภายหลัง</li>
        </ul>
      </ConfirmDialog>
    </>
  );
}
