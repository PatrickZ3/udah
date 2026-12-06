import Link from "next/link";
import { formatTime, medLabel } from "@/lib/format";
import type { DoseItem } from "@/lib/schedule/items";

/**
 * Doses a medication would have had on a day before the user started tracking it. Not counted
 * (never "missed"); each opens the dose sheet, which asks whether to count from this day.
 * `linkPrefix` ends in "?" or "&", e.g. "/?date=2026-12-01&".
 */
export function BeforeStartList({ items, tz, linkPrefix }: { items: DoseItem[]; tz: string; linkPrefix: string }) {
  if (items.length === 0) return null;
  return (
    <section aria-labelledby="before-start" className="flex flex-col gap-3">
      <div className="flex flex-col gap-1">
        <h2 id="before-start" className="font-bold tracking-wide text-ink-muted uppercase">
          Before you started tracking
        </h2>
        <p className="text-ink-muted">Not counted unless you log them.</p>
      </div>
      <ul className="flex flex-col divide-y divide-border rounded-card border border-dashed border-border">
        {items.map((i) => (
          <li key={i.id} className="flex items-center justify-between gap-3 px-4 py-2">
            <span className="flex min-w-0 flex-col">
              <span className="font-bold">{medLabel(i.medication)}</span>
              <span className="text-ink-muted">{formatTime(i.scheduledFor, tz)}</span>
            </span>
            <Link
              href={`${linkPrefix}dose=${i.id}&when=scheduled`}
              scroll={false}
              className="flex min-h-11 items-center px-2 font-bold text-primary underline underline-offset-4"
              aria-label={`Log ${medLabel(i.medication)} at ${formatTime(i.scheduledFor, tz)}`}
            >
              Log
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
