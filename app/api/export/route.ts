import { getSession } from "@/lib/access";
import { buildExport } from "@/lib/export";
import { localDateKey } from "@/lib/schedule/expand";

// Settings → "Download my data" (decision #17): everything the user recorded, as JSON, straight
// to this browser. Like the doctor report (core rule 8), never stored, emailed or linked.
export async function GET() {
  const session = await getSession();
  if (!session) return new Response("Sign in to download your data.", { status: 401 });
  const { user } = session;
  const data = await buildExport(user);
  return new Response(JSON.stringify(data, null, 2), {
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Content-Disposition": `attachment; filename="udah-data-${localDateKey(new Date(), user.timezone)}.json"`,
      "Cache-Control": "private, no-store",
    },
  });
}
