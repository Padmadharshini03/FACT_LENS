/**
 * Frontend-only data layer. It keeps the same `api` surface the pages used with the FastAPI backend,
 * but reads seeded demo data and stores changes in this browser's localStorage. No server is required.
 */
import type {
  Analysis, Dashboard, EventItem, EvidenceItem, Fact, Finding, HistoryItem, InvestigationDetail, InvestigationSummary, Note,
  Notification, Person, ReviewStatus, Statement, TimelineEvent, Witness,
} from "./types";
import snapshot from "../demo/snapshot.json";
import { CASE_CREATED, DEMO_EVIDENCE, DEMO_PERSONS, RECORDED_AT } from "../demo/extras";
import { analyseStatements, hash } from "./engine";
import { currentUser } from "./auth";

export class ApiError extends Error {
  constructor(public status: number, message: string) { super(message); }
}

interface CaseRecord {
  id: string; title: string; description: string; incident_date: string | null; location: string | null;
  status: InvestigationSummary["status"]; is_sample: boolean; created_at: string; updated_at: string;
  witnesses: Witness[]; statements: Statement[]; history: HistoryItem[]; notes: Note[];
  facts: Fact[]; events: EventItem[]; findings: Omit<Finding, "notes">[];
  corroborated: Analysis["corroborated"]; gaps: Analysis["gaps"];
  evidence: EvidenceItem[]; persons: Person[];
}
interface State { version: number; cases: CaseRecord[] }
type SnapCase = { detail: InvestigationDetail; facts: Fact[]; events: EventItem[]; findings: Finding[]; corroborated: Analysis["corroborated"]; gaps: Analysis["gaps"] };

/** Local wall-clock ISO string without timezone (all demo timestamps are local). */
function localIso(d: Date) { return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 19); }
const KEY = "factlens.data.v2";
const VERSION = 3;
const SNAP = (snapshot as unknown as { cases: SnapCase[] });

function seedCase(c: SnapCase): CaseRecord {
  const d = c.detail; const rec = RECORDED_AT[d.id] ?? []; const created = CASE_CREATED[d.id] ?? d.created_at;
  const statements = d.statements.map((s, i) => ({ ...s, created_at: rec[i] ?? s.created_at }));
  const done = localIso(new Date(new Date(statements[statements.length - 1]?.created_at ?? created).getTime() + 20 * 60000));
  const history = d.history.map((h) => ({ ...h, started_at: done, completed_at: done }));
  return {
    id: d.id, title: d.title, description: d.description, incident_date: d.incident_date, location: d.location, status: d.status,
    is_sample: true, created_at: created, updated_at: done, witnesses: d.witnesses, statements, history, notes: [],
    facts: c.facts, events: c.events, findings: c.findings.map(({ notes: _n, ...f }) => f), corroborated: c.corroborated, gaps: c.gaps,
    evidence: DEMO_EVIDENCE.filter((e) => e.case_id === d.id).map((e) => structuredClone(e)),
    persons: DEMO_PERSONS.filter((p) => p.case_id === d.id).map((p) => structuredClone(p)),
  };
}
const seedState = (): State => ({ version: VERSION, cases: [...SNAP.cases].sort((a, b) => a.detail.id.localeCompare(b.detail.id)).map(seedCase) });

let state: State = load();
function load(): State {
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) { const s = JSON.parse(raw) as State; if (s.version === VERSION && Array.isArray(s.cases)) return s; }
  } catch { /* corrupted storage → reseed */ }
  return seedState();
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify({ ...state, cases: state.cases.map((c) => ({ ...c, evidence: c.evidence.filter((e) => !e.session_only) })) })); }
  catch { /* storage full: keep in memory */ }
}
// Uploaded media lives only for this browser session (object URLs).
const sessionEvidence = new Map<string, EvidenceItem[]>();

const wait = <T,>(v: T, ms = 90) => new Promise<T>((r) => setTimeout(() => r(structuredClone(v)), ms));
const now = () => localIso(new Date());
const uid = () => hash(`${Date.now()}|${Math.random()}`).slice(0, 12);
function get(id: string): CaseRecord {
  const c = state.cases.find((x) => x.id === id);
  if (!c) throw new ApiError(404, `Investigation ${id} not found`);
  return c;
}
function requireInvestigator() {
  if (currentUser()?.role !== "investigator") throw new ApiError(403, "Your reviewer account has read-only access. Sign in as the investigator to make changes.");
}
const real = (c: CaseRecord) => c.findings.filter((f) => f.category !== "insufficient_context");
function recomputeStatus(c: CaseRecord) {
  const r = real(c);
  if (!c.statements.length || !c.history.length) c.status = "draft";
  else if (!r.length) c.status = "analysed";
  else if (r.every((f) => f.review_status === "reviewed" || f.review_status === "resolved")) c.status = "reviewed";
  else c.status = "in_review";
}
function summary(c: CaseRecord): InvestigationSummary {
  const r = real(c);
  return {
    id: c.id, title: c.title, description: c.description, incident_date: c.incident_date, location: c.location, status: c.status, is_sample: c.is_sample,
    created_at: c.created_at, updated_at: c.updated_at, statement_count: c.statements.length, witness_count: c.witnesses.length,
    finding_count: r.length, pending_count: r.filter((f) => f.review_status === "pending" || f.review_status === "needs_review").length,
    last_analysis: c.history[0]?.completed_at ?? null,
  };
}
const withNotes = (c: CaseRecord, f: Omit<Finding, "notes">): Finding => ({ ...f, notes: c.notes.filter((n) => n.finding_id === f.id) });
const touch = (c: CaseRecord) => { c.updated_at = now(); };

async function extractText(file: File): Promise<{ text: string; source_type: "txt" | "pdf"; filename: string }> {
  const ext = file.name.toLowerCase().split(".").pop();
  let text = "";
  if (ext === "txt") text = await file.text();
  else if (ext === "pdf") {
    const pdfjs = await import("pdfjs-dist");
    const worker = await import("pdfjs-dist/build/pdf.worker.min.mjs?url");
    pdfjs.GlobalWorkerOptions.workerSrc = worker.default;
    try {
      const doc = await pdfjs.getDocument({ data: new Uint8Array(await file.arrayBuffer()) }).promise;
      for (let p = 1; p <= doc.numPages; p++) {
        const page = await doc.getPage(p);
        const tc = await page.getTextContent();
        text += tc.items.map((i) => ("str" in i ? i.str : "")).join(" ") + "\n\n";
      }
    } catch { throw new ApiError(422, "Could not read this PDF. It may be damaged or password-protected."); }
  } else throw new ApiError(415, "Only .txt and .pdf files are supported.");
  text = text.replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  if (text.length < 20) throw new ApiError(422, ext === "pdf" ? "No readable text found. Scanned (image-only) PDFs need OCR, which this demo does not include." : "The file is too short (minimum 20 characters).");
  return { text, source_type: ext, filename: file.name };
}

function addStatementTo(c: CaseRecord, label: string, role: string, text: string, source: Statement["source_type"], filename: string | null): Statement {
  const t = text.trim();
  if (t.length < 20) throw new ApiError(422, "Statement is too short (minimum 20 characters).");
  if (c.statements.some((s) => s.text.trim() === t)) throw new ApiError(409, "An identical statement already exists in this case.");
  let w = c.witnesses.find((x) => x.label.toLowerCase() === label.trim().toLowerCase());
  if (!w) { w = { id: uid(), label: label.trim(), role: role.trim() }; c.witnesses.push(w); }
  else if (role.trim() && !w.role) w.role = role.trim();
  const st: Statement = { id: uid(), witness_id: w.id, witness_label: w.label, witness_role: w.role, text, source_type: source, filename, char_count: text.length, created_at: now() };
  c.statements.push(st); touch(c); save();
  return st;
}

function runAnalysis(c: CaseRecord): HistoryItem {
  const t0 = performance.now(); const started = now();
  if (!c.statements.length) throw new ApiError(422, "Add at least one statement before running analysis.");
  const prior = new Map(c.findings.map((f) => [f.id, f.review_status as ReviewStatus]));
  const seed = c.is_sample ? SNAP.cases.find((s) => s.detail.id === c.id) : undefined;
  const sameAsSeed = seed && seed.detail.statements.length === c.statements.length && seed.detail.statements.every((s, i) => c.statements[i]?.id === s.id);
  if (sameAsSeed) {
    c.facts = seed.facts; c.events = seed.events; c.corroborated = seed.corroborated; c.gaps = seed.gaps;
    c.findings = seed.findings.map(({ notes: _n, ...f }) => ({ ...f, review_status: prior.get(f.id) ?? "pending" }));
  } else {
    const r = analyseStatements(c.id, c.statements, prior);
    Object.assign(c, { facts: r.facts, events: r.events, findings: r.findings, corroborated: r.corroborated, gaps: r.gaps });
  }
  const n = real(c).length;
  const h: HistoryItem = {
    id: uid(), started_at: started, completed_at: now(), duration_ms: Math.max(1, Math.round(performance.now() - t0)),
    provider: sameAsSeed ? "rules" : "rules (in-browser)", status: "completed", statements_count: c.statements.length, facts_count: c.facts.length,
    events_count: c.events.length, findings_count: n, message: `Analysis completed: ${n} potential inconsistencies across ${c.statements.length} statements.`,
  };
  c.history.unshift(h); recomputeStatus(c); touch(c); save();
  return h;
}

function timelineFor(c: CaseRecord) {
  const labels = new Map(c.witnesses.map((w) => [w.id, w.label]));
  const linked = new Map<string, string[]>();
  for (const f of c.findings) {
    if (f.category === "insufficient_context") continue;
    f.event_ids.forEach((e) => linked.set(e, [...(linked.get(e) ?? []), f.code]));
    f.fact_ids.forEach((x) => linked.set("fact:" + x, [...(linked.get("fact:" + x) ?? []), f.code]));
  }
  const factEvent = new Map<string, string>();
  c.facts.forEach((fa) => { if (fa.category === "time" && fa.context.event) factEvent.set(`${fa.statement_id}|${fa.context.event}|${fa.normalized_value}`, fa.id); });
  const events: TimelineEvent[] = c.events.map((e) => {
    const fid = factEvent.get(`${e.statement_id}|${e.event_key}|${e.time}`);
    const codes = [...new Set([...(linked.get(e.id) ?? []), ...(fid ? linked.get("fact:" + fid) ?? [] : [])])].sort();
    return { ...e, date: e.date ?? c.incident_date, witness_label: labels.get(e.witness_id) ?? "", findings: codes, conflict: codes.length > 0 };
  });
  events.sort((a, b) => `${a.date ?? ""}|${a.time ?? "99:99"}|${a.sequence_index}`.localeCompare(`${b.date ?? ""}|${b.time ?? "99:99"}|${b.sequence_index}`));
  return { events, witnesses: c.witnesses };
}

export const api = {
  dashboard: (): Promise<Dashboard> => {
    const invs = [...state.cases].sort((a, b) => b.updated_at.localeCompare(a.updated_at));
    const fs = invs.flatMap(real);
    const count = <T extends string>(xs: T[]) => xs.reduce((m, x) => m.set(x, (m.get(x) ?? 0) + 1), new Map<T, number>());
    const hist = invs.flatMap((c) => c.history.map((h) => ({ ...h, investigation_id: c.id, title: c.title }))).sort((a, b) => b.started_at.localeCompare(a.started_at));
    const activity = new Map<string, { date: string; analyses: number; findings: number; statements: number }>();
    hist.forEach((h) => { const d = h.started_at.slice(0, 10); const a = activity.get(d) ?? { date: d, analyses: 0, findings: 0, statements: 0 }; a.analyses++; a.findings += h.findings_count; a.statements += h.statements_count; activity.set(d, a); });
    const review = count(fs.map((f) => f.review_status)); const conf = count(fs.map((f) => f.confidence_label));
    return wait({
      totals: {
        investigations: invs.length, statements: invs.reduce((s, c) => s + c.statements.length, 0), findings: fs.length,
        awaiting_review: invs.filter((c) => c.status === "in_review").length, facts: invs.reduce((s, c) => s + c.facts.length, 0),
        pending_findings: (review.get("pending") ?? 0) + (review.get("needs_review") ?? 0),
      },
      category_distribution: [...count(fs.map((f) => f.category))].sort((a, b) => b[1] - a[1]).map(([category, n]) => ({ category, count: n })),
      status_overview: [...count(invs.map((c) => c.status))].map(([status, n]) => ({ status, count: n })),
      review_overview: [...review].map(([status, n]) => ({ status, count: n })),
      confidence_overview: (["High", "Medium", "Low"] as const).map((label) => ({ label, count: conf.get(label) ?? 0 })),
      per_case: invs.map((c) => ({ id: c.id, title: c.title, findings: real(c).length, statements: c.statements.length })),
      activity: [...activity.values()].sort((a, b) => a.date.localeCompare(b.date)),
      recent_investigations: invs.slice(0, 6).map(summary),
      recent_analyses: hist.slice(0, 8),
    });
  },
  notifications: (): Promise<Notification[]> => {
    const items: Notification[] = state.cases.flatMap((c) => c.history.slice(0, 1).map((h) => ({ id: h.id, kind: "analysis" as const, investigation_id: c.id, text: `${c.id}: ${h.message}`, at: h.completed_at })));
    state.cases.filter((c) => c.status === "in_review").forEach((c) => items.unshift({ id: `rev-${c.id}`, kind: "review", investigation_id: c.id,
      text: `${c.id} has ${summary(c).pending_count} finding(s) awaiting human review`, at: null }));
    return wait(items.slice(0, 10), 40);
  },
  investigations: () => wait([...state.cases].sort((a, b) => b.created_at.localeCompare(a.created_at)).map(summary)),
  investigation: async (id: string): Promise<InvestigationDetail> => {
    const c = get(id);
    return wait({ ...summary(c), witnesses: c.witnesses, statements: c.statements, history: c.history, notes: c.notes.filter((n) => !n.finding_id) });
  },
  createInvestigation: async (b: { title: string; description: string; incident_date: string | null; location: string | null }) => {
    requireInvestigator();
    if (!b.title.trim()) throw new ApiError(422, "Title is required.");
    const max = Math.max(0, ...state.cases.map((c) => +(c.id.split("-")[1] ?? 0)));
    const c: CaseRecord = { id: `CASE-${String(max + 1).padStart(3, "0")}`, title: b.title.trim(), description: b.description, incident_date: b.incident_date, location: b.location,
      status: "draft", is_sample: false, created_at: now(), updated_at: now(), witnesses: [], statements: [], history: [], notes: [], facts: [], events: [], findings: [],
      corroborated: [], gaps: [], evidence: [], persons: [] };
    state.cases.push(c); save();
    return wait(summary(c));
  },
  updateInvestigation: async (id: string, b: Partial<{ title: string; description: string; incident_date: string | null; location: string | null }>) => {
    requireInvestigator(); const c = get(id);
    if (b.title !== undefined && !b.title.trim()) throw new ApiError(422, "Title is required.");
    Object.assign(c, b); touch(c); save();
    return wait(summary(c));
  },
  deleteInvestigation: async (id: string) => { requireInvestigator(); get(id); state.cases = state.cases.filter((c) => c.id !== id); save(); return wait(undefined as void); },
  addStatement: async (id: string, b: { witness_label: string; witness_role: string; text: string }) => {
    requireInvestigator(); return wait(addStatementTo(get(id), b.witness_label, b.witness_role, b.text, "manual", null));
  },
  uploadStatement: async (id: string, file: File, witness_label: string, witness_role: string) => {
    requireInvestigator(); const r = await extractText(file);
    return wait(addStatementTo(get(id), witness_label, witness_role, r.text, r.source_type, r.filename));
  },
  previewDocument: (file: File) => extractText(file),
  deleteStatement: async (sid: string) => {
    requireInvestigator();
    const c = state.cases.find((x) => x.statements.some((s) => s.id === sid));
    if (!c) throw new ApiError(404, "Statement not found");
    const st = c.statements.find((s) => s.id === sid)!;
    c.statements = c.statements.filter((s) => s.id !== sid);
    c.findings = c.findings.filter((f) => f.statement_a_id !== sid && f.statement_b_id !== sid);
    c.facts = c.facts.filter((f) => f.statement_id !== sid); c.events = c.events.filter((e) => e.statement_id !== sid);
    if (!c.statements.some((s) => s.witness_id === st.witness_id)) c.witnesses = c.witnesses.filter((w) => w.id !== st.witness_id);
    recomputeStatus(c); touch(c); save();
    return wait(undefined as void);
  },
  analyze: async (id: string) => { requireInvestigator(); return wait(runAnalysis(get(id)), 350); },
  analysis: async (id: string): Promise<Analysis> => {
    const c = get(id);
    return wait({ investigation: summary(c), witnesses: c.witnesses, statements: c.statements, facts: c.facts, events: c.events,
      findings: c.findings.map((f) => withNotes(c, f)), corroborated: c.corroborated, gaps: c.gaps, history: c.history });
  },
  timeline: async (id: string) => wait(timelineFor(get(id))),
  updateFinding: async (fid: string, review_status: ReviewStatus) => {
    requireInvestigator();
    const c = state.cases.find((x) => x.findings.some((f) => f.id === fid));
    if (!c) throw new ApiError(404, "Finding not found");
    const f = c.findings.find((x) => x.id === fid)!; f.review_status = review_status; recomputeStatus(c); touch(c); save();
    return wait(withNotes(c, f));
  },
  addNote: async (id: string, text: string, finding_id?: string | null) => {
    requireInvestigator();
    if (!text.trim()) throw new ApiError(422, "Note is empty.");
    const c = get(id); const n: Note = { id: uid(), finding_id: finding_id ?? null, author: currentUser()?.name ?? "Investigator", text: text.trim(), created_at: now() };
    c.notes.push(n); touch(c); save();
    return wait(n);
  },
  deleteNote: async (nid: string) => {
    requireInvestigator();
    state.cases.forEach((c) => { c.notes = c.notes.filter((n) => n.id !== nid); }); save();
    return wait(undefined as void);
  },
  // ----- evidence & persons (frontend-only additions)
  evidence: async (id: string): Promise<EvidenceItem[]> => { const c = get(id); return [...c.evidence, ...(sessionEvidence.get(id) ?? [])].map((e) => ({ ...e })); },
  addMedia: async (id: string, file: File, source_label: string) => {
    requireInvestigator(); get(id);
    const kind = file.type.startsWith("video/") ? "video" : file.type.startsWith("audio/") ? "audio" : null;
    if (!kind) throw new ApiError(415, "Choose an audio (MP3, WAV, M4A) or video (MP4, WebM, MOV) file.");
    if (file.size > 200 * 1024 * 1024) throw new ApiError(413, "File exceeds 200 MB.");
    const e: EvidenceItem = { id: `EV-${uid().slice(0, 6).toUpperCase()}`, case_id: id, kind, title: file.name, source_label: source_label.trim() || "Unlabelled source", src: URL.createObjectURL(file),
      mime: file.type, recorded_at: null, fictional: false, session_only: true, description: "Uploaded in this browser session. The original file is not stored and disappears after a page refresh.",
      added_by: currentUser()?.name ?? "", added_at: now(), observations: [], transcript: [] };
    sessionEvidence.set(id, [...(sessionEvidence.get(id) ?? []), e]);
    return e;
  },
  addObservation: async (caseId: string, evId: string, o: { t: number; clock?: string; note: string }) => {
    requireInvestigator();
    if (!o.note.trim()) throw new ApiError(422, "Observation note is empty.");
    const c = get(caseId); const e = [...c.evidence, ...(sessionEvidence.get(caseId) ?? [])].find((x) => x.id === evId);
    if (!e) throw new ApiError(404, "Evidence not found");
    e.observations.push({ id: uid(), t: Math.max(0, o.t), clock: o.clock || undefined, note: o.note.trim(), author: currentUser()?.name ?? "" });
    e.observations.sort((a, b) => a.t - b.t); touch(c); save();
    return e;
  },
  addTranscriptLine: async (caseId: string, evId: string, l: { t: number; speaker: string; text: string }) => {
    requireInvestigator();
    if (!l.text.trim()) throw new ApiError(422, "Transcript text is empty.");
    const c = get(caseId); const e = [...c.evidence, ...(sessionEvidence.get(caseId) ?? [])].find((x) => x.id === evId);
    if (!e) throw new ApiError(404, "Evidence not found");
    e.transcript = [...(e.transcript ?? []), { t: Math.max(0, l.t), speaker: l.speaker.trim() || "Speaker", text: l.text.trim() }].sort((a, b) => a.t - b.t);
    touch(c); save();
    return e;
  },
  persons: async (id: string): Promise<Person[]> => wait(get(id).persons, 40),
  addPerson: async (id: string, p: Omit<Person, "id" | "case_id" | "ref">) => {
    requireInvestigator(); const c = get(id);
    if (!p.name.trim()) throw new ApiError(422, "Name or description is required.");
    const prefix = { suspect: "SUS", person_of_interest: "POI", identified_party: "IDP", unidentified: "UNK" }[p.classification];
    const n: Person = { ...p, id: uid(), case_id: id, ref: `${prefix}-${id.split("-")[1]}-${String(c.persons.length + 1).padStart(2, "0")}` };
    c.persons.push(n); touch(c); save();
    return wait(n);
  },
  deletePerson: async (id: string, pid: string) => { requireInvestigator(); const c = get(id); c.persons = c.persons.filter((p) => p.id !== pid); touch(c); save(); return wait(undefined as void); },
  /** Raw record for PDF export. */
  caseRecord: async (id: string) => {
    const c = get(id);
    return { summary: summary(c), ...structuredClone({ witnesses: c.witnesses, statements: c.statements, notes: c.notes, findings: c.findings.map((f) => withNotes(c, f)),
      corroborated: c.corroborated, gaps: c.gaps, persons: c.persons, history: c.history }), evidence: await api.evidence(id), timeline: timelineFor(c).events };
  },
};
