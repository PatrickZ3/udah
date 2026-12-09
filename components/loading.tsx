/** A page's Suspense fallback. data-loading lets app/(app)/template.tsx wait for the real content before sliding it in. */
export function Loading({ children = "Loading…" }: { children?: React.ReactNode }) {
  return (
    <p data-loading className="text-ink-muted">
      {children}
    </p>
  );
}
