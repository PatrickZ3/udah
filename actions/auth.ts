"use server";

import { APIError } from "better-auth/api";
import { and, eq } from "drizzle-orm";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { db } from "@/lib/db/client";
import { pushSubscriptions } from "@/lib/db/schema";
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

function firstIssue(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Check the form and try again";
}

export async function signUp(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const parsed = signUpSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: firstIssue(parsed.error) };

  try {
    await auth.api.signUpEmail({ body: parsed.data, headers: await headers() });
  } catch (e) {
    if (e instanceof APIError) return { error: e.message || "Couldn't create your account" };
    throw e;
  }
  redirect("/");
}

export async function signIn(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const parsed = signInSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: firstIssue(parsed.error) };

  try {
    await auth.api.signInEmail({ body: parsed.data, headers: await headers() });
  } catch (e) {
    // One message for both cases, so the form doesn't reveal which emails exist.
    if (e instanceof APIError) return { error: "Email or password is incorrect" };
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
