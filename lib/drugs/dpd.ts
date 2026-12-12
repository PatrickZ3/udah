import { cacheLife } from "next/cache";
import { z } from "zod";
import { UNITS } from "@/lib/validation/medication";

// Health Canada Drug Product Database (DPD): free, no key. Server-side only (core rule 9:
// shown exactly as published, never rewritten). Cached with `use cache: remote` (decision X):
// the data is public, so a shared cache is fine (core rule 12 only covers user data).

const BASE = "https://health-products.canada.ca/api/drug";
const TIMEOUT_MS = 8000;
const SEARCH_LIMIT = 20;

export const dinSchema = z.string().regex(/^\d{8}$/, "A DIN is 8 digits");

/** Health Canada's own page for the product, which links to the product monograph. */
export const productPageUrl = (drugCode: number) => `https://health-products.canada.ca/dpd-bdpp/info?lang=eng&code=${drugCode}`;

const product = z.object({
  drug_code: z.number(),
  drug_identification_number: z.string(),
  brand_name: z.string(),
  descriptor: z.string().nullish(),
  company_name: z.string().nullish(),
  class_name: z.string().nullish(),
});
const ingredient = z.object({
  ingredient_name: z.string(),
  strength: z.string().nullish(),
  strength_unit: z.string().nullish(),
  dosage_value: z.string().nullish(),
  dosage_unit: z.string().nullish(),
});
const form = z.object({ pharmaceutical_form_name: z.string() });
const route = z.object({ route_of_administration_name: z.string() });
const schedule = z.object({ schedule_name: z.string() });
const status = z.object({ status: z.string() });
const therapeuticClass = z.object({ tc_atc_number: z.string().nullish(), tc_atc: z.string().nullish() });

export type DrugMatch = { din: string; brandName: string; company: string };

export type DrugInfo = {
  drugCode: number;
  din: string;
  brandName: string;
  descriptor: string;
  company: string;
  ingredients: { name: string; strength: string }[];
  forms: string[];
  routes: string[];
  schedules: string[];
  status: string;
  atc: string[];
  /** When this copy was fetched from Health Canada (ISO), shown as "Retrieved …". */
  fetchedAt: string;
};

const RETRY_DELAYS_MS = [300, 1000];

async function get(path: string, params: Record<string, string>): Promise<unknown> {
  const url = `${BASE}/${path}/?${new URLSearchParams({ ...params, lang: "en", type: "json" })}`;
  const res = await fetchWithRetry(url);
  // DPD answers an unknown id with 404 or an empty body; both mean "nothing".
  if (res.status === 404) return [];
  if (!res.ok) throw new Error(`Health Canada DPD ${path}: ${res.status}`);
  const text = await res.text();
  return text.trim() ? JSON.parse(text) : [];
}

/** Health Canada's server drops connections in bursts (ECONNRESET, seen 2026-12-12); one lookup makes up to
 * 7 requests and any failure fails the page. Retry network errors only; an HTTP answer is final. */
async function fetchWithRetry(url: string): Promise<Response> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS), cache: "no-store" });
    } catch (e) {
      // A timeout already waited 8 s; retrying it would stretch an outage to ~50 s per page.
      if (attempt >= RETRY_DELAYS_MS.length || (e as Error).name === "TimeoutError") throw e;
      await new Promise((r) => setTimeout(r, RETRY_DELAYS_MS[attempt]));
    }
  }
}

const list = <T>(schema: z.ZodType<T>, data: unknown): T[] => z.array(schema).parse(Array.isArray(data) ? data : [data]);

/** "10 MG" or "250 MG / 5 ML", as published. */
export function formatStrength(i: z.infer<typeof ingredient>): string {
  const per = i.dosage_value ? ` / ${i.dosage_value} ${i.dosage_unit ?? ""}`.trimEnd() : "";
  return i.strength ? `${i.strength} ${i.strength_unit ?? ""}`.trimEnd() + per : "";
}

/** One product by DIN, or null if Health Canada has none. Throws if Health Canada can't be reached. */
export async function getDrugInfo(din: string): Promise<DrugInfo | null> {
  "use cache: remote";
  // Next allows one cacheLife call per run, so each branch sets its own.
  if (!dinSchema.safeParse(din).success) {
    cacheLife("max");
    return null;
  }
  // A DIN can be listed once per class (e.g. human + veterinary); the first is enough.
  const p = list(product, await get("drugproduct", { din }))[0];
  if (!p) {
    cacheLife("days"); // a newly approved DIN shouldn't stay "not found" for a week
    return null;
  }
  cacheLife("weeks"); // CLAUDE.md: refresh drug info weekly
  const id = String(p.drug_code);
  const [ais, forms, routes, schedules, st, atc] = await Promise.all([
    get("activeingredient", { id }),
    get("form", { id }),
    get("route", { id }),
    get("schedule", { id }),
    get("status", { id }),
    get("therapeuticclass", { id }),
  ]);
  return {
    drugCode: p.drug_code,
    din: p.drug_identification_number,
    brandName: p.brand_name,
    descriptor: p.descriptor ?? "",
    company: p.company_name ?? "",
    ingredients: list(ingredient, ais).map((i) => ({ name: i.ingredient_name, strength: formatStrength(i) })),
    forms: list(form, forms).map((f) => f.pharmaceutical_form_name),
    routes: list(route, routes).map((r) => r.route_of_administration_name),
    schedules: list(schedule, schedules).map((s) => s.schedule_name),
    status: list(status, st)[0]?.status ?? "",
    atc: list(therapeuticClass, atc).flatMap((t) => (t.tc_atc ? [t.tc_atc_number ? `${t.tc_atc} (${t.tc_atc_number})` : t.tc_atc] : [])),
    fetchedAt: new Date().toISOString(),
  };
}

/** Products whose brand name contains `query`, or the one product with that DIN. */
export async function searchDrugs(query: string): Promise<DrugMatch[]> {
  "use cache: remote";
  cacheLife("days");
  const q = query.trim().toLowerCase();
  const params: Record<string, string> = /^\d{8}$/.test(q) ? { din: q } : { brandname: q };
  const seen = new Set<string>();
  return list(product, await get("drugproduct", params))
    .filter((p) => p.class_name !== "Veterinary" && !seen.has(p.drug_identification_number) && seen.add(p.drug_identification_number))
    .slice(0, SEARCH_LIMIT)
    .map((p) => ({ din: p.drug_identification_number, brandName: p.brand_name, company: p.company_name ?? "" }));
}

export type FormFill = { name: string; strength: string; unit: (typeof UNITS)[number] | null; din: string };

// Health Canada form names → our units. Anything else leaves the user's unit alone.
const UNIT_BY_FORM: [RegExp, FormFill["unit"]][] = [
  [/tablet/i, "tablet"],
  [/capsule/i, "capsule"],
  [/inhal|aerosol|spray, metered/i, "puff"],
  [/drops/i, "drop"],
  [/patch/i, "patch"],
  [/solution|suspension|syrup|liquid|elixir/i, "mL"],
];

/** What Add medication fills in from a product. The user can still change every field. */
export function toFormFill(info: DrugInfo): FormFill {
  const strength = info.ingredients
    .map((i) => i.strength.toLowerCase().replace(/\bml\b/g, "mL"))
    .filter(Boolean)
    .join(" + ");
  return {
    name: [info.brandName, info.descriptor].filter(Boolean).join(" ").slice(0, 100),
    strength: strength.length <= 50 ? strength : "",
    unit: UNIT_BY_FORM.find(([re]) => info.forms.some((f) => re.test(f)))?.[1] ?? null,
    din: info.din,
  };
}
