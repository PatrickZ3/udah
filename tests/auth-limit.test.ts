import { sql } from "drizzle-orm";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { db } from "@/lib/db/client";

// The sign-in / sign-up actions against the test DB's rate_events. Better Auth is faked: its
// own limiter never sees these calls (decision S), which is why the actions need ours.
const auth = vi.hoisted(() => ({ correctPassword: "right-password-1", signIns: 0, signUps: 0 }));
vi.mock("@/lib/auth", async () => {
  const { APIError } = await import("better-auth/api");
  return {
    auth: {
      api: {
        signInEmail: async ({ body }: { body: { password: string } }) => {
          auth.signIns++;
          if (body.password !== auth.correctPassword) throw new APIError("UNAUTHORIZED", { message: "Invalid email or password" });
        },
        signUpEmail: async () => {
          auth.signUps++;
        },
      },
    },
  };
});
const ip = vi.hoisted(() => ({ value: "203.0.113.10" }));
vi.mock("next/headers", () => ({ headers: async () => new Headers({ "x-forwarded-for": ip.value }) }));
vi.mock("next/navigation", () => ({
  redirect: (url: string) => {
    throw new Error(`REDIRECT ${url}`);
  },
}));

const { signIn, signUp } = await import("@/actions/auth");

const form = (fields: Record<string, string>) => {
  const fd = new FormData();
  for (const [k, v] of Object.entries(fields)) fd.append(k, v);
  return fd;
};
const attempt = (password: string, email = "a@udah.test") => signIn({}, form({ email, password }));

beforeEach(async () => {
  if (!process.env.DATABASE_URL_TEST || process.env.DATABASE_URL !== process.env.DATABASE_URL_TEST) {
    throw new Error("Refusing to truncate: DATABASE_URL is not the test database.");
  }
  await db.execute(sql`truncate table "rate_events"`);
  Object.assign(auth, { signIns: 0, signUps: 0 });
  ip.value = "203.0.113.10";
});

describe("sign-in rate limit", () => {
  it("refuses the 6th wrong password for one email, without even trying it", async () => {
    for (let i = 0; i < 5; i++) expect((await attempt("wrong")).error).toBe("Email or password is incorrect");
    expect((await attempt(auth.correctPassword)).error).toMatch(/Too many attempts/);
    expect(auth.signIns).toBe(5);
    // Another account isn't locked by it.
    await expect(attempt(auth.correctPassword, "b@udah.test")).rejects.toThrow("REDIRECT /");
  });

  it("a correct password doesn't use up the limit", async () => {
    for (let i = 0; i < 6; i++) await expect(attempt(auth.correctPassword)).rejects.toThrow("REDIRECT /");
  });

  it("limits one IP across many emails", async () => {
    for (let i = 0; i < 20; i++) await attempt("wrong", `user${i}@udah.test`);
    expect((await attempt("wrong", "new@udah.test")).error).toMatch(/Too many attempts/);
    ip.value = "203.0.113.11";
    expect((await attempt("wrong", "new@udah.test")).error).toBe("Email or password is incorrect");
  });
});

describe("sign-up rate limit", () => {
  it("allows 10 new accounts per IP per hour", async () => {
    const signUpAs = (i: number) => signUp({}, form({ name: "N", email: `n${i}@udah.test`, password: "password-123", timezone: "America/Toronto" }));
    for (let i = 0; i < 10; i++) await expect(signUpAs(i)).rejects.toThrow("REDIRECT /");
    expect((await signUpAs(10)).error).toMatch(/Too many new accounts/);
    expect(auth.signUps).toBe(10);
  });
});
