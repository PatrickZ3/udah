"use server";

import { APIError } from "better-auth/api";
import { and, eq } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db/client";
import { pushSubscriptions } from "@/lib/db/schema";
import { clientIp, HOUR_MS, MINUTE_MS, overLimit, rateKey, recordHits, type Limit } from "@/lib/rate-limit";
import { safePath } from "@/lib/url";
import { timeZoneSchema } from "@/lib/validation/timezone";

export type AuthFormState = { error?: string };

const email = z.email("Enter a valid email address").trim().toLowerCase();
const password = z
  .string()
  .min(8, "Password must be at least 8 characters")
  .max(128, "Password must be at most 128 characters");

const signUpSchema = z.object({
  name: z.string().trim().min(1, "Enter your name").max(100),
  email,
  password,
  // Filled in by the browser. Without JS it's empty, so fall back to the
  // project's home zone; Settings and the mismatch banner let the user fix it.
  timezone: z
    .string()
    .transform((tz) => tz || "America/Toronto")
    .pipe(timeZoneSchema),
});

const signInSchema = z.object({ email, password: z.string().min(1, "Enter your password") });

// Guessing passwords: 5 wrong per email and 20 per IP in 15 min. Creating accounts: 10 per
// IP per hour (a shared network can still sign up a family). Decision S.
const signInLimits = (email: string, ip: string): Limit[] => [
  { key: rateKey("signin-email", email), max: 5, windowMs: 15 * MINUTE_MS },
  { key: rateKey("signin-ip", ip), max: 20, windowMs: 15 * MINUTE_MS },
];
const signUpLimits = (ip: string): Limit[] => [{ key: rateKey("signup-ip", ip), max: 10, windowMs: HOUR_MS }];
const TOO_MANY = "Too many attempts. Try again in 15 minutes.";

function firstIssue(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Check the form and try again";
}

export async function signUp(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const parsed = signUpSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: firstIssue(parsed.error) };

  const h = await headers();
  const limits = signUpLimits(clientIp(h));
  if (await overLimit(limits)) return { error: "Too many new accounts from this network. Try again in an hour." };
  await recordHits(limits); // every attempt counts, so failed ones can't probe for free

  try {
    await auth.api.signUpEmail({ body: parsed.data, headers: h });
  } catch (e) {
    if (e instanceof APIError) return { error: e.message || "Couldn't create your account" };
    throw e;
  }
  redirect("/");
}

export async function signIn(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const parsed = signInSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: firstIssue(parsed.error) };

  const h = await headers();
  const limits = signInLimits(parsed.data.email, clientIp(h));
  if (await overLimit(limits)) return { error: TOO_MANY };

  try {
    await auth.api.signInEmail({ body: parsed.data, headers: h });
  } catch (e) {
    // One message for both cases, so the form doesn't reveal which emails exist.
    if (e instanceof APIError) {
      await recordHits(limits); // only failures count: a correct password is never slowed down
      return { error: "Email or password is incorrect" };
    }
    throw e;
  }
  // Only same-site paths, so ?next= can't be used to bounce people to another site.
  redirect(safePath(formData.get("next")) ?? "/");
}

/** `endpoint`: this browser's push subscription, removed so its reminders stop with the session. */
export async function signOut(endpoint?: string): Promise<void> {
  const h = await headers();
  const session = await auth.api.getSession({ headers: h });
  if (session && typeof endpoint === "string") {
    await db.delete(pushSubscriptions).where(and(eq(pushSubscriptions.userId, session.user.id), eq(pushSubscriptions.endpoint, endpoint)));
  }
  await auth.api.signOut({ headers: h });
  redirect("/sign-in");
}
