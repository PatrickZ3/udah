"use client";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { removePushDevice, sendTestReminder } from "@/actions/push";
import { currentSubscription } from "@/lib/push-client";

export type DeviceRow = { id: string; label: string; added: string; endpoint: string };

const row = "flex min-h-14 items-center justify-between gap-4 border-b border-border py-3 last:border-b-0";
const link = "flex min-h-11 items-center font-bold text-primary underline underline-offset-4";

/** Devices with reminders on. "This browser" is matched by endpoint, which only the browser knows. */
export function DeviceList({ devices }: { devices: DeviceRow[] }) {
  const [thisEndpoint, setThisEndpoint] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [testResult, setTestResult] = useState("");

  useEffect(() => {
    currentSubscription().then((sub) => setThisEndpoint(sub?.endpoint ?? null), () => {});
  }, []);

  function remove(device: DeviceRow) {
    startTransition(async () => {
      if (device.endpoint === thisEndpoint) {
        // Also stop the browser itself, so a leftover subscription can't be re-saved silently.
        await (await currentSubscription())?.unsubscribe().catch(() => false);
        setThisEndpoint(null);
      }
      await removePushDevice(device.id);
    });
  }

  function sendTest() {
    setTestResult("");
    startTransition(async () => {
      try {
        const { sent, failed } = await sendTestReminder();
        setTestResult(
          sent > 0
            ? `Sent to ${sent === 1 ? "1 device" : `${sent} devices`}. It should appear in a few seconds.${failed ? ` ${failed} couldn't be reached.` : ""}`
            : "Couldn't reach your devices. Remove them and turn reminders on again.",
        );
      } catch {
        setTestResult("Couldn't send a test reminder right now. Try again later.");
      }
    });
  }

  const thisOneOn = devices.some((d) => d.endpoint === thisEndpoint);

  return (
    <ul aria-busy={pending}>
      {devices.map((d) => (
        <li key={d.id} className={row}>
          <span className="flex flex-col">
            <span>{d.label}</span>
            <span className="text-sm text-ink-muted">{d.endpoint === thisEndpoint ? "This browser" : `Added ${d.added}`}</span>
          </span>
          <span className="flex items-center gap-4">
            <span className="font-bold text-primary">On</span>
            <button type="button" onClick={() => remove(d)} disabled={pending} aria-label={`Remove ${d.label}`} className={link}>
              Remove
            </button>
          </span>
        </li>
      ))}
      {!thisOneOn && (
        <li className={row}>
          <span className="flex flex-col">
            <span>This browser</span>
            <span className="text-sm text-ink-muted">Reminders are off here</span>
          </span>
          <Link href="/reminders" className={link}>
            Turn on
          </Link>
        </li>
      )}
      {devices.length > 0 && (
        <li className="flex flex-col items-start gap-1 py-3">
          <button type="button" onClick={sendTest} disabled={pending} className={link}>
            Send a test reminder
          </button>
          <p aria-live="polite" className="text-sm text-ink-muted">
            {testResult}
          </p>
        </li>
      )}
    </ul>
  );
}
