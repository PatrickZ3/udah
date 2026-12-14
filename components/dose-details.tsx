import { Activity, MessageSquareText } from "lucide-react";
import type { DoseItem } from "@/lib/schedule/items";

type Details = Pick<DoseItem, "sideEffects" | "note">;

export const hasDetails = (i: Details) => i.sideEffects.length > 0 || !!i.note;

/**
 * A logged dose's side effects (chips) and note, so a card shows what was added without opening it.
 * `panel` puts them on a grey panel with white chips (Today cards); otherwise grey chips (list rows).
 */
export function DoseDetails({ item, panel = false }: { item: Details; panel?: boolean }) {
  if (!hasDetails(item)) return null;
  return (
    <div className={`flex flex-col gap-2 text-sm ${panel ? "rounded-control bg-surface-muted px-3 py-2.5" : ""}`}>
      {item.sideEffects.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label="Side effects">
          {item.sideEffects.map((e) => (
            <li key={e.name} className={`flex items-center gap-1.5 rounded-lg px-2 py-1 ${panel ? "border border-border bg-surface" : "bg-surface-muted"}`}>
              <Activity className="size-3.5 shrink-0 text-ink-muted" aria-hidden="true" />
              {e.name} · {e.severity}
            </li>
          ))}
        </ul>
      )}
      {item.note && (
        <p className="flex items-start gap-2 text-ink-muted">
          <MessageSquareText className="mt-0.5 size-4 shrink-0" aria-hidden="true" />
          <span className="line-clamp-2 break-words">
            <span className="sr-only">Note: </span>
            {item.note}
          </span>
        </p>
      )}
    </div>
  );
}

/** One line for tight rows (History's day card): "∿ Dizzy · mild · 💬 Note". */
export function DetailsSummary({ item }: { item: Details }) {
  if (!hasDetails(item)) return null;
  return (
    <span className="flex flex-wrap items-center gap-x-1.5 text-sm text-ink-muted">
      {item.sideEffects.length > 0 && (
        <>
          <Activity className="size-3.5 shrink-0" aria-hidden="true" />
          {item.sideEffects.map((e) => `${e.name} · ${e.severity}`).join(", ")}
          {item.note && " ·"}
        </>
      )}
      {item.note && (
        <>
          <MessageSquareText className="size-3.5 shrink-0" aria-hidden="true" />
          Note
        </>
      )}
    </span>
  );
}
