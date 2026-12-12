import { z } from "zod";
import { formatTimeOfDay } from "@/lib/format";

// Pharmacies near you (F17). Pure: the browser calls Overpass itself (decision AA), so the
// location never reaches Udah?'s server. Everything here is unit-tested without the network.

// Volunteer-run servers that go down or refuse busy IPs: try the main one, then a mirror.
export const OVERPASS_URLS = ["https://overpass-api.de/api/interpreter", "https://overpass.private.coffee/api/interpreter"];
export const SEARCH_RADIUS_M = 5000;
export const NEAR_RADIUS_M = 2000;
const WALK_M_PER_MIN = 80; // ~4.8 km/h

export type LatLon = { lat: number; lon: number };

/** ~100 m precision is plenty for a 5 km search and shares less with Overpass. */
export const roundForQuery = ({ lat, lon }: LatLon): LatLon => ({ lat: Math.round(lat * 1000) / 1000, lon: Math.round(lon * 1000) / 1000 });

export function overpassQuery({ lat, lon }: LatLon, radiusM = SEARCH_RADIUS_M): string {
  return `[out:json][timeout:20];nwr["amenity"="pharmacy"](around:${radiusM},${lat},${lon});out center tags 60;`;
}

// Overpass is outside data: validate before showing any of it.
const element = z.object({
  type: z.string(),
  id: z.number(),
  lat: z.number().optional(),
  lon: z.number().optional(),
  center: z.object({ lat: z.number(), lon: z.number() }).optional(),
  tags: z.record(z.string(), z.string()).default({}),
});
export const overpassResponse = z.object({ elements: z.array(element) });

export type Pharmacy = LatLon & {
  id: string;
  name: string;
  distanceM: number;
  phone: string | null;
  hours: HoursStatus;
};

/** Great-circle distance in metres (haversine). */
export function distanceM(a: LatLon, b: LatLon): number {
  const rad = Math.PI / 180;
  const dLat = (b.lat - a.lat) * rad;
  const dLon = (b.lon - a.lon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371000 * Math.asin(Math.sqrt(h));
}

export const walkMinutes = (m: number) => Math.max(1, Math.round(m / WALK_M_PER_MIN));
export const formatDistance = (m: number) => (m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1)} km`);

/** Elements → pharmacies sorted nearest first. `now` is the device's local time (the pharmacies are near it). */
export function toPharmacies(data: unknown, here: LatLon, now: Date): Pharmacy[] {
  const { elements } = overpassResponse.parse(data);
  return elements
    .flatMap((e) => {
      const pos = e.lat !== undefined && e.lon !== undefined ? { lat: e.lat, lon: e.lon } : e.center;
      if (!pos) return [];
      const phone = (e.tags.phone ?? e.tags["contact:phone"])?.split(";")[0].trim() || null;
      return [
        {
          id: `${e.type}/${e.id}`,
          name: e.tags.name ?? e.tags.brand ?? "Pharmacy",
          ...pos,
          distanceM: distanceM(here, pos),
          phone,
          hours: hoursStatus(e.tags.opening_hours, now),
        },
      ];
    })
    .sort((a, b) => a.distanceM - b.distanceM);
}

export const directionsUrl = ({ lat, lon }: LatLon) => `https://www.google.com/maps/dir/?api=1&destination=${lat},${lon}`;
export const telHref = (phone: string) => `tel:${phone.replace(/[^\d+]/g, "")}`;

// ── Opening hours ─────────────────────────────────────────────────────────────
// shortcut: reads only the common OSM forms ("24/7", "Mo-Fr 09:00-21:00; Sa 10:00-18:00", "Su off",
// overnight ranges, "PH off" ignored). Anything else is "unknown"; switch to the opening_hours
// package if many real pharmacies land there.

export type HoursStatus = { kind: "open"; until: string | null } | { kind: "closed" } | { kind: "unknown" };

const DAYS = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"];
type Week = [number, number][][]; // per day (Mo = 0): [startMin, endMin], end may pass 1440

function parseDays(spec: string): number[] | null {
  const days: number[] = [];
  for (const part of spec.split(",")) {
    const [from, to = from] = part.split("-").map((d) => DAYS.indexOf(d));
    if (from < 0 || to < 0) return null;
    for (let d = from; ; d = (d + 1) % 7) {
      days.push(d);
      if (d === to) break;
    }
  }
  return days;
}

function parseTimes(spec: string): [number, number][] | null {
  const ranges: [number, number][] = [];
  for (const part of spec.split(",")) {
    const m = /^(\d{1,2}):(\d{2})-(\d{1,2}):(\d{2})$/.exec(part);
    if (!m) return null;
    const start = +m[1] * 60 + +m[2];
    let end = +m[3] * 60 + +m[4];
    if (start >= 1440 || end > 1440) return null;
    if (end <= start) end += 1440; // overnight, e.g. 22:00-02:00
    ranges.push([start, end]);
  }
  return ranges;
}

export function parseOpeningHours(raw: string): Week | null {
  const s = raw.trim();
  if (s === "24/7") return Array.from({ length: 7 }, () => [[0, 1440]]);
  const week: Week = Array.from({ length: 7 }, () => []);
  let any = false;
  for (const rule of s.split(";").map((r) => r.trim()).filter(Boolean)) {
    if (/^PH\s+(off|closed)$/i.test(rule)) continue;
    const m = /^(?:([A-Za-z,-]+)\s+)?(.+)$/.exec(rule)!;
    const days = m[1] ? parseDays(m[1]) : [0, 1, 2, 3, 4, 5, 6];
    if (!days) return null;
    const off = /^(off|closed)$/i.test(m[2]);
    const times = off ? [] : parseTimes(m[2].replace(/\s+/g, ""));
    if (!times) return null;
    // Later rules replace earlier ones for the days they name (OSM semantics).
    for (const d of days) week[d] = times;
    any = true;
  }
  return any ? week : null;
}

export function hoursStatus(raw: string | undefined, now: Date): HoursStatus {
  const week = raw ? parseOpeningHours(raw) : null;
  if (!week) return { kind: "unknown" };
  if (week.every((d) => d.length === 1 && d[0][0] === 0 && d[0][1] >= 1440)) return { kind: "open", until: null };
  const today = (now.getDay() + 6) % 7;
  const min = now.getHours() * 60 + now.getMinutes();
  const label = (end: number) => (end % 1440 === 0 ? "midnight" : formatTimeOfDay(`${Math.floor((end % 1440) / 60)}:${end % 60}`));
  for (const [start, end] of week[today]) if (start <= min && min < end) return { kind: "open", until: label(end) };
  for (const [, end] of week[(today + 6) % 7]) if (end > 1440 && min < end - 1440) return { kind: "open", until: label(end) };
  return { kind: "closed" };
}
