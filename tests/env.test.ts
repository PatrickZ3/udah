import { describe, expect, it } from "vitest";
import { resolvePushEnv, resolveServerEnv } from "@/lib/env";

const SECRET = "x".repeat(32);
const DB = "postgresql://u:p@ep-test.neon.tech/db";

describe("resolveServerEnv", () => {
  it("local: needs all three, says to use .env.local, never prints values", () => {
    const r = resolveServerEnv({ DATABASE_URL: DB });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.message).toContain("BETTER_AUTH_SECRET, BETTER_AUTH_URL");
    expect(r.message).toContain(".env.local");
    expect(r.message).not.toContain(DB);
  });

  it("Vercel Preview: names the scope and branch to fix", () => {
    const r = resolveServerEnv({ VERCEL_ENV: "preview", VERCEL_GIT_COMMIT_REF: "v1-core-tracker", VERCEL_BRANCH_URL: "udah-git-x.vercel.app" });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.message).toContain("DATABASE_URL, BETTER_AUTH_SECRET");
    expect(r.message).not.toContain("BETTER_AUTH_URL"); // derived on Vercel, no longer a var to keep in sync
    expect(r.message).toContain('Vercel Preview build (branch v1-core-tracker)');
    expect(r.message).toContain('"Preview" box');
  });

  it("Vercel Preview: auth URL is the stable branch URL; the deployment's own URL is trusted", () => {
    const r = resolveServerEnv({
      DATABASE_URL: DB,
      BETTER_AUTH_SECRET: SECRET,
      VERCEL_ENV: "preview",
      VERCEL_BRANCH_URL: "udah-git-x.vercel.app",
      VERCEL_URL: "udah-abc123.vercel.app",
    });
    expect(r.ok && r.value.BETTER_AUTH_URL).toBe("https://udah-git-x.vercel.app");
    expect(r.ok && r.value.TRUSTED_ORIGINS).toEqual(["https://udah-abc123.vercel.app"]);
  });

  it("Vercel Production: uses the production domain, and an explicit BETTER_AUTH_URL wins", () => {
    const base = { DATABASE_URL: DB, BETTER_AUTH_SECRET: SECRET, VERCEL_ENV: "production", VERCEL_PROJECT_PRODUCTION_URL: "udah.vercel.app" };
    const derived = resolveServerEnv(base);
    expect(derived.ok && derived.value.BETTER_AUTH_URL).toBe("https://udah.vercel.app");
    const explicit = resolveServerEnv({ ...base, BETTER_AUTH_URL: "https://udah.example" });
    expect(explicit.ok && explicit.value.BETTER_AUTH_URL).toBe("https://udah.example");
  });

  it("rejects a short secret", () => {
    expect(resolveServerEnv({ DATABASE_URL: DB, BETTER_AUTH_SECRET: "short", BETTER_AUTH_URL: "http://localhost:3000" }).ok).toBe(false);
  });
});

describe("resolvePushEnv", () => {
  it("names missing VAPID vars without printing values, and checks the subject", () => {
    const r = resolvePushEnv({ VAPID_PUBLIC_KEY: "pub-value", VAPID_SUBJECT: "you@example.com" });
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.message).toContain("VAPID_PRIVATE_KEY, VAPID_SUBJECT");
    expect(r.message).not.toContain("pub-value");
    expect(resolvePushEnv({ VAPID_PUBLIC_KEY: "a", VAPID_PRIVATE_KEY: "b", VAPID_SUBJECT: "mailto:you@example.com" }).ok).toBe(true);
  });
});
