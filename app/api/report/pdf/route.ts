import { renderToBuffer } from "@react-pdf/renderer";
import { reportDocument } from "@/components/report-pdf";
import { getSession } from "@/lib/access";
import { pickReportOptions, pickReportPeriod } from "@/lib/report";
import { loadReport } from "@/lib/report-load";
import { localDateKey } from "@/lib/schedule/expand";

// Core rule 8: built on request and sent straight back to this browser; never stored, emailed or linked.
export async function GET(request: Request) {
  const session = await getSession();
  if (!session) return new Response("Sign in to download your report.", { status: 401 });
  const { user } = session;

  const q = new URL(request.url).searchParams;
  const params = Object.fromEntries(["range", "from", "to", "effects", "notes"].flatMap((k) => (q.has(k) ? [[k, q.get(k)!]] : [])));
  const picked = pickReportPeriod(params, localDateKey(new Date(), user.timezone));
  if ("error" in picked) return new Response(picked.error, { status: 400 });

  const data = await loadReport(user, picked.period);
  if (!data) return new Response("Add a medication first.", { status: 404 });

  const pdf = await renderToBuffer(
    reportDocument({ name: user.name, period: picked.period, options: pickReportOptions(params), data, timeZone: user.timezone }),
  );
  return new Response(new Uint8Array(pdf), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="udah-report-${picked.period.fromKey}-to-${picked.period.toKey}.pdf"`,
      // Health data: never kept by a shared cache or the browser's back/forward cache.
      "Cache-Control": "private, no-store",
    },
  });
}
