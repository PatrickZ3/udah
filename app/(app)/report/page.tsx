import { Download } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { PrintButton, ReportIncludeOptions } from "@/components/report-controls";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { requireUser } from "@/lib/access";
import { percentTaken, type Tally } from "@/lib/adherence";
import { formatDay } from "@/lib/format";
import { loadReport } from "@/lib/report-load";
import {
  periodLabel,
  pickReportOptions,
  pickReportPeriod,
  REPORT_PRESETS,
  reportQuery,
  sideEffectLine,
  type ReportData,
  type ReportOptions,
  type ReportPeriod,
} from "@/lib/report";
import { localDateKey } from "@/lib/schedule/expand";
import { addDays } from "@/lib/schedule/items";
import { cn } from "@/lib/utils";

export const metadata = { title: "Doctor report · Udah?" };

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const card = "flex flex-col gap-4 rounded-card border border-border bg-surface p-5";

export default function ReportPage({ searchParams }: PageProps<"/report">) {
  return (
    <>
      <div className="flex flex-col gap-1 print:hidden">
        <h1>Doctor report</h1>
        <p className="text-lg text-ink-muted">A one-page summary to print or show at your appointment</p>
      </div>
      <Suspense fallback={<p className="text-ink-muted">Loading…</p>}>
        <Report searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Report({ searchParams }: { searchParams: PageProps<"/report">["searchParams"] }) {
  const user = await requireUser();
  const sp = await searchParams;
  const todayKey = localDateKey(new Date(), user.timezone);
  const params = { range: one(sp.range), from: one(sp.from), to: one(sp.to), effects: one(sp.effects), notes: one(sp.notes) };
  const picked = pickReportPeriod(params, todayKey);
  const options = pickReportOptions(params);
  const isCustom = "error" in picked || picked.period.preset === "custom";

  return (
    <>
      <PeriodTabs current={"error" in picked ? "custom" : picked.period.preset} todayKey={todayKey} options={options} />
      {isCustom && (
        <CustomPeriodForm
          from={params.from ?? addDays(todayKey, -29)}
          to={params.to ?? todayKey}
          todayKey={todayKey}
          options={options}
          error={"error" in picked ? picked.error : undefined}
        />
      )}
      {"period" in picked && <ReportBody user={user} period={picked.period} options={options} />}
    </>
  );
}

async function ReportBody({ user, period, options }: { user: { id: string; name: string; timezone: string }; period: ReportPeriod; options: ReportOptions }) {
  const data = await loadReport(user, period);
  if (!data) {
    return (
      <section className={card}>
        <p>The report fills in once you have a medication and a few days of doses.</p>
        <Link href="/medications?add=1" scroll={false} className={buttonVariants({ className: "w-full" })}>
          Add a medication
        </Link>
      </section>
    );
  }
  return (
    <>
      <ReportPreview name={user.name} period={period} options={options} data={data} timeZone={user.timezone} />
      <div className="flex flex-col gap-4 print:hidden">
        <ReportIncludeOptions />
        <div className="flex gap-3">
          {/* A plain link: the browser downloads the file the route sends. */}
          <a href={`/api/report/pdf?${reportQuery(period, options)}`} download className={buttonVariants({ className: "flex-1" })}>
            <Download aria-hidden="true" />
            Download PDF
          </a>
          <PrintButton />
        </div>
        <p className="text-ink-muted">The PDF is saved to this device only. Udah? never sends it anywhere.</p>
      </div>
    </>
  );
}

/** 30 / 90 days / Custom as links, so the period lives in the URL. Custom starts from the last 30 days. */
function PeriodTabs({ current, todayKey, options }: { current: ReportPeriod["preset"]; todayKey: string; options: ReportOptions }) {
  const tabs = [
    ...REPORT_PRESETS.map((p) => ({ key: p, label: `${p} days`, period: { preset: p, fromKey: "", toKey: "" } as ReportPeriod })),
    { key: "custom" as const, label: "Custom", period: { preset: "custom", fromKey: addDays(todayKey, -29), toKey: todayKey } as ReportPeriod },
  ];
  return (
    <nav aria-label="Report period" className="flex gap-1 rounded-card bg-surface-muted p-1 print:hidden">
      {tabs.map((t) => (
        <Link
          key={t.key}
          href={`/report?${reportQuery(t.period, options)}`}
          aria-current={t.key === current ? "true" : undefined}
          className={cn(
            "flex min-h-12 flex-1 items-center justify-center rounded-control text-lg text-ink-muted hover:text-ink focus-visible:outline-3 focus-visible:outline-ring",
            t.key === current && "bg-surface font-bold text-ink shadow-sm",
          )}
        >
          {t.label}
        </Link>
      ))}
    </nav>
  );
}

/** A GET form: submitting puts ?from=&to= in the URL, like the tabs. */
function CustomPeriodForm({ from, to, todayKey, options, error }: { from: string; to: string; todayKey: string; options: ReportOptions; error?: string }) {
  return (
    <form action="/report" className={cn(card, "print:hidden")}>
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-2">
          <Label htmlFor="report-from">From</Label>
          <Input id="report-from" name="from" type="date" defaultValue={from} max={todayKey} required aria-invalid={error ? true : undefined} aria-describedby={error ? "report-period-error" : undefined} />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="report-to">To</Label>
          <Input id="report-to" name="to" type="date" defaultValue={to} max={todayKey} required aria-invalid={error ? true : undefined} aria-describedby={error ? "report-period-error" : undefined} />
        </div>
      </div>
      {!options.sideEffects && <input type="hidden" name="effects" value="0" />}
      {!options.notes && <input type="hidden" name="notes" value="0" />}
      {error && (
        <p id="report-period-error" role="alert" className="font-bold text-destructive">
          {error}
        </p>
      )}
      <Button type="submit" variant="outline">
        Show this period
      </Button>
    </form>
  );
}

function takenLine({ taken, skipped, missed, total }: Tally) {
  return [`${taken} of ${total} doses`, skipped > 0 && `${skipped} skipped`, missed > 0 && `${missed} not logged`].filter(Boolean).join(" · ");
}

const sectionTitle = "text-base font-bold tracking-wide text-ink-muted uppercase";

/** What the PDF shows, on screen. Print uses this card (everything else is print:hidden). */
function ReportPreview({ name, period, options, data, timeZone }: { name: string; period: ReportPeriod; options: ReportOptions; data: ReportData; timeZone: string }) {
  const pct = percentTaken(data.total);
  return (
    <article aria-label="Report preview" className={cn(card, "gap-5 print:border-0 print:p-0")}>
      <header className="flex flex-wrap items-baseline justify-between gap-2 border-b border-border pb-4">
        <h2 className="text-xl font-bold">{name}</h2>
        <p className="text-ink-muted">{periodLabel(period)}</p>
      </header>

      {pct === null ? (
        <p>No doses were due in this period.</p>
      ) : (
        <div className="flex flex-wrap items-end gap-x-4 gap-y-1">
          <p className="text-5xl font-bold">{pct}%</p>
          <p className="text-ink-muted">
            recorded doses taken
            <br />
            {takenLine(data.total)}
          </p>
        </div>
      )}

      {data.medications.length > 0 && (
        <section aria-labelledby="report-meds" className="flex flex-col gap-2">
          <h3 id="report-meds" className={sectionTitle}>
            Medications
          </h3>
          <ul className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-4 gap-y-2 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
            {data.medications.map((m) => (
              <li key={m.id} className="col-span-2 grid grid-cols-subgrid sm:col-span-3">
                <span>{m.name}</span>
                <span className="col-start-1 text-ink-muted sm:col-start-2">{m.when}</span>
                <span className="col-start-2 row-start-1 text-right font-bold sm:col-start-3">
                  {percentTaken(m)}%<span className="sr-only">, {m.taken} of {m.total} taken</span>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {data.skipReasons.length > 0 && (
        <section aria-labelledby="report-reasons" className="flex flex-col gap-2">
          <h3 id="report-reasons" className={sectionTitle}>
            Reasons given for skipped doses
          </h3>
          <p>{data.skipReasons.map((r) => `${r.name} ${r.count}`).join(" · ")}</p>
        </section>
      )}

      {options.sideEffects && data.sideEffects.length > 0 && (
        <section aria-labelledby="report-effects" className="flex flex-col gap-2">
          <h3 id="report-effects" className={sectionTitle}>
            Side effects reported
          </h3>
          <ul className="flex flex-col gap-1">
            {data.sideEffects.map((e) => (
              <li key={`${e.name}|${e.medication}`}>{sideEffectLine(e)}</li>
            ))}
          </ul>
        </section>
      )}

      {options.notes && data.notes.length > 0 && (
        <section aria-labelledby="report-notes" className="flex flex-col gap-2">
          <h3 id="report-notes" className={sectionTitle}>
            My notes for the doctor
          </h3>
          <ul className="flex flex-col gap-2">
            {data.notes.map((n) => (
              <li key={n.at.getTime() + n.medication}>
                <span className="text-ink-muted">
                  {formatDay(n.at, timeZone)}, {n.medication}:
                </span>{" "}
                {n.text}
              </li>
            ))}
          </ul>
        </section>
      )}

      <p className="border-t border-border pt-4 text-ink-muted">Self-reported in Udah? Not a medical record.</p>
    </article>
  );
}
