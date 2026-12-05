import { CircleAlert, Ellipsis, Plus } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { Cek, type CekMood } from "@/components/Cek";
import { CekSays } from "@/components/cek-says";
import { LiveStatus, MarkTakenButton } from "@/components/dose-controls";
import { QueryModals } from "@/components/query-modals";
import { PillTile } from "@/components/pill-tile";
import { buttonVariants } from "@/components/ui/button";
import { requireUser } from "@/lib/access";
import { formatDay, formatLongDay, formatQuantity, formatTime, localHour, medLabel, partOfDay } from "@/lib/format";
import { activeSchedules, getActiveSnoozes, getDoseEvents, getSettings, getUnitsLeft, listMedications } from "@/lib/queries";
import { localDateKey, localDayStart } from "@/lib/schedule/expand";
import { buildDoseItems, nextDoseSlot, type DoseItem } from "@/lib/schedule/items";
import { canLogAt } from "@/lib/schedule/status";
import { supplyStatus } from "@/lib/supply";

export const metadata = { title: "Today · Udah?" };

export default function TodayPage({ searchParams }: PageProps<"/">) {
  return (
    <>
      <Suspense fallback={<p className="text-ink-muted">Loading today…</p>}>
        <Today />
      </Suspense>
      {/* URL-driven modals: /?dose=<occurrenceId> (also the notification deep link), /?refill=<medId>, /?add=1. */}
      <Suspense fallback={null}>
        <QueryModals searchParams={searchParams} />
      </Suspense>
    </>
  );
}

const doseHref = (id: string, preset = "") => `/?dose=${id}${preset}`;

const greeting = (hour: number) => (hour >= 5 && hour < 12 ? "Good morning" : hour >= 12 && hour < 17 ? "Good afternoon" : "Good evening");
const isLogged = (i: DoseItem) => i.status === "taken" || i.status === "skipped";
const card = "rounded-card border border-border bg-surface";

async function Today() {
  const user = await requireUser();
  const tz = user.timezone;
  const now = new Date();
  const [settings, meds] = await Promise.all([getSettings(user.id), listMedications(user.id)]);

  const yesterday = localDayStart(now, tz, -1);
  const today = localDayStart(now, tz);
  const tomorrow = localDayStart(now, tz, 1);
  const scheduleIds = meds.flatMap((m) => m.schedules.map((s) => s.id));
  const [events, snoozes, unitsLeft] = await Promise.all([
    getDoseEvents(user.id, yesterday, tomorrow, scheduleIds),
    getActiveSnoozes(user.id, now),
    getUnitsLeft(user.id, meds),
  ]);

  const items = buildDoseItems({ meds, events, snoozes, from: yesterday, to: tomorrow, timeZone: tz, now, missedAfterMin: settings.missedAfterMin });
  const todays = items.filter((i) => i.scheduledFor >= today);
  const fromYesterday = items.filter((i) => i.scheduledFor < today && !isLogged(i));
  const todayKey = localDateKey(now, tz);
  const lowSupply = meds
    .map((m) => ({ med: m, supply: supplyStatus(unitsLeft.get(m.id) ?? null, activeSchedules(m, todayKey), settings.refillAlertDays) }))
    .filter((x) => x.supply.refill);

  const firstName = user.name.split(" ")[0];
  const initials = (user.name.match(/\p{L}+/gu) ?? ["?"])
    .map((w) => w[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  return (
    <>
      <header className="flex items-start justify-between gap-4">
        <div className="flex flex-col gap-1">
          <p className="text-ink-muted">{formatLongDay(now, tz)}</p>
          <h1>
            {greeting(localHour(now, tz))}, {firstName}
          </h1>
        </div>
        <span aria-hidden="true" className="flex size-11 shrink-0 items-center justify-center rounded-full bg-primary-tint font-bold text-primary md:hidden">
          {initials}
        </span>
        <Link href="/?add=1" scroll={false} className={buttonVariants({ size: "lg", className: "hidden !rounded-full md:inline-flex" })}>
          <Plus aria-hidden="true" /> Add medication
        </Link>
      </header>

      {meds.length === 0 ? (
        <section className={`${card} flex flex-col items-start gap-4 p-6`}>
          <Cek mood="hello" />
          <h2 className="text-xl font-bold">Hi! Let&apos;s add your first medication.</h2>
          <p>Add what you take and when. Udah? will show your doses here each day.</p>
          <Link href="/?add=1" scroll={false} className={buttonVariants()}>
            <Plus aria-hidden="true" /> Add medication
          </Link>
        </section>
      ) : (
        <div className="flex flex-col gap-[18px] lg:grid lg:grid-cols-[minmax(0,2fr)_minmax(20rem,1fr)] lg:items-start lg:gap-8">
          {/* ≈ 2/3 + 1/3, but the right column never drops below 20rem, so its cards stay readable at 1024px. */}
          <aside data-testid="today-aside" className="flex flex-col gap-[18px] lg:sticky lg:top-10 lg:col-start-2 lg:row-start-1">
            <CekBubble items={todays} tz={tz} now={now} />
            <ProgressCard items={todays} />
            <NextDoseCard items={todays} tz={tz} />
            {lowSupply.map(({ med, supply }) => (
              <section key={med.id} className="flex items-center gap-3 rounded-card border border-warning-border bg-warning-bg p-4 text-warning-ink">
                <CircleAlert className="size-6 shrink-0" aria-hidden="true" />
                <div className="flex flex-1 flex-col">
                  <p className="font-bold text-warning-ink-strong">
                    {med.name}: {supply.days} {supply.days === 1 ? "day" : "days"} left
                  </p>
                  <p>Refill before {formatDay(new Date(now.getTime() + (supply.days ?? 0) * 86_400_000), tz)}</p>
                  {/* Desktop: the narrow right column puts the link under the text instead of beside it. */}
                  <RefillLink medId={med.id} name={med.name} className="hidden self-start lg:flex lg:px-0" />
                </div>
                <RefillLink medId={med.id} name={med.name} className="flex lg:hidden" />
              </section>
            ))}
          </aside>

          {/* @container: dose cards lay out by their own width (row when wide enough), not the viewport. */}
          <div data-testid="today-list" className="@container flex flex-col gap-[18px] lg:col-start-1 lg:row-start-1">
            {fromYesterday.length > 0 && <YesterdayCheckIn items={fromYesterday} tz={tz} />}
            <TodaySlots items={todays} tz={tz} now={now} soundEnabled={settings.soundEnabled} />
          </div>
        </div>
      )}
    </>
  );
}

/** Cek's one line for the day (phone only, as in the mockups). Generic: no drug names. */
function CekBubble({ items, tz, now }: { items: DoseItem[]; tz: string; now: Date }) {
  const due = items.find((i) => !isLogged(i) && i.scheduledFor <= now);
  const next = items.find((i) => i.status === "upcoming");
  let mood: CekMood = "sleepy";
  let text = "Nothing scheduled today. Rest easy.";
  if (due) {
    mood = "udah";
    text = `Cek, cek! Udah? Your ${formatTime(due.scheduledFor, tz)} medications are due.`;
  } else if (items.length > 0 && items.every(isLogged)) {
    mood = "taken";
    text = "Semua beres! Every dose is done today.";
  } else if (next) {
    mood = "hello";
    text = `All caught up. Next up: your ${formatTime(next.scheduledFor, tz)} medications.`;
  }
  return (
    <CekSays mood={mood} className="md:hidden">
      {text}
    </CekSays>
  );
}

function ProgressCard({ items }: { items: DoseItem[] }) {
  if (items.length === 0) return null;
  const logged = items.filter(isLogged).length;
  const left = items.length - logged;
  const r = 34;
  const c = 2 * Math.PI * r;
  return (
    <section className={`${card} flex items-center gap-5 p-5`}>
      <div className="relative size-20 shrink-0">
        <svg viewBox="0 0 80 80" className="size-20 -rotate-90" aria-hidden="true">
          <circle cx="40" cy="40" r={r} fill="none" stroke="var(--surface-muted)" strokeWidth="8" />
          {logged > 0 && (
            <circle cx="40" cy="40" r={r} fill="none" stroke="var(--brand)" strokeWidth="8" strokeLinecap="round" strokeDasharray={`${(logged / items.length) * c} ${c}`} />
          )}
        </svg>
        <span className="absolute inset-0 flex items-center justify-center text-lg font-bold">
          {logged}/{items.length}
        </span>
      </div>
      <div className="flex flex-col gap-1">
        <h2 className="text-xl font-bold">{left === 0 ? "All done today" : `${left} ${left === 1 ? "dose" : "doses"} left today`}</h2>
        <p className="text-ink-muted">
          {logged} of {items.length} recorded
        </p>
      </div>
    </section>
  );
}

function RefillLink({ medId, name, className }: { medId: string; name: string; className: string }) {
  return (
    <Link
      href={`/?refill=${medId}`}
      scroll={false}
      className={`${className} min-h-11 items-center px-1 font-bold text-warning-ink-strong underline underline-offset-4`}
      aria-label={`Refill ${name}`}
    >
      Refill
    </Link>
  );
}

/** Desktop only: the next time something is due, and what. Hidden below 1024px. */
function NextDoseCard({ items, tz }: { items: DoseItem[]; tz: string }) {
  if (items.length === 0) return null;
  const slot = nextDoseSlot(items);
  return (
    <section aria-labelledby="next-dose-h" className={`${card} hidden flex-col gap-2 p-5 lg:flex`}>
      <h2 id="next-dose-h" className="font-bold tracking-wide text-ink-muted uppercase">
        {slot?.dueNow ? "Due now" : "Next dose"}
      </h2>
      {slot ? (
        <>
          <p className="text-xl font-bold">{formatTime(slot.at, tz)}</p>
          <ul className="flex flex-col gap-1">
            {slot.items.map((i) => (
              <li key={i.id}>
                {medLabel(i.medication)} <span className="text-ink-muted">· {formatQuantity(i.quantity, i.medication.unit)}</span>
              </li>
            ))}
          </ul>
        </>
      ) : (
        <p>Nothing else due today.</p>
      )}
    </section>
  );
}

/** The mockup's missed-dose check-in: either answer is fine, it keeps the record honest. */
function YesterdayCheckIn({ items, tz }: { items: DoseItem[]; tz: string }) {
  return (
    <section className={`${card} flex flex-col gap-4 p-5`} aria-labelledby="yesterday-h">
      <h2 id="yesterday-h" className="text-lg font-bold">
        {items.length === 1 ? "A dose from yesterday wasn't logged. Did you take it?" : `${items.length} doses from yesterday weren't logged. Did you take them?`}
      </h2>
      <ul className="flex flex-col gap-4">
        {items.map((i) => (
          <li key={i.id} className="flex flex-col gap-2">
            <p>
              <strong>{medLabel(i.medication)}</strong> · yesterday {formatTime(i.scheduledFor, tz)}
            </p>
            <div className="grid grid-cols-2 gap-2">
              <Link href={doseHref(i.id, "&when=scheduled")} scroll={false} className={buttonVariants()}>
                I took it
              </Link>
              <Link href={doseHref(i.id, "&status=skipped")} scroll={false} className={buttonVariants({ variant: "outline" })}>
                I missed it
              </Link>
            </div>
          </li>
        ))}
      </ul>
      <p className="text-sm text-ink-muted">Either answer is fine. It just keeps your report honest.</p>
    </section>
  );
}

function TodaySlots({ items, tz, now, soundEnabled }: { items: DoseItem[]; tz: string; now: Date; soundEnabled: boolean }) {
  if (items.length === 0) {
    return <p className={`${card} p-5`}>Nothing scheduled for today.</p>;
  }
  const slots = Map.groupBy(items, (i) => i.scheduledFor.getTime());
  return (
    <>
      {[...slots].map(([t, slotItems]) => {
        const at = new Date(t);
        const dueNow = slotItems.some((i) => !isLogged(i) && i.scheduledFor <= now && i.status !== "missed");
        return (
          <section key={t} aria-labelledby={`slot-${t}`} className="flex flex-col gap-3">
            <h2 id={`slot-${t}`} className="font-bold tracking-wide text-ink-muted uppercase">
              {partOfDay(localHour(at, tz))} · {formatTime(at, tz)}
              {dueNow && " · Due now"}
            </h2>
            <ul className="flex flex-col gap-3">
              {slotItems.map((item) => (
                <DoseCard key={item.id} item={item} tz={tz} now={now} soundEnabled={soundEnabled} />
              ))}
            </ul>
          </section>
        );
      })}
    </>
  );
}

function DoseCard({ item, tz, now, soundEnabled }: { item: DoseItem; tz: string; now: Date; soundEnabled: boolean }) {
  const label = medLabel(item.medication);
  const logged = isLogged(item);
  const actionable = !logged && canLogAt(item.scheduledFor, now);
  const sub = [formatQuantity(item.quantity, item.medication.unit), item.medication.instructions].filter(Boolean).join(" · ");
  const detail = item.takenAt ? formatTime(item.takenAt, tz) : item.skipReason ? `· ${item.skipReason}` : undefined;

  return (
    // The name link stretches over the whole card (after:inset-0), so tapping anywhere opens
    // the dose; the action buttons sit above it (relative z-10).
    <li className={`${card} relative flex flex-col gap-4 p-4 @2xl:flex-row @2xl:items-center`}>
      <div className="flex flex-1 items-center gap-4">
        <PillTile />
        <div className="flex min-w-0 flex-1 flex-col">
          <Link
            href={doseHref(item.id)}
            scroll={false}
            className="text-[17px] font-bold after:absolute after:inset-0 after:rounded-card focus-visible:outline-none focus-visible:after:ring-3 focus-visible:after:ring-ring/50"
          >
            {label}
          </Link>
          <p className="text-ink-muted">
            {sub}
            {item.snoozedUntil && ` · snoozed until ${formatTime(item.snoozedUntil, tz)}`}
          </p>
        </div>
        {(logged || !actionable || item.status === "missed") && <LiveStatus occurrenceId={item.id} status={item.status} detail={logged ? detail : undefined} />}
      </div>
      {actionable && (
        // Fixed columns so the buttons line up across cards; the card's p-4 keeps "…" off the edge.
        <div className="relative z-10 grid grid-cols-[2fr_1fr_auto] gap-2 @2xl:w-80 @2xl:shrink-0">
          <MarkTakenButton occurrenceId={item.id} label={label} soundEnabled={soundEnabled} />
          <Link href={doseHref(item.id, "&status=skipped")} scroll={false} className={buttonVariants({ variant: "outline" })} aria-label={`Skip ${label}`}>
            Skip
          </Link>
          <Link href={doseHref(item.id)} scroll={false} className={buttonVariants({ variant: "outline", size: "icon" })} aria-label={`More options for ${label}`}>
            <Ellipsis aria-hidden="true" />
          </Link>
        </div>
      )}
    </li>
  );
}
