import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { ArrowLeftRight, Check, CheckCheck, ChevronLeft, ChevronRight, CircleHelp, Flag, GitCompareArrows, Info, Loader2, RotateCcw, ShieldCheck, Trash2 } from "lucide-react";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useAsync } from "../lib/hooks";
import { useToast } from "../lib/toast";
import { catMeta, fmtDate } from "../lib/format";
import { CaseScoped } from "../components/CaseScoped";
import { HighlightedText } from "../components/HighlightedText";
import { CategoryBadge, ConfidenceMeter, EmptyState, ErrorBanner, PageHeader, ReviewBadge, Spinner } from "../components/ui";
import type { Analysis, Finding, ReviewStatus } from "../lib/types";

export default function Explorer() {
  return (
    <CaseScoped base="/explorer" title="Compare statements" subtitle="Side-by-side review of possible differences.">
      {(caseId, picker) => <ExplorerView key={caseId} caseId={caseId} picker={picker} />}
    </CaseScoped>
  );
}

function ExplorerView({ caseId, picker }: { caseId: string; picker: React.ReactNode }) {
  const { data, error, loading, reload, setData } = useAsync(() => api.analysis(caseId), [caseId]);
  const [params, setParams] = useSearchParams();
  const [catFilter, setCatFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [showUnclear, setShowUnclear] = useState(false);

  const all = data?.findings ?? [];
  const list = useMemo(() => all.filter((f) => (showUnclear ? true : f.category !== "insufficient_context")
    && (catFilter === "all" || f.category === catFilter) && (statusFilter === "all" || f.review_status === statusFilter)), [all, catFilter, statusFilter, showUnclear]);
  const unclearCount = all.filter((f) => f.category === "insufficient_context").length;
  const selCode = params.get("finding");
  const idx = Math.max(0, list.findIndex((f) => f.code === selCode));
  const current = list[idx];
  const go = (i: number) => list[i] && setParams({ finding: list[i].code }, { replace: true });

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.closest("input,textarea,select")) return;
      if (e.key === "ArrowRight" || e.key === "j") go(idx + 1);
      if (e.key === "ArrowLeft" || e.key === "k") go(idx - 1);
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  });

  function patchFinding(f: Finding) {
    setData((d) => d && { ...d, findings: d.findings.map((x) => (x.id === f.id ? f : x)) });
  }

  const header = <PageHeader eyebrow={<span className="font-mono">{caseId}</span>} title="Compare the same claim" subtitle={data?.investigation.title} actions={picker} />;
  if (loading && !data) return <>{header}<Spinner label="Loading findings…" /></>;
  if (error) return <>{header}<ErrorBanner message={error} onRetry={() => reload()} /></>;
  if (!data) return null;
  if (!data.history.length) return <>{header}<div className="card"><EmptyState icon={GitCompareArrows} title="Not analysed yet" text="Run analysis on this investigation to generate findings." action={<Link className="btn-primary" to={`/investigations/${caseId}`}>Open investigation</Link>} /></div></>;

  const realCount = all.length - unclearCount;
  const reviewed = all.filter((f) => f.category !== "insufficient_context" && (f.review_status === "reviewed" || f.review_status === "resolved")).length;
  const cats = [...new Set(all.filter((f) => f.category !== "insufficient_context").map((f) => f.category))];

  return (
    <div className="fade-in space-y-5">
      {header}
      {realCount === 0 && (
        <div className="card card-pad flex items-start gap-4">
          <div className="rounded-lg bg-emerald-500/10 p-2"><ShieldCheck className="h-5 w-5 text-emerald-400" /></div>
          <div>
            <h2 className="text-sm font-semibold text-white">No possible differences detected</h2>
            <p className="mt-1 text-sm text-slate-400">The engine compared {data.statements.length} statements and found {data.corroborated.length} facts reported consistently (normalised for wording and format). This does not establish that the statements are accurate.</p>
            <Link to={`/analysis/${caseId}`} className="mt-3 inline-flex text-sm font-medium text-accent-soft hover:text-white">View corroborated facts →</Link>
          </div>
        </div>
      )}

      {(realCount > 0 || unclearCount > 0) && (<>
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <select className="input w-auto py-1.5 text-xs" value={catFilter} onChange={(e) => { setCatFilter(e.target.value); setParams({}); }} aria-label="Filter category">
              <option value="all">All categories</option>{cats.map((c) => <option key={c} value={c}>{catMeta(c).label}</option>)}
            </select>
            <select className="input w-auto py-1.5 text-xs" value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setParams({}); }} aria-label="Filter review status">
              <option value="all">All review states</option><option value="pending">Pending review</option><option value="reviewed">Reviewed</option><option value="resolved">Resolved</option><option value="needs_review">Further review</option>
            </select>
            {unclearCount > 0 && <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-400"><input type="checkbox" checked={showUnclear} onChange={(e) => setShowUnclear(e.target.checked)} className="accent-blue-500" />Show {unclearCount} insufficient-context comparison{unclearCount > 1 ? "s" : ""}</label>}
          </div>
          <div className="flex items-center gap-3 text-xs text-slate-400">
            <div className="h-1.5 w-32 overflow-hidden rounded-full bg-ink-700"><div className="h-full bg-emerald-500" style={{ width: `${realCount ? (reviewed / realCount) * 100 : 0}%` }} /></div>
            {reviewed}/{realCount} reviewed
          </div>
        </div>

        <div className="grid gap-5 lg:grid-cols-[250px_minmax(0,1fr)] xl:grid-cols-[300px_minmax(0,1fr)]">
          <aside className="card max-h-[50vh] overflow-y-auto lg:sticky lg:top-20 lg:max-h-[calc(100vh-110px)] lg:self-start">
            {list.length === 0 && <p className="p-5 text-sm text-slate-500">No findings match the filters.</p>}
            <ul className="divide-y divide-ink-700/50">
              {list.map((f, i) => (
                <li key={f.id}>
                  <button onClick={() => go(i)} className={`w-full px-4 py-3 text-left transition-colors ${i === idx ? "bg-accent/10" : "hover:bg-ink-800/60"}`}>
                    <div className="flex items-center justify-between gap-2"><span className="font-mono text-[11px] text-slate-500">{f.code}</span><ReviewBadge status={f.review_status} /></div>
                    <div className="mt-1 flex items-center gap-2 text-sm font-medium text-slate-100"><span className="h-2 w-2 shrink-0 rounded-full" style={{ background: catMeta(f.category).color }} /><span className="truncate">{catMeta(f.category).short} · {f.subject}</span></div>
                    <div className="mt-0.5 truncate text-xs text-slate-500">{wl(data, f.witness_a_id)} vs {wl(data, f.witness_b_id)}</div>
                  </button>
                </li>
              ))}
            </ul>
          </aside>
          {current ? <FindingDetail key={current.id} data={data} f={current} index={idx} total={list.length} onPrev={() => go(idx - 1)} onNext={() => go(idx + 1)} onChange={patchFinding} caseId={caseId} /> : <div className="card"><EmptyState title="Select a finding" /></div>}
        </div>
      </>)}
      <div className="rounded-xl border border-[rgba(30,41,59,.07)] bg-[#edf4ef] px-4 py-3.5 text-xs leading-6 text-[#587360]"><strong className="text-[#395641]">Important:</strong> A difference between accounts is a review lead, not a conclusion. FactLens never decides whether a person is truthful or responsible. Confidence describes the comparison, not the likelihood of deception.</div>
    </div>
  );
}

const wl = (d: Analysis, id: string) => d.witnesses.find((w) => w.id === id)?.label ?? "Witness";

function FindingDetail({ data, f, index, total, onPrev, onNext, onChange, caseId }: { data: Analysis; f: Finding; index: number; total: number; onPrev: () => void; onNext: () => void; onChange: (f: Finding) => void; caseId: string }) {
  const toast = useToast();
  const { canEdit } = useAuth();
  const [busy, setBusy] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const sa = data.statements.find((s) => s.id === f.statement_a_id);
  const sb = data.statements.find((s) => s.id === f.statement_b_id);
  const wa = data.witnesses.find((w) => w.id === f.witness_a_id);
  const wb = data.witnesses.find((w) => w.id === f.witness_b_id);
  const facts = data.facts.filter((x) => f.fact_ids.includes(x.id));

  async function setStatus(s: ReviewStatus) {
    setBusy(s);
    try { const r = await api.updateFinding(f.id, s); onChange({ ...r, notes: f.notes }); toast("success", `${f.code} marked as ${s === "needs_review" ? "requiring further review" : s}`); }
    catch (e) { toast("error", e instanceof Error ? e.message : "Update failed"); }
    finally { setBusy(null); }
  }
  async function addNote(e: React.FormEvent) {
    e.preventDefault();
    if (!note.trim()) return;
    setBusy("note");
    try { const n = await api.addNote(caseId, note.trim(), f.id); onChange({ ...f, notes: [...f.notes, n] }); setNote(""); }
    catch (err) { toast("error", err instanceof Error ? err.message : "Could not save note"); }
    finally { setBusy(null); }
  }
  async function removeNote(id: string) {
    try { await api.deleteNote(id); onChange({ ...f, notes: f.notes.filter((n) => n.id !== id) }); }
    catch (err) { toast("error", err instanceof Error ? err.message : "Could not delete note"); }
  }

  const actions: { s: ReviewStatus; label: string; icon: typeof Check; cls: string }[] = [
    { s: "reviewed", label: "Mark reviewed", icon: Check, cls: "btn-secondary" },
    { s: "resolved", label: "Resolved", icon: CheckCheck, cls: "btn-secondary" },
    { s: "needs_review", label: "Needs further review", icon: Flag, cls: "btn-secondary" },
  ];

  return (
    <article className="fade-in space-y-5">
      <div className="card card-pad">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2"><span className="font-mono text-xs text-slate-500">{f.code}</span><CategoryBadge category={f.category} /><ReviewBadge status={f.review_status} /></div>
            <h2 className="mt-2 text-lg font-semibold text-white">Possible difference · {f.subject}</h2>
          </div>
          <div className="flex items-center gap-1">
            <button className="btn-ghost px-2" onClick={onPrev} disabled={index === 0} aria-label="Previous finding"><ChevronLeft className="h-4 w-4" /></button>
            <span className="text-xs tabular-nums text-slate-500">{index + 1} / {total}</span>
            <button className="btn-ghost px-2" onClick={onNext} disabled={index >= total - 1} aria-label="Next finding"><ChevronRight className="h-4 w-4" /></button>
          </div>
        </div>
        <div className="mt-5 grid items-stretch gap-3 md:grid-cols-[1fr_auto_1fr]">
          <ValueBox who={wa?.label} role={wa?.role} value={f.value_a} />
          <div className="flex items-center justify-center text-slate-600"><ArrowLeftRight className="h-5 w-5" /></div>
          <ValueBox who={wb?.label} role={wb?.role} value={f.value_b} />
        </div>
        <div className="mt-5 rounded-lg border border-ink-700 bg-ink-900 p-4">
          <div className="flex items-start gap-3"><Info className="mt-0.5 h-4 w-4 shrink-0 text-accent-soft" /><div className="text-sm leading-relaxed text-slate-200">{f.explanation}</div></div>
          <div className="mt-3 flex items-start gap-3 border-t border-ink-700 pt-3"><CircleHelp className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" /><div className="text-sm leading-relaxed text-slate-400">{f.caveat}</div></div>
          <div className="mt-3 flex flex-wrap items-center gap-x-6 gap-y-2 border-t border-ink-700 pt-3 text-xs text-slate-500">
            <span className="inline-flex items-center gap-2">Comparison confidence <ConfidenceMeter label={f.confidence_label} value={f.confidence} /></span>
            <span>Not a measure of truthfulness — indicates how strongly both facts appear to describe the same thing.</span>
          </div>
        </div>
      </div>

      <div className="grid gap-5 min-[1400px]:grid-cols-2">
        {[{ s: sa, w: wa, spans: f.spans_a }, { s: sb, w: wb, spans: f.spans_b }].map(({ s, w, spans }, i) => (
          <section key={i} className="card card-pad">
            <div className="mb-3 flex items-center justify-between"><div><span className="text-sm font-semibold text-white">{w?.label}</span>{w?.role && <span className="text-sm text-slate-500"> · {w.role}</span>}</div><span className="text-[10px] uppercase tracking-wide text-slate-500">Original statement</span></div>
            {s ? <HighlightedText text={s.text} spans={spans} className="text-[15px]" /> : <p className="text-sm text-slate-500">Statement unavailable.</p>}
          </section>
        ))}
      </div>

      <div className="grid gap-5 min-[1400px]:grid-cols-5">
        <section className="card min-[1400px]:col-span-2">
          <div className="border-b border-ink-700 px-5 py-3.5"><h3 className="text-sm font-semibold text-white">Compared facts</h3></div>
          <ul className="divide-y divide-ink-700/50">
            {facts.map((x) => (
              <li key={x.id} className="px-5 py-3 text-sm">
                <div className="flex justify-between gap-2"><span className="text-slate-400">{wl(data, x.witness_id)}</span><span className="font-mono text-xs text-slate-500">{x.normalized_value}</span></div>
                <div className="text-slate-200">“{x.value}”</div>
                <div className="mt-0.5 text-[11px] text-slate-500">{x.attribute} · chars {x.char_start}–{x.char_end} · {x.source === "gemini" ? "AI" : "rule engine"}</div>
              </li>
            ))}
            {facts.length === 0 && <li className="px-5 py-4 text-sm text-slate-500">Derived from event times.</li>}
          </ul>
        </section>

        <section className="card min-[1400px]:col-span-3">
          <div className="border-b border-ink-700 px-5 py-3.5"><h3 className="text-sm font-semibold text-white">Human review</h3></div>
          <div className="space-y-4 p-5">
            {!canEdit && <p className="rounded-lg bg-[#eff3fa] px-3 py-2 text-xs font-semibold text-accent-soft">Read-only reviewer view — review status and notes are set by the investigator.</p>}
            {canEdit && <div className="flex flex-wrap gap-2">
              {actions.map((a) => (
                <button key={a.s} className={`${a.cls} ${f.review_status === a.s ? "border-accent/60 bg-accent/10 text-white" : ""}`} onClick={() => setStatus(a.s)} disabled={!!busy || f.review_status === a.s}>
                  {busy === a.s ? <Loader2 className="h-4 w-4 animate-spin" /> : <a.icon className="h-4 w-4" />}{a.label}
                </button>
              ))}
              {f.review_status !== "pending" && <button className="btn-ghost" onClick={() => setStatus("pending")} disabled={!!busy}><RotateCcw className="h-4 w-4" />Reset</button>}
            </div>}
            <div>
              <div className="label">Investigator notes</div>
              <ul className="space-y-2">
                {f.notes.map((n) => (
                  <li key={n.id} className="group flex gap-3 rounded-lg border border-ink-700 bg-ink-900 p-3 text-sm">
                    <div className="flex-1"><div className="text-slate-200">{n.text}</div><div className="mt-1 text-[11px] text-slate-500">{n.author} · {fmtDate(n.created_at, true)}</div></div>
                    {canEdit && <button onClick={() => removeNote(n.id)} className="text-slate-600 hover:text-red-300" aria-label="Delete note"><Trash2 className="h-4 w-4" /></button>}
                  </li>
                ))}
              </ul>
              {f.notes.length === 0 && !canEdit && <p className="text-xs text-slate-500">No notes yet.</p>}
              {canEdit && <form onSubmit={addNote} className="mt-2 flex flex-col gap-2 sm:flex-row">
                <textarea className="input min-h-[42px] flex-1" rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Record your assessment, e.g. whether both accounts refer to the same entry event…" maxLength={5000} aria-label="New note" />
                <button className="btn-primary self-end" disabled={!note.trim() || busy === "note"}>{busy === "note" && <Loader2 className="h-4 w-4 animate-spin" />}Add note</button>
              </form>}
            </div>
            <p className="text-[11px] text-slate-600">Tip: use ← / → to move between findings.</p>
          </div>
        </section>
      </div>
    </article>
  );
}

function ValueBox({ who, role, value }: { who?: string; role?: string; value: string }) {
  return (
    <div className="rounded-lg border border-ink-700 bg-ink-900 px-4 py-3">
      <div className="text-[11px] uppercase tracking-wide text-slate-500">{who}{role ? ` · ${role}` : ""}</div>
      <div className="mt-1 break-words text-base font-semibold text-amber-100">{value}</div>
    </div>
  );
}
