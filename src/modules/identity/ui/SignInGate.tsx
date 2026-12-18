import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { getCurrentUser } from "../server/current-user";
import { approvedPinResetForBrowser } from "../server/pin-reset";

/**
 * Wraps the sign-in screens: a visitor who is already signed in is sent on (a USER to /home,
 * an ADMIN to /admin) instead of seeing them. With `pinReset`, a browser whose forgotten-PIN
 * request staff allowed goes to /login/new-pin before anything else. It reads cookies, so it
 * renders inside `Reveal` on the page.
 */
export async function SignInGate({
  children,
  pinReset = false,
}: {
  children: ReactNode;
  pinReset?: boolean;
}) {
  if (pinReset && (await approvedPinResetForBrowser())) redirect("/login/new-pin");
  const user = await getCurrentUser();
  if (user) redirect(user.role === "ADMIN" ? "/admin" : "/home");
  return children;
}
