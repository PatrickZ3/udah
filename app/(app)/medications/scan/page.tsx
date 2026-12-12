import Form from "next/form";
import Link from "next/link";
import { Suspense } from "react";
import { CekSays } from "@/components/cek-says";
import { DinScanner } from "@/components/din-scanner";
import { ProductFacts } from "@/components/drug-details";
import { Loading } from "@/components/loading";
import { buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { requireUser } from "@/lib/access";
import { dinSchema, getDrugInfo, type DrugInfo } from "@/lib/drugs/dpd";

export const metadata = { title: "Scan the DIN · Udah?" };

type Search = PageProps<"/medications/scan">["searchParams"];
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);
const card = "rounded-card border border-border bg-surface p-5";

/** Scan the DIN (F15): the camera, or with ?din= the "Is this your medication?" check. */
export default function ScanPage({ searchParams }: PageProps<"/medications/scan">) {
  return (
    <Suspense fallback={<Loading />}>
      <Scan searchParams={searchParams} />
    </Suspense>
  );
}

async function Scan({ searchParams }: { searchParams: Search }) {
  const q = await searchParams;
  const din = one(q.din);
  if (din === undefined) return <DinScanner />;
  const user = await requireUser();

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
  const fixing = one(q.fix) === "1" || !info;

  return (
    <div className="mx-auto flex max-w-xl flex-col gap-5">
      <h1>Add medication</h1>
      {/* Cek only when there's a match to check; errors stay plain. */}
      {info && <CekSays mood="hello">Cek, cek! Is this your medication?</CekSays>}

      {fixing ? (
        <Form action="/medications/scan" className={`${card} flex flex-col gap-3`}>
          <label htmlFor="din" className="font-bold">DIN (8 digits on the label)</label>
          <Input id="din" name="din" defaultValue={din} inputMode="numeric" pattern="\d{8}" maxLength={8} required autoFocus={Boolean(info)} />
          {!info && (
            <p role="alert">
              {failed
                ? "Couldn't reach Health Canada's Drug Product Database right now. Try again in a few minutes."
                : "Health Canada's Drug Product Database has no product with that DIN. Check the 8 digits on your label."}
            </p>
          )}
          <button type="submit" className={buttonVariants({ size: "lg" })}>Look it up</button>
        </Form>
      ) : (
        <div className={`${card} flex items-center justify-between gap-3`}>
          <div>
            <p className="text-ink-muted">Read from your photo</p>
            <p className="font-mono text-2xl font-bold">DIN {din}</p>
          </div>
          <Link href={`/medications/scan?din=${din}&fix=1`} className="flex min-h-11 min-w-11 items-center justify-center font-bold text-primary underline underline-offset-4">
            Fix it
          </Link>
        </div>
      )}

      {info && (
        <>
          <h2 className="text-2xl font-bold text-balance break-words">{[info.brandName, info.descriptor].filter(Boolean).join(" ")}</h2>
          <ProductFacts info={info} timeZone={user.timezone} className="-mt-2 border-2 border-primary" />
        </>
      )}
      {info && <p className="text-ink-muted">Check the name and strength match your label. Next, you&rsquo;ll set when you take it.</p>}

      <div className="flex flex-col items-center gap-2">
        {info && (
          <Link href={`/medications?add=1&din=${info.din}`} className={buttonVariants({ size: "lg", className: "w-full" })}>
            Yes, set the schedule
          </Link>
        )}
        <Link href="/medications/scan" className="flex min-h-11 items-center font-bold text-primary underline underline-offset-4">
          {info ? "No, scan again" : "Scan again"}
        </Link>
        {!info && (
          <Link href="/medications?add=1" className="flex min-h-11 items-center font-bold text-primary underline underline-offset-4">
            Enter it yourself
          </Link>
        )}
      </div>
    </div>
  );
}

