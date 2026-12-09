import { revalidatePath } from "next/cache";
import { z } from "zod";
import { quickLog } from "@/lib/reminders/quick-log";

// The service worker posts here when a notification's Taken / Snooze button is tapped.
// The signed token is the only authorisation (decision #8): never a userId from the body.
const bodySchema = z.object({ token: z.string().min(1).max(4000), action: z.enum(["take", "snooze"]) });

export async function POST(request: Request) {
  const parsed = bodySchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return Response.json({ ok: false }, { status: 400 });
  const result = await quickLog(parsed.data.token, parsed.data.action);
  // 401 tells sw.js to open the app instead, where the user can log it by hand.
  if (!result) return Response.json({ ok: false }, { status: 401 });
  revalidatePath("/", "layout");
  return Response.json({ ok: true, count: result.count });
}
