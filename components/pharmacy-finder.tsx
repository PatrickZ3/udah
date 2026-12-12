"use client";

import { LocateFixed, Phone } from "lucide-react";
import dynamic from "next/dynamic";
import { useState } from "react";
import { buttonVariants } from "@/components/ui/button";
import {
  directionsUrl,
  formatDistance,
  NEAR_RADIUS_M,
  OVERPASS_URLS,
  overpassQuery,
  roundForQuery,
  telHref,
  toPharmacies,
  walkMinutes,
  type LatLon,
  type Pharmacy,
} from "@/lib/pharmacies";

// Leaflet touches `window` on import, so the map loads in the browser only.
const PharmacyMap = dynamic(() => import("@/components/pharmacy-map").then((m) => m.PharmacyMap), {
  ssr: false,
  loading: () => <div className="h-56 rounded-card border border-border bg-surface-muted" />,
});

type State =
  | { step: "idle" }
  | { step: "locating" | "searching" }
  | { step: "error"; message: string }
  | { step: "done"; here: LatLon; places: Pharmacy[] };

const card = "rounded-card border border-border bg-surface p-4";
const chip =
  "flex min-h-11 items-center rounded-full border border-border-strong bg-surface px-4 aria-pressed:border-2 aria-pressed:border-primary aria-pressed:bg-primary-soft aria-pressed:font-bold aria-pressed:text-primary focus-visible:ring-3 focus-visible:ring-ring/50 focus-visible:outline-none";

function locate(): Promise<LatLon> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error("Your browser can't share a location here."));
    navigator.geolocation.getCurrentPosition(
      (p) => resolve({ lat: p.coords.latitude, lon: p.coords.longitude }),
      (e) =>
        reject(
          new Error(
            e.code === e.PERMISSION_DENIED
              ? "Location is off for this site. Turn it on in your browser's settings, then try again."
              : "Couldn't find your location. Try again in a moment.",
          ),
        ),
      { enableHighAccuracy: false, timeout: 15_000, maximumAge: 60_000 },
    );
  });
}

/** Pharmacies near you (F17). Location is read once on tap, kept in memory only (core rule 10). */
export function PharmacyFinder() {
  const [state, setState] = useState<State>({ step: "idle" });
  const [openNow, setOpenNow] = useState(true);
  const [near, setNear] = useState(false);
  const [listOnly, setListOnly] = useState(false);

  async function search() {
    setState({ step: "locating" });
    let here: LatLon;
    try {
      here = await locate();
    } catch (e) {
      return setState({ step: "error", message: (e as Error).message });
    }
    setState({ step: "searching" });
    // Straight from the browser to Overpass: Udah?'s server never sees the location (decision AA).
    const body = new URLSearchParams({ data: overpassQuery(roundForQuery(here)) });
    for (const url of OVERPASS_URLS) {
      try {
        const res = await fetch(url, { method: "POST", body, signal: AbortSignal.timeout(25_000) });
        if (!res.ok) throw new Error(`Overpass ${res.status}`);
        // Parsing inside the try: a ban or error page comes back as 200 with no elements.
        return setState({ step: "done", here, places: toPharmacies(await res.json(), here, new Date()) });
      } catch (e) {
        console.error(url, e);
      }
    }
    setState({ step: "error", message: "Couldn't reach OpenStreetMap right now. Try again in a few minutes." });
  }

  if (state.step !== "done") {
    const busy = state.step === "locating" || state.step === "searching";
    return (
      <section className={`${card} flex flex-col gap-3`}>
        <p>Find pharmacies within 5 km. Udah? asks for your location once, uses it for this search only and never saves it.</p>
        {state.step === "error" && <p role="alert" className="font-bold text-warning-ink">{state.message}</p>}
        <button type="button" onClick={search} disabled={busy} className={buttonVariants({ size: "lg" })}>
          <LocateFixed aria-hidden="true" />
          {state.step === "locating" ? "Finding your location…" : state.step === "searching" ? "Searching…" : state.step === "error" ? "Try again" : "Find pharmacies near me"}
        </button>
      </section>
    );
  }

  const shown = state.places
    .filter((p) => !openNow || p.hours.kind !== "closed")
    .filter((p) => !near || p.distanceM <= NEAR_RADIUS_M);

  return (
    <>
      <p className="flex items-center gap-2 text-ink-muted">
        <LocateFixed aria-hidden="true" className="size-4 shrink-0 text-[#2F7DD1]" />
        Using your location for this search only. Not saved.
      </p>
      <div role="group" aria-label="Filters" className="flex flex-wrap gap-2">
        <button type="button" aria-pressed={openNow} onClick={() => setOpenNow(!openNow)} className={chip}>Open now</button>
        <button type="button" aria-pressed={near} onClick={() => setNear(!near)} className={chip}>Within 2 km</button>
        <button type="button" aria-pressed={listOnly} onClick={() => setListOnly(!listOnly)} className={chip}>List only</button>
      </div>

      {!listOnly && shown.length > 0 && <PharmacyMap key={shown.map((p) => p.id).join()} here={state.here} places={shown} />}

      {shown.length === 0 ? (
        <p className={card} role="status">
          {state.places.length === 0 ? "No pharmacies found within 5 km on OpenStreetMap." : "No pharmacies match these filters. Try turning one off."}
        </p>
      ) : (
        <ol aria-label="Pharmacies, nearest first" className="flex flex-col gap-3">
          {shown.map((p, i) => (
            <PharmacyCard key={p.id} place={p} n={i + 1} />
          ))}
        </ol>
      )}
    </>
  );
}

function PharmacyCard({ place: p, n }: { place: Pharmacy; n: number }) {
  const known = p.hours.kind !== "unknown";
  return (
    <li className={`${card} flex flex-col gap-3`}>
      <div className="flex items-start gap-3">
        <span aria-hidden="true" className={`flex size-7 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white ${known ? "bg-primary" : "bg-[#5B6762]"}`}>
          {n}
        </span>
        <div className="flex min-w-0 flex-col">
          <h2 className="text-[17px] font-bold break-words">
            <span className="sr-only">{n}. </span>
            {p.name}
          </h2>
          <p className="text-ink-muted">
            {formatDistance(p.distanceM)} · {walkMinutes(p.distanceM)} min walk
          </p>
          <p className={`font-bold ${p.hours.kind === "open" ? "text-primary" : "text-warning-ink"}`}>
            {p.hours.kind === "open"
              ? p.hours.until
                ? `Open until ${p.hours.until}`
                : "Open 24 hours"
              : p.hours.kind === "closed"
                ? "Closed now"
                : "Hours not listed. Call to confirm"}
          </p>
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <a href={directionsUrl(p)} target="_blank" rel="noopener noreferrer" className={buttonVariants({ size: "lg" })}>
          Directions<span className="sr-only"> to {p.name} (opens maps)</span>
        </a>
        {p.phone ? (
          <a href={telHref(p.phone)} className={buttonVariants({ variant: "outline", size: "lg" })}>
            <Phone aria-hidden="true" /> Call<span className="sr-only"> {p.name}</span>
          </a>
        ) : (
          <p className="flex items-center justify-center text-center text-ink-muted">No phone listed</p>
        )}
      </div>
    </li>
  );
}
