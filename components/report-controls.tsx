"use client";

import { Printer } from "lucide-react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useTransition } from "react";
import { buttonVariants } from "@/components/ui/button";

const OPTIONS = [
  { param: "effects", label: "Side effects" },
  { param: "notes", label: "My notes for the doctor" },
] as const;

/** "Include" checkboxes. State lives in the URL (?effects=0, ?notes=0), so the preview, Print and the PDF all agree. */
export function ReportIncludeOptions() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();

  function toggle(param: string, on: boolean) {
    const next = new URLSearchParams(params);
    if (on) next.delete(param);
    else next.set(param, "0");
    startTransition(() => router.replace(`${pathname}?${next}`, { scroll: false }));
  }

  return (
    <fieldset className="flex flex-col" aria-busy={pending}>
      <legend className="mb-1 text-lg font-bold">Include</legend>
      {OPTIONS.map((o) => (
        <label key={o.param} className="flex min-h-14 cursor-pointer items-center justify-between gap-4">
          {o.label}
          <input
            type="checkbox"
            checked={params.get(o.param) !== "0"}
            onChange={(e) => toggle(o.param, e.target.checked)}
            className="size-7 shrink-0 cursor-pointer accent-primary focus-visible:outline-3 focus-visible:outline-ring"
          />
        </label>
      ))}
    </fieldset>
  );
}

export function PrintButton() {
  return (
    <button type="button" onClick={() => window.print()} className={buttonVariants({ variant: "outline", className: "flex-1" })}>
      <Printer aria-hidden="true" />
      Print
    </button>
  );
}
