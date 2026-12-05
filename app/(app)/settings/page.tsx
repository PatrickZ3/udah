import { Suspense } from "react";
import { SoundToggle } from "@/components/sound-toggle";
import { requireUser } from "@/lib/access";
import { getSettings } from "@/lib/queries";

export const metadata = { title: "Settings · Udah?" };

// shortcut: only the sound switch for now; reminders, devices, quiet hours and
// missed-after arrive with step 8.
export default function SettingsPage() {
  return (
    <>
      <h1>Settings</h1>
      <Suspense fallback={<p className="text-ink-muted">Loading…</p>}>
        <SettingsContent />
      </Suspense>
    </>
  );
}

async function SettingsContent() {
  const user = await requireUser();
  const settings = await getSettings(user.id);
  return <SoundToggle enabled={settings.soundEnabled} />;
}
