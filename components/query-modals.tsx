import { Camera } from "lucide-react";
import Link from "next/link";
import { createMedication, updateMedication } from "@/actions/medications";
import { DoseSheet } from "@/components/dose-sheet";
import { DrugDetails } from "@/components/drug-details";
import { MedicationDetail } from "@/components/medication-detail";
import { MedicationForm } from "@/components/medication-form";
import { PharmacyFinder } from "@/components/pharmacy-finder";
import { UrlModal } from "@/components/modal";
import { RefillSheet } from "@/components/refill-sheet";
import { buttonVariants } from "@/components/ui/button";
import { NotFoundError, requireUser } from "@/lib/access";
import { loadDoseView } from "@/lib/dose-view";
import { dinSchema, getDrugInfo, toFormFill, type FormFill } from "@/lib/drugs/dpd";
import { medLabel } from "@/lib/format";
import { editMedicationDefaults, newMedicationDefaults } from "@/lib/medication-defaults";
import { getMedication, getUnitsLeft } from "@/lib/queries";
import { localDateKey } from "@/lib/schedule/expand";
import { pickDateKey } from "@/lib/schedule/items";
import { one } from "@/lib/utils";

type Search = Promise<Record<string, string | string[] | undefined>>;

/**
 * Every sub-screen is a modal driven by the URL, so links, Back and deep links work
 * (decision B). Params can stack: /medications?med=A&edit=A shows Edit, and closing it
 * (dropping `edit`) brings the medication back. Only the topmost one renders:
 *   dose > pharmacies > drug > edit > refill > med > add
 * Render inside <Suspense> on any page that links to these.
 */
export async function QueryModals({ searchParams }: { searchParams: Search }) {
  const q = await searchParams;
  const [dose, drug, edit, refill, med, add, pharmacies] = [one(q.dose), one(q.drug), one(q.edit), one(q.refill), one(q.med), one(q.add), one(q.pharmacies)];
  if (!dose && !drug && !edit && !refill && !med && add !== "1" && pharmacies !== "1") return null;
  const user = await requireUser();

  if (dose) {
    const view = await loadDoseView(user, dose, { status: one(q.status), when: one(q.when) });
    return (
      <UrlModal key={`dose-${dose}`} param="dose" extra={["status", "when"]} title="Log dose">
        <DoseSheet view={view} />
      </UrlModal>
    );
  }

  // No user data: the search runs in the browser (decision AA). Stacks on Drug details, so closing returns to it.
  if (pharmacies === "1") {
    return (
      <UrlModal key="pharmacies" param="pharmacies" title="Pharmacies near you">
        <PharmacyFinder />
      </UrlModal>
    );
  }

  // Public Health Canada data, so any DIN may be shown; opened from a medication, closing returns to it.
  if (drug) {
    return (
      <UrlModal key={`drug-${drug}`} param="drug" title="Drug details">
        <DrugDetails din={drug} timeZone={user.timezone} pharmaciesHref={`/medications?${new URLSearchParams({ ...(med && { med }), drug, pharmacies: "1" })}`} />
      </UrlModal>
    );
  }

  const medId = edit ?? refill ?? med;
  if (medId) {
    const found = await getMedication(user.id, medId).catch((e) => {
      if (e instanceof NotFoundError) return null;
      throw e;
    });
    const param = edit ? "edit" : refill ? "refill" : "med";
    if (!found) {
      return (
        <UrlModal key={`${param}-missing`} param={param} title="Not found">
          <p>This medication couldn&apos;t be found.</p>
        </UrlModal>
      );
    }
    if (edit) {
      return (
        <UrlModal key={`edit-${medId}`} param="edit" title={`Edit ${found.name}`}>
          <p className="text-ink-muted">Changing the schedule only affects doses from now on. Past doses and what you recorded stay as they were.</p>
          <MedicationForm action={updateMedication.bind(null, found.id)} submitLabel="Save changes" showSupply={false} inModal lookup defaults={editMedicationDefaults(found, user.timezone)} />
        </UrlModal>
      );
    }
    if (refill) {
      return (
        <UrlModal key={`refill-${medId}`} param="refill" title={`Refill ${medLabel(found)}`}>
          <RefillSheet medicationId={found.id} unit={found.unit} unitsLeft={(await getUnitsLeft(user.id, [found])).get(found.id) ?? null} />
        </UrlModal>
      );
    }
    return (
      <UrlModal key={`med-${medId}`} param="med" title={medLabel(found)}>
        <MedicationDetail user={user} med={found} />
      </UrlModal>
    );
  }

  // ?start= prefills the start date (an empty past day links here); future or bad values fall back to today.
  const start = pickDateKey(one(q.start), localDateKey(new Date(), user.timezone));
  // ?din= comes from the scan confirm screen; if Health Canada fails, the form just starts blank.
  const din = one(q.din);
  const info = din && dinSchema.safeParse(din).success ? await getDrugInfo(din).catch(() => null) : null;
  return (
    <UrlModal key={`add-${info?.din ?? ""}`} param="add" extra={["start", "din"]} title="Add medication">
      {!info && (
        <Link href="/medications/scan" className={buttonVariants({ variant: "outline", size: "lg" })}>
          <Camera aria-hidden="true" /> Scan the label
        </Link>
      )}
      {/* On success createMedication redirects to the new medication's modal. */}
      <MedicationForm
        action={createMedication}
        submitLabel="Add medication"
        showSupply
        inModal
        lookup
        defaults={{ ...newMedicationDefaults(user.timezone, start), ...(info && fillDefaults(toFormFill(info))) }}
      />
    </UrlModal>
  );
}

// Keep the blank form's unit when Health Canada's form doesn't map to one.
const fillDefaults = ({ unit, ...rest }: FormFill) => (unit ? { ...rest, unit } : rest);
