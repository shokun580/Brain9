import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { approvedPinResetForBrowser } from "../server/pin-reset";

/**
 * /login/new-pin opens only for the browser whose request staff allowed, within 24 hours;
 * anyone else gets "not found", like an address that does not exist.
 */
export async function NewPinGate({ children }: { children: ReactNode }) {
  if (!(await approvedPinResetForBrowser())) notFound();
  return children;
}
