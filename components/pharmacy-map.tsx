"use client";

import "leaflet/dist/leaflet.css";
import { divIcon, latLngBounds } from "leaflet";
import { AttributionControl, CircleMarker, MapContainer, Marker, TileLayer } from "react-leaflet";
import type { LatLon, Pharmacy } from "@/lib/pharmacies";

const pin = (n: number, known: boolean) =>
  divIcon({
    className: "",
    iconSize: [30, 30],
    iconAnchor: [15, 15],
    html: `<span style="display:flex;width:30px;height:30px;border-radius:15px;align-items:center;justify-content:center;font-weight:700;color:#fff;border:2px solid #fff;background:${known ? "#0F5E4F" : "#5B6762"}">${n}</span>`,
  });

/** The numbered map beside the list. Not interactive for keyboards: the list holds the same places and actions. */
export function PharmacyMap({ here, places }: { here: LatLon; places: Pharmacy[] }) {
  const bounds = latLngBounds([[here.lat, here.lon], ...places.map((p): [number, number] => [p.lat, p.lon])]).pad(0.15);
  return (
    <figure aria-label="Map of your location and the pharmacies below, numbered as in the list" className="h-56 overflow-hidden rounded-card border border-border md:h-80">
      <MapContainer bounds={bounds} keyboard={false} zoomControl={false} attributionControl={false} className="size-full">
        {/* Plain-text credit: tiny links in the corner can't be 44 px. The page links OSM's copyright page. */}
        <TileLayer url="https://tile.openstreetmap.org/{z}/{x}/{y}.png" attribution="&copy; OpenStreetMap contributors" />
        <AttributionControl prefix={false} />
        <CircleMarker center={[here.lat, here.lon]} radius={8} interactive={false} pathOptions={{ color: "#fff", weight: 3, fillColor: "#2F7DD1", fillOpacity: 1 }} />
        {places.map((p, i) => (
          <Marker key={p.id} position={[p.lat, p.lon]} icon={pin(i + 1, p.hours.kind !== "unknown")} interactive={false} keyboard={false} />
        ))}
      </MapContainer>
    </figure>
  );
}

