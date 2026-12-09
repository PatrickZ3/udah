"use client";

import { useActionState, useState } from "react";
import { deleteAccount, type SettingsFormState } from "@/actions/settings";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { stopThisBrowser } from "@/lib/push-client";
import { DELETE_CONFIRMATION } from "@/lib/validation/settings";

/** Typed confirmation, then a hard delete of the account and every record (decision #17). */
export function DeleteAccountForm() {
  const [state, action, pending] = useActionState<SettingsFormState, FormData>(async (prev, fd) => {
    await stopThisBrowser(); // the server rows go with the account; this drops the browser's own subscription
    return deleteAccount(prev, fd);
  }, {});
  const [typed, setTyped] = useState("");
  const ready = typed.trim().toLowerCase() === DELETE_CONFIRMATION;

  return (
    <form action={action} className="flex flex-col gap-4 rounded-card border border-border bg-surface p-5">
      <p>
        This permanently deletes your account, medications, dose history, reminders and settings. It can&apos;t be undone.
      </p>
      <div className="flex flex-col gap-2">
        <label htmlFor="confirm-delete">
          Type <strong>{DELETE_CONFIRMATION}</strong> to confirm
        </label>
        <Input
          id="confirm-delete"
          name="confirm"
          autoComplete="off"
          autoCapitalize="none"
          value={typed}
          onChange={(e) => setTyped(e.target.value)}
          aria-invalid={state.error ? true : undefined}
          aria-describedby={state.error ? "delete-error" : undefined}
        />
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <Button type="submit" variant="destructive" disabled={!ready || pending}>
          {pending ? "Deleting…" : "Delete my account"}
        </Button>
        <p aria-live="polite" id="delete-error" className="text-destructive">
          {state.error ?? ""}
        </p>
      </div>
    </form>
  );
}
