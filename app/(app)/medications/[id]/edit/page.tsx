import { Suspense } from "react";
import { updateMedication } from "@/actions/medications";
import { FormHeader } from "@/components/form-header";
import { MedicationForm } from "@/components/medication-form";
import { orNotFound, requireUser } from "@/lib/access";
import { currentSchedules, getMedication } from "@/lib/queries";
import { localDateKey } from "@/lib/schedule/expand";

export const metadata = { title: "Edit medication · Udah?" };

export default function EditMedicationPage({ params }: PageProps<"/medications/[id]/edit">) {
  return (
    <Suspense fallback={<p className="text-ink-muted">Loading…</p>}>
      <EditMedication params={params} />
    </Suspense>
  );
}

async function EditMedication({ params }: { params: PageProps<"/medications/[id]/edit">["params"] }) {
  const { id } = await params;
  const user = await requireUser();
  const med = await orNotFound(getMedication(user.id, id));
  const rows = currentSchedules(med);
  // shortcut: the form edits one schedule shape per medication (all rows share kind,
  // quantity and dates; one row per time); mixed shapes would need a per-row editor.
  const first = rows[0];

  return (
    <>
      <FormHeader title={`Edit ${med.name}`} cancelHref={`/medications/${id}`} />
      <p className="text-ink-muted">
        Changing the schedule only affects doses from now on. Past doses and what you recorded stay as they were.
      </p>
      <MedicationForm
        action={updateMedication.bind(null, id)}
        submitLabel="Save changes"
        showSupply={false}
        defaults={{
          name: med.name,
          strength: med.strength ?? "",
          unit: med.unit,
          din: med.din ?? "",
          instructions: med.instructions ?? "",
          kind: first?.kind ?? "daily",
          times: rows.length ? rows.map((r) => r.timeOfDay.slice(0, 5)) : ["08:00"],
          weekdays: first?.weekdays ?? [],
          intervalHours: first?.intervalHours ?? 8,
          quantity: first?.quantity ?? 1,
          startDate: first?.startDate ?? localDateKey(new Date(), user.timezone),
          endDate: first?.endDate ?? "",
        }}
      />
    </>
  );
}
