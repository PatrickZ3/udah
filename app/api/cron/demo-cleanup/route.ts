import { timingSafeEqual } from "node:crypto";
import { deleteExpiredDemoUsers } from "@/lib/account";
import { cronEnv } from "@/lib/env";
import { deleteOldRateEvents } from "@/lib/rate-limit";

// Vercel Cron, once a day (vercel.json): deletes expired demo users with all their data,
// and rate-limit rows older than 24 h (decisions #10, #11, S). Safe to run any number of times.
export async function GET(request: Request) {
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${cronEnv().CRON_SECRET}`);
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return new Response("Unauthorized", { status: 401 });

  const deletedUsers = await deleteExpiredDemoUsers();
  await deleteOldRateEvents();
  return Response.json({ deletedUsers });
}
