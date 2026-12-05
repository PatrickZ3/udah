import { Check, CircleAlert, CircleDashed, Clock, SkipForward, type LucideIcon } from "lucide-react";
import type { DoseStatus } from "@/lib/schedule/status";

// Status is never colour alone: each one has an icon and a word.
const STATUS: Record<Exclude<DoseStatus, "taken">, { label: string; Icon: LucideIcon; className: string }> = {
  skipped: { label: "Skipped", Icon: SkipForward, className: "font-bold text-ink-soft" },
  upcoming: { label: "Upcoming", Icon: Clock, className: "text-ink-muted" },
  unconfirmed: { label: "Not logged yet", Icon: CircleDashed, className: "font-bold text-warning-ink" },
  missed: { label: "Missed", Icon: CircleAlert, className: "font-bold text-missed-strong" },
};

/** "✓ Taken 8:04", "Upcoming", "Missed"… `celebrate` plays the check fill + burst once. */
export function StatusBadge({ status, detail, celebrate = false }: { status: DoseStatus; detail?: string; celebrate?: boolean }) {
  if (status === "taken") {
    return (
      <span className="inline-flex items-center gap-2 font-bold whitespace-nowrap text-primary">
        <span className="relative flex size-6 items-center justify-center" aria-hidden="true">
          {celebrate && <span className="absolute inset-0 rounded-full bg-primary motion-safe:animate-burst motion-reduce:hidden" />}
          <span className={`flex size-6 items-center justify-center rounded-full bg-primary text-white ${celebrate ? "motion-safe:animate-check-pop" : ""}`}>
            <Check className="size-4" strokeWidth={3} />
          </span>
        </span>
        Taken{detail && ` ${detail}`}
      </span>
    );
  }
  const { label, Icon, className } = STATUS[status];
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap ${className}`}>
      <Icon className="size-5" aria-hidden="true" strokeWidth={2.5} />
      {label}
      {detail && ` ${detail}`}
    </span>
  );
}
