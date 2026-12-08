"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Cek } from "@/components/Cek";
import { Button, buttonVariants } from "@/components/ui/button";
import { currentSubscription, pushSupport, recordNotNow, turnOnReminders, type PushSupport } from "@/lib/push-client";

type State = "checking" | PushSupport | "on" | "denied" | "error";

/** The "Turn on reminders" screen (mockup 9, decision #15). */
export function TurnOnReminders({ followupAfterMin, step }: { followupAfterMin: number; step: boolean }) {
  const router = useRouter();
  const [state, setState] = useState<State>("checking");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const support = pushSupport();
    currentSubscription().then((sub) => setState(sub ? "on" : support), () => setState(support));
  }, []);

  async function turnOn() {
    setBusy(true);
    setState(await turnOnReminders());
    setBusy(false);
  }

  function notNow() {
    recordNotNow();
    router.push("/");
  }

  if (state === "on") {
    return (
      <section className="flex flex-col items-start gap-4" aria-live="polite">
        <Cek mood="udah" />
        <h1>Reminders are on</h1>
        <p className="text-lg">Udah? will check in at dose time on this device.</p>
        <Link href="/" className={buttonVariants({ size: "lg" })}>
          Go to Today
        </Link>
      </section>
    );
  }

  return (
    <div className="flex flex-col gap-6 md:max-w-xl">
      <header className="flex flex-col gap-3">
        {step && <p className="font-bold text-ink-muted">Step 2 of 2</p>}
        <h1>Let Udah? check in at dose time</h1>
        <p className="text-lg">
          You&apos;ll get one reminder per dose, and one follow-up only if you haven&apos;t logged it {followupAfterMin} minutes
          later.
        </p>
      </header>

      <section className="flex flex-col gap-2" aria-labelledby="preview-label">
        <h2 id="preview-label" className="text-sm font-bold tracking-wide text-ink-muted uppercase">
          Preview
        </h2>
        <div className="flex flex-col gap-4 rounded-card border border-border bg-surface p-4">
          <div className="flex items-center gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element -- the generated app icon, as it appears on a notification */}
            <img src="/brand/app-icon-192.png" alt="" width={48} height={48} className="rounded-control" />
            <p className="flex flex-col">
              <span className="font-bold">Udah?</span>
              <span>Time for your 8 PM medications</span>
            </p>
          </div>
          {/* A picture of a notification, not controls: hidden from screen readers so they aren't mistaken for buttons. */}
          <div className="grid grid-cols-2 gap-3" aria-hidden="true">
            <span className="rounded-control bg-primary-soft py-3 text-center font-bold text-primary">Taken</span>
            <span className="rounded-control bg-surface-muted py-3 text-center">Snooze 10 min</span>
          </div>
        </div>
        <p className="text-sm text-ink-muted">Drug names never show on your lock screen.</p>
      </section>

      {state !== "unsupported" && state !== "insecure" && (
        <section className="flex flex-col gap-4 rounded-card border border-border bg-surface p-5" aria-labelledby="iphone-steps">
          <h2 id="iphone-steps" className="text-lg font-bold">
            {state === "ios-install" ? "On an iPhone, add Udah? to your Home Screen first" : "On an iPhone? One extra step"}
          </h2>
          <ol className="flex flex-col gap-3">
            {["Open this page in Safari.", "Tap Share, then Add to Home Screen.", "Open Udah? from your Home Screen and tap Turn on reminders."].map(
              (text, i) => (
                <li key={text} className="flex items-start gap-4">
                  <span aria-hidden="true" className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary-soft font-bold text-primary">
                    {i + 1}
                  </span>
                  <span className="pt-1">{text}</span>
                </li>
              ),
            )}
          </ol>
          {state !== "ios-install" && <p className="text-sm text-ink-muted">Android, Windows and Mac browsers can turn reminders on right here.</p>}
        </section>
      )}

      <div className="flex flex-col items-stretch gap-3" aria-live="polite">
        {state === "unsupported" && (
          <p role="status">This browser can&apos;t show reminders. Udah? works fully without them: open the app to see what&apos;s due.</p>
        )}
        {state === "insecure" && (
          <p role="status">
            Reminders need a secure (https) connection. On this computer, open Udah? at localhost; on a phone, open it from its
            https address.
          </p>
        )}
        {state === "denied" && (
          <p role="alert" className="text-warning-ink">
            Notifications are blocked for this site. Allow them in your browser&apos;s site settings, then try again.
          </p>
        )}
        {state === "error" && (
          <p role="alert" className="text-destructive">
            Couldn&apos;t turn reminders on. Check your connection and try again.
          </p>
        )}
        {(state === "ok" || state === "denied" || state === "error" || state === "checking") && (
          <Button size="lg" onClick={turnOn} disabled={busy || state === "checking"}>
            {busy ? "Turning on…" : "Turn on reminders"}
          </Button>
        )}
        <button type="button" onClick={notNow} className="min-h-11 self-center font-bold text-primary underline underline-offset-4">
          Not now, I&apos;ll check the app myself
        </button>
      </div>
    </div>
  );
}
