"use client";

import { useCallback, useTransition } from "react";
import { clearDose, takeNow, type TakeWhen } from "@/actions/doses";
import { useFeedback } from "@/components/feedback";
import { playSuccess } from "@/lib/sound";

/**
 * The "dose just got taken" behaviour, independent of any markup: sound (if on),
 * check animation flag, and a toast with Undo. Undo deletes the dose_events row,
 * which is the exact previous state because this only runs for unlogged doses.
 */
export function useDoseFeedback(soundEnabled: boolean) {
  const { showToast, markRecentlyTaken, forgetTaken } = useFeedback();

  const celebrateTaken = useCallback(
    (occurrenceId: string) => {
      if (soundEnabled) playSuccess();
      markRecentlyTaken(occurrenceId);
      showToast("Marked taken", {
        label: "Undo",
        onClick: () => {
          forgetTaken(occurrenceId);
          void clearDose(occurrenceId).then(() => showToast("Undone. The dose is not logged."));
        },
      });
    },
    [soundEnabled, markRecentlyTaken, forgetTaken, showToast],
  );

  return { celebrateTaken, showToast };
}

/** One-tap Taken: now (today's doses) or at the scheduled time (a missed dose). */
export function useTakeDose(soundEnabled: boolean) {
  const { celebrateTaken, showToast } = useDoseFeedback(soundEnabled);
  const [pending, startTransition] = useTransition();

  const take = useCallback(
    (occurrenceId: string, when: TakeWhen = "now") =>
      startTransition(async () => {
        const result = await takeNow(occurrenceId, when);
        if (result === "ok") celebrateTaken(occurrenceId);
        else if (result === "already") showToast("This dose was already logged.");
        else if (result === "before-start") showToast("Open the dose to log one from before you started tracking.");
        else showToast("This dose can be logged from 1 hour before it's due.");
      }),
    [celebrateTaken, showToast],
  );

  return { take, pending };
}
