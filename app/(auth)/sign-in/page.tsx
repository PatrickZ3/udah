import type { Metadata } from "next";
import { Suspense } from "react";
import { DemoForm } from "@/components/auth/demo-form";
import { SignInForm } from "@/components/auth/sign-in-form";

export const metadata: Metadata = { title: "Sign in · Udah?" };

export default function SignInPage({ searchParams }: PageProps<"/sign-in">) {
  return (
    <section className="flex flex-col gap-5">
      <h1 className="sr-only">Sign in</h1>
      <Suspense fallback={<SignInForm />}>
        <SignInWithNext searchParams={searchParams} />
      </Suspense>
      <DemoForm />
    </section>
  );
}

/** ?next= is checked again by the sign-in action (safePath); here it's only passed along. */
async function SignInWithNext({ searchParams }: { searchParams: PageProps<"/sign-in">["searchParams"] }) {
  const { next, deleted } = await searchParams;
  return (
    <>
      {deleted === "1" && (
        <p role="status" className="rounded-card border border-border bg-surface p-4">
          Your account and all its data have been deleted.
        </p>
      )}
      <SignInForm next={typeof next === "string" ? next : undefined} />
    </>
  );
}
