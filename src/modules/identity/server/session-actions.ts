"use server";

import { redirect } from "next/navigation";
import { getCurrentUser } from "./current-user";
import { endCurrentSession } from "./session";

/**
 * Signs the current person out (issue #23): ends the session with reason LOGOUT, clears the
 * cookie and redirects — staff to /admin/login, everyone else to /login. With no session,
 * or called twice, it still ends on /login without an error.
 */
export async function signOutAction(): Promise<void> {
  const user = await getCurrentUser();
  await endCurrentSession("LOGOUT");
  redirect(user?.role === "ADMIN" ? "/admin/login" : "/login");
}
