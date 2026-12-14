import { getDoseEvents, getSettings, listMedications } from "@/lib/queries";

/**
 * Everything one user recorded, for "Download my data". Archived medications and every schedule
 * version are included (old versions own past doses). Push keys and sessions are left out: they're
 * device secrets, not the user's records.
 */
export async function buildExport(user: { id: string; name: string; email: string; timezone: string }) {
  const [settings, active, archived, doses] = await Promise.all([
    getSettings(user.id),
    listMedications(user.id),
    listMedications(user.id, { archived: true }),
    getDoseEvents(user.id, new Date(0), new Date("9999-01-01T00:00:00Z")),
  ]);
  return {
    exportedAt: new Date().toISOString(),
    note: "Udah? records what you report. It is not medical advice.",
    profile: { name: user.name, email: user.email, timezone: user.timezone },
    settings: {
      missedAfterMin: settings.missedAfterMin,
      followupAfterMin: settings.followupAfterMin,
      refillAlertDays: settings.refillAlertDays,
      quietHoursStart: settings.quietHoursStart,
      quietHoursEnd: settings.quietHoursEnd,
      soundEnabled: settings.soundEnabled,
    },
    medications: [...active, ...archived],
    doses: doses.sort((a, b) => a.scheduledFor.getTime() - b.scheduledFor.getTime()),
  };
}
