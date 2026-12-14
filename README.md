<p align="center">
  <img src="public/brand/app-icon.svg" width="96" height="96" alt="Udah? app icon: Cek the green gecko">
</p>

<h1 align="center">Udah?</h1>
<p align="center"><em>Taken your meds yet?</em></p>

<p align="center">
  <a href="https://udah-plum.vercel.app"><strong>Live app → udah-plum.vercel.app</strong></a> · tap <strong>Try the demo</strong>, no sign-up needed
</p>

**Udah?** (said "oo-dah") is Indonesian for "done yet?", short for *udah minum obat?*, "have you taken your medicine?" It's a personal medication tracker that runs in the browser as an installable web app (PWA), with no app store needed. One person manages their own medications: schedules, one-tap dose logging, reminders, side effects, refills, insights and a report for their doctor. Its mascot, Cek, is a green cicak (house gecko) that checks in and never scolds.

> **Not medical software.** Udah? records what you report. It never gives dosing or clinical advice. This is a portfolio project for eHealth roles; the demo uses **synthetic data only**.

## Screenshots

<table>
  <tr>
    <td align="center"><img src="docs/screenshots/today.png" width="240" alt="Today: yesterday's missed doses to mark, and a dose taken today showing its side effect and note, with Edit details"><br><b>Today</b></td>
    <td align="center"><img src="docs/screenshots/log-dose.png" width="240" alt="Log a dose: taken or skipped, the time it was taken, and optional side effects"><br><b>Log a dose</b></td>
    <td align="center"><img src="docs/screenshots/medication-detail.png" width="240" alt="Medication detail: supply left, a refill warning, 14 days of dose dots with a has-details marker, and the recent log with side effects and notes"><br><b>Medication detail</b></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screenshots/history.png" width="240" alt="History: a month calendar with each day marked all recorded or missed, and an icon on days with side effects or notes"><br><b>History</b></td>
    <td align="center"><img src="docs/screenshots/insights.png" width="240" alt="Insights: recorded doses taken over 30 days, with daily bars and a per-medication breakdown"><br><b>Insights</b></td>
    <td align="center"><img src="docs/screenshots/doctor-report.png" width="240" alt="Doctor report preview for the last 30 days, with each medication and the reasons given for skipped doses"><br><b>Doctor report</b></td>
  </tr>
  <tr>
    <td align="center"><img src="docs/screenshots/drug-details.png" width="240" alt="Drug details for APO-ATORVASTATIN from Health Canada's Drug Product Database, with source and retrieval date"><br><b>Drug details</b></td>
    <td align="center"><img src="docs/screenshots/pharmacies.png" width="240" alt="Pharmacies near you: a map with numbered pins and cards showing distance, opening hours, Directions and Call"><br><b>Pharmacies near you</b></td>
    <td></td>
  </tr>
</table>

<p align="center"><img src="docs/screenshots/today-desktop.png" width="820" alt="Today on desktop: a sidebar, missed doses and today's doses in the middle, and today's progress, next dose and refill alert on the right"><br><b>Today on desktop</b></p>

All screens show the synthetic demo patient. The pharmacies are made-up names on a real OpenStreetMap map. To refresh the images: `npx tsx scripts/seed.ts`, start the app on port 3123, then `README_SHOTS=1 npx playwright test readme-screens` (it logs one of today's doses with a side effect and a note, so run it after a morning dose is due).

## Features

| | |
| --- | --- |
| **Medications + schedules** | Daily, specific weekdays or every N hours, with start/end dates. Schedule edits are versioned: they apply to all of today, and past history never changes. |
| **Today** | Doses grouped by time of day, a week strip and a month calendar (History) for past days. Doses from yesterday that weren't logged get asked about. |
| **One-tap logging** | "I took it" in one tap, or taken at the scheduled or another time, skipped with a reason, or snoozed. Undo, with an optional chime. |
| **Side effects + notes** | Several symptoms per dose, each with a severity, plus a note for your doctor. A dose with details shows them on its card, in the medication's log and as a marker in the 14-day grid and the History calendar. |
| **Supply + refills** | Pills left and days left are calculated from your counts. Refill alert; "I got more" or "Count what I have". |
| **Reminders** | Web push every 5 minutes through Upstash QStash, plus one follow-up. Quiet hours. Taken / Snooze buttons on the notification. Lock-screen text never names a drug. |
| **Insights** | "Recorded doses taken" over 14 / 30 / 90 days or all time, by medication and time of day, with skip reasons and side-effect counts. |
| **Doctor report** | PDF download or print, for any date range. Only downloaded to your device; never emailed or shared by link. |
| **Drug details** | Facts from Health Canada's Drug Product Database, shown exactly as published with source and date. They also fill in Add medication. |
| **Scan the DIN** | Point the camera at the label. OCR (`tesseract.js`) runs **on the device**; the photo is never uploaded or stored. Then you confirm the product. |
| **Pharmacies near you** | OpenStreetMap search straight from the browser: your location never reaches Udah?'s server. Open now, distance, directions and call. |
| **Accessibility** | WCAG 2.2 AA (checked with axe in e2e tests), 44 px touch targets, status always in words or icons as well as colour, works from 320 px wide. |
| **Your data** | Download everything as a JSON file, or delete your account and everything in it in one step. Demo accounts are deleted after 24 hours. |

## Privacy by design

- **Health data is never cached on the server**; every page reads it fresh for the signed-in user.
- **Authorization on the server:** every Server Action and route checks the session and ownership. The browser never talks to the database.
- **Location** is used once, after a tap, and never stored or logged. **Label photos** never leave the device.
- **Security headers** stop other sites from framing the app (no clickjacking of one-tap logging or account deletion).
- **Rate limits** on sign-in, sign-up and the demo store only HMACs of IPs and emails, never the raw values.

## Tech stack

| Layer | Choice |
| --- | --- |
| Framework | Next.js 16 (App Router, Server Components, Server Actions) + TypeScript (strict) |
| UI | Tailwind CSS 4, shadcn/ui (Base UI), `lucide-react`, Atkinson Hyperlegible Next |
| Database | Neon Postgres via Drizzle ORM |
| Auth | Better Auth (email + password; anonymous demo users) |
| Validation | Zod on client and server, react-hook-form |
| Dates | `date-fns` + `@date-fns/tz` (DST-safe schedule maths) |
| Push / scheduler | `web-push` (VAPID), hand-written service worker, Upstash QStash |
| PDF | `@react-pdf/renderer` |
| Drug data | Health Canada Drug Product Database API |
| Scanning / maps | `tesseract.js` (in the browser), Leaflet + OpenStreetMap (Nominatim) |
| Tests | Vitest, React Testing Library, Playwright + axe |
| Hosting | Vercel |

## How it works

- **Store facts, calculate the rest.** Only what the user reports is stored (doses taken or skipped, supply counts). Due doses, status, "recorded doses taken", pills left and days left are all calculated by pure functions in `lib/schedule/`, `lib/adherence.ts` and `lib/supply.ts`.
- **A schedule is not proof.** A dose with no record is *unconfirmed*. It becomes *missed* only after a grace period, and only an explicit tap records *taken*.
- **Reminders:** QStash → `/api/cron/reminders` (signature checked, idempotent) → expand schedules → skip doses already logged or already reminded → send push → write `reminder_log`.

The design decisions behind all this are in [`docs/decisions.md`](docs/decisions.md).

## Run it locally

You need Node 20.9+ and a [Neon](https://neon.tech) project with three branches: `main` (production), `dev` (local) and `test` (tests).

```bash
npm install
cp .env.example .env.local      # fill in the values; comments in the file say how to make each one
npm run db:migrate              # apply migrations to DATABASE_URL (dev branch)
npm run db:migrate:test         # apply migrations to DATABASE_URL_TEST (test branch)
npx tsx scripts/seed.ts         # synthetic demo patient + 30 days of history (demo@udah.test)
npm run dev                     # http://localhost:3000
```

Minimum to run locally: `DATABASE_URL`, `DATABASE_URL_TEST`, `BETTER_AUTH_SECRET` and `BETTER_AUTH_URL`. Push reminders also need the `VAPID_*` keys and `REMINDER_TOKEN_SECRET`; `QSTASH_*` and `CRON_SECRET` are only for the deployed app. Never commit `.env*` files other than `.env.example`.

Camera scanning and location need HTTPS on a phone; `localhost` is fine on a computer.

### Commands

```bash
npm run dev              # local dev server
npm run build            # production build
npm run lint             # ESLint
npm run test             # unit + DB tests (Vitest; DB tests use the Neon test branch)
npm run test:e2e         # Playwright: flow, demo, accessibility (axe), slide animations, drug details, scanning, pharmacies
npm run db:generate      # create a migration from lib/db/schema.ts
npm run brand:build      # regenerate icons in public/brand/ from components/Cek.tsx
```

For `test:e2e`, first run `npm run build && npx next start -p 3123` against a seeded dev database.

## Deploying

The app runs on Vercel, using the Neon `main` branch for production and an Upstash QStash schedule (`*/5 * * * *`) for reminders. Which env vars go where, and the order for running production migrations, are in [`docs/deployment.md`](docs/deployment.md).

## Project docs

- [`docs/case-study.md`](docs/case-study.md): the case study: the problem, key decisions, testing and limits
- [`docs/decisions.md`](docs/decisions.md): design and data-model decisions
- [`docs/deployment.md`](docs/deployment.md): environments, env vars, production migrations
- [`docs/v1-plan.md`](docs/v1-plan.md): the step-by-step V1 plan
- [`docs/design/`](docs/design/): mockups and design tokens
- [`CLAUDE.md`](CLAUDE.md): scope, rules and progress tracker

## Out of scope

Caregiver sharing, drug-interaction checking, dosage advice, email, barcode/UPC lookup, pharmacy or FHIR integration, and native apps.
