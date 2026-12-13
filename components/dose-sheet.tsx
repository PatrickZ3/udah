"use client";

import { useTransition } from "react";
import { clearDose, snoozeDose } from "@/actions/doses";
import { LogDoseForm } from "@/components/log-dose-form";
import { PillTile } from "@/components/pill-tile";
import { StatusBadge } from "@/components/status-badge";
import { Button } from "@/components/ui/button";
import { useDoseFeedback } from "@/hooks/use-take-dose";
import { useUrlModal } from "@/hooks/use-url-modal";
import type { DoseView } from "@/lib/dose-view";
import { formatDay, formatQuantity, formatTime, localDateKeyOf, medLabel } from "@/lib/format";
import { SNOOZE_MINUTES } from "@/lib/validation/dose";

const PRESET_PARAMS = ["status", "when"];

/** The dose modal's content and behaviour. `view` is plain data from loadDoseView. */
export function DoseSheet({ view }: { view: DoseView | null }) {
  const { close } = useUrlModal("dose", PRESET_PARAMS);
  const { celebrateTaken, showToast } = useDoseFeedback(view?.soundEnabled ?? false);
  const [pending, startTransition] = useTransition();

  if (!view) {
    return <p>This dose couldn&apos;t be found. It may belong to a schedule that changed.</p>;
  }
  const tz = view.timeZone;
  const id = view.occurrenceId;
  const sameDay = localDateKeyOf(view.scheduledFor, tz) === localDateKeyOf(new Date(), tz);

  // `work` returning false means the server refused (a stale sheet): say so instead of the message.
  const run = (work: () => Promise<unknown>, message: string) =>
    startTransition(async () => {
      const ok = (await work()) !== false;
      showToast(ok ? message : "This dose was logged or isn't due yet. Nothing was snoozed.");
      close();
    });

  return (
    <>
      <section className="flex items-center gap-4 rounded-card border border-border bg-surface p-4">
        <PillTile size="lg" />
        <div className="flex min-w-0 flex-col gap-1">
          <p className="text-xl font-bold">{medLabel(view.medication)}</p>
          <p className="text-ink-muted">
            Scheduled {sameDay ? "" : `${formatDay(view.scheduledFor, tz)}, `}
            {formatTime(view.scheduledFor, tz)} · {formatQuantity(view.quantity, view.medication.unit)}
          </p>
          {view.medication.instructions && <p className="break-words">Directions: {view.medication.instructions}</p>}
          <p className="flex flex-wrap items-center gap-2">
            {view.startedOn && !view.event ? (
              <span className="text-ink-muted">Before you started tracking · not counted</span>
            ) : (
              <StatusBadge status={view.status} detail={view.event?.takenAt ? formatTime(view.event.takenAt, tz) : (view.event?.skipReason ?? undefined)} />
            )}
            {view.snoozedUntil && <span className="text-ink-muted">· snoozed until {formatTime(view.snoozedUntil, tz)}</span>}
          </p>
        </div>
      </section>

      {view.canLog ? (
        <LogDoseForm
          occurrenceId={id}
          {...view.form}
          moveStart={view.startedOn ? { startedOn: formatDay(view.startedOn, tz), thisDay: formatDay(view.scheduledFor, tz) } : undefined}
          onSaved={(saved) => {
            if (saved.status === "taken" && saved.wasNew) celebrateTaken(id);
            else showToast("Saved");
            close();
          }}
        />
      ) : (
        <p className="rounded-card border border-border bg-surface p-4">
          You can log this dose from {formatTime(new Date(view.scheduledFor.getTime() - 3_600_000), tz)}, 1 hour before it&apos;s due.
        </p>
      )}

      {view.canSnooze && (
        <section className="flex flex-col gap-3">
          <h3 className="text-lg font-bold">Not yet? Snooze</h3>
          <p className="text-ink-muted">The dose stays not logged; you&apos;ll get one reminder later.</p>
          <div className="grid grid-cols-3 gap-2">
            {SNOOZE_MINUTES.map((m) => {
              const label = m === 60 ? "1 hour" : `${m} min`;
              return (
                <Button key={m} type="button" variant="soft" disabled={pending} onClick={() => run(() => snoozeDose(id, m), `Snoozed for ${label}`)}>
                  {label}
                </Button>
              );
            })}
          </div>
        </section>
      )}

      {view.event && (
        <Button type="button" variant="link" className="self-start px-0" disabled={pending} onClick={() => run(() => clearDose(id), "Record removed. The dose is not logged.")}>
          Remove this record (mark as not logged)
        </Button>
      )}
    </>
  );
}
