/** Must stay visible on every screen (CLAUDE.md: not medical software). */
export function Disclaimer({ className = "" }: { className?: string }) {
  return <p className={`mt-auto pt-6 text-sm text-ink-muted ${className}`}>Udah? records what you report. It does not give medical advice.</p>;
}
