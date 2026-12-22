import type { ReactNode } from "react";
import { redirect } from "next/navigation";
import { getCurrentUser } from "../server/current-user";

/**
 * Wraps the sign-in screens: a visitor who is already signed in is sent on (a USER to /home,
 * an ADMIN to /admin) instead of seeing them. It reads the session, so it renders inside
 * `Reveal` on the page.
 */
export async function SignInGate({ children }: { children: ReactNode }) {
  const user = await getCurrentUser();
  if (user) redirect(user.role === "ADMIN" ? "/admin" : "/home");
  return children;
}
