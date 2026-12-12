export { cn } from "cn"

/** First value of a search param (Next gives an array when a key repeats). */
export const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
