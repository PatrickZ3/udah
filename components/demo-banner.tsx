/** Shown on every app screen for demo users, so nobody mistakes the demo for a real account. */
export function DemoBanner() {
  return (
    <p role="note" className="rounded-card border border-border bg-surface p-4">
      <strong>You&apos;re trying the demo.</strong> The data is made up, and it&apos;s deleted after 24 hours.
    </p>
  );
}
