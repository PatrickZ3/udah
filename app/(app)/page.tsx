import { CalendarDays, CircleAlert, Ellipsis, Plus } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { Cek, type CekMood } from "@/components/Cek";
import { BeforeStartList } from "@/components/before-start-list";
import { CekSays } from "@/components/cek-says";
import { LiveStatus, MarkTakenButton } from "@/components/dose-controls";
import { QueryModals } from "@/components/query-modals";
import { RemindersCard } from "@/components/reminders-card";
import { PillTile } from "@/components/pill-tile";
import { ProgressCard } from "@/components/progress-card";
import { WeekStrip, type StripDay } from "@/components/week-strip";
import { buttonVariants } from "@/components/ui/button";
import { requireUser } from "@/lib/access";
import { formatDay, formatLongDay, formatQuantity, formatTime, localHour, medLabel, partOfDay, recordedText } from "@/lib/format";
import { activeSchedules, getActiveSnoozes, getDoseEvents, getSettings, getUnitsLeft, listMedications } from "@/lib/queries";
import { dateKeyStart, localDateKey } from "@/lib/schedule/expand";
import { addDays, buildDoseItems, isRecorded, isUntracked, nextDoseSlot, pickDateKey, summariseDays, weekdayOf, type DaySummary, type DoseItem } from "@/lib/schedule/items";
import { canLogAt } from "@/lib/schedule/status";
import { supplyStatus } from "@/lib/supply";
import { Loading } from "@/components/loading";

export const metadata = { title: "Today · Udah?" };

export default function TodayPage({ searchParams }: PageProps<"/">) {
  return (
    <>
      <Suspense fallback={<Loading>Loading today…</Loading>}>
        <Today searchParams={searchParams} />
      </Suspense>
      {/* URL-driven modals: /?dose=<occurrenceId> (also the notification deep link), /?refill=<medId>, /?add=1.
          On a past day the date stays in the URL (/?date=…&dose=…), so closing returns to that day. */}
      <Suspense fallback={null}>
        <QueryModals searchParams={searchParams} />
      </Suspense>
    </>
  );
}

type Search = PageProps<"/">["searchParams"];
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
/** Today is plain "/"; any other day keeps ?date= in every link. */
const dayHref = (key: string, todayKey: string) => (key === todayKey ? "/" : `/?date=${key}`);
const doseHref = (prefix: string, id: string, preset = "") => `${prefix}dose=${id}${preset}`;
const utcFormat = (opts: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-US", { timeZone: "UTC", ...opts });
const shortWeekday = utcFormat({ weekday: "short" });
const longWeekday = utcFormat({ weekday: "long" });
const keyDate = (key: string) => new Date(`${key}T00:00:00Z`);

const greeting = (hour: number) => (hour >= 5 && hour < 12 ? "Good morning" : hour >= 12 && hour < 17 ? "Good afternoon" : "Good evening");
const card = "rounded-card border border-border bg-surface";

async function Today({ searchParams }: { searchParams: Search }) {
  const user = await requireUser();
  const tz = user.timezone;
  const now = new Date();
  const todayKey = localDateKey(now, tz);
  const dateKey = pickDateKey(one((await searchParams).date), todayKey);
  const isToday = dateKey === todayKey;
  const [settings, meds] = await Promise.all([getSettings(user.id), listMedications(user.id)]);

  // One window covers the week strip (Sun–Sat) and the day before the selected day ("From yesterday").
  const weekKey = addDays(dateKey, -weekdayOf(dateKey));
  const dayStart = dateKeyStart(dateKey, tz);
  const dayEnd = dateKeyStart(addDays(dateKey, 1), tz);
  const prevDayStart = dateKeyStart(addDays(dateKey, -1), tz);
  const weekStart = dateKeyStart(weekKey, tz);
  const from = prevDayStart < weekStart ? prevDayStart : weekStart;
  const to = dateKeyStart(addDays(weekKey, 7), tz);
  const scheduleIds = meds.flatMap((m) => m.schedules.map((s) => s.id));
  const [events, snoozes, unitsLeft] = await Promise.all([
    getDoseEvents(user.id, from, to, scheduleIds),
    getActiveSnoozes(user.id, now),
    getUnitsLeft(user.id, meds),
  ]);

  const all = buildDoseItems({ meds, events, snoozes, from, to, timeZone: tz, now, missedAfterMin: settings.missedAfterMin, includeBeforeStart: true });
  // Unlogged doses from before a medication's start are listed apart and never counted.
  const items = all.filter((i) => !isUntracked(i));
  const onDay = (i: DoseItem) => i.scheduledFor >= dayStart && i.scheduledFor < dayEnd;
  const todays = items.filter(onDay);
  const beforeStart = all.filter((i) => isUntracked(i) && onDay(i));
  const fromYesterday = isToday ? items.filter((i) => i.scheduledFor >= prevDayStart && i.scheduledFor < dayStart && !isRecorded(i)) : [];
  const days = summariseDays(
    items.filter((i) => i.scheduledFor >= weekStart),
    tz,
    todayKey,
  );
  const lowSupply = isToday
    ? meds
        .map((m) => ({ med: m, supply: supplyStatus(unitsLeft.get(m.id) ?? null, activeSchedules(m, todayKey), settings.refillAlertDays) }))
        .filter((x) => x.supply.refill)
    : [];
  const linkPrefix = isToday ? "/?" : `/?date=${dateKey}&`;

  const firstName = user.name.split(" ")[0];
  const historyLink = (className: string) => (
    <Link
      href={`/history?month=${dateKey.slice(0, 7)}`}
      aria-label="Open history"
      className={`${className} size-11 shrink-0 items-center justify-center rounded-full bg-primary-tint text-primary focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none`}
    >
      <CalendarDays className="size-6" aria-hidden="true" />
    </Link>
  );

  return (
    <>
      <header className="flex items-start justify-between gap-4">
        <div className="flex flex-1 flex-col gap-1">
          {isToday ? (
            <p className="text-ink-muted">{formatLongDay(now, tz)}</p>
          ) : (
            <div className="flex items-center justify-between gap-3">
              <p className="text-ink-muted">Viewing a past day</p>
              <Link href="/" className="flex min-h-11 items-center font-bold text-primary underline underline-offset-4">
                Back to today
              </Link>
            </div>
          )}
          <h1>{isToday ? `${greeting(localHour(now, tz))}, ${firstName}` : formatLongDay(dayStart, tz)}</h1>
        </div>
        {/* Phone: in place of the avatar (it had no action; the account is in Settings). */}
        {historyLink("flex md:hidden")}
        {isToday && (
          <Link href="/?add=1" scroll={false} className={buttonVariants({ size: "lg", className: "hidden !rounded-full md:inline-flex" })}>
            <Plus aria-hidden="true" /> Add medication
          </Link>
        )}
      </header>

      {meds.length === 0 ? (
        <section className={`${card} flex flex-col items-start gap-4 p-6`}>
          <Cek mood="hello" />
          <h2 className="text-xl font-bold">Hi! Let&apos;s add your first medication.</h2>
          <p>Add what you take and when. Udah? will show your doses here each day.</p>
          <p className="text-ink-muted">Started before today? Pick that start date and you can log the earlier days too.</p>
          <Link href="/?add=1" scroll={false} className={buttonVariants()}>
            <Plus aria-hidden="true" /> Add medication
          </Link>
        </section>
      ) : (
        <div className="flex flex-col gap-[18px] lg:grid lg:grid-cols-[minmax(0,2fr)_minmax(20rem,1fr)] lg:items-start lg:gap-x-8">
          {/* ≈ 2/3 + 1/3, but the right column never drops below 20rem, so its cards stay readable at 1024px.
              Phone order: strip, aside, list. Desktop: the strip tops the left column, the aside spans both rows. */}
          <div className="lg:col-start-1 lg:row-start-1">
            <WeekStrip days={stripDays(weekKey, dateKey, todayKey, days, tz)} prevHref={dayHref(addDays(dateKey, -7), todayKey)} nextHref={nextWeekHref(weekKey, dateKey, todayKey)}>
              {historyLink("hidden md:flex")}
            </WeekStrip>
          </div>
          <aside data-testid="today-aside" className="flex flex-col gap-[18px] lg:sticky lg:top-10 lg:col-start-2 lg:row-span-2 lg:row-start-1">
            {isToday ? (
              <CekBubble items={todays} tz={tz} now={now} />
            ) : (
              <CekSays mood="hello" className="md:hidden">
                Looking back at {longWeekday.format(keyDate(dateKey))}. You can still log anything you missed.
              </CekSays>
            )}
            <DayProgress items={todays} summary={days.get(dateKey)} isToday={isToday} />
            {isToday && <RemindersCard />}
            {isToday && <NextDoseCard items={todays} tz={tz} />}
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
          <div data-testid="today-list" className="@container flex flex-col gap-[18px] lg:col-start-1 lg:row-start-2">
            {fromYesterday.length > 0 && <YesterdayCheckIn items={fromYesterday} tz={tz} />}
            {(todays.length > 0 || beforeStart.length === 0) && (
              <TodaySlots items={todays} tz={tz} now={now} soundEnabled={settings.soundEnabled} linkPrefix={linkPrefix} isToday={isToday} dateKey={dateKey} />
            )}
            <BeforeStartList items={beforeStart} tz={tz} linkPrefix={linkPrefix} />
          </div>
        </div>
      )}
    </>
  );
}

/** Cek's one line for the day (phone only, as in the mockups). Generic: no drug names. */
function CekBubble({ items, tz, now }: { items: DoseItem[]; tz: string; now: Date }) {
  const due = items.find((i) => !isRecorded(i) && i.scheduledFor <= now);
  const next = items.find((i) => i.status === "upcoming");
  let mood: CekMood = "sleepy";
  let text = "Nothing scheduled today. Rest easy.";
  if (due) {
    mood = "udah";
    text = `Cek, cek! Udah? Your ${formatTime(due.scheduledFor, tz)} medications are due.`;
  } else if (items.length > 0 && items.every(isRecorded)) {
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

/** Today: "2 doses left today / 2 of 4 recorded". A past day: "3 of 4 recorded / 1 missed". */
function DayProgress({ items, summary, isToday }: { items: DoseItem[]; summary?: DaySummary; isToday: boolean }) {
  const logged = items.filter(isRecorded).length;
  if (isToday) {
    const left = items.length - logged;
    const title = left === 0 ? "All done today" : `${left} ${left === 1 ? "dose" : "doses"} left today`;
    return <ProgressCard recorded={logged} total={items.length} title={title} sub={`${logged} of ${items.length} recorded`} />;
  }
  const sub = [summary?.missed && `${summary.missed} missed`, summary?.notLogged && `${summary.notLogged} not logged yet`].filter(Boolean).join(", ");
  return <ProgressCard recorded={logged} total={items.length} title={`${logged} of ${items.length} recorded`} sub={sub} />;
}

/** Sunday–Saturday around the selected day; future days can't be picked. */
function stripDays(weekKey: string, dateKey: string, todayKey: string, days: Map<string, DaySummary>, tz: string): StripDay[] {
  return Array.from({ length: 7 }, (_, n) => {
    const key = addDays(weekKey, n);
    const summary = days.get(key);
    const future = key > todayKey;
    const words = [formatLongDay(dateKeyStart(key, tz), tz), key === todayKey && "today", summary && !future && recordedText(summary)].filter(Boolean);
    return {
      key,
      weekday: shortWeekday.format(keyDate(key)),
      day: keyDate(key).getUTCDate(),
      href: future ? null : dayHref(key, todayKey),
      selected: key === dateKey,
      isToday: key === todayKey,
      state: future ? null : (summary?.state ?? null),
      label: words.join(", "),
    };
  });
}

/** The same weekday next week, capped at today; null when the strip already shows this week. */
function nextWeekHref(weekKey: string, dateKey: string, todayKey: string): string | null {
  if (addDays(weekKey, 7) > todayKey) return null;
  const next = addDays(dateKey, 7);
  return dayHref(next > todayKey ? todayKey : next, todayKey);
}

function RefillLink({ medId, name, className }: { medId: string; name: string; className: string }) {
  return (
    <Link
      href={`/?refill=${medId}`}
      scroll={false}
      className={`${className} min-h-11 min-w-11 items-center justify-center px-1 font-bold text-warning-ink-strong underline underline-offset-4`}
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
              <Link href={doseHref("/?", i.id, "&when=scheduled")} scroll={false} className={buttonVariants()}>
                I took it
              </Link>
              <Link href={doseHref("/?", i.id, "&status=skipped")} scroll={false} className={buttonVariants({ variant: "outline" })}>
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

type SlotsProps = { items: DoseItem[]; tz: string; now: Date; soundEnabled: boolean; linkPrefix: string; isToday: boolean; dateKey: string };

function TodaySlots({ items, tz, now, soundEnabled, linkPrefix, isToday, dateKey }: SlotsProps) {
  if (items.length === 0) {
    if (isToday) return <p className={`${card} p-5`}>Nothing scheduled for today.</p>;
    return (
      <section className={`${card} flex flex-col items-start gap-3 p-5`}>
        <p>Nothing scheduled on this day.</p>
        <Link href={`${linkPrefix}add=1&start=${dateKey}`} scroll={false} className={buttonVariants({ variant: "outline" })}>
          <Plus aria-hidden="true" /> Add a medication from this day
        </Link>
      </section>
    );
  }
  const slots = Map.groupBy(items, (i) => i.scheduledFor.getTime());
  return (
    <>
      {[...slots].map(([t, slotItems]) => {
        const at = new Date(t);
        const dueNow = slotItems.some((i) => !isRecorded(i) && i.scheduledFor <= now && i.status !== "missed");
        return (
          <section key={t} aria-labelledby={`slot-${t}`} className="flex flex-col gap-3">
            <h2 id={`slot-${t}`} className="font-bold tracking-wide text-ink-muted uppercase">
              {partOfDay(localHour(at, tz))} · {formatTime(at, tz)}
              {dueNow && " · Due now"}
            </h2>
            <ul className="flex flex-col gap-3">
              {slotItems.map((item) => (
                <DoseCard key={item.id} item={item} tz={tz} now={now} soundEnabled={soundEnabled} linkPrefix={linkPrefix} />
              ))}
            </ul>
          </section>
        );
      })}
    </>
  );
}

function DoseCard({ item, tz, now, soundEnabled, linkPrefix }: Omit<SlotsProps, "items" | "isToday" | "dateKey"> & { item: DoseItem }) {
  const label = medLabel(item.medication);
  const logged = isRecorded(item);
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
            href={doseHref(linkPrefix, item.id)}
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
          <Link href={doseHref(linkPrefix, item.id, "&status=skipped")} scroll={false} className={buttonVariants({ variant: "outline" })} aria-label={`Skip ${label}`}>
            Skip
          </Link>
          <Link href={doseHref(linkPrefix, item.id)} scroll={false} className={buttonVariants({ variant: "outline", size: "icon" })} aria-label={`More options for ${label}`}>
            <Ellipsis aria-hidden="true" />
          </Link>
        </div>
      )}
    </li>
  );
}
