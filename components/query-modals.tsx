import { createMedication, updateMedication } from "@/actions/medications";
import { DoseSheet } from "@/components/dose-sheet";
import { MedicationDetail } from "@/components/medication-detail";
import { MedicationForm } from "@/components/medication-form";
import { UrlModal } from "@/components/modal";
import { RefillSheet } from "@/components/refill-sheet";
import { NotFoundError, requireUser } from "@/lib/access";
import { loadDoseView } from "@/lib/dose-view";
import { medLabel } from "@/lib/format";
import { editMedicationDefaults, newMedicationDefaults } from "@/lib/medication-defaults";
import { getMedication } from "@/lib/queries";
import { localDateKey } from "@/lib/schedule/expand";
import { pickDateKey } from "@/lib/schedule/items";

type Search = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/**
 * Every sub-screen is a modal driven by the URL, so links, Back and deep links work
 * (decision B). Params can stack: /medications?med=A&edit=A shows Edit, and closing it
 * (dropping `edit`) brings the medication back. Only the topmost one renders:
 *   dose > edit > refill > med > add
 * Render inside <Suspense> on any page that links to these.
 */
export async function QueryModals({ searchParams }: { searchParams: Search }) {
  const q = await searchParams;
  const [dose, edit, refill, med, add] = [one(q.dose), one(q.edit), one(q.refill), one(q.med), one(q.add)];
  if (!dose && !edit && !refill && !med && add !== "1") return null;
  const user = await requireUser();

  if (dose) {
    const view = await loadDoseView(user, dose, { status: one(q.status), when: one(q.when) });
    return (
      <UrlModal key={`dose-${dose}`} param="dose" extra={["status", "when"]} title="Log dose">
        <DoseSheet view={view} />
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
          <MedicationForm action={updateMedication.bind(null, found.id)} submitLabel="Save changes" showSupply={false} inModal defaults={editMedicationDefaults(found, user.timezone)} />
        </UrlModal>
      );
    }
    if (refill) {
      return (
        <UrlModal key={`refill-${medId}`} param="refill" title={`Refill ${medLabel(found)}`}>
          <RefillSheet medicationId={found.id} unit={found.unit} />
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
  return (
    <UrlModal key="add" param="add" extra={["start"]} title="Add medication">
      {/* On success createMedication redirects to the new medication's modal. */}
      <MedicationForm action={createMedication} submitLabel="Add medication" showSupply inModal defaults={newMedicationDefaults(user.timezone, start)} />
    </UrlModal>
  );
}
