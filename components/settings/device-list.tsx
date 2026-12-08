"use client";

import Link from "next/link";
import { useEffect, useState, useTransition } from "react";
import { removePushDevice } from "@/actions/push";
import { currentSubscription } from "@/lib/push-client";

export type DeviceRow = { id: string; label: string; added: string; endpoint: string };

const row = "flex min-h-14 items-center justify-between gap-4 border-b border-border py-3 last:border-b-0";
const link = "flex min-h-11 items-center font-bold text-primary underline underline-offset-4";

/** Devices with reminders on. "This browser" is matched by endpoint, which only the browser knows. */
export function DeviceList({ devices }: { devices: DeviceRow[] }) {
  const [thisEndpoint, setThisEndpoint] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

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
    </ul>
  );
}
