// Segmented choices from the mockups ("Taken | Skipped", "Daily | Weekly | Interval"),
// built on real radio/checkbox inputs so keyboard and screen readers work as usual.

/** A button-like label wrapping a visually hidden input; selected = primary-soft + 2px primary border. */
export const choiceClass =
  "flex min-h-12 cursor-pointer items-center justify-center rounded-control border border-border-strong bg-surface px-4 text-center has-checked:border-2 has-checked:border-primary has-checked:bg-primary-soft has-checked:font-bold has-checked:text-primary has-focus-visible:ring-3 has-focus-visible:ring-ring/50";

/** Rounded chips for short options (skip reasons). */
export const chipClass =
  "flex min-h-12 cursor-pointer items-center rounded-full border border-border-strong bg-surface px-5 has-checked:border-2 has-checked:border-warning-ink has-checked:bg-warning-bg has-checked:font-bold has-checked:text-warning-ink-strong has-focus-visible:ring-3 has-focus-visible:ring-ring/50";

export function Choice({
  className = choiceClass,
  children,
  ...input
}: React.InputHTMLAttributes<HTMLInputElement> & { className?: string; children: React.ReactNode }) {
  return (
    <label className={className}>
      <input {...input} className="sr-only" />
      {children}
    </label>
  );
}
