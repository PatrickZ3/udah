# Decisions

Design decisions that refine or change the original proposal. Settled 2026-12-03 in a design review before starting V1.

## Schedules

1. **Recurrence types (V1):** daily at fixed times, specific weekdays, every N hours from an anchor time, each with an optional start and end date. **No as-needed (PRN) doses in V1**; could come back in V1.5. This keeps `dose_events.schedule_id` non-null.
2. **Schedules are versioned, never edited in place.** Changing a dose time sets `effective_to = now` on the old row and inserts a new row with `effective_from = now`. `expand.ts` respects each row's window, so past occurrences and their `dose_events` never change.
3. **Timezone:** schedules follow the IANA timezone on the user's profile, detected at sign-up and editable in Settings. If the device timezone differs, show a banner: "You're in a different timezone. Update?"

## Logging

4. **Snooze writes nothing to `dose_events`.** The dose stays *unconfirmed*, which is the truth. Snooze sets `snoozed_until` (10 / 30 / 60 min), and the dispatcher sends one ping then. The snoozed ping **replaces** the regular follow-up, so there's at most one extra ping per dose.
5. **Quantity and supply:** `quantity` (decimal, so half-tablets work) is stored on each schedule row and `unit` (tablet, mL, puff…) on the medication. Supply is stored as a fact (`supply_count`, `supply_counted_at`), reset on each recount or refill. Units left = count − sum of `taken` quantities since `supply_counted_at`. Skipped doses don't reduce supply. Refill alert fires when days left ≤ `refill_alert_days` (default 7).
6. **Late and retroactive logging:** `dose_events` stores `scheduled_for` (the key) and `taken_at` (what the user reports). Any past occurrence back to the medication's start can be logged or changed, and a *missed* dose that gets logged becomes taken or skipped. Doses can't be logged more than 1 hour before they're due.

## Reminders

7. **One notification per time slot:** "Udah? Time for your 8 PM medications". The action button gives the count: "Took all 3" (or "Taken" for a single dose), plus "Snooze". Tapping the body opens Today, scrolled to that slot.
8. **Notification actions use a signed token.** Every push payload carries a short-lived HMAC token (user + exact occurrences + expiry ≈ 24 h). `/api/doses/quick-log` accepts that token or a session, never a bare `userId`. If the token is invalid, it opens the app instead.
9. **Quiet hours** suppress follow-ups and snooze pings only. A due reminder for a dose the user scheduled always goes out.
13. **"Took all N" covers exactly the doses in the notification.** The token lists the `(schedule_id, scheduled_for)` pairs. Quick-log upserts only those still unlogged; it never overwrites an existing log (even a skip) and never touches doses added after the notification was sent.

## Demo access

10. **"Try the demo" creates a throwaway user** seeded with 30 days of synthetic history and deleted after 24 h by the Vercel daily cron (Vercel Cron is fine here because nothing is time-critical). Visitors never see each other's data. There's no converting a demo into a real account.
11. **Rate limit:** max 5 demo users per IP per hour, plus a global cap of 100 per day. Stored in Postgres (`demo_signups`: HMAC of the IP made with a server secret, never the raw IP, and `created_at`). Rows older than 24 h are deleted by the daily cron. No Redis.
12. **Implementation:** Better Auth's `anonymous` plugin (check it against the installed version), plus `user.demo_expires_at`. Demo users can turn on push; their subscriptions are deleted with the user.
- **Build order:** the demo flow is the **last step of V1**, after the core tracker works end to end.

## Environments and tests

14. **Neon branches:** `main` = production (Vercel), `dev` = local (`DATABASE_URL`), `test` = tests (`DATABASE_URL_TEST`). Tests run migrations against `test` and truncate tables between runs. **Guard:** the test setup refuses to run unless `DATABASE_URL_TEST` is set *and* is different from `DATABASE_URL`.

## Onboarding and screens

15. **Push permission is requested after the first medication is added**, on the "Turn on reminders" screen, and can be skipped. On iOS Safari without the app installed, show the "Add to Home Screen" steps instead of the button. A dismissible card on Today offers it again until reminders are on or the user taps "Not now" twice.
16. **Today** shows today's occurrences grouped by time slot. Above them is a collapsed "From yesterday · N not recorded" section with yesterday's *unconfirmed* and *missed* doses. Older ones are only reachable from the medication's detail page.
17. **"Delete my account" is in V1:** a hard cascade delete of every user row, behind a typed confirmation (e.g. type `delete`). It reuses the demo cleanup code. JSON export moves to V1.5, next to the doctor report. (The never-hard-delete rule applies to archiving medications, not to closing an account.)

## Implementation details (settled while planning V1)

- **A. Snooze storage:** a `dose_snoozes` table (`user_id`, `schedule_id`, `scheduled_for`, `snoozed_until`), unique on `(schedule_id, scheduled_for)`, always upserted. `reminder_log` stays a log of what was actually sent.
- **B. Occurrence IDs:** `{scheduleId}_{scheduledFor as UTC epoch seconds}`. The server parses it and checks it: the schedule must belong to the user and the time must be a real occurrence of that schedule. *(Updated after V1 feedback.)* There is no doses page: an id opens the **dose modal** through a search param, `/?dose=<id>` on Today or `/medications/<medId>?dose=<id>` on a medication's page. `/?dose=<id>` is the deep link for notification taps (step 9). A signed-out visitor is sent to `/sign-in?next=<path>` and returns there after signing in; `next` must pass `safePath()` (same-site paths only).
- **C. Testing reminders locally:** a dev-only script calls `dispatch()` directly and sends real pushes to the local browser. QStash is connected only at deploy (step 12). No tunnel.
- **D. Token secret:** the quick-log HMAC uses its own `REMINDER_TOKEN_SECRET`, not `BETTER_AUTH_SECRET`, so each one can be rotated on its own.
- **E. Playwright flow in V1** ends on the medication detail page (the dose appears in recent history). The Insights check is added in V1.5.
- **F. Tables per version:** `side_effects` and `drug_info_cache` aren't created in V1. Each version adds its own tables in its own migration.
- **G. Schema details (step 3):** `medications.strength` is free text as printed on the label. `refill_alert_days` lives in `user_settings` (one threshold per user, not per medication). Schedules store `time_of_day` (the anchor for every-N-hours) and local `start_date` / `end_date`; check constraints tie `weekdays` / `interval_hours` to the recurrence kind. `dose_events`, `dose_snoozes` and `reminder_log` use the occurrence (plus kind) as the primary key, with no surrogate id. `skip_reason` is text, validated by Zod in step 6. The "generic push text" setting is left for step 8.
- **H. Schedule maths (step 4):** *Every N hours* restarts at the anchor each local day: every 8 h from 08:00 gives 08:00, 16:00, 00:00, and every 5 h gives 08, 13, 18, 23, 04, with the 04:00 dose belonging to the previous day's cycle (and to its start/end dates). Times are **wall-clock in the user's timezone**, for intervals too. On spring-forward day a time in the gap moves forward by the gap (02:30 → 03:30). On fall-back day a repeated time happens once, the first time (EDT). Schedule versions apply over `[effective_from, effective_to)`.
- **I. Steps 5–7 (medications, Today + logging, supply):**
  - Forms use React's `useActionState` + Server Actions + Zod (`lib/validation/medication.ts`), the same pattern as sign-in. `react-hook-form` wasn't needed, so it wasn't added.
  - The medication form edits one schedule shape per medication: one kind, quantity and date range, with one `schedules` row per time. An edit that changes any of these closes all current rows and inserts new ones. Saving without schedule changes creates no new version.
  - A **new** medication's schedules take effect from local midnight of the start date, so a dose earlier today can still be logged. Edits take effect from now.
  - Recount and refill are one action, "how many do you have now?", which resets `supply_count` + `supply_counted_at`.
  - **Remove this record** (on Log a dose) deletes a mis-tapped `dose_events` row, so the dose goes back to unconfirmed/missed. Logging a dose also clears its pending snooze.
  - Today offers one-tap **Taken** (taken now). Skip reasons, "at the scheduled time" / "another time" and snooze are on the Log a dose page.
  - `getSession()` calls `connection()` first, so prefetch shells never start a session query or contain session data.
- **J. V1 feedback round:**
  - **Taken feedback:** one-tap Taken (and saving a new "taken" in the dose modal) plays a soft chime made with the Web Audio API (no audio file), animates the check (fill + burst, CSS only, off under `prefers-reduced-motion`) and shows a 5-second toast "Marked taken · Undo". Undo deletes the `dose_events` row. It's only offered when the dose had no record before, so deleting restores the exact previous state. Changing an existing record shows "Saved" with no Undo.
  - **Sound setting:** `user_settings.sound_enabled` (default on, migration `0002`) and a minimal `/settings` page with just this switch. The rest of Settings comes in step 8.
  - **Modals instead of pages:** the dose (`?dose=`) and Add medication (`?add=1`) open as modals: a native `<dialog>`, bottom sheet on phone and centred on desktop. The URL holds the open state, so links, Back and deep links work. Edit medication stays a page.
  - **Dose actions return results** instead of redirecting. The client shows the toast and closes the modal, so the same actions work from any page.
  - **Logic vs. styling:** behaviour lives in `hooks/` (`use-take-dose`, `use-url-modal`), `lib/` (`dose-view`, `sound`, `url`) and `components/feedback.tsx` (toast state). Page markup only renders props, ready for a v0 design.
- **K. Desktop layout and more modals (after V1 feedback):**
  - **Breakpoints:** phone (base) is unchanged and guarded by a Playwright pixel comparison. 768–1023px: an icon rail and one column. ≥1024px: a full sidebar and a two-column Today: the list ≈ 2/3, and a right column (progress, next dose, refill) that is never narrower than 20rem.
  - **Dose cards lay out by their own width** (container queries), not the viewport. Buttons go beside the name only when the card is at least 42rem wide.
  - **Desktop sidebar:** Cek lounging on the "Udah?" wordmark at the top. The signed-in name, and Sign out at the bottom. (Updated: the "records what you report" note sits centred at the bottom of the content area on desktop, not in the sidebar.) Insights is listed with a "Soon" tag; it isn't a link until V1.5 builds it.
  - **Modals instead of sub-pages:** medication details (`?med=`), Edit (`?edit=`), Refill (`?refill=`), plus the dose (`?dose=`) and Add (`?add=1`). They stack in the URL, so closing Edit returns to the medication. `components/query-modals.tsx` renders only the topmost one. The `/medications/[id]` and `/medications/[id]/edit` routes are gone.
  - **My medications:** one Cek summary line at the top (low supply → asking face; all stocked → happy; some uncounted → hello). The cards stay as in the mockup.
- **L. Brand set (logo and icons):**
  - **Sidebar logo:** the whole Cek beside the "Udah?" wordmark (`components/sidebar-logo.tsx`), desktop only. This replaces the "lounging" logo from K. Tablet keeps the small Cek tile, and phone has no logo.
  - **App icon, favicon, PWA:** Cek waving on the teal tile (concept C from the logo proof). The favicon is simplified to Cek's face so it reads at 16–32px. PWA icons are "maskable" (full-bleed teal, Cek inside the safe circle), and iPhone's home-screen icon uses the same artwork as a 180px PNG.
  - **One-colour versions** (whole Cek and face only) cut out the eyes and mouth. The face-only one is Safari's pinned-tab icon.
  - **Files:** all files in `public/brand/` are generated from `components/Cek.tsx` by `npm run brand:build`, so Cek is identical in the app and in every icon. PNGs are rendered from the same SVGs in headless Chromium. `app/manifest.ts` and the root layout's `metadata.icons` point to them. The theme colour is `primary`.
- **M. Day history (step 8b, not in the original proposal; design in `docs/design/8b/`):**
  - **Today takes `?date=YYYY-MM-DD`.** A missing, invalid or future date means today, so `/` is unchanged. Dose links keep the date (`/?date=…&dose=…`), so closing the dose modal returns to that day. Past days are fully loggable through the existing dose modal. Refill alerts, "From yesterday", Next dose and Add medication only show on today.
  - **Week strip** (Sunday–Saturday) under the Today header: swipe, or ←/→ while focus is in the strip, moves a week; the calendar button opens History. On phone the calendar button replaces the initials avatar, which had no action. At 1024px the left column is narrow, so a day is ≥ 44px wide (the touch-target floor) rather than the 48px in the spec; phones get ~50px.
  - **History is a month calendar** at `/history?month=YYYY-MM` (redesigned from the first version's list of days, which is removed). A borderless day grid (Sunday first) shows each day's status icon, plus the "3/4" count on desktop; days without doses, before the first medication or in the future are plain grey numbers. Tapping a day selects it and swaps a server-rendered day card (its doses as Recent log rows and an **Open this day** button to `/?date=…`) without navigating. Arrow keys move between days, and each day has `aria-pressed`. No new nav item: Today stays highlighted.
  - **`?day=YYYY-MM-DD` is the starting selection only.** A tap writes it with `history.replaceState` (no navigation, no new history entry), so reload and Back from "Open this day" return to the same day. A `?day=` that isn't a selectable day of that month falls back to the latest day with doses (today on the current month).
  - **Phone day width:** seven columns in the card give ~46px per day at 390px rather than the spec's 48px. Still ≥ 44px.
  - **Day status** (`summariseDays` in `lib/schedule/items.ts`, pure): recorded = taken or skipped. Today is "In progress"; on other days any missed dose makes the day "Missed", else any unconfirmed makes it "Not logged yet", else "All recorded". Month totals leave today out.
  - **Day boundaries use the profile timezone** (`user.timezone`), like everything else. (The 8b spec calls this "decision Q3", which didn't exist until now.)
  - **Empty past days (updated):** days up to today with nothing scheduled are selectable too. Their card (and an empty past day on Today) says "Nothing scheduled on this day" and links to `/?add=1&start=YYYY-MM-DD`, which prefills Add medication's start date. A past start date already backfills (`effective_from` = that day's midnight), so a new user can log yesterday. Future days stay locked: a "taken" recorded in advance would be a guess, not a record. Edit can't move a start date back (edits apply from now).
  - **Doses before a medication's start can be logged (updated).** For people who join partway through a treatment. On a past day before the start, Today and the History day card list the medication's doses under "Before you started tracking". They're never counted or "missed" and get no reminders (`expandBeforeStart` + `firstVersion` in `lib/schedule/expand.ts`; `buildDoseItems({ includeBeforeStart })`, past days only). Logging one opens the dose sheet, which asks "Count from <day>?": **No, just this dose** (default) records only that dose, and it then counts on its day; **Yes** also moves the first schedule version's `start_date` / `effective_from` back to that day, so the days in between count (not logged / missed until filled in). Moving the start is permanent: no Undo toast is offered for that save, and removing the record later leaves the start where it is. The link presets the scheduled time, so a quick backfill isn't stored as taken today. That is the **one in-place schedule edit**: safe because nothing can be recorded before the current start, so no history changes meaning. Only the first version accepts these times (`loadOccurrence`). One-tap Taken isn't offered there, so the question is always asked. History goes back 12 months.
  - **Known limit:** History, like Today, only loads active medications, so an archived medication's past doses drop out. Fixing it means clipping each schedule at `archived_at`; left for later.
