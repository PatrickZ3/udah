// Dev-only: one reminder run, as QStash would trigger it every 5 min in production (decision C).
// Sends real pushes to devices subscribed on the database in DATABASE_URL (the dev branch).
// Usage: npx tsx scripts/dispatch-reminders.ts
// Keep it running:  while true; do npx tsx scripts/dispatch-reminders.ts; sleep 60; done
import { loadEnvConfig } from "@next/env";

async function main() {
  loadEnvConfig(process.cwd());
  const { dispatchReminders } = await import("@/lib/reminders/dispatch");
  const r = await dispatchReminders();
  console.log(
    `${new Date().toLocaleTimeString()}: ${r.notifications} notification(s) to ${r.devices} device(s), ${r.users} user(s) checked` +
      (r.failedUsers ? `, ${r.failedUsers} failed` : ""),
  );
}

main().then(
  () => process.exit(0),
  (e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  },
);
