import { PharmacyFinder } from "@/components/pharmacy-finder";

export const metadata = { title: "Pharmacies near you · Udah?" };

/** Pharmacies near you (F17). No user data here: the search runs in the browser (decision AA). */
export default function PharmaciesPage() {
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-4">
      <h1>Pharmacies near you</h1>
      <PharmacyFinder />
      <p className="text-ink-muted">
        Stock and prices aren&rsquo;t shown. Prescription medications are filled at the pharmacy, so call ahead to check they have yours. Places and hours come from{" "}
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-4">
          &copy; OpenStreetMap contributors<span className="sr-only"> (opens in a new tab)</span>
        </a>{" "}
        and may be out of date.
      </p>
    </div>
  );
}
