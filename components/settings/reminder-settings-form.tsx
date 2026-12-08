"use client";

import { useActionState, useState } from "react";
import { saveReminderSettings, type SettingsFormState } from "@/actions/settings";
import { Button } from "@/components/ui/button";
import { FOLLOWUP_MINUTES, MISSED_AFTER_MINUTES } from "@/lib/validation/settings";

type Props = { followupAfterMin: number; missedAfterMin: number; quietHoursStart: string | null; quietHoursEnd: string | null };

const card = "flex flex-col rounded-card border border-border bg-surface px-5";
const rowClass = "flex min-h-16 items-center justify-between gap-4 border-b border-border py-3 last:border-b-0";
const select = "h-12 rounded-control border border-input bg-surface px-3 text-base focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none";
const sectionLabel = "text-sm font-bold tracking-wide text-ink-muted uppercase";
const minutes = (m: number) => (m < 60 ? `${m} min` : m === 60 ? "1 hour" : `${m / 60} hours`);

/** Follow-up, quiet hours and missed-after, saved together. */
export function ReminderSettingsForm(props: Props) {
  const [state, action, pending] = useActionState<SettingsFormState, FormData>(saveReminderSettings, {});
  const [quiet, setQuiet] = useState(props.quietHoursStart !== null);

  return (
    <form action={action} className="flex flex-col gap-[18px]" aria-describedby={state.error ? "settings-error" : undefined}>
      <div className={card}>
        <div className={rowClass}>
          <label htmlFor="followupAfterMin">Follow-up if I don&apos;t log a dose, after</label>
          <select id="followupAfterMin" name="followupAfterMin" defaultValue={props.followupAfterMin} className={select}>
            {FOLLOWUP_MINUTES.map((m) => (
              <option key={m} value={m}>
                {minutes(m)}
              </option>
            ))}
          </select>
        </div>
        <div className="flex flex-col gap-3 py-3">
          <label className="flex min-h-11 items-center justify-between gap-4">
            <span className="flex flex-col">
              <span>Quiet hours</span>
              <span className="text-sm text-ink-muted">No follow-ups or snooze pings. Dose reminders still come.</span>
            </span>
            <input type="checkbox" checked={quiet} onChange={(e) => setQuiet(e.target.checked)} className="size-6 shrink-0 accent-primary" />
          </label>
          <input type="hidden" name="quietHours" value={quiet ? "on" : "off"} />
          {quiet && (
            <div className="flex flex-wrap items-center gap-3">
              <label className="flex items-center gap-2">
                From
                <input type="time" name="quietHoursStart" required defaultValue={props.quietHoursStart?.slice(0, 5) ?? "22:00"} className={select} />
              </label>
              <label className="flex items-center gap-2">
                to
                <input type="time" name="quietHoursEnd" required defaultValue={props.quietHoursEnd?.slice(0, 5) ?? "07:00"} className={select} />
              </label>
            </div>
          )}
        </div>
      </div>

      <h2 className={sectionLabel}>Doses</h2>
      <div className={card}>
        <div className={rowClass}>
          <label htmlFor="missedAfterMin">Count as missed after</label>
          <select id="missedAfterMin" name="missedAfterMin" defaultValue={props.missedAfterMin} className={select}>
            {MISSED_AFTER_MINUTES.map((m) => (
              <option key={m} value={m}>
                {minutes(m)}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : "Save reminder settings"}
        </Button>
        <p aria-live="polite" className={state.error ? "text-destructive" : "text-ink-muted"} id={state.error ? "settings-error" : undefined}>
          {state.error ?? (state.saved && !pending ? "Saved." : "")}
        </p>
      </div>
    </form>
  );
}
