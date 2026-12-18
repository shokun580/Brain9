import { ForgotPin } from "@/modules/identity/ui";

export const metadata = { title: "ลืมรหัส" };

// OWNER: identity. Reads nothing: the request is sent by the action (issue #25).
export default function Page() {
  return <ForgotPin />;
}
