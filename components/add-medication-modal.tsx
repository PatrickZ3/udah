import { createMedication } from "@/actions/medications";
import { MedicationForm } from "@/components/medication-form";
import { UrlModal } from "@/components/modal";
import { requireUser } from "@/lib/access";
import { newMedicationDefaults } from "@/lib/medication-defaults";

type Search = Promise<Record<string, string | string[] | undefined>>;

/** Opens Add medication when the URL has ?add=1 (the "+" buttons). Render inside <Suspense>. */
export async function AddMedicationModalFromQuery({ searchParams }: { searchParams: Search }) {
  if ((await searchParams).add !== "1") return null;
  const user = await requireUser();
  return (
    <UrlModal param="add" title="Add medication">
      {/* On success createMedication redirects to the new medication, which closes this. */}
      <MedicationForm action={createMedication} submitLabel="Add medication" showSupply inModal defaults={newMedicationDefaults(user.timezone)} />
    </UrlModal>
  );
}
