import { Document, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import { percentTaken } from "@/lib/adherence";
import { formatDay } from "@/lib/format";
import { periodLabel, sideEffectLine, type ReportData, type ReportOptions, type ReportPeriod } from "@/lib/report";

// The same content as the on-screen preview (app/(app)/report), laid out for paper.
// shortcut: built-in Helvetica, so names outside Latin-1 (e.g. Chinese) won't render. Upgrade by Font.register-ing a TTF of Atkinson Hyperlegible Next.

const INK = "#15221d"; // --ink, --ink-muted, --border in app/globals.css
const MUTED = "#4a5852";
const BORDER = "#e3e7e2";

const s = StyleSheet.create({
  page: { padding: 48, paddingBottom: 64, fontFamily: "Helvetica", fontSize: 11, color: INK, lineHeight: 1.4 },
  header: { flexDirection: "row", justifyContent: "space-between", alignItems: "flex-end", borderBottom: `1 solid ${BORDER}`, paddingBottom: 10, marginBottom: 16 },
  title: { fontSize: 18, fontFamily: "Helvetica-Bold", lineHeight: 1.2, marginBottom: 2 },
  muted: { color: MUTED },
  big: { fontSize: 32, fontFamily: "Helvetica-Bold", lineHeight: 1, marginRight: 12 },
  overall: { flexDirection: "row", alignItems: "flex-end", marginBottom: 18 },
  section: { marginBottom: 14 },
  h: { fontSize: 10, fontFamily: "Helvetica-Bold", color: MUTED, letterSpacing: 0.8, textTransform: "uppercase", marginBottom: 6 },
  row: { flexDirection: "row", paddingVertical: 3, borderBottom: `0.5 solid ${BORDER}` },
  bold: { fontFamily: "Helvetica-Bold" },
  footer: { position: "absolute", left: 48, bottom: 28, fontSize: 9, color: MUTED },
});

/** The report as a react-pdf <Document>. Called as a function (not a component) so its type fits renderToBuffer. */
export function reportDocument({ name, period, options, data, timeZone }: { name: string; period: ReportPeriod; options: ReportOptions; data: ReportData; timeZone: string }) {
  const pct = percentTaken(data.total);
  const { taken, skipped, missed, total } = data.total;
  const line = [`${taken} of ${total} doses`, skipped > 0 && `${skipped} skipped`, missed > 0 && `${missed} not logged`].filter(Boolean).join(" · ");
  return (
    <Document title={`Udah? report, ${periodLabel(period)}`} author="Udah?" creator="Udah?" producer="Udah?">
      <Page size="LETTER" style={s.page}>
        <View style={s.header}>
          <View>
            <Text style={s.title}>{name}</Text>
            <Text style={s.muted}>Medication record · Udah?</Text>
          </View>
          <Text>{periodLabel(period)}</Text>
        </View>

        {pct === null ? (
          <Text style={s.section}>No doses were due in this period.</Text>
        ) : (
          <View style={s.overall}>
            <Text style={s.big}>{pct}%</Text>
            <View>
              <Text>recorded doses taken</Text>
              <Text style={s.muted}>{line}</Text>
            </View>
          </View>
        )}

        {data.medications.length > 0 && (
          <View style={s.section}>
            <Text style={s.h}>Medications</Text>
            {data.medications.map((m) => (
              <View key={m.id} style={s.row} wrap={false}>
                <Text style={{ flex: 3 }}>{m.name}</Text>
                <Text style={[s.muted, { flex: 3 }]}>{m.when}</Text>
                <Text style={[s.muted, { flex: 2, textAlign: "right" }]}>
                  {m.taken} of {m.total}
                </Text>
                <Text style={[s.bold, { flex: 1, textAlign: "right" }]}>{percentTaken(m)}%</Text>
              </View>
            ))}
          </View>
        )}

        {data.skipReasons.length > 0 && (
          <View style={s.section}>
            <Text style={s.h}>Reasons given for skipped doses</Text>
            <Text>{data.skipReasons.map((r) => `${r.name} ${r.count}`).join(" · ")}</Text>
          </View>
        )}

        {options.sideEffects && data.sideEffects.length > 0 && (
          <View style={s.section}>
            <Text style={s.h}>Side effects reported</Text>
            {data.sideEffects.map((e) => (
              <Text key={`${e.name}|${e.medication}`}>{sideEffectLine(e)}</Text>
            ))}
          </View>
        )}

        {options.notes && data.notes.length > 0 && (
          <View style={s.section}>
            <Text style={s.h}>My notes for the doctor</Text>
            {data.notes.map((n) => (
              <Text key={n.at.getTime() + n.medication} style={{ marginBottom: 4 }}>
                <Text style={s.muted}>
                  {formatDay(n.at, timeZone)}, {n.medication}:
                </Text>{" "}
                {n.text}
              </Text>
            ))}
          </View>
        )}

        <Text style={s.footer} fixed>
          Self-reported in Udah? Not a medical record. It does not give medical advice.
        </Text>
      </Page>
    </Document>
  );
}
