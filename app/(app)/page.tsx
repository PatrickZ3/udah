import { CalendarDays, CircleAlert, Ellipsis, Pencil, Plus } from "lucide-react";
import Link from "next/link";
import { Suspense } from "react";
import { Cek, type CekMood } from "@/components/Cek";
import { BeforeStartList } from "@/components/before-start-list";
import { CekSays } from "@/components/cek-says";
import { DoseDetails, hasDetails } from "@/components/dose-details";
import { LiveStatus, TakeButton } from "@/components/dose-controls";
import { QueryModals } from "@/components/query-modals";
import { RemindersCard } from "@/components/reminders-card";
import { PillTile } from "@/components/pill-tile";
import { ProgressCard } from "@/components/progress-card";
import { WeekStrip, type StripDay } from "@/components/week-strip";
import { buttonVariants } from "@/components/ui/button";
import { requireUser } from "@/lib/access";
import { formatDay, formatLongDay, formatQuantity, formatTime, localHour, medLabel, partOfDay, recordedText } from "@/lib/format";
import { activeSchedules, getActiveSnoozes, getDoseEvents, getSettings, getUnitsLeft, listMedicationsForHistory } from "@/lib/queries";
import { dateKeyStart, localDateKey, occurrenceId } from "@/lib/schedule/expand";
import { addDays, buildDoseItems, isRecorded, isUntracked, nextDoseSlot, pickDateKey, summariseDays, weekdayOf, type DaySummary, type DoseItem } from "@/lib/schedule/items";
import { canLogAt } from "@/lib/schedule/status";
import { supplyStatus } from "@/lib/supply";
import { Loading } from "@/components/loading";
import { one } from "@/lib/utils";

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
  // Stopped medications too (ending at their stop time), so a past day matches History (decision AC).
  const [settings, meds] = await Promise.all([getSettings(user.id), listMedicationsForHistory(user.id)]);
  const stopped = new Set(meds.filter((m) => m.archivedAt).map((m) => m.id));
  const activeCount = meds.length - stopped.size;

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
  // Missed = an earlier day's dose. Once logged today (the one-tap "Mark taken" or otherwise) it moves
  // under today's doses and stays there until midnight, so the user can still add details to it.
  const loggedToday = new Set(events.filter((e) => e.createdAt >= dayStart).map(occurrenceId));
  const yesterdays = isToday ? items.filter((i) => i.scheduledFor >= prevDayStart && i.scheduledFor < dayStart) : [];
  // A stopped medication's misses stay in History, but Today doesn't ask about them.
  const missed = yesterdays.filter((i) => !isRecorded(i) && !stopped.has(i.medication.id));
  const caughtUp = yesterdays.filter((i) => isRecorded(i) && loggedToday.has(i.id));
  const days = summariseDays(
    items.filter((i) => i.scheduledFor >= weekStart),
    tz,
    todayKey,
  );
  const lowSupply = isToday
    ? meds
        .filter((m) => !m.archivedAt)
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

      {activeCount === 0 ? (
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
        // Phone: one column in DOM order (strip, Your day, the doses, Heads up). Desktop: the doses on the
        // left, Your day and Heads up on the right. The spans let each column start right under its
        // own previous block instead of waiting for the taller one beside it.
        <div className="flex flex-col gap-7 lg:grid lg:grid-cols-[minmax(0,2fr)_minmax(20rem,1fr)] lg:grid-rows-[auto_auto_auto_1fr] lg:items-start lg:gap-x-8 lg:gap-y-7">
          <div className="lg:col-start-1 lg:row-start-1">
            <WeekStrip days={stripDays(weekKey, dateKey, todayKey, days, tz)} prevHref={dayHref(addDays(dateKey, -7), todayKey)} nextHref={nextWeekHref(weekKey, dateKey, todayKey)}>
              {historyLink("hidden md:flex")}
            </WeekStrip>
          </div>
          <TodaySection id="your-day" title="Your day" testId="today-aside" className="lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:border-t-0 lg:pt-0">
            {isToday ? (
              <CekBubble items={todays} tz={tz} now={now} />
            ) : (
              <CekSays mood="hello" className="md:hidden">
                Looking back at {longWeekday.format(keyDate(dateKey))}. You can still log anything you missed.
              </CekSays>
            )}
            <DayProgress items={todays} summary={days.get(dateKey)} isToday={isToday} />
            {isToday && <NextDoseCard items={todays} tz={tz} />}
          </TodaySection>

          {/* @container: dose cards lay out by their own width (row when wide enough), not the viewport. */}
          <div data-testid="today-list" className="@container flex flex-col gap-7 lg:col-start-1 lg:row-span-3 lg:row-start-2">
            {missed.length > 0 && (
              <YesterdaySection id="missed-h" title="Did you miss any?" items={missed} tz={tz} soundEnabled={settings.soundEnabled} />
            )}
            {(todays.length > 0 || beforeStart.length === 0) && (
              <TodaySection id="your-meds" title="Did you take your meds?" className={missed.length > 0 ? "" : "lg:border-t-0 lg:pt-0"}>
                <TodaySlots items={todays} tz={tz} now={now} soundEnabled={settings.soundEnabled} linkPrefix={linkPrefix} isToday={isToday} dateKey={dateKey} />
              </TodaySection>
            )}
            {caughtUp.length > 0 && (
              <YesterdaySection id="caught-up-h" title="Logged from yesterday" items={caughtUp} tz={tz} soundEnabled={settings.soundEnabled} />
            )}
            <BeforeStartList items={beforeStart} tz={tz} linkPrefix={linkPrefix} />
          </div>

          {isToday && (
            <HeadsUp>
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
              <RemindersCard />
            </HeadsUp>
          )}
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
    text = `Cek, cek! Your ${formatTime(due.scheduledFor, tz)} medications are due.`;
  } else if (items.length > 0 && items.every(isRecorded)) {
    mood = "taken";
    text = "All done! Every dose is logged today.";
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
      <h3 id="next-dose-h" className="font-bold tracking-wide text-ink-muted uppercase">
        {slot?.dueNow ? "Due now" : "Next dose"}
      </h3>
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

/** One labelled part of Today, with a rule dividing it from the part above (the top of a desktop column drops it). */
function TodaySection({ id, title, testId, className = "", children }: { id: string; title: string; testId?: string; className?: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={id} data-testid={testId} className={`flex flex-col gap-3 border-t border-border pt-6 ${className}`}>
      <h2 id={id} className="text-[22px] font-bold">
        {title}
      </h2>
      {children}
    </section>
  );
}

/** Refills and the reminders nudge. Hidden while empty: RemindersCard renders nothing once push is on. */
function HeadsUp({ children }: { children: React.ReactNode }) {
  return (
    <section aria-labelledby="heads-up" className="flex flex-col gap-3 border-t border-border pt-6 lg:col-start-2 lg:row-start-3 lg:border-t-0 lg:pt-0 [&:not(:has(>div>*))]:hidden">
      <h2 id="heads-up" className="text-[22px] font-bold">
        Heads up
      </h2>
      <div className="flex flex-col gap-3">{children}</div>
    </section>
  );
}

/**
 * Yesterday's doses: unlogged ones on top ("Mark taken" is one tap at the scheduled time, no form;
 * "I missed it" asks why), and the ones logged today below today's doses, with "Add details".
 */
function YesterdaySection({ id, title, items, tz, soundEnabled }: { id: string; title: string; items: DoseItem[]; tz: string; soundEnabled: boolean }) {
  return (
    <TodaySection id={id} title={title}>
      <ul className="flex flex-col gap-3">
        {items.map((i) => {
          const label = medLabel(i.medication);
          const logged = isRecorded(i);
          return (
            <li key={i.id} className={`${card} flex flex-col gap-3 p-4`}>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <LiveStatus occurrenceId={i.id} status={i.status} detail={logged ? doneDetail(i, tz) : undefined} />
                <span className="text-ink-muted">Yesterday · {formatTime(i.scheduledFor, tz)}</span>
              </div>
              <p className="text-[17px] font-bold">{label}</p>
              {logged ? (
                <>
                  <DoseDetails item={i} panel />
                  <AddDetailsLink href={doseHref("/?", i.id)} label={label} edit={hasDetails(i)} className="self-start" />
                </>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <TakeButton occurrenceId={i.id} label={label} soundEnabled={soundEnabled} when="scheduled" />
                  <Link href={doseHref("/?", i.id, "&status=skipped")} scroll={false} className={buttonVariants({ variant: "outline" })} aria-label={`I missed it: ${label}`}>
                    I missed it
                  </Link>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </TodaySection>
  );
}

/** "8:04 PM" for a taken dose, the reason for a skipped one. */
const doneDetail = (i: DoseItem, tz: string) => (i.takenAt ? formatTime(i.takenAt, tz) : i.skipReason ? `· ${i.skipReason}` : undefined);

/** Opens the dose sheet (side effects, note, time) for a dose already logged in one tap. "Edit" once it has details. */
function AddDetailsLink({ href, label, edit, className = "" }: { href: string; label: string; edit: boolean; className?: string }) {
  const text = edit ? "Edit details" : "Add details";
  return (
    <Link href={href} scroll={false} className={buttonVariants({ variant: "outline", className: `relative z-10 ${className}` })} aria-label={`${text}: ${label}`}>
      {edit ? <Pencil aria-hidden="true" /> : <Plus aria-hidden="true" />} {text}
    </Link>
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
    <div className="flex flex-col gap-5">
      {[...slots].map(([t, slotItems]) => {
        const at = new Date(t);
        const dueNow = slotItems.some((i) => !isRecorded(i) && i.scheduledFor <= now && i.status !== "missed");
        return (
          <section key={t} aria-labelledby={`slot-${t}`} className="flex flex-col gap-3">
            <h3 id={`slot-${t}`} className="font-bold tracking-wide text-ink-muted uppercase">
              {partOfDay(localHour(at, tz))} · {formatTime(at, tz)}
              {dueNow && " · Due now"}
            </h3>
            <ul className="flex flex-col gap-3">
              {slotItems.map((item) => (
                <DoseCard key={item.id} item={item} tz={tz} now={now} soundEnabled={soundEnabled} linkPrefix={linkPrefix} isToday={isToday} />
              ))}
            </ul>
          </section>
        );
      })}
    </div>
  );
}

function DoseCard({ item, tz, now, soundEnabled, linkPrefix, isToday }: Omit<SlotsProps, "items" | "dateKey"> & { item: DoseItem }) {
  const label = medLabel(item.medication);
  const logged = isRecorded(item);
  const actionable = !logged && canLogAt(item.scheduledFor, now);
  const sub = [formatQuantity(item.quantity, item.medication.unit), item.medication.instructions].filter(Boolean).join(" · ");
  const detail = doneDetail(item, tz);

  return (
    // The name link stretches over the whole card (after:inset-0), so tapping anywhere opens
    // the dose; the action buttons sit above it (relative z-10).
    <li className={`${card} relative flex flex-col gap-4 p-4 @2xl:flex-row @2xl:flex-wrap @2xl:items-center`}>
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
        {!logged && (!actionable || item.status === "missed") && <LiveStatus occurrenceId={item.id} status={item.status} />}
      </div>
      {actionable && (
        // Fixed columns so the buttons line up across cards; the card's p-4 keeps "…" off the edge.
        <div className="relative z-10 grid grid-cols-[2fr_1fr_auto] gap-2 @2xl:w-80 @2xl:shrink-0">
          {/* A past day's dose is missed, so one tap records it at its scheduled time, not now. */}
          <TakeButton occurrenceId={item.id} label={label} soundEnabled={soundEnabled} when={isToday ? "now" : "scheduled"} />
          <Link href={doseHref(linkPrefix, item.id, "&status=skipped")} scroll={false} className={buttonVariants({ variant: "outline" })} aria-label={`Skip ${label}`}>
            Skip
          </Link>
          <Link href={doseHref(linkPrefix, item.id)} scroll={false} className={buttonVariants({ variant: "outline", size: "icon" })} aria-label={`More options for ${label}`}>
            <Ellipsis aria-hidden="true" />
          </Link>
        </div>
      )}
      {/* Above the footer on phones; its own full-width row under the card's one row on wide screens. */}
      {logged && hasDetails(item) && (
        <div className="@2xl:order-last @2xl:basis-full">
          <DoseDetails item={item} panel />
        </div>
      )}
      {/* Logged: status + Add details get their own row, so a long name keeps the card's full width. */}
      {logged && (
        // One row always: a long status ("Skipped · Side effects") wraps inside its own column instead.
        <div className="flex items-center justify-between gap-3 border-t border-border pt-3 @2xl:shrink-0 @2xl:border-0 @2xl:pt-0">
          <span className="min-w-0 [&>span]:whitespace-normal">
            <LiveStatus occurrenceId={item.id} status={item.status} detail={detail} />
          </span>
          <AddDetailsLink href={doseHref(linkPrefix, item.id)} label={label} edit={hasDetails(item)} className="shrink-0" />
        </div>
      )}
    </li>
  );
}
