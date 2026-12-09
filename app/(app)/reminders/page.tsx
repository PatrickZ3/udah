import { Suspense } from "react";
import { TurnOnReminders } from "@/components/turn-on-reminders";
import { requireUser } from "@/lib/access";
import { getSettings } from "@/lib/queries";
import { Loading } from "@/components/loading";

export const metadata = { title: "Turn on reminders · Udah?" };

/** Shown after the first medication is added (?first=1), and linked from Today and Settings. */
export default function RemindersPage({ searchParams }: PageProps<"/reminders">) {
  return (
    <Suspense fallback={<Loading />}>
      <Reminders searchParams={searchParams} />
    </Suspense>
  );
}

async function Reminders({ searchParams }: { searchParams: PageProps<"/reminders">["searchParams"] }) {
  const user = await requireUser();
  const [settings, { first }] = await Promise.all([getSettings(user.id), searchParams]);
  return <TurnOnReminders followupAfterMin={settings.followupAfterMin} step={first === "1"} />;
}
