"use client";

import { useState, useSyncExternalStore, useTransition } from "react";
import { setTimezone } from "@/actions/settings";
import { Button } from "@/components/ui/button";

const KEEP_KEY = "udah:timezone-kept"; // the device zone the user chose not to switch to
const noSubscribe = () => () => {};

// Storage can throw (Safari with all cookies blocked): then nothing is remembered, nothing crashes.
function keptZone(): string | null {
  try {
    return localStorage.getItem(KEEP_KEY);
  } catch {
    return null;
  }
}
function keepZone(zone: string) {
  try {
    localStorage.setItem(KEEP_KEY, zone);
  } catch {}
}

// Zones with the same offsets in winter and summer behave the same (e.g. the aliases
// Asia/Calcutta and Asia/Kolkata), so they don't need a banner.
const offsets = (tz: string) =>
  [0, 6].map((month) => new Date(Date.UTC(2026, month, 1)).toLocaleString("en-US", { timeZone: tz, timeZoneName: "longOffset" }).split(" ").pop()).join();

/** The device's zone when it should be offered, else null. A string, so the snapshot is stable. */
function zoneToOffer(timezone: string): string | null {
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  if (!zone || zone === timezone || offsets(zone) === offsets(timezone)) return null;
  return keptZone() === zone ? null : zone;
}

const pretty = (tz: string) => tz.replaceAll("_", " ");

/**
 * Decision #3: when this device's zone differs from the profile's, offer to switch.
 * Schedules follow the profile zone, so travelling would otherwise shift reminders silently.
 */
export function TimezoneBanner({ timezone }: { timezone: string }) {
  // The server can't see the device's zone: it renders nothing, the browser decides after hydration.
  const offered = useSyncExternalStore(noSubscribe, () => zoneToOffer(timezone), () => null);
  const [closed, setClosed] = useState(false);
  const [pending, startTransition] = useTransition();
  if (!offered || closed) return null;

  return (
    <section aria-label="Time zone" className="flex flex-col gap-3 rounded-card border border-warning-border bg-warning-bg p-4">
      <p>
        You&apos;re in a different time zone ({pretty(offered)}). Udah? is using {pretty(timezone)}. Update?
      </p>
      <div className="flex flex-wrap items-center gap-3">
        <Button disabled={pending} onClick={() => startTransition(async () => setClosed(await setTimezone(offered)))}>
          Use {pretty(offered)}
        </Button>
        <button
          type="button"
          onClick={() => {
            keepZone(offered);
            setClosed(true);
          }}
          className="min-h-11 px-2 font-bold text-warning-ink-strong underline underline-offset-4"
        >
          Keep {pretty(timezone)}
        </button>
      </div>
    </section>
  );
}
