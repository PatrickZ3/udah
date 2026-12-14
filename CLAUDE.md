# Udah?

**Name:** "Udah?" (said "oo-dah") is Indonesian for "done yet?", short for *udah minum obat?*, "have you taken your medicine?" Write **Udah?** in UI text, page titles and the PWA manifest. Use **udah** (no question mark) in URLs, the package name, the repo name, env prefixes and file names. Tagline: *Taken your meds yet?*

**Mascot:** Cek, a green cicak (house gecko). Cicaks chirp "cek-cek", which sounds like "check". Build it as one SVG component, `components/Cek.tsx`, with `mood` (`hello | udah | taken | sleepy | missed`) and `size` props. It's the only drawing of Cek: the app icon, favicon and PWA icons in `public/brand/` are generated from it (`npm run brand:build`), never hand-edited. Rules: Cek checks in and never scolds; always pair a mood with words; keep Cek out of serious moments (severe side effects, warnings); no drug names in anything Cek says in notifications.

Personal medication tracker, built as a **web app** (no App Store / Play Store). One user manages their own medications: schedules, one-tap dose logging, reminders, side effects, refill tracking, insights and a doctor report. It's a portfolio project for eHealth roles, built in 3 weeks, using **synthetic data only**.

Design reference: 15 mockup screens (Today, Log a dose, My medications, Add medication, Insights, Doctor report, desktop Today, Welcome + sign in, Turn on reminders, Medication detail, Settings, Drug details, Pharmacies near you, Scan the DIN, Is this your medication?). Notifications read like the family question, e.g. "Udah? Time for your 8 PM medications"; never put drug names in them. The full proposal lives outside this repo; summarise any decision that changes it in `docs/`.

Design source of truth: docs/design/ — check it before building any screen.

## Scope rules

- **In MVP:** F1 meds + schedules · F2 Today view · F3 one-tap logging (taken / skipped / snooze) · F4 skip reasons · F5 side-effect log · F6 supply + refill alert · F7 web push reminders + one follow-up · F8 insights · F10 accessibility · F11 drug details from Health Canada's Drug Product Database (also auto-fills Add medication) · F12 doctor report (PDF / print).
- **Stretch, in this order:** F15 scan the DIN (camera + `tesseract.js` in the browser → Health Canada lookup → user confirms), then F17 pharmacies near you (OpenStreetMap Nominatim + Leaflet; decision AA).
- **Out of scope; don't build:** caregiver accounts or sharing, drug-interaction checking, dosage advice, email sending, barcode/UPC lookup (no free Canadian UPC→DIN data), FHIR or pharmacy integration, native mobile apps.
- This is not medical software. Never generate dosing or clinical advice. Keep the "records what you report, not medical advice" note visible.

## Versions and build order

Build one version at a time. Each one must work end to end before the next starts.

- **V1, core tracker:** auth → schema + seed → add/edit medications + schedules → Today view → one-tap logging (taken / skipped / snooze, skip reasons) → supply + refill alert → PWA + web push reminders + one follow-up → delete my account → accessibility pass → deploy to Vercel → "Try the demo" flow (last, only once the core tracker works end to end). The full code review comes after V1.
- **V1.5:** side-effect log → Insights (Recharts) → doctor report PDF.
- **V2:** drug details from Health Canada DPD (+ auto-fill Add medication) → scan the DIN.
- **V3 (stretch):** pharmacies near you.

## Progress tracker

Check this first when asked "what's next". Update it in the same commit as each finished step, and whenever a dashboard (Neon, Vercel, Upstash) changes, since the repo can't show those.

**Code**

- V1: [x] steps 1–13 · [x] full code review (PR #13)
- V1.5: [x] side-effect log (PR #15) · [x] several side effects per dose (PR #16) · [x] drop the old `dose_events.side_effect*` columns (PR #17) · [x] Insights (PR #19) · [x] doctor report PDF (PR #21) · [x] slide animation when switching Insights ranges (PR #22)
- V2: [x] drug details (Health Canada DPD) + auto-fill (PR #28) · [x] scan the DIN
- V3: [x] pharmacies near you
- [x] Final review: ponytail audit + two code review passes, Download my data (PR #41)

**Outside the repo** (last checked 2026-12-12)

- [x] Neon `main` (production) migrated through `0014_side_effects_fk_on_update` (2026-12-13, applied by hand; FK `confupdtype` checked = `c`). Every new migration that adds something must be applied to `main` before its code ships, and one that drops something after (`docs/deployment.md`); bump this line when it is.
- [x] Vercel project live at https://udah-plum.vercel.app (production branch `main`). Production env vars set: `DATABASE_URL`, `BETTER_AUTH_SECRET`, `VAPID_*` (4), `REMINDER_TOKEN_SECRET`, `QSTASH_CURRENT/NEXT_SIGNING_KEY`.
- [x] Vercel **Preview** env vars set (2026-12-12).
- [x] Upstash QStash schedule: `*/5 * * * *` POST → `/api/cron/reminders`, Delivered. Free plan (1000 msgs/day; we use 288).
- [x] Neon `main` password reset after it was pasted in chat (2026-12-08); Vercel `DATABASE_URL` updated.
- [x] Step 13 live (PR #12, 2026-12-09): `CRON_SECRET` set on Production, "Try the demo" works.

## Current status

- Neon project "Udah?" created: AWS US East, Postgres only. Neon's own Auth/Better Auth toggle, storage, functions, AI gateway and realtime are **off**. We use Better Auth as a library in the app, with its tables in this same database.
- Neon branches: `main` = production (Vercel), `dev` = local (`DATABASE_URL` in `.env.local`), `test` = tests (`DATABASE_URL_TEST` in `.env.local`).
- Next.js 16 + Tailwind 4 scaffolded (create-next-app defaults). V1 design decisions are settled in `docs/decisions.md`; step-by-step plan in `docs/v1-plan.md`.
- V1 step 1 (foundations) done: `.env.example`, `lib/env.ts`, shadcn/ui, Atkinson Hyperlegible Next, Vitest + test-DB guard.
- V1 step 2 (DB + auth) done: Better Auth tables migrated to dev + test branches, sign-up/in/out via Server Actions, `proxy.ts` optimistic redirect, `lib/access.ts`.
- V1 step 3 (schema + seed) done: app tables in `lib/db/schema.ts` (migration `0001_app_tables`) on dev + test, `user_settings` row created on sign-up, `scripts/seed.ts` (demo@udah.test), DB-backed authorization tests on the test branch.
- V1 step 4 (pure schedule logic) done: `lib/schedule/expand.ts` (3 recurrence types, versions, wall-clock DST), `lib/schedule/status.ts`, `lib/supply.ts`, unit tests incl. America/Toronto DST. Decisions in `docs/decisions.md` H.
- V1 steps 5–7 done: medications list / add / edit (versioned) / archive / detail with 14-day history + recent log; Today (time slots, "From yesterday", refill alerts, Cek); Log a dose (taken now / at scheduled time / other time, skip reasons, snooze, remove record); recount/refill. DB-backed action tests incl. A-can't-touch-B. Decisions in `docs/decisions.md` I.
- Design pass done: tokens from `docs/design/tokens.md` in `app/globals.css` (named Tailwind colours such as `bg-primary-soft`, `text-ink-muted`, `rounded-card`); built screens restyled to the mockups; Cek drawn from `docs/design/source/Cek.html`.
- V1 feedback round done: Taken chime + check animation + Undo toast, sound switch on a minimal `/settings` (`user_settings.sound_enabled`, migration `0002`), dose and Add medication as URL-driven modals (`?dose=`, `?add=1`), `?next=` after sign-in. Decisions B (updated) and J.
- V1 step 8b (day history) done, ahead of step 8: Today takes `?date=` with a week strip + calendar button, `/history?month=&day=` month calendar, pure `summariseDays`. Decision M.
- V1 step 8 (PWA + push subscribe) done: plain `public/sw.js` (no Serwist, nothing cached), subscribe/remove Server Actions in `actions/push.ts`, `/reminders` (Turn on reminders, after the first medication), Today reminders card, Settings (timezone + mismatch banner, devices + "Send a test reminder", follow-up, quiet hours, missed-after), `lib/push.ts` (`sendPush`, lazy `pushEnv()`), `scripts/send-test-push.ts`. Decision N.
- V1 step 9 (reminder dispatch) done: pure `lib/reminders/plan.ts` + `dispatch.ts` (claim `reminder_log`, then send), `/api/cron/reminders` (QStash signature), `/api/doses/quick-log` (HMAC token, `lib/reminders/token.ts`), notification buttons in `sw.js`, `scripts/dispatch-reminders.ts`. Decision O.
- V1 step 10 (delete my account) done: `lib/account.ts` `deleteUserAccount()` (one cascade delete from `user`, reused by the step 13 demo cleanup), `deleteAccount` action (typed "delete", then sign-out, then `/sign-in?deleted=1`), "My data" section in Settings. No migration: every table already cascades.
- V1 step 11 (accessibility + e2e) done: `e2e/flow.spec.ts` (fresh account → add medication → Mark taken → Recent log, then deletes the account), `e2e/a11y.spec.ts` (axe WCAG 2.2 A/AA + 44 px targets on every screen and modal at 390 / 1440 px, keyboard focus + modal Esc). Fixes: "Mark taken" and week-strip names start with their visible text (WCAG 2.5.3), Refill and time-zone Edit targets 44 px wide.
- V1 step 12 (deploy) done: production at https://udah-plum.vercel.app (Vercel, branch `main`), Neon `main` migrated, QStash schedule every 5 min → `/api/cron/reminders`. Smoke test passed incl. a real scheduled reminder. Env vars + prod migration command: `docs/deployment.md`.
- V1 step 13 ("Try the demo") code done: Better Auth `anonymous` plugin (HTTP routes disabled; only `actions/demo.ts` `startDemo`), migration `0003_demo` (`user.is_anonymous`, `user.demo_expires_at`, `demo_signups`, later replaced by `rate_events` in the V1 review), `lib/demo/limits.ts` (5/IP/hour, 100/day, HMAC'd IP), `lib/demo/history.ts` (shared with `scripts/seed.ts`), daily Vercel Cron → `/api/cron/demo-cleanup` (`CRON_SECRET`), demo banner on every app screen, `e2e/demo.spec.ts`. Decision Q.
- V1 full code review done (PR #13): fixed time zone changes breaking past history (decision R, migrations `0004`–`0006`), sign-in/sign-up rate limits (decision S, `rate_events`, migrations `0007`–`0008`), demo seed failure cleanup, dead code removed.
- V1.5 side-effect log done: `dose_events.side_effect` / `side_effect_severity` / `note` (migration `0009_side_effects`, no separate table), chips + severity + note in the Log a dose modal, shown in the medication's Recent log, synthetic side effects in the seed. Decision T.
- Several side effects per dose done: `side_effects` table (migrations `0010` + `0011` backfill, `0012` final copy + `0013` drops the old columns), multi-select chips with a severity per symptom, `getDoseEvents` returns `sideEffects`. Decision U.
- V1.5 Insights done: `/insights?range=14|30|90|all`, pure `lib/adherence.ts` (missed doses count against "recorded doses taken"), div bars sized to the span (day / week / month) that slide in on a range switch, by medication + time-of-day sentence, skip reasons, side-effect counts. No Recharts. Decision V.
- V1.5 doctor report done: `/report?range=30|90` or `?from=&to=`, preview card + Include toggles (`?effects=0`, `?notes=0`), `GET /api/report/pdf` (`@react-pdf/renderer`, download only, `no-store`), Print via `print:hidden`, pure `lib/report.ts` + `lib/report-load.ts`, "Doctor report" in the nav, flow e2e downloads the PDF. Decision W.
- Slide animations done: the Insights range slides in from the tab's side (`components/range-slide.tsx`, replacing the fade + growing bars), the range / report-period pill and Today's week-strip day slide, a new week slides the whole strip in from that side, the report slides on a tab change, and a main-nav click fades the new page in once its content has loaded (was a slide; changed to a fade after phone testing, decision V) (`lib/nav-slide.ts` + `app/(app)/template.tsx`, which now holds the disclaimer; page fallbacks use `components/loading.tsx`). All `motion-safe:` only; `e2e/slide.spec.ts` checks them with motion allowed. Decision V updated.
- Phone nav: a floating white pill above the home indicator (current page = tint + thin green ring); five pages fit on one line; Sign out moved to the Settings profile card on phones (sidebar keeps it from md up, `components/sign-out-button.tsx`).
- 320 px check: `e2e/a11y.spec.ts` also runs at 320 px and fails if any page is wider than the screen; the modal Close button no longer shrinks beside a long title.
- V2 drug details done: `lib/drugs/dpd.ts` (Health Canada DPD client, `"use cache: remote"`, no `drug_info_cache` table), Drug details modal `?drug=<DIN>` (`components/drug-details.tsx`, over the medication modal), name/DIN lookup in Add medication via `GET /api/drugs`, seeded Atorvastatin has a real DIN, `e2e/drugs.spec.ts`. `Modal` closes when Next hides its page. Decision X.
- Refill offers "I got more" (adds to what's left) or "Count what I have" (decision Y).
- V2 scan the DIN done: `/medications/scan` (`components/din-scanner.tsx`, full screen on phones; tap to freeze the frame or "Use the camera app", then `lib/scan/read.ts` reads twice with `tesseract.js` in a Web Worker (overview, then each DIN-ish line zoomed and contrast-stretched) and outlines the numbers, DIN in green, files self-hosted in `public/tesseract/` by `scripts/copy-tesseract.mjs`), pure `lib/scan/din.ts`, "Is this your medication?" with `?din=` (+ `&fix=1`), then Add medication `?add=1&din=` filled on the server. `e2e/scan.spec.ts` fakes the camera with a canvas so OCR really runs. Decision Z.
- V3 pharmacies near you done: a modal `?pharmacies=1` (`components/pharmacy-finder.tsx` + `pharmacy-map.tsx`, Leaflet loaded only there), location asked once on tap and never sent to our server; the browser searches OpenStreetMap's Nominatim (Overpass was dropped after it failed in production testing), pure `lib/pharmacies.ts` (search URL, distances, small `opening_hours` parser), 15 nearest, Open now / Within 2 km / List only, Directions (Google Maps link) and Call. Opened from Drug details (stacks on it) and the Medications "running low" line. `e2e/pharmacies.spec.ts` fakes the location and stubs the search. Decision AA.
- Today sections + one-tap labels + floating hints done: Today is Your day / Did you miss any? / Did you take your meds? / Heads up; today's doses say "I took it" (one tap, now), missed ones "Mark taken" (one tap, at the scheduled time) and then move to "Logged from yesterday" below today's doses until midnight; logged doses show "Add details"; field hints are floating bubbles (`components/field-hint.tsx`). Decision AB.
- Final review done (branch `final-review`): ponytail audit + two `/code-review high` passes. Better Auth HTTP route removed, security headers, one-tap never overwrites a log, zone-change version overlaps fixed, snooze pings fixed, stopped medications stay in History / Insights / report (restore versions the schedule), Settings → Download my data (`/api/export`). Decision AC. No migration.
- Phone polish done: logged dose cards put status + Add details on a footer row, phone nav pill behind the icon only, downloads use the share sheet in the Home Screen app, Cek's lines in English. Decision AD.
- iPhone feedback round 2 done: edits apply to all of today, Enter in the name search doesn't save, Edit medication searches Health Canada, one-row card footer, device switches + tinted test button. Decision AE.
- Dose details cue done: logged doses show their side-effect chips + note on Today, Medication detail (Recent log, grid corner dot) and History (day icon, day card line); "Edit details" once they exist (`components/dose-details.tsx`). Migration `0014` makes `side_effects_dose_fk` `ON UPDATE CASCADE` (decision AE's edit failed with side effects). Decision AF.
- Next step: none planned; the Today card badge and text-size setting were dropped.

## Stack

| Layer | Choice |
| --- | --- |
| Framework | Next.js (App Router) + TypeScript (strict) |
| UI | Tailwind CSS 4 + shadcn/ui (Base UI primitives, `base-nova` preset), `lucide-react` icons, Atkinson Hyperlegible Next font |
| Database | Neon Postgres, via Drizzle ORM + `@neondatabase/serverless` |
| Auth | Better Auth (email + password, no email verification), Drizzle adapter |
| Validation | Zod (shared client/server), react-hook-form |
| Dates | `date-fns` + `@date-fns/tz` |
| Charts | plain div bars in Server Components (decision V); Recharts only if a later chart needs it |
| PWA / push | hand-written `public/sw.js` (push + click only, no caching; decision N), `web-push` (VAPID) |
| Scheduler | Upstash QStash: one schedule every 5 min → `/api/cron/reminders` |
| PDF | `@react-pdf/renderer` |
| Drug data | Health Canada Drug Product Database API (free, no key), server-side only, cached with `"use cache: remote"` (decision X) |
| Scanning (stretch) | `tesseract.js` in the browser; camera via `getUserMedia` (HTTPS only) |
| Maps (stretch) | OpenStreetMap: Nominatim search called from the browser (decision AA; Overpass was too unreliable), `leaflet` + `react-leaflet`, keep the © OpenStreetMap attribution |
| Tests | Vitest, React Testing Library, Playwright |
| Hosting | Vercel Hobby (cron is once a day there, so never use Vercel Cron for reminders) |

Don't add Supabase, Prisma, NextAuth, or a client-side data store unless asked.

## Commands

```bash
npm run dev            # local dev
npm run build          # production build
npm run lint
npm run test           # vitest
npm run test:e2e       # playwright: layout, a11y (axe), the V1 flow, the demo, slide animations, drug details, scanning and pharmacies (needs `next start -p 3123` + seeded dev DB)
npm run brand:build    # regenerate public/brand/ icons (SVG + PNG) from components/Cek.tsx
npx drizzle-kit generate   # create a migration from lib/db/schema.ts
npx drizzle-kit migrate    # apply migrations to DATABASE_URL
npx tsx scripts/seed.ts    # synthetic demo patient + 30 days of history
npx tsx scripts/dispatch-reminders.ts   # one reminder run against the dev DB (real pushes)
```

Env vars (see `.env.example`): `DATABASE_URL`, `DATABASE_URL_TEST` (tests refuse to run unless it's set and differs from `DATABASE_URL`), `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `VAPID_SUBJECT` (`mailto:` address), `REMINDER_TOKEN_SECRET` (HMAC for notification quick-log), `CRON_SECRET` (Vercel Cron → demo cleanup), `QSTASH_TOKEN`, `QSTASH_CURRENT_SIGNING_KEY`, `QSTASH_NEXT_SIGNING_KEY`. Never commit `.env*` files except `.env.example`. Which values go where (local / Vercel Preview / Production) and the safety rules: `docs/deployment.md`. On Vercel, `BETTER_AUTH_URL` is derived from Vercel's system vars (`lib/env.ts`).

## Folder layout

```
app/(auth)/...                 sign-in, sign-up
app/(app)/page.tsx             Today
app/(app)/medications          list; details, edit, refill, add, drug details and pharmacies are modals (?med=, ?edit=, ?refill=, ?add=1, ?drug=<DIN>, ?pharmacies=1)
app/(app)/history              History: month calendar (?month=YYYY-MM, ?day= selected day); Today shows any past day via ?date=YYYY-MM-DD
app/(app)/insights             Insights
app/(app)/report               Doctor report preview
app/(app)/medications/scan     Scan the DIN (stretch)
components/query-modals.tsx    every URL-driven modal; stacking order dose > pharmacies > drug > edit > refill > med > add
app/(app)/settings             reminders, devices, follow-up timing, quiet hours, missed-after, export / delete my data
app/api/cron/reminders         QStash target (verify signature)
app/api/cron/demo-cleanup      Vercel daily cron (CRON_SECRET): expired demo users + old rate_events
app/api/doses/quick-log        notification Taken / Snooze (a tap opens /?dose=<occurrenceId>, the dose modal)
app/api/report/pdf             PDF download
app/api/export                 Settings → Download my data (JSON, no-store)
app/api/drugs                  Health Canada lookup for Add medication (?q= search, ?din= fill)
public/sw.js, app/manifest.ts  PWA (service worker: push + notification click only)
app/(app)/reminders            Turn on reminders
actions/push.ts                save / remove push subscriptions
actions/                       Server Actions (mutations; return results, no redirects for doses)
hooks/                         client behaviour (use-take-dose, use-url-modal), kept apart from markup
components/                    UI components
lib/db/schema.ts, client.ts
lib/auth.ts, auth-client.ts, access.ts
lib/schedule/expand.ts, status.ts
lib/rate-limit.ts              Postgres rate limits (demo, sign-in, sign-up)
lib/adherence.ts, supply.ts, push.ts, report.ts (+ report-load.ts)
lib/reminders/dispatch.ts
lib/drugs/dpd.ts               Health Canada DPD client, cached with "use cache: remote"
lib/pharmacies.ts              Nominatim search URL, distances, opening hours (pure)
lib/scan/din.ts                find + clean a DIN in OCR text (stretch)
lib/validation/*.ts
drizzle/                       generated migrations (don't hand-edit)
scripts/seed.ts
tests/, e2e/, docs/
```

## Data model

Tables: Better Auth tables (`user` gets a `timezone` IANA field, plus `isAnonymous` + `demo_expires_at` for demo users) · `medications` (optional `din`, `unit`, `supply_count`, `supply_counted_at`) · `schedules` (one row per dose time: recurrence rule, `quantity`, `timezone` of that version, `effective_from`, `effective_to`) · `dose_events` (also holds the doctor `note`) · `side_effects` (one row per symptom of a dose: `name`, `severity`; FK to the dose, cascade) · `dose_snoozes` · `push_subscriptions` · `reminder_log` · `user_settings` · `rate_events` (`key` = scope + HMAC of IP/email, `created_at`; demo, sign-in and sign-up limits). Decisions behind these are in `docs/decisions.md`.

- **Schedules are versioned, never edited in place.** An edit ends the old rows and inserts new ones from today's midnight, moving today's logs to the new rows (decision AE; every-N-hours edits still switch at now). One exception: logging a dose from before a medication's start, the user may choose to move the first version's start back to that day (decision M). Recurrence types: daily, specific weekdays, every N hours, optional start and end date. No as-needed (PRN) doses in V1.
- `schedules.quantity` is a decimal (half-tablets are allowed); `medications.unit` is tablet / mL / puff….
- **Supply:** `supply_count` + `supply_counted_at` are facts, reset on recount or refill. Units left = count − sum of `taken` quantities since then. Skipped doses don't reduce supply.
- `dose_events` has a unique key on `(schedule_id, scheduled_for)`. Always **upsert**, never a blind insert. It stores `taken_at` (what the user reports) separately from `scheduled_for`. Past occurrences can be logged late; doses can't be logged more than 1 h before they're due.
- **Snooze** never writes `dose_events`; the dose stays unconfirmed. `dose_snoozes.snoozed_until` (unique on `(schedule_id, scheduled_for)`, upserted) tells the dispatcher to send one ping, which replaces the follow-up.
- Occurrence IDs in URLs: `{scheduleId}_{UTC epoch seconds}` as `?dose=<id>` (opens the dose modal), validated on the server.
- **Demo users** (Better Auth `anonymous` plugin) are deleted with all their data once `demo_expires_at` (24 h) has passed. Rate limits live in `rate_events` (HMAC'd keys, never raw IPs or emails): demo 5 per IP per hour and 100 per day; sign-in 5 failures per email and 20 per IP per 15 min; sign-up 10 per IP per hour (decision S).
- Every table with user data has `user_id`. Archive medications (`archived_at`); never hard-delete them.
- Store all timestamps as `timestamptz` in UTC. Each schedule version stores the zone its times are in, and schedule maths uses that zone; day boundaries use the profile zone. Changing the profile zone versions the schedules at the next local midnight (decision R).
- `reminder_log` unique on `(schedule_id, scheduled_for, kind)` with kind `due | follow-up`, so a reminder is never sent twice.
- `user_settings`: `missed_after_min` (default 120), `followup_after_min` (default 30), quiet hours, generic push text.

## Core rules (don't break these)

1. **Store facts; calculate everything else.** Dose occurrences, status, adherence %, pills left and days left are computed, not stored.
2. **A schedule is not proof.** A dose with no `dose_events` row is *unconfirmed*, and becomes *missed* only after `missed_after_min`. Only explicit user actions write `taken` / `skipped`.
3. **Status values:** `taken`, `skipped`, `upcoming`, `unconfirmed`, `missed`. The metric label is "recorded doses taken", never "adherence".
4. **Authorization lives on the server.** Every Server Action / Route Handler calls `getSession()` then `assertOwner()` from `lib/access.ts`. Never trust a `userId` from the client. The browser never talks to Neon.
5. **Validate with Zod on the server**, even when the form already validated.
6. `/api/cron/reminders` must verify the QStash signature and be idempotent.
7. **Push text is generic** ("Time for your 8 PM medications"); no drug names on the lock screen. Delete subscriptions that return 404/410.
8. The doctor report is generated on request and downloaded to the device only. Never email it or create public links.
9. **Drug information is shown exactly as Health Canada publishes it**, with the source and retrieval date. Never summarise, rewrite or generate drug info (no AI). Uses, side effects and warnings link to the official product monograph.
10. **Location is used once and never stored or logged.** Ask for it only after the user taps "Pharmacies near you". Wording is "Pharmacies near you", not "buy here"; never imply stock or prices.
11. **Label photos never leave the device.** OCR runs in the browser; keep only the DIN, discard the image immediately, never upload or store it. Always show the matched product for the user to confirm, and offer "Type the DIN instead".
12. **Never cache per-user health data on the server.** `cacheComponents` is on: read the session inside `<Suspense>`, and never put user data in `use cache` / `use cache: remote`. Use uncached reads, or `use cache: private` (kept in the user's browser only).

## Pipelines (for orientation)

- **Page load:** Server Component → `getSession()` → Drizzle query → HTML.
- **Mutation:** Server Action → Zod → session + `assertOwner` → upsert → `revalidatePath`.
- **Reminder run (every 5 min):** QStash → cron route → `dispatch.ts` expands schedules for the window → skips logged or already-sent doses → `web-push` → writes `reminder_log`. The same run sends one follow-up for doses still unlogged after `followup_after_min`.
- **Notification tap:** service worker → `/api/doses/quick-log` → same upsert as in-app logging.
- **Computed:** `schedule/expand.ts` (rules → concrete times, DST-safe) → `schedule/status.ts` → `adherence.ts` / `supply.ts` / `report.ts`.

## Code style

- TypeScript strict, no `any`. Prefer Server Components; add `"use client"` only for interactivity.
- Keep `lib/schedule/*`, `adherence.ts` and `supply.ts` **pure** (no DB or I/O) so they're unit-testable.
- Small, named functions. Explain *why* in comments, not *what*.
- Error and empty states on every screen.

## Accessibility (part of the product, not polish)

- Touch targets ≥ 44 px, body text ≥ 16 px, WCAG AA contrast.
- Never show status by colour alone; always pair it with a word or icon.
- Real `<button>`, `<a>`, `<label>` elements; `aria-label` on icon-only buttons; keyboard reachable.
- Layouts work in a phone browser (single column, bottom nav) and on desktop (sidebar, two columns).

## Testing expectations

- Unit tests for `expand.ts` (daily, weekly, every-N-hours, end dates, **DST transitions in America/Toronto**), `status.ts` (grace-window boundaries), `adherence.ts` (empty data), `supply.ts`, and `dispatch.ts` (no double sends).
- An authorization test: user A can never read or change user B's data.
- DB-backed tests run against the Neon `test` branch and truncate tables between runs. The setup must abort if `DATABASE_URL_TEST` is missing or equals `DATABASE_URL`.
- One Playwright flow: sign in → add a medication → log a dose → see it on the medication detail page (V1), then in Insights and the doctor report (V1.5).

## iPhone note

Web push on iOS works only after the user adds the site to the Home Screen (Safari → Share → Add to Home Screen), and the permission request must follow a tap. Onboarding should explain this; the app must work fully without push.

**Safe areas (notch, Dynamic Island, home indicator).** Apple's rule: keep controls inside the safe area; backgrounds may run edge to edge. On the web:

- `app/layout.tsx` sets `viewportFit: "cover"`. Without it iOS reports every `env(safe-area-inset-*)` as 0.
- Anything fixed or sticky to the bottom on phones adds `env(safe-area-inset-bottom)` to its padding or offset (about 34 px on Face ID iPhones, 0 on Home-button ones and most desktops): the phone nav floats at `max(12px, inset − 12px)` (just above the indicator), and `main`, the toast and the Add medication save bar clear it with `max(fixed, calc(… + inset))`. Modals already use `pb-[max(1.25rem,env(safe-area-inset-bottom))]`.
- In landscape the notch side has a left/right inset (~47 px); the md+ sidebar pads `env(safe-area-inset-left)`.
- Top: we don't use `apple-mobile-web-app-status-bar-style: black-translucent`, so content never sits under the status bar. If that ever changes, pad the top with `env(safe-area-inset-top)`.
- Always write `env(...)` inside `calc()`/`max()` with a base value, so non-iOS (inset 0) keeps the normal spacing.

## Working with me

- I know Next.js and TypeScript well; Neon, Drizzle, Better Auth and QStash are new to me. Briefly explain unfamiliar patterns when you introduce them.
- Before large refactors or new dependencies, explain the plan and ask.
- When a choice affects scope, privacy or the data model, point it out instead of deciding silently.
- Work in small steps: one feature per session, and say which commands I need to run (migrations, installs, key generation). Never put real secrets in code or in chat output.
- Update the "Current status" section above when a step is finished.
