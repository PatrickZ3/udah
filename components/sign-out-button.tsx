"use client";

import { LogOut } from "lucide-react";
import { signOut } from "@/actions/auth";
import { stopThisBrowser } from "@/lib/push-client";

/** Also removes this browser's push subscription, so its reminders stop with the session. */
export function SignOutButton({ className, formClassName, labelClassName }: { className?: string; formClassName?: string; labelClassName?: string }) {
  return (
    <form action={async () => signOut(await stopThisBrowser())} className={formClassName}>
      <button type="submit" className={className}>
        <LogOut className="size-6" aria-hidden="true" />
        <span className={labelClassName}>Sign out</span>
      </button>
    </form>
  );
}
