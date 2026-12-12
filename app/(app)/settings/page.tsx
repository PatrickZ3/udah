import { Suspense } from "react";
import { DeleteAccountForm } from "@/components/settings/delete-account-form";
import { DeviceList } from "@/components/settings/device-list";
import { ReminderSettingsForm } from "@/components/settings/reminder-settings-form";
import { TimezoneSetting } from "@/components/settings/timezone-setting";
import { SignOutButton } from "@/components/sign-out-button";
import { SoundToggle } from "@/components/sound-toggle";
import { requireUser } from "@/lib/access";
import { deviceLabel } from "@/lib/device-label";
import { formatDay } from "@/lib/format";
import { getSettings, listPushDevices } from "@/lib/queries";
import { Loading } from "@/components/loading";

export const metadata = { title: "Settings · Udah?" };

const card = "rounded-card border border-border bg-surface";
const sectionLabel = "text-sm font-bold tracking-wide text-ink-muted uppercase";
const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w.match(/\p{L}/u)?.[0]?.toUpperCase() ?? "") // "Sam (demo)" → "SD", not "S("
    .join("");

// shortcut: no data export yet; JSON export arrives in V1.5 next to the doctor report (decision #17).
export default function SettingsPage() {
  return (
    <>
      <h1>Settings</h1>
      <Suspense fallback={<Loading />}>
        <SettingsContent />
      </Suspense>
    </>
  );
}

async function SettingsContent() {
  const user = await requireUser();
  const [settings, devices] = await Promise.all([getSettings(user.id), listPushDevices(user.id)]);

  return (
    <div className="flex flex-col gap-[18px] md:max-w-2xl">
      <section aria-label="Profile" className={card}>
        <div className="flex items-start gap-4 p-5">
          <span aria-hidden="true" className="flex size-14 shrink-0 items-center justify-center rounded-full bg-primary-tint text-lg font-bold text-primary">
            {initials(user.name)}
          </span>
          <div className="flex min-w-0 flex-1 flex-col gap-1">
            <p className="text-lg font-bold">{user.name}</p>
            <TimezoneSetting timezone={user.timezone} />
          </div>
        </div>
        {/* Phone only, with the name like the desktop sidebar: the bottom bar has no room for it. */}
        <SignOutButton
          formClassName="border-t border-border md:hidden"
          className="flex min-h-14 w-full items-center gap-3 rounded-b-card px-5 text-lg text-ink hover:bg-surface-muted focus-visible:outline-3 focus-visible:outline-ring"
        />
      </section>

      <h2 className={sectionLabel}>Reminders</h2>
      <div className={`${card} px-5`}>
        <DeviceList
          devices={devices.map((d) => ({ id: d.id, endpoint: d.endpoint, label: deviceLabel(d.userAgent), added: formatDay(d.createdAt, user.timezone) }))}
        />
      </div>
      <ReminderSettingsForm
        followupAfterMin={settings.followupAfterMin}
        missedAfterMin={settings.missedAfterMin}
        quietHoursStart={settings.quietHoursStart}
        quietHoursEnd={settings.quietHoursEnd}
      />

      <h2 className={sectionLabel}>Sound</h2>
      <SoundToggle enabled={settings.soundEnabled} />

      <h2 className={sectionLabel}>My data</h2>
      <DeleteAccountForm />
    </div>
  );
}
