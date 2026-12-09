import { z } from "zod";

// Server-side env, checked once at first use so a missing var fails loudly at
// startup instead of as a confusing error deep inside a request.
// Vars join this schema in the step that first needs them (see docs/v1-plan.md),
// so the app keeps booting while later steps' secrets don't exist yet.
// Setup per environment (local / Vercel Preview / Production): docs/deployment.md.
const serverEnvSchema = z.object({
  DATABASE_URL: z.url(),
  BETTER_AUTH_SECRET: z.string().min(32, "use `openssl rand -base64 32`"),
  BETTER_AUTH_URL: z.url(),
});

export type ServerEnv = z.infer<typeof serverEnvSchema> & {
  /** Extra origins Better Auth accepts: this exact Vercel deployment's own URL. */
  TRUSTED_ORIGINS: string[];
};

type RawEnv = Record<string, string | undefined>;

/**
 * On Vercel the app's own URL comes from Vercel's system variables, so it can't drift
 * out of sync: the stable branch URL on Preview, the production domain on Production.
 * An explicit BETTER_AUTH_URL (e.g. a custom domain) still wins.
 */
function vercelAppUrl(env: RawEnv): string | undefined {
  const host = env.VERCEL_ENV === "production" ? env.VERCEL_PROJECT_PRODUCTION_URL : (env.VERCEL_BRANCH_URL ?? env.VERCEL_URL);
  return host ? `https://${host}` : undefined;
}

/** Where to fix missing vars, so a failed deploy says exactly what to do. Names only, never values. */
function whereToFix(env: RawEnv): string {
  if (!env.VERCEL_ENV) return "Add them to .env.local (copy .env.example).";
  const scope = env.VERCEL_ENV === "production" ? "Production" : "Preview";
  const branch = env.VERCEL_GIT_COMMIT_REF ? ` (branch ${env.VERCEL_GIT_COMMIT_REF})` : "";
  return (
    `This is a Vercel ${scope} build${branch}. Add them in Vercel → Project → Settings → Environment Variables ` +
    `with the "${scope}" box ticked, then redeploy: env changes only reach new deployments. See docs/deployment.md.`
  );
}

export function resolveServerEnv(env: RawEnv): { ok: true; value: ServerEnv } | { ok: false; message: string } {
  const result = serverEnvSchema.safeParse({ ...env, BETTER_AUTH_URL: env.BETTER_AUTH_URL || vercelAppUrl(env) });
  if (!result.success) {
    const missing = [...new Set(result.error.issues.map((i) => i.path.join(".")))].join(", ");
    return { ok: false, message: `Invalid or missing env vars: ${missing}. ${whereToFix(env)}` };
  }
  const trusted = env.VERCEL_URL ? [`https://${env.VERCEL_URL}`] : [];
  return { ok: true, value: { ...result.data, TRUSTED_ORIGINS: trusted } };
}

let cached: ServerEnv | undefined;

export function serverEnv(): ServerEnv {
  if (!cached) {
    const result = resolveServerEnv(process.env);
    if (!result.ok) throw new Error(result.message);
    cached = result.value;
  }
  return cached;
}

// Push config is checked only when the server sends a push, not at startup: the app
// must work fully without reminders, so a missing key breaks sending, not sign-in.
const pushEnvSchema = z.object({
  VAPID_PUBLIC_KEY: z.string().min(1),
  VAPID_PRIVATE_KEY: z.string().min(1),
  VAPID_SUBJECT: z.string().regex(/^(mailto:|https:\/\/)/, "start with mailto: or https://"),
});

export type PushEnv = z.infer<typeof pushEnvSchema>;

export function resolvePushEnv(env: RawEnv): { ok: true; value: PushEnv } | { ok: false; message: string } {
  const result = pushEnvSchema.safeParse(env);
  if (result.success) return { ok: true, value: result.data };
  const missing = [...new Set(result.error.issues.map((i) => i.path.join(".")))].join(", ");
  return { ok: false, message: `Invalid or missing push env vars: ${missing}. ${whereToFix(env)}` };
}

export function pushEnv(): PushEnv {
  const result = resolvePushEnv(process.env);
  if (!result.ok) throw new Error(result.message);
  return result.value;
}

// Like pushEnv: checked when used, so the app runs without reminders configured.
function lazyEnv<T extends z.ZodType>(schema: T, what: string): z.infer<T> {
  const result = schema.safeParse(process.env);
  if (result.success) return result.data;
  const missing = [...new Set(result.error.issues.map((i) => i.path.join(".")))].join(", ");
  throw new Error(`Invalid or missing ${what} env vars: ${missing}. ${whereToFix(process.env)}`);
}

/** HMAC key for notification quick-log tokens; its own secret so it rotates alone (decision D). */
export const reminderEnv = () =>
  lazyEnv(z.object({ REMINDER_TOKEN_SECRET: z.string().min(32, "use `openssl rand -base64 32`") }), "reminder");

/** QStash signing keys: the cron route only runs requests QStash signed. */
export const qstashEnv = () =>
  lazyEnv(z.object({ QSTASH_CURRENT_SIGNING_KEY: z.string().min(1), QSTASH_NEXT_SIGNING_KEY: z.string().min(1) }), "QStash");

/** HMAC key for demo_signups.ip_hash (decision #11); its own secret so it rotates alone. */
export const demoEnv = () => lazyEnv(z.object({ DEMO_IP_SECRET: z.string().min(32, "use `openssl rand -base64 32`") }), "demo");

/** Vercel Cron sends `Authorization: Bearer $CRON_SECRET`; the demo cleanup runs only with it. */
export const cronEnv = () => lazyEnv(z.object({ CRON_SECRET: z.string().min(16) }), "cron");
