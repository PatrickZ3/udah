import { describe, expect, it } from "vitest";
import { distanceM, formatDistance, hoursStatus, parseOpeningHours, roundForQuery, searchUrl, telHref, toPharmacies, walkMinutes } from "@/lib/pharmacies";

// Local times: 2026-12-14 is a Monday.
const at = (day: number, hh: number, mm = 0) => new Date(2026, 11, 14 + day, hh, mm);
const MON = 0, SAT = 5, SUN = 6;

describe("hoursStatus", () => {
  const weekdays = "Mo-Fr 09:00-21:00; Sa 10:00-18:00; Su off";

  it("is open until the closing time", () => {
    expect(hoursStatus(weekdays, at(MON, 12))).toEqual({ kind: "open", until: "9:00 PM" });
    expect(hoursStatus(weekdays, at(SAT, 17, 59))).toEqual({ kind: "open", until: "6:00 PM" });
  });

  it("is closed outside the hours, at the closing minute and on days off", () => {
    expect(hoursStatus(weekdays, at(MON, 8, 59))).toEqual({ kind: "closed" });
    expect(hoursStatus(weekdays, at(MON, 21))).toEqual({ kind: "closed" });
    expect(hoursStatus(weekdays, at(SUN, 12))).toEqual({ kind: "closed" });
  });

  it("handles 24/7, midnight and overnight ranges", () => {
    expect(hoursStatus("24/7", at(SUN, 3))).toEqual({ kind: "open", until: null });
    expect(hoursStatus("Mo-Su 08:00-24:00", at(MON, 23))).toEqual({ kind: "open", until: "midnight" });
    // Sunday night's 22:00-02:00 is still open early Monday.
    expect(hoursStatus("Su 22:00-02:00", at(MON, 1, 30))).toEqual({ kind: "open", until: "2:00 AM" });
    expect(hoursStatus("Su 22:00-02:00", at(MON, 2))).toEqual({ kind: "closed" });
  });

  it("reads split hours, day lists and wrapping day ranges; later rules win", () => {
    expect(hoursStatus("Mo,We 09:00-12:00,13:00-17:00", at(MON, 12, 30))).toEqual({ kind: "closed" });
    expect(hoursStatus("Mo,We 09:00-12:00,13:00-17:00", at(MON, 14))).toEqual({ kind: "open", until: "5:00 PM" });
    expect(hoursStatus("Sa-Mo 10:00-14:00", at(MON, 11)).kind).toBe("open");
    expect(hoursStatus("Mo-Su 09:00-21:00; Su off", at(SUN, 12))).toEqual({ kind: "closed" });
    expect(hoursStatus("Mo-Fr 09:00-18:00; PH off", at(MON, 10)).kind).toBe("open");
  });

  it("is unknown for missing or unsupported hours", () => {
    expect(hoursStatus(undefined, at(MON, 12))).toEqual({ kind: "unknown" });
    for (const raw of ["", "Mo-Fr 09:00-17:00; Dec 25 off", "sunrise-sunset", "Mo-Fr 9am-5pm", "Xx 09:00-17:00", "Mo 09:00-25:00"]) {
      expect(parseOpeningHours(raw), raw).toBeNull();
    }
  });
});

describe("distances", () => {
  it("measures about 1.11 km per 0.01° of latitude and formats it", () => {
    const d = distanceM({ lat: 43.65, lon: -79.38 }, { lat: 43.66, lon: -79.38 });
    expect(d).toBeGreaterThan(1100);
    expect(d).toBeLessThan(1120);
    expect(formatDistance(447)).toBe("450 m");
    expect(formatDistance(1234)).toBe("1.2 km");
    expect(walkMinutes(450)).toBe(6);
    expect(walkMinutes(10)).toBe(1);
  });

  it("rounds the location to ~100 m and searches a bounded box around it", () => {
    expect(roundForQuery({ lat: 43.651234, lon: -79.383456 })).toEqual({ lat: 43.651, lon: -79.383 });
    const url = new URL(searchUrl({ lat: 43.651, lon: -79.383 }));
    expect(url.origin).toBe("https://nominatim.openstreetmap.org");
    expect(url.searchParams.get("bounded")).toBe("1");
    // 5 km ≈ 0.0449° of latitude and ≈ 0.0621° of longitude at Toronto.
    expect(url.searchParams.get("viewbox")).toBe("-79.4451,43.6959,-79.3209,43.6061");
  });
});

describe("toPharmacies", () => {
  const here = { lat: 43.65, lon: -79.38 };
  const hit = (id: number, lat: number, extra: object = {}) => ({ osm_type: "node", osm_id: id, lat: String(lat), lon: "-79.38", category: "amenity", type: "pharmacy", ...extra });

  it("sorts nearest first, merges pages without repeats, and fills defaults", () => {
    const list = toPharmacies(
      [
        [
          hit(2, 43.66, { osm_type: "way", name: "", extratags: { brand: "Shoppers", "contact:phone": "+1 416-555-0100; +1 416-555-0101" } }),
          hit(1, 43.651, { name: "Corner Pharmacy", extratags: { opening_hours: "24/7" } }),
          hit(5, 43.651, { category: "shop", type: "chemist", name: "Not a pharmacy" }),
          hit(6, 43.75, { name: "Over 5 km" }),
        ],
        [hit(1, 43.651, { name: "Corner Pharmacy" }), hit(3, 43.652, { extratags: null })],
      ],
      here,
      at(MON, 12),
    );
    expect(list.map((p) => p.id)).toEqual(["node/1", "node/3", "way/2"]);
    expect(list[0]).toMatchObject({ name: "Corner Pharmacy", phone: null, hours: { kind: "open", until: null } });
    expect(list[1]).toMatchObject({ name: "Pharmacy", lat: 43.652, hours: { kind: "unknown" } });
    expect(list[2]).toMatchObject({ name: "Shoppers", phone: "+1 416-555-0100" });
  });

  it("rejects a malformed reply", () => {
    expect(() => toPharmacies([{ error: "nope" }], here, at(MON, 12))).toThrow();
  });

  it("makes a dialable tel: link", () => {
    expect(telHref("+1 (416) 555-0100")).toBe("tel:+14165550100");
    expect(telHref("+1 416 555 0100 ext. 12")).toBe("tel:+14165550100");
    expect(telHref("+1-416-555-0100 x12")).toBe("tel:+14165550100");
  });
});
