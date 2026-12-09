import { Receiver } from "@upstash/qstash";
import { qstashEnv, serverEnv } from "@/lib/env";
import { dispatchReminders } from "@/lib/reminders/dispatch";

// QStash calls this every 5 minutes (core rule 6). Only requests QStash signed are run.
// A replayed signature (valid for 5 min) is harmless: dispatch never sends a reminder twice.
export async function POST(request: Request) {
  const signature = request.headers.get("upstash-signature");
  if (!signature) return new Response("Missing signature", { status: 401 });
  const body = await request.text();
  const { QSTASH_CURRENT_SIGNING_KEY, QSTASH_NEXT_SIGNING_KEY } = qstashEnv();
  const receiver = new Receiver({ currentSigningKey: QSTASH_CURRENT_SIGNING_KEY, nextSigningKey: QSTASH_NEXT_SIGNING_KEY });
  // The public URL QStash was given, not request.url (which differs behind Vercel's proxy).
  const url = `${serverEnv().BETTER_AUTH_URL}/api/cron/reminders`;
  try {
    await receiver.verify({ signature, body, url });
  } catch {
    return new Response("Invalid signature", { status: 401 });
  }
  return Response.json(await dispatchReminders());
}
