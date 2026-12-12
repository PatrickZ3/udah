import { afterEach, describe, expect, it, vi } from "vitest";

// cacheLife only works inside Next's cache scope; here the functions just run.
vi.mock("next/cache", () => ({ cacheLife: () => {} }));
const { formatStrength, getDrugInfo, searchDrugs, toFormFill } = await import("@/lib/drugs/dpd");

// Shapes copied from real DPD responses (LIPITOR, DIN 02230711).
const responses: Record<string, unknown> = {
  drugproduct: [
    { drug_code: 49973, class_name: "Human", drug_identification_number: "02230711", brand_name: "LIPITOR", descriptor: "", company_name: "BGP PHARMA ULC" },
  ],
  activeingredient: [{ ingredient_name: "ATORVASTATIN (ATORVASTATIN CALCIUM)", strength: "10", strength_unit: "MG", dosage_value: "", dosage_unit: "" }],
  form: [{ pharmaceutical_form_name: "Tablet" }],
  route: [{ route_of_administration_name: "Oral" }],
  schedule: [{ schedule_name: "PRESCRIPTION" }],
  status: { status: "Marketed" }, // DPD returns an object here, not an array
  therapeuticclass: [{ tc_atc_number: "C10AA05", tc_atc: "ATORVASTATIN" }],
};

function mockFetch(overrides: Record<string, unknown> = {}, status = 200) {
  const calls: string[] = [];
  vi.stubGlobal("fetch", async (url: string) => {
    calls.push(url);
    const path = new URL(url).pathname.split("/").filter(Boolean).at(-1)!;
    const body = path in overrides ? overrides[path] : responses[path];
    return new Response(JSON.stringify(body), { status });
  });
  return calls;
}

afterEach(() => vi.unstubAllGlobals());

describe("getDrugInfo", () => {
  it("keeps Health Canada's text as published", async () => {
    mockFetch();
    const info = await getDrugInfo("02230711");
    expect(info).toMatchObject({
      drugCode: 49973,
      brandName: "LIPITOR",
      company: "BGP PHARMA ULC",
      ingredients: [{ name: "ATORVASTATIN (ATORVASTATIN CALCIUM)", strength: "10 MG" }],
      forms: ["Tablet"],
      routes: ["Oral"],
      schedules: ["PRESCRIPTION"],
      status: "Marketed",
      atc: ["ATORVASTATIN (C10AA05)"],
    });
    expect(Date.parse(info!.fetchedAt)).not.toBeNaN();
  });

  it("null for an unknown DIN, without further calls", async () => {
    const calls = mockFetch({ drugproduct: [] });
    expect(await getDrugInfo("00000000")).toBeNull();
    expect(calls).toHaveLength(1);
  });

  it("null for a malformed DIN, without calling Health Canada", async () => {
    const calls = mockFetch();
    expect(await getDrugInfo("123")).toBeNull();
    expect(calls).toHaveLength(0);
  });

  it("retries dropped connections, but not HTTP errors", async () => {
    let drops = 2;
    mockFetch();
    const answer = globalThis.fetch;
    vi.stubGlobal("fetch", async (url: string) => {
      if (drops-- > 0) throw new TypeError("fetch failed", { cause: { code: "ECONNRESET" } });
      return answer(url);
    });
    expect(await getDrugInfo("02230711")).toMatchObject({ brandName: "LIPITOR" });

    const calls = mockFetch({}, 500);
    await expect(getDrugInfo("02230711")).rejects.toThrow();
    expect(calls).toHaveLength(1);
  });

  it("gives up after 3 tries when the connection keeps dropping", async () => {
    let tries = 0;
    vi.stubGlobal("fetch", async () => {
      tries++;
      throw new TypeError("fetch failed");
    });
    await expect(getDrugInfo("02230711")).rejects.toThrow("fetch failed");
    expect(tries).toBe(3);
  });

  it("doesn't retry a timeout, so an outage fails fast", async () => {
    let tries = 0;
    vi.stubGlobal("fetch", async () => {
      tries++;
      throw new DOMException("signal timed out", "TimeoutError");
    });
    await expect(getDrugInfo("02230711")).rejects.toThrow("timed out");
    expect(tries).toBe(1);
  });

  it("throws when Health Canada fails, so the error isn't cached", async () => {
    mockFetch({}, 500);
    await expect(getDrugInfo("02230711")).rejects.toThrow();
  });
});

describe("searchDrugs", () => {
  it("searches by brand name, or by DIN when 8 digits are typed", async () => {
    const calls = mockFetch();
    await searchDrugs(" Lipitor ");
    await searchDrugs("02230711");
    expect(calls[0]).toContain("brandname=lipitor");
    expect(calls[1]).toContain("din=02230711");
  });

  it("drops veterinary products and duplicate DINs, at most 20", async () => {
    const row = (din: string, class_name = "Human") => ({ drug_code: 1, class_name, drug_identification_number: din, brand_name: "X", company_name: "C" });
    const many = Array.from({ length: 30 }, (_, i) => row(String(10000000 + i)));
    mockFetch({ drugproduct: [row("99999999", "Veterinary"), row("10000000"), ...many] });
    const found = await searchDrugs("xyz");
    expect(found).toHaveLength(20);
    expect(found.map((m) => m.din)).not.toContain("99999999");
    expect(new Set(found.map((m) => m.din)).size).toBe(20);
  });
});

describe("formatStrength", () => {
  it("adds the per-dose amount for liquids", () =>
    expect(formatStrength({ ingredient_name: "A", strength: "250", strength_unit: "MG", dosage_value: "5", dosage_unit: "ML" })).toBe("250 MG / 5 ML"));
  it("empty when no strength is listed", () => expect(formatStrength({ ingredient_name: "A", strength: "", strength_unit: "" })).toBe(""));
});

describe("toFormFill", () => {
  const base = {
    drugCode: 1,
    din: "02230711",
    brandName: "LIPITOR",
    descriptor: "",
    company: "",
    ingredients: [{ name: "ATORVASTATIN", strength: "10 MG" }],
    forms: ["Tablet"],
    routes: [],
    schedules: [],
    status: "",
    atc: [],
    fetchedAt: "",
  };

  it("fills name, strength, unit and DIN", () =>
    expect(toFormFill(base)).toEqual({ name: "LIPITOR", strength: "10 mg", unit: "tablet", din: "02230711" }));

  it("maps liquids to mL and joins several ingredients", () =>
    expect(
      toFormFill({ ...base, forms: ["Suspension"], ingredients: [{ name: "A", strength: "250 MG / 5 ML" }, { name: "B", strength: "62.5 MG / 5 ML" }] }),
    ).toMatchObject({ strength: "250 mg / 5 mL + 62.5 mg / 5 mL", unit: "mL" }));

  it("leaves a too-long strength blank", () =>
    expect(toFormFill({ ...base, forms: ["Powder For Solution"], ingredients: Array(8).fill({ name: "A", strength: "1000 MG / 5 ML" }) })).toMatchObject({
      unit: "mL",
      strength: "",
    }));

  it("null unit when no form matches", () => expect(toFormFill({ ...base, forms: ["Kit"] }).unit).toBeNull());
});
