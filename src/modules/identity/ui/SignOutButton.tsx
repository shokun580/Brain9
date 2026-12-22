"use client";

import { LogOut } from "lucide-react";
import { useState, useTransition } from "react";
import { Button, ConfirmDialog } from "@/shared/ui";
import { signOutAction } from "../server/session-actions";

/**
 * Sign-out on /profile: a secondary button that asks first, because a slip of the finger
 * would make the person type the phone number and the PIN again.
 */
export function SignOutButton() {
  const [open, setOpen] = useState(false);
  const [pending, startTransition] = useTransition();

  return (
    <>
      <Button variant="secondary" fullWidth disabled={pending} onClick={() => setOpen(true)}>
        <LogOut aria-hidden="true" className="size-icon shrink-0" />
        ออกจากระบบ
      </Button>
      <ConfirmDialog
        open={open}
        title="ต้องการออกจากระบบหรือไม่"
        confirmLabel="ออกจากระบบ"
        onConfirm={() => {
          setOpen(false);
          startTransition(() => signOutAction());
        }}
        onCancel={() => setOpen(false)}
      >
        การเข้าใช้ครั้งถัดไปต้องใส่เบอร์โทรศัพท์และรหัส 4 หลักอีกครั้ง
      </ConfirmDialog>
    </>
  );
}
