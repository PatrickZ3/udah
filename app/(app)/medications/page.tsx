import { Plus } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { Cek, type CekMood } from "@/components/Cek";
import { CekSays } from "@/components/cek-says";
import { QueryModals } from "@/components/query-modals";
import { buttonVariants } from "@/components/ui/button";
import { requireUser } from "@/lib/access";
import { describeSchedules, formatQuantity, formatTimeOfDay, medLabel } from "@/lib/format";
import { activeSchedules, getSettings, getUnitsLeft, listMedications, type MedicationWithSchedules } from "@/lib/queries";
import { localDateKey } from "@/lib/schedule/expand";
import { supplyStatus, type SupplyStatus } from "@/lib/supply";
import { Loading } from "@/components/loading";

export const metadata = { title: "My medications · Udah?" };

export default function MedicationsPage({ searchParams }: PageProps<"/medications">) {
  return (
    <>
      <header className="flex items-center justify-between gap-4">
        <h1>My medications</h1>
        <Link href="/medications?add=1" scroll={false} className={buttonVariants({ size: "lg", className: "!rounded-full" })}>
          <Plus aria-hidden="true" /> Add
        </Link>
      </header>
      <Suspense fallback={<Loading />}>
        <MedicationList />
      </Suspense>
      <Suspense fallback={null}>
        <QueryModals searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function MedicationList() {
  const user = await requireUser();
  const [settings, meds, archived] = await Promise.all([
    getSettings(user.id),
    listMedications(user.id),
    listMedications(user.id, { archived: true }),
  ]);
  const unitsLeft = await getUnitsLeft(user.id, meds);
  const todayKey = localDateKey(new Date(), user.timezone);
  const supplies = new Map(meds.map((m) => [m.id, supplyStatus(unitsLeft.get(m.id) ?? null, activeSchedules(m, todayKey), settings.refillAlertDays)]));

  return (
    <>
      {meds.length === 0 ? (
        <section className="flex items-center gap-4 rounded-card border border-border bg-surface p-5">
          <Cek mood="hello" size={72} />
          <p>No medications yet. Add one to start tracking.</p>
        </section>
      ) : (
        <>
        <SupplySummary meds={meds} supplies={supplies} />
        <section aria-labelledby="scheduled-h" className="flex flex-col gap-3">
          <h2 id="scheduled-h" className="font-bold tracking-wide text-ink-muted uppercase">
            Scheduled · {meds.length}
          </h2>
          <ul className="grid gap-[18px] md:grid-cols-2">
            {meds.map((m) => (
              <MedicationCard
                key={m.id}
                med={m}
                todayKey={todayKey}
                supply={supplies.get(m.id)!}
              />
            ))}
          </ul>
        </section>
        </>
      )}

      {archived.length > 0 && (
        <details className="rounded-card border border-border bg-surface p-4">
          <summary className="min-h-11 cursor-pointer content-center font-bold">Stopped · {archived.length}</summary>
          <ul className="mt-2 flex flex-col">
            {archived.map((m) => (
              <li key={m.id}>
                <Link href={`/medications?med=${m.id}`} scroll={false} className="inline-flex min-h-11 items-center text-primary underline underline-offset-4">
                  {medLabel(m)}
                </Link>
              </li>
            ))}
          </ul>
        </details>
      )}
    </>
  );
}

/** Cek's one-line supply check for the whole list: one mood, always with words. */
function SupplySummary({ meds, supplies }: { meds: MedicationWithSchedules[]; supplies: Map<string, SupplyStatus> }) {
  const low = meds.filter((m) => supplies.get(m.id)?.refill);
  const untracked = meds.filter((m) => supplies.get(m.id)?.units === null).length;
  const count = `${meds.length} ${meds.length === 1 ? "medication" : "medications"}`;
  let mood: CekMood = "taken";
  let text = `Semua beres! ${count}, all stocked up.`;
  if (low.length > 0) {
    mood = "udah";
    text = `Cek, cek! ${low.map((m) => m.name).join(" and ")} ${low.length === 1 ? "is" : "are"} running low. Refill soon?`;
  } else if (untracked > 0) {
    mood = "hello";
    text = `${count}. Count what you have on ${untracked === 1 ? "one more" : `${untracked} more`} to get refill reminders.`;
  }
  return (
    <div className="flex flex-col gap-1 md:max-w-2xl">
      <CekSays mood={mood}>{text}</CekSays>
      {low.length > 0 && (
        <Link href="/medications?pharmacies=1" scroll={false} className="inline-flex min-h-11 items-center self-end font-bold text-primary underline underline-offset-4">
          Pharmacies near you
        </Link>
      )}
    </div>
  );
}

function MedicationCard({ med, todayKey, supply }: { med: MedicationWithSchedules; todayKey: string; supply: SupplyStatus }) {
  const rules = activeSchedules(med, todayKey);
  const times = rules[0]?.kind === "interval" ? describeSchedules(rules) : rules.map((r) => formatTimeOfDay(r.timeOfDay)).join(" · ");
  const fraction = supply.units !== null && med.supplyCount ? Math.min(1, Math.max(0, supply.units / med.supplyCount)) : null;

  return (
    <li className="flex flex-col gap-3 rounded-card border border-border bg-surface p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col">
          <h3 className="text-[17px] font-bold">{medLabel(med)}</h3>
          {med.instructions && <p className="text-ink-muted">{med.instructions}</p>}
        </div>
        <p className="text-right text-ink-muted">{times || "No schedule"}</p>
      </div>

      {supply.units !== null && (
        <div className="flex flex-col gap-2">
          {fraction !== null && (
            <div className="h-2 overflow-hidden rounded-full bg-surface-muted" aria-hidden="true">
              <div className={`h-full rounded-full ${supply.refill ? "bg-missed" : "bg-primary"}`} style={{ width: `${fraction * 100}%` }} />
            </div>
          )}
          <p className={`font-bold ${supply.refill ? "text-warning-ink" : "text-ink-soft"}`}>
            {formatQuantity(supply.units, med.unit)}
            {supply.refill ? " · refill soon" : supply.days !== null && ` · ~${supply.days} ${supply.days === 1 ? "day" : "days"}`}
          </p>
        </div>
      )}

      <Link href={`/medications?med=${med.id}`} scroll={false} className="inline-flex min-h-11 items-center self-start text-primary underline underline-offset-4">
        View history and details<span className="sr-only">: {medLabel(med)}</span>
      </Link>
    </li>
  );
}
