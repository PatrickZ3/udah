# Deployment and environment variables

Nothing in this repo stores or changes Vercel's settings. Env vars live in three separate places, and each one has to be set up on its own.

| Where | Used by | Database (Neon branch) | Set in |
|---|---|---|---|
| Your machine | `npm run dev`, scripts | `dev` (`DATABASE_URL`), `test` (`DATABASE_URL_TEST`) | `.env.local` (git-ignored; copy `.env.example`) |
| Vercel **Preview** | every pushed branch except `main` | `dev`, or a dedicated `preview` branch. **Never `main`.** | Vercel → Project → Settings → Environment Variables, "Preview" ticked |
| Vercel **Production** | `main` | `main` | same screen, "Production" ticked |

## Variables per Vercel environment (V1 so far)

| Variable | Preview | Production |
|---|---|---|
| `DATABASE_URL` | Neon `dev` (or `preview`) pooled URL | Neon `main` pooled URL |
| `BETTER_AUTH_SECRET` | its **own** value: `openssl rand -base64 32` | its **own** value, never reused anywhere |
| `BETTER_AUTH_URL` | **leave unset**: derived from `VERCEL_BRANCH_URL` | leave unset (derived from `VERCEL_PROJECT_PRODUCTION_URL`), or set it to a custom domain |

Later steps add `VAPID_*`, `REMINDER_TOKEN_SECRET` and `QSTASH_*` (see `.env.example`); add them to both environments when that step lands.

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
- Database migrations: dev and test any time; Neon `main` only when deploying (V1 step 12), and check the `drizzle-kit → … @ <host>` line it prints before it applies anything.
