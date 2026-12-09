# V1 plan: core tracker

Each step is one session and should work end to end before the next starts. Decisions referenced (#1–17, A–F) are in `decisions.md`.

| # | Step | What gets built | New deps | You run |
|---|---|---|---|---|
| 1 | **Foundations** | `!.env.example` in `.gitignore`, `.env.example`, `lib/env.ts` (Zod-checked env), Atkinson Hyperlegible font, shadcn init, Vitest config + test-DB guard (#14) | `zod`, `vitest`, `@vitejs/plugin-react`, `@testing-library/react`, `@testing-library/dom`, `jsdom` | `npx shadcn@latest init` |
| 2 | **DB + auth** | `lib/db/client.ts`, Better Auth tables + `user.timezone`, `lib/auth.ts`, `auth-client.ts`, `app/api/auth/[...all]`, sign-in/up pages, `lib/access.ts` (`getSession`, `assertOwner`), route protection (check Next 16 docs: `middleware.ts` may now be `proxy.ts`) | `drizzle-orm`, `@neondatabase/serverless`, `drizzle-kit`, `better-auth` | generate `BETTER_AUTH_SECRET`; `drizzle-kit generate` + `migrate` (against dev and test only) |
| 3 | **Schema + seed** | `medications`, `schedules`, `dose_events`, `dose_snoozes` (A), `user_settings`, `push_subscriptions`, `reminder_log`; `scripts/seed.ts`; authorization test (user A can't touch user B) | `tsx` | migrate, seed |
| 4 | **Pure schedule logic** | `expand.ts` (versioned windows, 3 recurrence types, DST), `status.ts`, `supply.ts`, with unit tests incl. America/Toronto DST | `date-fns`, `@date-fns/tz` | `npm run test` |
| 5 | **Medications CRUD** | List, add, edit (versioned schedule edits, #2), archive, detail page with 14-day history; Server Actions + `lib/validation/medication.ts` | `react-hook-form`, `@hookform/resolvers`, `lucide-react` | — |
| 6 | **Today + logging** | Today by time slot + "From yesterday" (#16), Log a dose page (occurrence IDs per B), taken / skipped + reasons / snooze, late logging, 1-hour-early guard, `Cek.tsx` | — | — |
| 7 | **Supply + refill** | Recount / refill action, days-left display, refill alert on Today and detail page | — | — |
| 8 | **PWA + push subscribe** | `app/manifest.ts`, `public/sw.js`, Turn on reminders screen (#15, iOS guidance), subscribe Server Actions, Settings (devices, follow-up, quiet hours, missed-after, timezone + mismatch banner). **Done** (decision N: no Serwist) | `web-push` | `npx web-push generate-vapid-keys` |
| 8b | **Day history** | Today takes `?date=YYYY-MM-DD` (‹ › day arrows, past doses still loggable, today-only cards hidden); `/history?month=YYYY-MM` month grid, each day "x of y recorded" + icon, links to that day; pure `summariseDays` in `lib/schedule/items.ts` + test. Not in the original proposal; added 2026-12-05. **Done** (decision M) | — | — |
| 9 | **Reminder dispatch** | `lib/reminders/dispatch.ts` (pure planning step + thin I/O), cron route with QStash signature check, quick-log with HMAC token (#8, #13, D), "Took all N" actions, delete 404/410 subscriptions, no-double-send tests; local dev script calls `dispatch()` directly (C). **Done** (decision O) | `@upstash/qstash` | generate `REMINDER_TOKEN_SECRET` |
| 10 | **Delete my account** | Cascade delete with typed confirmation (#17); delete logic in `lib/` so the demo cleanup can reuse it. **Done** (`lib/account.ts`) | — | — |
| 11 | **Accessibility + e2e** | Touch targets, contrast, labels, keyboard pass; Playwright: sign in → add medication → log dose → see it on medication detail (E). **Done** (`e2e/flow.spec.ts`, `e2e/a11y.spec.ts`) | `@playwright/test`, `@axe-core/playwright` | `npx playwright install` |
| 12 | **Deploy** | Vercel project, env vars, migrate Neon `main`, QStash schedule every 5 min → prod URL. **Done** (https://udah-plum.vercel.app) | — | Vercel + QStash dashboards |
| 13 | **Demo flow** | `anonymous` plugin, `demo_signups` + rate limits, seeding per visitor, Vercel daily cron for cleanup (#10–12). **Done** (`actions/demo.ts`, `/api/cron/demo-cleanup`, decision Q) | — | migrate (`0003_demo`) |

**Migration safety:** before any migration, confirm it targets `DATABASE_URL` (the dev branch) or `DATABASE_URL_TEST`, never production. Production (`main`) is migrated only in step 12.
