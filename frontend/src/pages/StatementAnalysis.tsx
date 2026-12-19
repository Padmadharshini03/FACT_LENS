import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Braces, CheckCircle2, CircleDashed, Loader2, ScanText, Sparkles, Table2 } from "lucide-react";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useAsync } from "../lib/hooks";
import { useToast } from "../lib/toast";
import { FACT_LABEL, fmtDate, fmtTime, prettyKey } from "../lib/format";
import { CaseScoped } from "../components/CaseScoped";
import { HighlightedText } from "../components/HighlightedText";
import { EmptyState, ErrorBanner, PageHeader, Spinner } from "../components/ui";
import type { Analysis, Fact, Span } from "../lib/types";

export default function StatementAnalysis() {
  return (
    <CaseScoped base="/analysis" title="Statement analysis" subtitle="Structured facts extracted from each statement, linked to their source text.">
      {(caseId, picker) => <AnalysisView key={caseId} caseId={caseId} picker={picker} />}
    </CaseScoped>
  );
}

const CATS = ["date", "time", "location", "person", "object", "quantity", "action", "state"];

function AnalysisView({ caseId, picker }: { caseId: string; picker: React.ReactNode }) {
  const { data, error, loading, reload } = useAsync(() => api.analysis(caseId), [caseId]);
  const [sel, setSel] = useState<string | null>(null);
  const [cat, setCat] = useState<string>("all");
  const [hover, setHover] = useState<Fact | null>(null);
  const [view, setView] = useState<"table" | "json">("table");
  const [running, setRunning] = useState(false);
  const toast = useToast();

  const statement = data?.statements.find((s) => s.id === sel) ?? data?.statements[0];
  const facts = useMemo(() => (data?.facts ?? []).filter((f) => f.statement_id === statement?.id), [data, statement]);
  const shown = facts.filter((f) => cat === "all" || f.category === cat);
  const spans: Span[] = hover ? [{ start: hover.char_start, end: hover.char_end, kind: "value" }, ...sentenceSpan(statement?.text ?? "", hover)]
    : shown.filter((f) => f.category !== "action" && f.category !== "person").map((f) => ({ start: f.char_start, end: f.char_end, kind: "value" as const }));

  const { canEdit } = useAuth();
  async function run() {
    setRunning(true);
    try { const h = await api.analyze(caseId); toast("success", h.message); reload(true); }
    catch (e) { toast("error", e instanceof Error ? e.message : "Analysis failed"); }
    finally { setRunning(false); }
  }

  const header = <PageHeader eyebrow={<span className="font-mono">{caseId}</span>} title="Statement analysis" subtitle={data?.investigation.title}
    actions={<>{picker}{canEdit && <button className="btn-primary" onClick={run} disabled={running || !data?.statements.length}>{running ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}{data?.history.length ? "Re-run" : "Run analysis"}</button>}</>} />;

  if (loading && !data) return <>{header}<Spinner label="Loading extracted facts…" /></>;
  if (error) return <>{header}<ErrorBanner message={error} onRetry={() => reload()} /></>;
  if (!data) return null;
  if (!data.statements.length) return <>{header}<div className="card"><EmptyState icon={ScanText} title="No statements in this case" action={<Link className="btn-primary" to={`/investigations/${caseId}`}>Add statements</Link>} /></div></>;
  if (!data.history.length) return <>{header}<div className="card"><EmptyState icon={Sparkles} title="Not analysed yet" text="Run the analysis to extract facts from each statement." action={<button className="btn-primary" onClick={run} disabled={running}>{running && <Loader2 className="h-4 w-4 animate-spin" />}Run analysis</button>} /></div></>;

  const last = data.history[0];
  const counts = Object.fromEntries(CATS.map((c) => [c, facts.filter((f) => f.category === c).length]));

  return (
    <div className="fade-in space-y-6">
      {header}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Mini label="Statements" value={data.statements.length} />
        <Mini label="Facts extracted" value={data.facts.length} />
        <Mini label="Corroborated facts" value={data.corroborated.length} tone="text-emerald-300" />
        <Mini label="Potential inconsistencies" value={data.findings.filter((f) => f.category !== "insufficient_context").length} tone="text-amber-300" />
      </div>
      <p className="text-xs text-slate-500">Last run {fmtDate(last.completed_at, true)} · engine: {last.provider} · {last.duration_ms} ms. {last.message}</p>

      <div className="flex gap-2 overflow-x-auto pb-1" role="tablist" aria-label="Witness statements">
        {data.statements.map((s) => (
          <button key={s.id} role="tab" aria-selected={s.id === statement?.id} onClick={() => { setSel(s.id); setHover(null); }}
            className={`shrink-0 rounded-lg border px-3.5 py-2 text-left text-sm transition-colors ${s.id === statement?.id ? "border-accent/50 bg-accent/10 text-white" : "border-ink-700 bg-ink-850 text-slate-400 hover:text-slate-200"}`}>
            <div className="font-medium">{s.witness_label}</div><div className="text-[11px] text-slate-500">{s.witness_role || s.source_type} · {data.facts.filter((f) => f.statement_id === s.id).length} facts</div>
          </button>
        ))}
      </div>

      {statement && (
        <div className="grid gap-6 xl:grid-cols-5">
          <section className="card card-pad xl:col-span-2">
            <div className="mb-3 flex items-center justify-between"><h2 className="text-sm font-semibold text-white">Original statement</h2><span className="text-[11px] text-slate-500">{hover ? "Showing source of selected fact" : "Extracted values highlighted"}</span></div>
            <HighlightedText text={statement.text} spans={spans} className="text-[15px]" />
            <div className="mt-5 border-t border-ink-700 pt-4">
              <h3 className="mb-2 text-xs font-medium uppercase tracking-wide text-slate-500">Event sequence</h3>
              <ol className="space-y-2">
                {data.events.filter((e) => e.statement_id === statement.id).map((e, i) => (
                  <li key={e.id} className="flex items-start gap-3 text-sm">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-ink-700 text-[10px] font-semibold text-slate-300">{i + 1}</span>
                    <span className="flex-1 text-slate-300">{e.description}{e.negated && <span className="ml-1 text-amber-300">(negated)</span>}{e.is_self && <span className="ml-1 text-[11px] text-slate-500">· witness's own action, not compared</span>}</span>
                    <span className="shrink-0 font-mono text-xs text-slate-500">{fmtTime(e.time)}</span>
                  </li>
                ))}
                {!data.events.some((e) => e.statement_id === statement.id) && <li className="text-sm text-slate-500">No events detected.</li>}
              </ol>
            </div>
          </section>

          <section className="card xl:col-span-3">
            <div className="flex flex-col gap-3 border-b border-ink-700 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <h2 className="text-sm font-semibold text-white">Extracted facts <span className="font-normal text-slate-500">({facts.length})</span></h2>
              <div className="inline-flex rounded-lg border border-ink-600 bg-ink-900 p-0.5 text-xs">
                <button onClick={() => setView("table")} className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 ${view === "table" ? "bg-ink-700 text-white" : "text-slate-400"}`}><Table2 className="h-3.5 w-3.5" />Table</button>
                <button onClick={() => setView("json")} className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 ${view === "json" ? "bg-ink-700 text-white" : "text-slate-400"}`}><Braces className="h-3.5 w-3.5" />JSON</button>
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5 border-b border-ink-700/60 px-5 py-3">
              <Chip active={cat === "all"} onClick={() => setCat("all")}>All {facts.length}</Chip>
              {CATS.filter((c) => counts[c]).map((c) => <Chip key={c} active={cat === c} onClick={() => setCat(c)}>{FACT_LABEL[c]} {counts[c]}</Chip>)}
            </div>
            {view === "json" ? (
              <pre className="max-h-[560px] overflow-auto p-5 font-mono text-xs leading-relaxed text-slate-300">{JSON.stringify(shown.map((f) => ({ category: f.category, attribute: f.attribute, subject: f.subject, value: f.value, normalized_value: f.normalized_value, compare_key: f.compare_key, context: f.context, source_excerpt: f.excerpt, char_range: [f.char_start, f.char_end], source: f.source })), null, 2)}</pre>
            ) : (
              <div className="max-h-[560px] overflow-auto">
                <table className="w-full min-w-[560px]">
                  <thead className="sticky top-0 bg-ink-850"><tr className="border-b border-ink-700/70"><th className="th">Type</th><th className="th">Value</th><th className="th">Normalised</th><th className="th">Context</th></tr></thead>
                  <tbody>
                    {shown.map((f) => (
                      <tr key={f.id} onMouseEnter={() => setHover(f)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(f)} tabIndex={0}
                        className={`cursor-default border-b border-ink-700/40 last:border-0 ${hover?.id === f.id ? "bg-accent/5" : "hover:bg-ink-800/40"}`}>
                        <td className="td"><div className="text-xs font-medium text-slate-300">{FACT_LABEL[f.category] ?? f.category}</div><div className="text-[11px] text-slate-500">{f.source === "gemini" ? "AI (verified excerpt)" : "rule engine"}</div></td>
                        <td className="td text-slate-100">{f.value}</td>
                        <td className="td font-mono text-xs text-slate-400">{f.normalized_value}</td>
                        <td className="td text-xs text-slate-500">{f.compare_key ? prettyKey(f.compare_key) : f.subject}{ctxText(f)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card">
          <div className="flex items-center gap-2 border-b border-ink-700 px-5 py-4"><CheckCircle2 className="h-4 w-4 text-emerald-400" /><h2 className="text-sm font-semibold text-white">Corroborated facts</h2></div>
          <ul className="divide-y divide-ink-700/50">
            {data.corroborated.length === 0 && <li className="px-5 py-5 text-sm text-slate-500">No fact is reported identically by two or more statements.</li>}
            {data.corroborated.map((c) => <li key={c.key} className="flex items-center justify-between px-5 py-2.5 text-sm"><span className="text-slate-300">{prettyKey(c.key)}</span><span className="text-xs text-slate-500"><span className="font-mono text-emerald-300/90">{c.key.startsWith("time:") ? fmtTime(c.value) : c.value}</span> · {c.statements} statements agree</span></li>)}
          </ul>
        </section>
        <GapPanel data={data} />
      </div>
    </div>
  );
}

function GapPanel({ data }: { data: Analysis }) {
  return (
    <section className="card">
      <div className="flex items-center gap-2 border-b border-ink-700 px-5 py-4"><CircleDashed className="h-4 w-4 text-slate-400" /><h2 className="text-sm font-semibold text-white">Missing information <span className="font-normal text-slate-500">(not contradictions)</span></h2></div>
      <ul className="divide-y divide-ink-700/50">
        {data.gaps.length === 0 && <li className="px-5 py-5 text-sm text-slate-500">Every compared fact appears in all statements.</li>}
        {data.gaps.map((g) => <li key={g.key} className="px-5 py-2.5 text-sm"><div className="text-slate-300">{prettyKey(g.key)}</div><div className="text-xs text-slate-500">Stated by {g.present_in.join(", ")} · not mentioned by {g.missing_in.join(", ")}</div></li>)}
      </ul>
    </section>
  );
}

function sentenceSpan(text: string, f: Fact): Span[] {
  const i = text.indexOf(f.excerpt);
  return i >= 0 ? [{ start: i, end: i + f.excerpt.length, kind: "sentence" }] : [];
}
function ctxText(f: Fact): string {
  const c = f.context as Record<string, string | boolean | undefined>;
  const parts = [c.location && `@ ${c.location}`, c.container && `in ${c.container}`, c.associated_with && `worn by ${c.associated_with}`, c.reference_text && `${c.reference_text}`, c.approximate && "approximate"].filter(Boolean);
  return parts.length ? ` · ${parts.join(" · ")}` : "";
}
const Mini = ({ label, value, tone = "text-white" }: { label: string; value: number; tone?: string }) => (
  <div className="card px-4 py-3"><div className="text-[11px] uppercase tracking-wide text-slate-500">{label}</div><div className={`mt-1 text-2xl font-semibold tabular-nums ${tone}`}>{value}</div></div>
);
const Chip = ({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) => (
  <button onClick={onClick} className={`rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset ${active ? "bg-accent/15 text-blue-200 ring-accent/40" : "text-slate-400 ring-ink-600 hover:text-slate-200"}`}>{children}</button>
);
