/** Ring + "x of y recorded" card, used on Today (a day) and History (a month). */
export function ProgressCard({ recorded, total, title, sub }: { recorded: number; total: number; title: string; sub: string }) {
  if (total === 0) return null;
  const r = 34;
  const c = 2 * Math.PI * r;
  return (
    <section className="flex items-center gap-5 rounded-card border border-border bg-surface p-5">
      <div className="relative size-20 shrink-0">
        <svg viewBox="0 0 80 80" className="size-20 -rotate-90" aria-hidden="true">
          <circle cx="40" cy="40" r={r} fill="none" stroke="var(--surface-muted)" strokeWidth="8" />
          {recorded > 0 && (
            <circle cx="40" cy="40" r={r} fill="none" stroke="var(--brand)" strokeWidth="8" strokeLinecap="round" strokeDasharray={`${(recorded / total) * c} ${c}`} />
          )}
        </svg>
        <span className="absolute inset-0 flex items-center justify-center text-lg font-bold">
          {recorded}/{total}
        </span>
      </div>
      <div className="flex flex-col gap-1">
        <h2 className="text-xl font-bold">{title}</h2>
        {sub && <p className="text-ink-muted">{sub}</p>}
      </div>
    </section>
  );
}
