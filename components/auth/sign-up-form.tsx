"use client";

import Link from "next/link";
import { useActionState, useSyncExternalStore } from "react";
import { signUp, type AuthFormState } from "@/actions/auth";
import { Button, buttonVariants } from "@/components/ui/button";
import { FieldHint } from "@/components/field-hint";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const noSubscribe = () => () => {};
const browserTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

export function SignUpForm() {
  const [state, action, pending] = useActionState<AuthFormState, FormData>(signUp, {});
  // The server can't know the browser's zone: it renders "" and the browser
  // fills in the real value after hydration, without a mismatch.
  const timezone = useSyncExternalStore(noSubscribe, browserTimeZone, () => "");

  return (
    <form action={action} className="flex flex-col gap-5" aria-describedby={state.error ? "form-error" : undefined}>
      <div className="flex flex-col gap-2">
        <Label htmlFor="name">Your name</Label>
        <Input id="name" name="name" autoComplete="name" required maxLength={100} />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="email">Email</Label>
        <Input id="email" name="email" type="email" autoComplete="email" required />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="password">Password</Label>
        <FieldHint id="password-hint" hint="At least 8 characters.">
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={8}
          maxLength={128}
          aria-describedby="password-hint"
        />
        </FieldHint>
      </div>
      <input type="hidden" name="timezone" value={timezone} />

      {state.error && (
        <p id="form-error" role="alert" className="font-bold text-missed-strong">
          {state.error}
        </p>
      )}

      <Button type="submit" disabled={pending}>
        {pending ? "Creating account…" : "Create account"}
      </Button>
      <Link href="/sign-in" className={buttonVariants({ variant: "outline", className: "border-primary font-bold text-primary" })}>
        I already have an account
      </Link>
    </form>
  );
}
