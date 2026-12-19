/** Browser-side PDF generation (jsPDF). No backend involved. */
import type { jsPDF as JsPDF } from "jspdf";
import { api } from "./api";
import { catMeta, fmtDate, fmtTime, REVIEW_META, prettyKey } from "./format";
import { PERSON_META } from "./personMeta";
import type { Statement } from "./types";

const INK: [number, number, number] = [30, 41, 59];
const MUTED: [number, number, number] = [96, 112, 135];
const LINE: [number, number, number] = [220, 226, 234];
const M = 16; // page margin (mm)

/** Standard PDF fonts are Latin-1 only, so normalise typographic characters. */
const clean = (s: unknown) => String(s ?? "").replace(/[→]/g, "->").replace(/…/g, "...").replace(/[—–]/g, "-").replace(/[“”]/g, '"').replace(/[‘’]/g, "'").replace(/[^\x09\x0A\x0D\x20-\x7E\xA0-\xFF]/g, "");

let logoCache: string | null = null;
async function logo(): Promise<string | null> {
  if (logoCache) return logoCache;
  try {
    const blob = await (await fetch("/factlens-logo-pdf.png")).blob();
    logoCache = await new Promise<string>((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result)); r.onerror = rej; r.readAsDataURL(blob); });
    return logoCache;
  } catch { return null; }
}

async function newDoc(kind: string, caseLine: string) {
  const [{ jsPDF }, autoTable] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const img = await logo();
  const header = () => {
    if (img) doc.addImage(img, "PNG", M, 10, 10, 10, "factlens-logo", "FAST");
    doc.setFont("helvetica", "bold"); doc.setFontSize(13); doc.setTextColor(...INK); doc.text("FactLens", M + 13, 16.5);
    doc.setFont("helvetica", "normal"); doc.setFontSize(8); doc.setTextColor(...MUTED);
    doc.text(clean(kind), 210 - M, 14, { align: "right" }); doc.text(clean(caseLine), 210 - M, 18.5, { align: "right" });
    doc.setDrawColor(...LINE); doc.line(M, 24, 210 - M, 24);
  };
  return { doc, autoTable: autoTable.default, header };
}

function finish(doc: JsPDF, header: () => void, file: string) {
  const n = doc.getNumberOfPages();
  for (let i = 1; i <= n; i++) {
    doc.setPage(i); header();
    doc.setDrawColor(...LINE); doc.line(M, 284, 210 - M, 284);
    doc.setFont("helvetica", "normal"); doc.setFontSize(7.5); doc.setTextColor(...MUTED);
    doc.text("Fictional demonstration data. Findings are possible differences for human review - not conclusions about truthfulness or guilt.", M, 289);
    doc.text(`Page ${i} of ${n}`, 210 - M, 289, { align: "right" });
  }
  doc.save(file);
}

class Writer {
  y = 32;
  constructor(public doc: JsPDF) {}
  ensure(h: number) { if (this.y + h > 278) { this.doc.addPage(); this.y = 32; } }
  h1(t: string) { this.ensure(14); this.doc.setFont("helvetica", "bold"); this.doc.setFontSize(18); this.doc.setTextColor(...INK); this.doc.text(clean(t), M, this.y); this.y += 7; }
  h2(t: string) { this.ensure(16); this.y += 4; this.doc.setFont("helvetica", "bold"); this.doc.setFontSize(12); this.doc.setTextColor(...INK); this.doc.text(clean(t), M, this.y); this.y += 2.5; this.doc.setDrawColor(...LINE); this.doc.line(M, this.y, 210 - M, this.y); this.y += 5; }
  p(t: string, o: { size?: number; bold?: boolean; color?: [number, number, number]; indent?: number } = {}) {
    const size = o.size ?? 9.5; this.doc.setFont("helvetica", o.bold ? "bold" : "normal"); this.doc.setFontSize(size); this.doc.setTextColor(...(o.color ?? INK));
    const lines = this.doc.splitTextToSize(clean(t), 210 - 2 * M - (o.indent ?? 0)) as string[];
    const lh = size * 0.42;
    for (const l of lines) { this.ensure(lh + 1); this.doc.text(l, M + (o.indent ?? 0), this.y); this.y += lh; }
    this.y += 1.5;
  }
  box(t: string) {
    const lines = this.doc.splitTextToSize(clean(t), 210 - 2 * M - 8) as string[]; const h = lines.length * 3.8 + 6;
    this.ensure(h + 2); this.doc.setFillColor(245, 247, 250); this.doc.setDrawColor(...LINE); this.doc.roundedRect(M, this.y, 210 - 2 * M, h, 2, 2, "FD");
    this.doc.setFont("helvetica", "normal"); this.doc.setFontSize(8.5); this.doc.setTextColor(...MUTED); this.doc.text(lines, M + 4, this.y + 5); this.y += h + 4;
  }
}
const tableStyle = {
  theme: "grid" as const, margin: { left: M, right: M, top: 30, bottom: 18 },
  styles: { font: "helvetica", fontSize: 8.2, textColor: INK, lineColor: LINE, lineWidth: 0.2, cellPadding: 2, overflow: "linebreak" as const },
  headStyles: { fillColor: [241, 244, 248] as [number, number, number], textColor: INK, fontStyle: "bold" as const },
};

export async function downloadCaseReport(caseId: string, preparedBy: string) {
  const r = await api.caseRecord(caseId);
  const s = r.summary;
  const { doc, autoTable, header } = await newDoc("Case evidence report", `${s.id} · ${s.title}`);
  const w = new Writer(doc);
  const label = (wid: string) => r.witnesses.find((x) => x.id === wid)?.label ?? "-";
  const table = (head: string[], body: unknown[][], widths?: Record<number, number>) => {
    w.ensure(18);
    autoTable(doc, { ...tableStyle, startY: w.y, head: [head], body: body.map((row) => row.map(clean)), columnStyles: Object.fromEntries(Object.entries(widths ?? {}).map(([k, v]) => [k, { cellWidth: v }])) });
    w.y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 6;
  };

  w.h1(s.title);
  w.p(`${s.id}  ·  Generated ${fmtDate(new Date().toISOString(), true)}  ·  Prepared by ${preparedBy}`, { color: MUTED, size: 9 });
  w.box("FICTIONAL DEMO DATA. All cases, people, statements and media in this report are invented for a hackathon demonstration. FactLens highlights possible differences between accounts; it does not decide who is truthful or responsible. Every finding must be reviewed by a person against the original evidence.");

  w.h2("1. Case details");
  table(["Field", "Value"], [
    ["Case", `${s.id} - ${s.title}`], ["Description", s.description || "-"], ["Incident date", fmtDate(s.incident_date)], ["Location", s.location || "-"],
    ["Status", s.status.replace("_", " ")], ["Statements / witnesses", `${s.statement_count} / ${s.witness_count}`],
    ["Possible differences", `${s.finding_count} (${s.pending_count} awaiting review)`], ["Last analysis", fmtDate(s.last_analysis, true)],
  ], { 0: 45 });

  w.h2("2. Witnesses and statements");
  table(["Alias", "Role", "Source", "Statement recorded"], r.statements.map((st) => [st.witness_label, st.witness_role || "-", sourceLabel(st), fmtDate(st.created_at, true)]));

  w.h2("3. Evidence summary");
  table(["ID", "Type", "Source", "Recorded / device time", "Summary"], [
    ...r.statements.map((st) => [st.id.slice(0, 8), "Written statement", st.witness_label, fmtDate(st.created_at, true), st.text.slice(0, 140) + (st.text.length > 140 ? "..." : "")]),
    ...r.evidence.map((e) => [e.id, e.kind === "video" ? "Video" : e.kind === "audio" ? "Audio" : "Document", e.source_label, e.recorded_at ? fmtDate(e.recorded_at, true) : "Not recorded",
      `${e.description}${e.observations.length ? ` Reviewer observations: ${e.observations.map((o) => `[${o.clock ?? o.t.toFixed(1) + "s"}] ${o.note}`).join(" ")}` : ""}${e.transcript?.length ? ` Transcript (manual): ${e.transcript.map((l) => l.text).join(" ")}` : ""}`]),
  ], { 0: 20, 1: 22, 2: 30, 3: 30 });

  w.h2("4. Timeline of witness-reported times");
  w.p("Times below are what each source reported. They are not verified facts. Device clock times come from camera overlays that have not been checked.", { size: 8.5, color: MUTED });
  const timed = r.timeline.filter((e) => !e.is_self || e.time);
  const media = r.evidence.flatMap((e) => [
    ...e.observations.filter((o) => o.clock).map((o) => [o.clock!.slice(0, 5), e.source_label, `Reviewer observation: ${o.note}`, "Device clock (unverified)", ""]),
    ...(e.reported ? [[e.reported.time, e.source_label, `Audio account: ${e.reported.text}`, e.reported.approx ? "Witness-reported (approximate)" : "Witness-reported", ""]] : []),
  ]);
  const rows = [...timed.map((e) => [e.time ?? "~", e.witness_label, `${e.description}${e.is_self ? " (witness's own action)" : ""}`, e.time ? "Witness-reported" : "No time stated", e.findings.join(", ")]), ...media]
    .sort((a, b) => (String(a[0]) < String(b[0]) ? -1 : String(a[0]) > String(b[0]) ? 1 : 0))
    .map((row) => [row[0] === "~" ? "Not stated" : fmtTime(String(row[0])), ...row.slice(1)]);
  table(["Reported time", "Source", "Event", "Basis", "Linked findings"], rows, { 0: 24, 1: 30, 3: 34, 4: 22 });

  w.h2("5. Possible differences between statements");
  if (!r.findings.length) w.p("No possible differences were flagged. Corroborated details: " + (r.corroborated.map((c) => `${prettyKey(c.key)} = ${c.value} (${c.statements} statements)`).join("; ") || "none recorded") + ".");
  for (const f of r.findings) {
    w.ensure(30);
    w.p(`${f.code}  ${catMeta(f.category).label} - ${f.subject}`, { bold: true, size: 10 });
    w.p(`${label(f.witness_a_id)}: "${f.value_a}"    vs    ${label(f.witness_b_id)}: "${f.value_b}"`, { indent: 3 });
    w.p(`Source A: ${f.excerpt_a}`, { indent: 3, size: 8.5, color: MUTED });
    w.p(`Source B: ${f.excerpt_b}`, { indent: 3, size: 8.5, color: MUTED });
    w.p(`${f.explanation} Caveat: ${f.caveat}`, { indent: 3, size: 8.8 });
    w.p(`Comparison confidence: ${f.confidence_label} (${f.confidence.toFixed(2)}) · Review status: ${REVIEW_META[f.review_status]?.label ?? f.review_status}`, { indent: 3, size: 8.5, color: MUTED });
    f.notes.forEach((n) => w.p(`Reviewer note (${n.author}, ${fmtDate(n.created_at, true)}): ${n.text}`, { indent: 3, size: 8.5 }));
    w.y += 1.5;
  }

  w.h2("6. Persons linked to the case");
  if (!r.persons.length) w.p("No persons recorded for this case.");
  else table(["Ref", "Name / description", "Classification", "Identity", "Status", "Evidence"], r.persons.map((p) => [p.ref, p.name, PERSON_META[p.classification].label, p.identity === "confirmed" ? "Identity confirmed" : "Unverified", p.status, p.evidence_refs.join(", ")]), { 0: 22, 2: 26, 3: 22 });
  w.p("Classification describes the investigative status only. It is not a finding of guilt or responsibility.", { size: 8.5, color: MUTED });

  const caseNotes = r.notes.filter((n) => !n.finding_id);
  if (caseNotes.length) { w.h2("7. Case notes"); caseNotes.forEach((n) => w.p(`${n.author}, ${fmtDate(n.created_at, true)}: ${n.text}`)); }

  doc.addPage(); w.y = 32;
  w.h2("Appendix - original statements (unchanged)");
  r.statements.forEach((st) => { w.p(`${st.witness_label}${st.witness_role ? ` (${st.witness_role})` : ""} · ${sourceLabel(st)} · recorded ${fmtDate(st.created_at, true)}`, { bold: true }); w.p(st.text, { indent: 3 }); w.y += 2; });

  finish(doc, header, `FactLens_${s.id}_report.pdf`);
}

const sourceLabel = (st: Statement) => st.source_type === "manual" ? "Typed statement" : `${st.source_type.toUpperCase()} upload${st.filename ? ` (${st.filename})` : ""}`;

export async function downloadStatementPdf(caseId: string, caseTitle: string, st: Statement) {
  const { doc, header } = await newDoc("Witness statement", `${caseId} · ${caseTitle}`);
  const w = new Writer(doc);
  w.h1(`${st.witness_label} statement`);
  w.p(`${caseId} - ${caseTitle}`, { color: MUTED });
  w.box("FICTIONAL DEMO DATA. Original statement text, reproduced unchanged. Witness-reported details are not verified facts.");
  w.h2("Statement details");
  w.p(`Witness alias: ${st.witness_label}${st.witness_role ? ` · Role: ${st.witness_role}` : ""}`);
  w.p(`Source: ${sourceLabel(st)} · Recorded: ${fmtDate(st.created_at, true)} · ${st.char_count} characters`);
  w.h2("Original text");
  w.p(st.text, { size: 10.5 });
  finish(doc, header, `FactLens_${caseId}_${st.witness_label.replace(/\W+/g, "_")}.pdf`);
}
