// OCR misreads on labels: letters that look like digits.
const DIGIT_LOOKALIKES: Record<string, string> = { O: "0", o: "0", D: "0", Q: "0", I: "1", l: "1", "|": "1", i: "1", S: "5", s: "5", B: "8", Z: "2", z: "2" };
const toDigits = (s: string) => s.replace(/\s/g, "").replace(/[OoDQIl|iSsBZz]/g, (c) => DIGIT_LOOKALIKES[c]);

/**
 * The DIN in OCR text from a label or box, or null. Pure (no I/O).
 * Prefers the 8 characters after "DIN" (OCR often reads it as "DlN" or "D1N");
 * otherwise accepts a lone 8-digit number, since labels also carry Rx and phone numbers.
 */
export function findDin(text: string): string | null {
  for (const m of text.matchAll(/\bD\s?[I1l|]\s?N\b\s*[:#.\-]?\s*([0-9OoDQIl|iSsBZz][0-9OoDQIl|iSsBZz ]{6,12})/g)) {
    const digits = toDigits(m[1]).slice(0, 8);
    if (/^\d{8}$/.test(digits)) return digits;
  }
  const lone = new Set(text.match(/(?<![\d-])\d{8}(?![\d-])/g) ?? []);
  return lone.size === 1 ? [...lone][0] : null;
}
