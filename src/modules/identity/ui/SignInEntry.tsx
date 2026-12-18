import { BrandMark, Button, ElderHeader, Section } from "@/shared/ui";

/** `/login`: choose between signing in and signing up (recipe "Elderly sign-in steps"). */
export function SignInEntry() {
  return (
    <>
      <BrandMark className="mb-4 size-14" />
      <ElderHeader title="ยินดีต้อนรับสู่ Brain9" />
      <Section first>
        <div className="flex flex-col gap-3">
          <p className="text-body text-fg-2">มีบัญชีอยู่แล้ว</p>
          <Button fullWidth href="/login/pin">
            เข้าสู่ระบบ
          </Button>
        </div>
      </Section>
      <Section>
        <div className="flex flex-col gap-3">
          <p className="text-body text-fg-2">ยังไม่มีบัญชี</p>
          <Button variant="secondary" fullWidth href="/signup">
            สมัครสมาชิก
          </Button>
        </div>
      </Section>
    </>
  );
}
