"use client";

import { FieldHint } from "@/components/field-hint";
import { useState, useTransition } from "react";
import { setTimezone } from "@/actions/settings";
import { Button } from "@/components/ui/button";

const link = "flex min-h-11 min-w-11 items-center justify-center font-bold text-primary underline underline-offset-4";

// Aliases like "UTC" aren't in the canonical list; keep the saved zone selectable.
const zoneList = (current: string) => {
  const zones = Intl.supportedValuesOf("timeZone");
  return zones.includes(current) ? zones : [current, ...zones];
};

/** "Time zone: America/Toronto · Edit" from the Settings mockup. */
export function TimezoneSetting({ timezone }: { timezone: string }) {
  const [editing, setEditing] = useState(false);
  const [error, setError] = useState(false);
  const [pending, startTransition] = useTransition();

  if (!editing) {
    return (
      <div className="flex items-center justify-between gap-4">
        <p className="text-ink-muted">Time zone: {timezone.replaceAll("_", " ")}</p>
        <button type="button" onClick={() => setEditing(true)} className={link} aria-label="Edit time zone">
          Edit
        </button>
      </div>
    );
  }

  return (
    <form
      className="flex flex-col gap-3"
      action={(fd) =>
        startTransition(async () => {
          const ok = await setTimezone(String(fd.get("timezone")));
          setError(!ok);
          if (ok) setEditing(false);
        })
      }
    >
      <label htmlFor="timezone" className="font-bold">
        Time zone
      </label>
      <FieldHint id="timezone-hint" hint="Your doses stay at the same clock times in the new time zone.">
      <select
        aria-describedby="timezone-hint"
        id="timezone"
        name="timezone"
        defaultValue={timezone}
        className="h-12 w-full min-w-0 rounded-control border border-input bg-surface px-3 text-base focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none"
      >
        {zoneList(timezone).map((tz) => (
          <option key={tz} value={tz}>
            {tz.replaceAll("_", " ")}
          </option>
        ))}
      </select>
      </FieldHint>
      {error && (
        <p role="alert" className="text-destructive">
          Couldn&apos;t save that time zone. Try again.
        </p>
      )}
      <div className="flex items-center gap-4">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save"}
        </Button>
        <button type="button" onClick={() => setEditing(false)} className={link}>
          Cancel
        </button>
      </div>
    </form>
  );
}
