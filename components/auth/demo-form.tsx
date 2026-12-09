"use client";

import { useActionState, useSyncExternalStore } from "react";
import { startDemo, type DemoFormState } from "@/actions/demo";
import { Button } from "@/components/ui/button";

const noSubscribe = () => () => {};
const browserTimeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone;

export function DemoForm() {
  const [state, action, pending] = useActionState<DemoFormState, FormData>(startDemo, {});
  const timezone = useSyncExternalStore(noSubscribe, browserTimeZone, () => "");

  return (
    <form action={action} className="flex flex-col gap-2" aria-describedby={state.error ? "demo-error" : "demo-note"}>
      <input type="hidden" name="timezone" value={timezone} />
      <Button type="submit" variant="outline" disabled={pending}>
        {pending ? "Setting up the demo…" : "Try the demo"}
      </Button>
      <p id="demo-note" className="text-sm text-ink-muted">
        No sign-up. Made-up medications and 30 days of history, deleted after 24 hours.
      </p>
      {state.error && (
        <p id="demo-error" role="alert" className="font-bold text-missed-strong">
          {state.error}
        </p>
      )}
    </form>
  );
}
