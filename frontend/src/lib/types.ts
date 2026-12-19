export type ReviewStatus = "pending" | "reviewed" | "resolved" | "needs_review";

export interface InvestigationSummary {
  id: string; title: string; description: string; incident_date: string | null; location: string | null;
  status: "draft" | "analysed" | "in_review" | "reviewed"; is_sample: boolean; created_at: string; updated_at: string;
  statement_count: number; witness_count: number; finding_count: number; pending_count: number; last_analysis: string | null;
}
export interface Witness { id: string; label: string; role: string }
export interface Statement {
  id: string; witness_id: string; witness_label: string; witness_role: string; text: string;
  source_type: "manual" | "txt" | "pdf"; filename: string | null; char_count: number; created_at: string;
}
export interface HistoryItem {
  id: string; started_at: string; completed_at: string | null; duration_ms: number; provider: string; status: string;
  statements_count: number; facts_count: number; events_count: number; findings_count: number; message: string;
}
export interface Note { id: string; finding_id: string | null; author: string; text: string; created_at: string }
export interface InvestigationDetail extends InvestigationSummary {
  witnesses: Witness[]; statements: Statement[]; history: HistoryItem[]; notes: Note[];
}
export interface Fact {
  id: string; statement_id: string; witness_id: string; category: string; subject: string; attribute: string;
  value: string; normalized_value: string; compare_key: string | null; context: Record<string, unknown>; excerpt: string;
  sentence_index: number; char_start: number; char_end: number; confidence: number; source: string;
}
export interface EventItem {
  id: string; statement_id: string; witness_id: string; action: string; entity: string; event_key: string;
  description: string; time: string | null; date: string | null; location: string | null; sequence_index: number;
  is_self: boolean; negated: boolean; excerpt: string; char_start: number; char_end: number;
}
export interface Span { start: number; end: number; kind: "sentence" | "value" }
export interface Finding {
  id: string; code: string; investigation_id: string; category: string; subject: string; attribute: string;
  witness_a_id: string; witness_b_id: string; statement_a_id: string; statement_b_id: string;
  value_a: string; value_b: string; excerpt_a: string; excerpt_b: string; spans_a: Span[]; spans_b: Span[];
  fact_ids: string[]; event_ids: string[]; explanation: string; caveat: string; confidence: number;
  confidence_label: "High" | "Medium" | "Low"; review_status: ReviewStatus; notes: Note[];
}
export interface Analysis {
  investigation: InvestigationSummary; witnesses: Witness[]; statements: Statement[]; facts: Fact[]; events: EventItem[];
  findings: Finding[]; corroborated: { key: string; value: string; statements: number }[];
  gaps: { key: string; present_in: string[]; missing_in: string[] }[]; history: HistoryItem[];
}
export interface TimelineEvent extends EventItem { witness_label: string; findings: string[]; conflict: boolean }
export interface Dashboard {
  totals: { investigations: number; statements: number; findings: number; awaiting_review: number; facts: number; pending_findings: number };
  category_distribution: { category: string; count: number }[];
  status_overview: { status: string; count: number }[];
  review_overview: { status: string; count: number }[];
  confidence_overview: { label: string; count: number }[];
  per_case: { id: string; title: string; findings: number; statements: number }[];
  activity: { date: string; analyses: number; findings: number; statements: number }[];
  recent_investigations: InvestigationSummary[];
  recent_analyses: (HistoryItem & { investigation_id: string; title: string })[];
}
export interface Notification { id: string; kind: "analysis" | "review"; investigation_id: string; text: string; at: string | null }

export interface Observation { id: string; t: number; clock?: string; note: string; author: string; event_key?: string }
export interface TranscriptLine { t: number; speaker: string; text: string }
export interface EvidenceItem {
  id: string; case_id: string; kind: "video" | "audio" | "document"; title: string; source_label: string;
  src: string | null; mime: string; recorded_at: string | null; duration_s?: number; fictional: boolean; session_only: boolean;
  description: string; added_by: string; added_at: string; observations: Observation[]; transcript?: TranscriptLine[];
  reported?: { time: string; approx: boolean; text: string; event_key?: string; description?: string };
}
export type PersonClass = "suspect" | "person_of_interest" | "identified_party" | "unidentified";
export interface Person {
  id: string; case_id: string; ref: string; name: string; classification: PersonClass; role: string; description: string;
  identity: "unverified" | "confirmed"; evidence_refs: string[]; status: string;
}
export type Role = "investigator" | "reviewer";
export interface DemoUser { email: string; name: string; role: Role; initials: string; title: string }
