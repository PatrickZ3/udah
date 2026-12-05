// Pure URL helpers, shared by the proxy, sign-in and the URL-driven modals.

const BASE = "http://udah.invalid";

/**
 * A redirect target that stays on this site: an absolute path ("/x?y"), never
 * "//evil.test", "https://evil.test" or "/\evil". Returns null for anything else.
 */
export function safePath(value: unknown): string | null {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) return null;
  try {
    const url = new URL(value, BASE);
    return url.origin === BASE ? url.pathname + url.search : null;
  } catch {
    return null;
  }
}

/** `pathname` + `search` with some params set (string) or removed (null). */
export function withParams(pathname: string, search: string, changes: Record<string, string | null>): string {
  const params = new URLSearchParams(search);
  for (const [k, v] of Object.entries(changes)) {
    if (v === null) params.delete(k);
    else params.set(k, v);
  }
  const qs = params.toString();
  return qs ? `${pathname}?${qs}` : pathname;
}
