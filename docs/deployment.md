# Deployment and environment variables

Production: https://udah-plum.vercel.app (Vercel project, production branch `main`, Neon `main`).

Nothing in this repo stores or changes Vercel's settings. Env vars live in three separate places, and each one has to be set up on its own.

| Where | Used by | Database (Neon branch) | Set in |
|---|---|---|---|
| Your machine | `npm run dev`, scripts | `dev` (`DATABASE_URL`), `test` (`DATABASE_URL_TEST`) | `.env.local` (git-ignored; copy `.env.example`) |
| Vercel **Preview** | every pushed branch except `main` | `dev`, or a dedicated `preview` branch. **Never `main`.** | Vercel → Project → Settings → Environment Variables, "Preview" ticked |
| Vercel **Production** | `main` | `main` | same screen, "Production" ticked |

## Variables per Vercel environment

| Variable | Preview | Production |
|---|---|---|
| `DATABASE_URL` | Neon `dev` (or `preview`) pooled URL | Neon `main` pooled URL |
| `BETTER_AUTH_SECRET` | its **own** value: `openssl rand -base64 32` | its **own** value, never reused anywhere |
| `BETTER_AUTH_URL` | **leave unset**: derived from `VERCEL_BRANCH_URL` | leave unset (derived from `VERCEL_PROJECT_PRODUCTION_URL`), or set it to a custom domain |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY` | same pair as `.env.local` (Preview uses the dev DB, whose subscriptions were made with that pair) | a **new** pair: `npx web-push generate-vapid-keys` |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | same as Preview's `VAPID_PUBLIC_KEY` | same as Production's `VAPID_PUBLIC_KEY` |
| `VAPID_SUBJECT` | `mailto:` address | same |
| `REMINDER_TOKEN_SECRET` | its own value: `openssl rand -base64 32` | its **own** value |
| `QSTASH_CURRENT_SIGNING_KEY`, `QSTASH_NEXT_SIGNING_KEY` | optional (no schedule targets Previews) | from the Upstash console → QStash → Signing Keys |
| `CRON_SECRET` | optional (Vercel Cron only calls Production) | its **own** value: `openssl rand -base64 32`. Vercel sends it to `/api/cron/demo-cleanup` |

`QSTASH_TOKEN` is not needed on Vercel: the app never publishes to QStash, it only receives. The schedule is created in the Upstash console.

`NEXT_PUBLIC_VAPID_PUBLIC_KEY` is inlined into the browser bundle **at build time**, so changing it needs a redeploy, like every other var.

Push, reminder and QStash vars are checked when used, not at startup (`lib/env.ts`): a missing one breaks reminders, not sign-in.

`lib/env.ts` checks these on startup. When one is missing, the build fails with the variable **names** (never values), whether it's a Preview or Production build, and which branch it is, so the fix is obvious from the Vercel log.

## The usual reasons a deploy "loses" its env vars

1. **Saved for Production only.** Pushing any branch other than `main` makes a Preview build, which doesn't see Production-only vars. Tick "Preview" too, with Preview's own values.
2. **Changed after the deploy.** Env changes only reach **new** deployments. After editing a var, redeploy (Deployments → … → Redeploy).
3. **A per-deployment URL.** Each deployment gets a unique URL. Sign-in works on both the branch URL and that deployment's own URL (`lib/env.ts` trusts it). Any other origin is refused on purpose.
4. **"Automatically expose System Environment Variables" turned off** (Settings → Environment Variables). It must stay on: the auth URL is derived from `VERCEL_ENV`, `VERCEL_BRANCH_URL` and `VERCEL_PROJECT_PRODUCTION_URL`.

## Safety rules

- **Previews never point at the production database.** A preview is a work in progress; it must not be able to change real users' records.
- **A separate `BETTER_AUTH_SECRET` per environment.** A leaked preview secret then can't forge production sessions. Rotating a secret signs everyone out of that environment, which is safe.
- **Never paste values** into chat, issues, commits or code. Paste them straight into Vercel or `.env.local`. Only `.env.example` (blank) is committed.
- **Keep Vercel's Deployment Protection on for Previews** (Settings → Deployment Protection), so preview URLs aren't public.
- Database migrations: dev and test any time; Neon `main` only when deploying (see below), and check the `drizzle-kit → … @ <host>` line it prints before it applies anything.

## Migrating production (Neon `main`)

`drizzle.config.ts` only knows `dev` and `test`. For production, pass the URL for one command; a variable already in the shell wins over `.env.local`. `read -s` keeps the URL out of your shell history and off the screen:

```bash
read -s PROD_DB && DATABASE_URL="$PROD_DB" npx drizzle-kit migrate; unset PROD_DB
```

Before it applies anything it prints `drizzle-kit → DATABASE_URL @ ep-…`: that endpoint id must be `main`'s (Neon console → Branches → main → Compute). If it isn't, press Ctrl-C.

**Order:** a migration that *adds* something (table, nullable column) goes to `main` **before** its code ships. A migration that *drops* something goes **after** the code that stops using it is live: Drizzle's `select()` names every column in the deployed schema, so dropping first breaks the running site until the deploy finishes (first case: `0013`, decision U).

## First deploy checklist (V1 step 12)

1. Neon: copy `main`'s **pooled** connection string. Migrate it (above).
2. Vercel: import the GitHub repo, framework Next.js, production branch `main`. Keep "Automatically expose System Environment Variables" on and Deployment Protection on for Previews.
3. Vercel → Environment Variables: fill both columns of the table above. Then deploy `main` (or Redeploy if it already built without them).
4. Upstash → QStash → Schedules → create: destination `https://<production domain>/api/cron/reminders`, method POST, cron `*/5 * * * *`. Use the stable production domain, not a per-deployment URL.
5. Smoke test on the production URL with a throwaway account:
   - sign up → add a medication → Mark taken → it shows in Recent log
   - Turn on reminders → Settings → "Send a test reminder" arrives (iPhone: from the Home Screen app)
   - a medication due in the next few minutes → the reminder arrives within 5 min; the QStash log shows 200s
   - accessibility (step 11) on a real phone: everything tappable, nothing clipped; tab + Esc on desktop
   - Settings → My data → delete the account → back on sign-in

## Demo cleanup (V1 step 13)

`vercel.json` schedules a daily Vercel Cron (09:00 UTC) → `GET /api/cron/demo-cleanup`. Vercel adds `Authorization: Bearer $CRON_SECRET` itself; without the right header the route answers 401. It shows under Vercel → Project → Settings → Cron Jobs after the first production deploy that includes `vercel.json`, where it can also be run by hand.

A reminder run can be triggered by hand: QStash → Request Builder → POST to the cron URL (it is signed like the scheduled calls). It only sends doses due in the last 15 min (`SEND_GRACE_MIN`), never twice.
