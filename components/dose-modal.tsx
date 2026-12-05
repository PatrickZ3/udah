import { DoseSheet } from "@/components/dose-sheet";
import { UrlModal } from "@/components/modal";
import { requireUser } from "@/lib/access";
import { loadDoseView } from "@/lib/dose-view";

type Search = Promise<Record<string, string | string[] | undefined>>;
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v);

/**
 * Opens the dose modal when the URL has ?dose=<occurrenceId> (decision B). Render it
 * inside <Suspense> on any page that links to doses; notification taps use /?dose=….
 */
export async function DoseModalFromQuery({ searchParams }: { searchParams: Search }) {
  const query = await searchParams;
  const occurrenceId = one(query.dose);
  if (!occurrenceId) return null;
  const user = await requireUser();
  const view = await loadDoseView(user, occurrenceId, { status: one(query.status), when: one(query.when) });
  return (
    <UrlModal key={occurrenceId} param="dose" extra={["status", "when"]} title="Log dose">
      <DoseSheet view={view} />
    </UrlModal>
  );
}
