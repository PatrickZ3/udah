"use client";

import { BellRing } from "lucide-react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { buttonVariants } from "@/components/ui/button";
import { currentSubscription, localDay, pushSupport, readDismissals, recordNotNow } from "@/lib/push-client";

/**
 * Today's "Turn on reminders" card (decision #15): shown until reminders are on for
 * this device or the user taps "Not now" twice; after one "Not now" it waits a day.
 * Everything it checks lives in the browser, so it renders nothing on the server.
 */
export function RemindersCard() {
  const [show, setShow] = useState(false);

  useEffect(() => {
    const { count, day } = readDismissals();
    const support = pushSupport();
    if (count >= 2 || day === localDay() || support === "unsupported" || support === "insecure") return;
    if (support === "ok" && Notification.permission === "denied") return; // nothing a tap here can fix
    currentSubscription().then((sub) => setShow(!sub), () => {});
  }, []);

  if (!show) return null;
  return (
    <section aria-labelledby="reminders-card-title" className="flex flex-col gap-3 rounded-card border border-border bg-surface p-5">
      <h2 id="reminders-card-title" className="flex items-center gap-2 text-lg font-bold">
        <BellRing aria-hidden="true" className="size-5 text-primary" /> Get a check-in at dose time
      </h2>
      <p>One reminder per dose, with no drug names on your lock screen.</p>
      <div className="flex flex-wrap items-center gap-3">
        <Link href="/reminders" className={buttonVariants()}>
          Turn on reminders
        </Link>
        <button
          type="button"
          onClick={() => {
            recordNotNow();
            setShow(false);
          }}
          className="min-h-11 px-2 font-bold text-primary underline underline-offset-4"
        >
          Not now
        </button>
      </div>
    </section>
  );
}
