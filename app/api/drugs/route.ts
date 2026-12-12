import { z } from "zod";
import { getSession } from "@/lib/access";
import { dinSchema, getDrugInfo, searchDrugs, toFormFill } from "@/lib/drugs/dpd";

const querySchema = z.union([
  z.object({ din: dinSchema }),
  z.object({ q: z.string().trim().min(3).max(60) }),
]);

// Add medication's lookup: ?q= (brand name or DIN) lists products, ?din= returns what to fill in.
// Signed-in only, so the app isn't an open proxy to Health Canada.
export async function GET(request: Request) {
  if (!(await getSession())) return Response.json({ error: "Sign in first." }, { status: 401 });
  const params = Object.fromEntries(new URL(request.url).searchParams);
  const parsed = querySchema.safeParse(params.din ? { din: params.din } : { q: params.q ?? "" });
  if (!parsed.success) return Response.json({ error: "Type at least 3 letters or an 8-digit DIN." }, { status: 400 });

  try {
    if ("din" in parsed.data) {
      const info = await getDrugInfo(parsed.data.din);
      return info ? Response.json({ fill: toFormFill(info) }) : Response.json({ error: "No product with that DIN." }, { status: 404 });
    }
    return Response.json({ matches: await searchDrugs(parsed.data.q) });
  } catch (e) {
    console.error(e);
    return Response.json({ error: "Couldn't reach Health Canada. Enter it manually." }, { status: 502 });
  }
}
