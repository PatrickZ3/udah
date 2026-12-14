# Case study: Udah?

*A personal medication tracker built as a web app, as a portfolio project for eHealth roles. Synthetic data only.*

**Live app:** [udah-plum.vercel.app](https://udah-plum.vercel.app) (tap **Try the demo**) · **Code:** this repository · **Decisions log:** [`decisions.md`](decisions.md)

## The problem

Most people who miss medications aren't refusing them. They forget, they lose track of whether the evening dose already happened, or they run out because nobody noticed the bottle getting light. The name comes from the question families ask each other: *udah minum obat?*, Indonesian for "have you taken your medicine yet?"

I wanted to build the app that asks that question gently, records the answer honestly, and gives the person something useful to bring to their doctor. It had to work without an app store, on any phone, and be accessible to people who don't read small grey text well.

## What I built

One person manages their own medications. The core loop is:

1. Add a medication: type the name or scan the DIN on the box, and Health Canada's Drug Product Database fills in the details.
2. Get a push reminder at the scheduled time ("Udah? Time for your 8 PM medications", never a drug name on the lock screen).
3. Log it in one tap ("I took it"), or skip it with a reason, or snooze it.
4. Optionally add side effects (with severity) and a note for the doctor.
5. See supply running low, "recorded doses taken" over time, and a PDF report for the next appointment.

Stack: Next.js 16 (Server Components and Server Actions), TypeScript, Neon Postgres with Drizzle, Better Auth, web push through Upstash QStash, `@react-pdf/renderer`, `tesseract.js` in the browser, and Leaflet with OpenStreetMap. Hosted on Vercel.

By the numbers: started December 3, 2026; 124 commits; 15 database migrations; 32 written design decisions; 235 unit and database tests across 22 files; 11 Playwright end-to-end specs, including an axe accessibility check on every screen and modal at 320, 390 and 1440 px.

## Decisions that matter in health software

### A schedule is not proof

The easiest way to build a tracker is to assume the schedule happened unless told otherwise. That makes the numbers look good and makes them wrong. In Udah?, a dose with no record is **unconfirmed**. It becomes **missed** only after a grace period the user sets (two hours by default), and only an explicit tap records **taken**. Notifications never log anything on their own.

The same idea shapes the data model: store facts, calculate everything else. The database holds what the user reported (taken at 8:41 AM, skipped because they ran out, counted 30 tablets on Tuesday). Due doses, statuses, pills left and days of supply are computed by pure functions that have no database access, which makes them easy to unit test, including across daylight saving changes in America/Toronto.

### An honest metric, even when the mockup said otherwise

My own mockup showed a percentage of *logged* doses that were taken. While building Insights I noticed that someone who logs one dose and then stops opening the app would see 100%. The number would go up when the app was ignored, and a doctor reading the report would be misled. Missed doses now count against the figure, and the label says what it measures: "recorded doses taken", never "adherence" (decision V).

### Privacy by default, not by settings page

- Per-user health data is never cached on the server. Next.js caching is on for public data (Health Canada lookups), and the rule that user data never goes into a shared cache is written down and reviewed.
- Every Server Action and route checks the session and ownership on the server. A database test confirms user A can't read or change user B's records.
- Label photos for DIN scanning never leave the phone. OCR runs in a Web Worker in the browser, only the 8-digit DIN is kept, and the user always confirms the matched product.
- Location for "Pharmacies near you" is asked for only after a tap, sent straight from the browser to OpenStreetMap, and never reaches Udah?'s server.
- Rate limits for sign-in, sign-up and the demo store HMACs of IP addresses and emails, never the raw values.
- The doctor report is generated on request and downloaded. There is no email feature and no public link to leak.

### Drug information is shown exactly as published

Drug details come from Health Canada's Drug Product Database and are shown as published, with the source and the date retrieved, uppercase and all. There is no AI summary and no rewriting. Where the official monograph matters (uses, warnings), the app links to Health Canada instead of paraphrasing it. The app records what the user reports and gives no dosing advice; a note saying so stays visible on every screen.

### Time zones and history that doesn't move

Medication schedules are wall-clock times ("8 AM") that have to survive daylight saving changes and travel. Each schedule version stores the time zone its times are in. Changing your zone starts new versions at the next local midnight, so past days keep the times they actually had. Before that fix (decision R), a dose logged at 8 AM in Toronto showed as missed after switching to Tokyo.

Schedule edits are versioned in the same way. Old rows get an end time and new rows begin, so history is never rewritten.

### Reminders that can't double-send

A QStash schedule calls the reminder route every five minutes. The route checks the signature, plans which reminders are due with a pure function, then *claims* each one by inserting a row with a unique key before sending. Only the run whose insert wins sends the push. If two runs overlap, the user gets one notification. If a push fails, that reminder is lost rather than doubled, which is the safer failure for a medication app.

## Accessibility as part of the product

The users who most need a medication tracker include older adults and people with low vision, so accessibility was a requirement from the first screen:

- Atkinson Hyperlegible type, 16 px minimum body text, and 44 px minimum touch targets.
- Status is never shown by colour alone. "Missed" has an icon and a word, grid dots have shapes and labels, and calendar days have spoken labels such as "Thursday, December 10, 3 of 4 recorded, has details".
- Charts are plain HTML bars with text for screen readers, not canvas images.
- Playwright runs axe (WCAG 2.2 A and AA) on every screen and modal and fails the test if a page is wider than a 320 px screen.

## Testing, and a bug the tests caught

The test pyramid is mostly fast unit tests for the pure schedule, supply and adherence code, database tests against a separate Neon branch (with a guard that refuses to run against the development database), and end-to-end flows in a real browser.

One example from the last week shows why the end-to-end tests matter. I had shipped a change so that editing a medication's schedule applies to the whole of today, moving today's logged doses onto the new schedule version. Unit and database tests passed. Then I added a feature showing a dose's side effects on its card, and extended the main end-to-end flow to log a side effect before editing the medication. The edit failed.

The side-effects table referenced its dose through a foreign key without `ON UPDATE CASCADE`, so Postgres refused to move a dose that had symptoms attached. Real users would have hit this as soon as they logged a side effect and then changed a dose time the same day. The fix was one migration. I added the side effect to the existing database test first so it failed, applied the migration to production, and then shipped the feature with both tests passing.

## How I worked

I worked in versions, and each one had to work end to end before the next started. V1 was the core tracker with reminders and a demo mode. V1.5 added side effects, insights and the doctor report. V2 added Health Canada drug data and DIN scanning, and V3 added pharmacies nearby. Every decision that changed the original proposal is written down with its reason in [`decisions.md`](decisions.md), including the options I rejected. After V1 and again at the end I did full code reviews, then tested on a real iPhone over several rounds and fixed what daily use turned up: one-row dose cards for long Health Canada names, safe-area padding for the home indicator, and downloads that work in the Home Screen app.

## Limits and what I'd do next

- **Web push on iPhone** only works after the user adds the site to the Home Screen. The app explains this and works fully without push, but a native app would remove the step.
- **No as-needed (PRN) doses** yet. The data model would need doses that aren't tied to a schedule.
- **No caregiver sharing or drug-interaction checks.** Both were deliberately out of scope: sharing changes the privacy model, and interaction checking is clinical advice that needs a validated source.
- **Synthetic data only.** Nothing here has been through clinical validation or a privacy impact assessment, both of which would come before real patients used it.
