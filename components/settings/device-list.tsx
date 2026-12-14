"use client";

import { Send } from "lucide-react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useTransition } from "react";
import { removePushDevice, sendTestReminder } from "@/actions/push";
import { currentSubscription } from "@/lib/push-client";

export type DeviceRow = { id: string; label: string; added: string; endpoint: string };

const row = "flex min-h-14 items-center justify-between gap-4 border-b border-border py-3 last:border-b-0";

/** iOS-style switch: a 44 px tap target around a 52×32 track. The state is also in words in the row. */
function Switch({ on, label, onChange, disabled }: { on: boolean; label: string; onChange: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      onClick={onChange}
      disabled={disabled}
      className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-full focus-visible:outline-3 focus-visible:outline-ring disabled:opacity-60"
    >
      <span className={`relative h-8 w-13 rounded-full transition-colors ${on ? "bg-primary" : "bg-border-strong"}`}>
        <span className={`absolute top-1 size-6 rounded-full bg-white shadow-sm transition-[left] motion-reduce:transition-none ${on ? "left-6" : "left-1"}`} />
      </span>
    </button>
  );
}

/** Devices with reminders on. "This browser" is matched by endpoint, which only the browser knows. */
export function DeviceList({ devices }: { devices: DeviceRow[] }) {
  const [thisEndpoint, setThisEndpoint] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();
  const [testResult, setTestResult] = useState("");
  const router = useRouter();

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
            <span className="text-sm text-ink-muted">{d.endpoint === thisEndpoint ? "This browser" : `Added ${d.added}`} · On</span>
          </span>
          {/* Off removes the device; another device can only be turned back on from that device. */}
          <Switch on label={`Reminders on ${d.label}`} onChange={() => remove(d)} disabled={pending} />
        </li>
      ))}
      {!thisOneOn && (
        <li className={row}>
          <span className="flex flex-col">
            <span>This browser</span>
            <span className="text-sm text-ink-muted">Off</span>
          </span>
          {/* Turning on needs the permission prompt and the iPhone steps, which live on /reminders. */}
          <Switch on={false} label="Reminders on this browser" onChange={() => router.push("/reminders")} />
        </li>
      )}
      {devices.length > 0 && (
        <li className="flex flex-col gap-2 pt-4">
          <button
            type="button"
            onClick={sendTest}
            disabled={pending}
            className="flex min-h-12 items-center justify-center gap-2 rounded-control bg-primary-tint px-4 font-bold text-primary hover:bg-primary-soft focus-visible:outline-3 focus-visible:outline-ring disabled:opacity-60"
          >
            <Send className="size-5" aria-hidden="true" />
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
