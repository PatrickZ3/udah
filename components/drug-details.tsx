import { ExternalLink, MapPin } from "lucide-react";
import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";
import { dinSchema, getDrugInfo, productPageUrl, type DrugInfo } from "@/lib/drugs/dpd";

const card = "rounded-card border border-border bg-surface p-5";
const retrieved = (iso: string, timeZone: string) =>
  new Intl.DateTimeFormat("en-US", { timeZone, month: "short", day: "numeric", year: "numeric" }).format(new Date(iso));

/** Health Canada's data for one DIN, shown in the ?drug=<din> modal (decision X). */
export async function DrugDetails({ din, timeZone, pharmaciesHref }: { din: string; timeZone: string; pharmaciesHref: string }) {
  let info: DrugInfo | null = null;
  let failed = false;
  if (dinSchema.safeParse(din).success) {
    try {
      info = await getDrugInfo(din);
    } catch (e) {
      console.error(e);
      failed = true;
    }
  }

  return (
    <>
      {info ? (
        <Details info={info} timeZone={timeZone} pharmaciesHref={pharmaciesHref} />
      ) : (
        <div role={failed ? "alert" : undefined} className={card}>
          {failed ? (
            <p>Couldn&rsquo;t reach Health Canada&rsquo;s Drug Product Database right now. Try again in a few minutes.</p>
          ) : (
            <p>Health Canada&rsquo;s Drug Product Database has no product with DIN {/^\d{1,8}$/.test(din) ? din : "like that"}. Check the 8 digits on your label.</p>
          )}
        </div>
      )}
      <p className="rounded-card bg-surface-muted p-4 text-ink-muted">
        Udah? shows official information exactly as published and never rewrites it. For questions about your own treatment, ask your pharmacist or doctor.
      </p>
    </>
  );
}

function Details({ info, timeZone, pharmaciesHref }: { info: DrugInfo; timeZone: string; pharmaciesHref: string }) {
  return (
    <>
      <h3 className="text-2xl font-bold text-balance break-words">{[info.brandName, info.descriptor].filter(Boolean).join(" ")}</h3>
      <ul aria-label="Summary" className="-mt-2 flex flex-wrap gap-2">
        {info.schedules.map((s) => (
          <li key={s} className="rounded-full bg-warning-bg px-3 py-1 font-bold text-warning-ink">
            {s}
          </li>
        ))}
        <li className="rounded-full border border-border bg-surface px-3 py-1">DIN {info.din}</li>
        {info.status && <li className="rounded-full border border-border bg-surface px-3 py-1">{info.status}</li>}
      </ul>

      <ProductFacts info={info} timeZone={timeZone} />

      <section aria-labelledby="monograph-h" className={`${card} flex flex-col gap-3`}>
        <h2 id="monograph-h" className="text-xl font-bold">
          Uses, side effects and warnings
        </h2>
        <p className="text-ink-muted">
          These are in the official product monograph, written by the manufacturer and approved by Health Canada. Health Canada&rsquo;s page for this product links to it.
        </p>
        <a href={productPageUrl(info.drugCode)} target="_blank" rel="noopener noreferrer" className={buttonVariants({ variant: "outline", size: "lg" })}>
          <ExternalLink aria-hidden="true" /> Open on Health Canada
          <span className="sr-only"> (opens in a new tab)</span>
        </a>
      </section>

      <Link href={pharmaciesHref} scroll={false} className={buttonVariants({ variant: "outline", size: "lg" })}>
        <MapPin aria-hidden="true" /> Pharmacies near you
      </Link>
    </>
  );
}

/** Health Canada's facts for a product, with source and retrieval date. Also on the scan confirm screen. */
export function ProductFacts({ info, timeZone, className = "" }: { info: DrugInfo; timeZone: string; className?: string }) {
  // Core rule 9: every value below is Health Canada's text, unchanged.
  const rows: [string, string[]][] = [
    [info.ingredients.length > 1 ? "Active ingredients" : "Active ingredient", info.ingredients.map((i) => [i.name, i.strength].filter(Boolean).join(" "))],
    ["Form", info.forms],
    ["Taken by", info.routes],
    ["Drug class (ATC)", info.atc],
    ["Manufacturer", info.company ? [info.company] : []],
    ["Schedule", info.schedules],
  ];
  return (
    <section aria-label="Product information" className={`${card} ${className}`}>
      <dl className="divide-y divide-border">
        {rows.map(([label, values]) => (
          <div key={label} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-3 py-3 first:pt-0">
            <dt className="text-ink-muted">{label}</dt>
            <dd className="text-right break-words">
              {values.length ? values.map((v) => <span key={v} className="block">{v}</span>) : <span className="text-ink-muted">Not listed</span>}
            </dd>
          </div>
        ))}
      </dl>
      <p className="border-t border-border pt-3 text-sm text-ink-muted">
        Source: Health Canada Drug Product Database. Retrieved {retrieved(info.fetchedAt, timeZone)}.
      </p>
    </section>
  );
}
