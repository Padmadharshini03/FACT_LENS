import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { CalendarDays, Clapperboard, Clock3, Download, FileText, GitCompareArrows, Loader2, MapPin, Pencil, Plus, ScanText, Sparkles, Trash2, Eye, MessageSquare, UsersRound } from "lucide-react";
import { useAuth } from "../lib/auth";
import { downloadCaseReport } from "../lib/pdf";
import { api } from "../lib/api";
import { useAsync } from "../lib/hooks";
import { useCase } from "../lib/CaseContext";
import { useToast } from "../lib/toast";
import { fmtDate } from "../lib/format";
import { ConfirmDialog, EmptyState, ErrorBanner, Modal, PageHeader, Spinner, StatusBadge } from "../components/ui";
import { StatementForm, nextWitnessLabel, type StatementDraft } from "../components/StatementForm";
import type { Statement } from "../lib/types";

export default function InvestigationDetail() {
  const { caseId = "" } = useParams();
  const { data: inv, error, loading, reload } = useAsync(() => api.investigation(caseId), [caseId]);
  const { setCurrentCase, currentCase } = useCase();
  const toast = useToast();
  const { user, canEdit } = useAuth();
  const nav = useNavigate();
  const [editOpen, setEditOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [addBusy, setAddBusy] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [preview, setPreview] = useState<Statement | null>(null);
  const [delSt, setDelSt] = useState<Statement | null>(null);
  const [delCase, setDelCase] = useState(false);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");

  useEffect(() => { if (inv) setCurrentCase(inv.id); }, [inv, setCurrentCase]);

  if (loading && !inv) return <Spinner label="Loading investigation…" />;
  if (error) return <ErrorBanner message={error} onRetry={() => reload()} />;
  if (!inv) return null;

  async function addStatement(d: StatementDraft) {
    setAddBusy(true);
    try {
      if (d.file) await api.uploadStatement(inv!.id, d.file, d.label, d.role);
      else await api.addStatement(inv!.id, { witness_label: d.label, witness_role: d.role, text: d.text });
      toast("success", `Statement from ${d.label} added. Re-run analysis to include it.`);
      setAddOpen(false); reload(true);
    } catch (e) { toast("error", e instanceof Error ? e.message : "Could not add statement"); }
    finally { setAddBusy(false); }
  }

  async function analyze() {
    setAnalyzing(true);
    try {
      const h = await api.analyze(inv!.id);
      toast("success", h.message);
      reload(true);
      if (h.findings_count > 0) nav(`/explorer/${inv!.id}`);
    } catch (e) { toast("error", e instanceof Error ? e.message : "Analysis failed"); }
    finally { setAnalyzing(false); }
  }

  async function deleteStatement() {
    if (!delSt) return;
    setBusy(true);
    try { await api.deleteStatement(delSt.id); toast("success", "Statement deleted"); setDelSt(null); reload(true); }
    catch (e) { toast("error", e instanceof Error ? e.message : "Delete failed"); }
    finally { setBusy(false); }
  }

  async function deleteCase() {
    setBusy(true);
    try {
      await api.deleteInvestigation(inv!.id);
      if (currentCase === inv!.id) setCurrentCase(null);
      toast("success", `${inv!.id} deleted`); nav("/investigations");
    } catch (e) { toast("error", e instanceof Error ? e.message : "Delete failed"); setBusy(false); }
  }

  async function addNote(e: React.FormEvent) {
    e.preventDefault();
    if (!note.trim()) return;
    try { await api.addNote(inv!.id, note.trim()); setNote(""); reload(true); }
    catch (err) { toast("error", err instanceof Error ? err.message : "Could not save note"); }
  }

  const last = inv.history[0];
  const stale = last && inv.statements.some((s) => new Date(s.created_at) > new Date(last.completed_at ?? 0));

  return (
    <div className="fade-in space-y-6">
      <PageHeader eyebrow={<span className="font-mono">{inv.id}</span>} title={inv.title}
        subtitle={<span className="flex flex-wrap items-center gap-x-4 gap-y-1"><StatusBadge status={inv.status} />
          <span className="inline-flex items-center gap-1.5"><CalendarDays className="h-3.5 w-3.5" />{fmtDate(inv.incident_date)}</span>
          <span className="inline-flex items-center gap-1.5"><MapPin className="h-3.5 w-3.5" />{inv.location || "No location"}</span></span>}
        actions={<>
          {canEdit && <button className="btn-secondary" onClick={() => setEditOpen(true)}><Pencil className="h-4 w-4" />Edit</button>}
          {canEdit && <button className="btn-danger" onClick={() => setDelCase(true)}><Trash2 className="h-4 w-4" />Delete</button>}
          {canEdit && <button className="btn-primary" onClick={analyze} disabled={analyzing || inv.statements.length === 0}>{analyzing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}{last ? "Re-run analysis" : "Run analysis"}</button>}
        </>} />

      {inv.description && <p className="max-w-3xl text-sm leading-relaxed text-slate-400">{inv.description}</p>}

      {analyzing && (
        <div className="card card-pad flex items-center gap-3 text-sm text-slate-300" role="status">
          <Loader2 className="h-5 w-5 animate-spin text-accent" />
          <div><div className="font-medium text-white">Analysing {inv.statements.length} statements</div><div className="text-xs text-slate-500">Extracting facts → normalising values → context-aware comparison → classifying potential inconsistencies</div></div>
        </div>
      )}
      {stale && !analyzing && <div className="rounded-lg border border-blue-500/30 bg-blue-500/5 px-4 py-3 text-sm text-blue-200">Statements changed since the last analysis. Re-run analysis to refresh findings.</div>}

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        {[
          { to: `/evidence/${inv.id}`, icon: Clapperboard, label: "Evidence", value: "Statements & media" },
          { to: `/analysis/${inv.id}`, icon: ScanText, label: "Statement analysis", value: last ? `${last.facts_count} facts` : "Not run" },
          { to: `/explorer/${inv.id}`, icon: GitCompareArrows, label: "Compare statements", value: `${inv.finding_count} possible differences` },
          { to: `/timeline/${inv.id}`, icon: Clock3, label: "Witness timeline", value: last ? `${last.events_count} events` : "Not run" },
          { to: `/persons/${inv.id}`, icon: UsersRound, label: "Persons", value: "Suspects & POIs" },
          { onClick: () => downloadCaseReport(inv.id, user ? `${user.name} (${user.title}, fictional)` : "FactLens demo"), icon: Download, label: "PDF report", value: "Download" },
        ].map((x) => {
          const inner = (<><x.icon className="h-5 w-5 text-accent-soft" /><div className="mt-3 text-xs text-slate-500">{x.label}</div><div className="text-sm font-semibold text-white">{x.value}</div></>);
          return x.to ? <Link key={x.label} to={x.to} className="card card-pad transition-colors hover:border-ink-500">{inner}</Link>
            : <button key={x.label} onClick={x.onClick} className="card card-pad text-left transition-colors hover:border-ink-500">{inner}</button>;
        })}
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <section className="card xl:col-span-2">
          <div className="flex items-center justify-between border-b border-ink-700 px-5 py-4">
            <div><h2 className="text-sm font-semibold text-white">Witness statements</h2><p className="text-xs text-slate-500">Original text is stored unchanged; analysis works on derived data only.</p></div>
            {canEdit && <button className="btn-secondary" onClick={() => setAddOpen(true)}><Plus className="h-4 w-4" />Add</button>}
          </div>
          {inv.statements.length === 0 ? <EmptyState icon={FileText} title="No statements" text="Add at least two statements to compare." action={canEdit ? <button className="btn-primary" onClick={() => setAddOpen(true)}><Plus className="h-4 w-4" />Add statement</button> : undefined} /> : (
            <ul className="divide-y divide-ink-700/60">
              {inv.statements.map((s) => (
                <li key={s.id} className="flex gap-4 px-5 py-4">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-ink-700 text-sm font-semibold text-slate-200">{s.witness_label.replace(/^Witness\s*/i, "").slice(0, 2) || "W"}</div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2 text-sm"><span className="font-medium text-white">{s.witness_label}</span>{s.witness_role && <span className="text-slate-500">· {s.witness_role}</span>}
                      <span className="rounded bg-ink-700 px-1.5 py-px text-[10px] uppercase text-slate-400">{s.source_type}{s.filename ? ` · ${s.filename}` : ""}</span></div>
                    <p className="mt-1 line-clamp-2 text-sm leading-relaxed text-slate-400">{s.text}</p>
                    <div className="mt-1 text-[11px] text-slate-600">{s.char_count.toLocaleString()} chars · recorded {fmtDate(s.created_at, true)}</div>
                  </div>
                  <div className="flex shrink-0 items-start gap-1">
                    <button className="btn-ghost px-2 py-1.5" onClick={() => setPreview(s)} aria-label={`Preview ${s.witness_label}`}><Eye className="h-4 w-4" /></button>
                    {canEdit && <button className="btn-ghost px-2 py-1.5 text-red-300" onClick={() => setDelSt(s)} aria-label={`Delete ${s.witness_label}`}><Trash2 className="h-4 w-4" /></button>}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="space-y-6">
          <section className="card">
            <div className="border-b border-ink-700 px-5 py-4"><h2 className="text-sm font-semibold text-white">Analysis history</h2></div>
            <ul className="divide-y divide-ink-700/60">
              {inv.history.length === 0 && <li className="px-5 py-6 text-center text-sm text-slate-500">Not analysed yet</li>}
              {inv.history.slice(0, 5).map((h) => (
                <li key={h.id} className="px-5 py-3 text-xs">
                  <div className="flex justify-between text-slate-300"><span>{fmtDate(h.completed_at, true)}</span><span className="text-slate-500">{h.duration_ms} ms</span></div>
                  <div className="mt-0.5 text-slate-500">{h.facts_count} facts · {h.events_count} events · {h.findings_count} findings · {h.provider}</div>
                  {h.message && <div className="mt-1 text-slate-400">{h.message}</div>}
                </li>
              ))}
            </ul>
          </section>
          <section className="card">
            <div className="flex items-center gap-2 border-b border-ink-700 px-5 py-4"><MessageSquare className="h-4 w-4 text-slate-500" /><h2 className="text-sm font-semibold text-white">Case notes</h2></div>
            <div className="space-y-3 p-5">
              {inv.notes.map((n) => <div key={n.id} className="rounded-lg border border-ink-700 bg-ink-900 p-3 text-sm"><div className="text-slate-200">{n.text}</div><div className="mt-1 text-[11px] text-slate-500">{n.author} · {fmtDate(n.created_at, true)}</div></div>)}
              {canEdit ? <form onSubmit={addNote} className="flex gap-2"><input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Add a case note…" maxLength={5000} aria-label="Case note" /><button className="btn-secondary" disabled={!note.trim()}>Save</button></form> : <p className="text-xs text-slate-500">Read-only: reviewers can read case notes but not add them.</p>}
            </div>
          </section>
        </div>
      </div>

      <EditModal open={editOpen} onClose={() => setEditOpen(false)} inv={inv} onSaved={() => { setEditOpen(false); reload(true); toast("success", "Case details updated"); }} />
      <Modal open={addOpen} onClose={() => setAddOpen(false)} title="Add witness statement" wide>
        <StatementForm defaultLabel={nextWitnessLabel(inv.witnesses.map((w) => w.label))} onSubmit={addStatement} busy={addBusy} />
      </Modal>
      <Modal open={!!preview} onClose={() => setPreview(null)} title={`${preview?.witness_label ?? ""} — original statement`} wide>
        <p className="whitespace-pre-wrap text-sm leading-7 text-slate-200">{preview?.text}</p>
        <p className="mt-4 text-xs text-slate-500">Source: {preview?.source_type}{preview?.filename ? ` (${preview.filename})` : ""} · {preview?.char_count} characters</p>
      </Modal>
      <ConfirmDialog open={!!delSt} busy={busy} title="Delete statement?" onCancel={() => setDelSt(null)} onConfirm={deleteStatement}
        message={<>Delete the statement from <b className="text-white">{delSt?.witness_label}</b>? Findings that reference it are removed. This cannot be undone.</>} />
      <ConfirmDialog open={delCase} busy={busy} title="Delete investigation?" onCancel={() => setDelCase(false)} onConfirm={deleteCase}
        message={<>This permanently deletes <b className="text-white">{inv.id}</b> and all its statements, facts, findings and notes.</>} />
    </div>
  );
}

function EditModal({ open, onClose, inv, onSaved }: { open: boolean; onClose: () => void; inv: { id: string; title: string; description: string; incident_date: string | null; location: string | null }; onSaved: () => void }) {
  const [f, setF] = useState(inv);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (open) { setF(inv); setErr(null); } }, [open, inv]);
  async function save() {
    if (f.title.trim().length < 3) return setErr("Title must be at least 3 characters.");
    setBusy(true);
    try { await api.updateInvestigation(inv.id, { title: f.title.trim(), description: f.description, incident_date: f.incident_date || null, location: f.location || null }); onSaved(); }
    catch (e) { setErr(e instanceof Error ? e.message : "Save failed"); }
    finally { setBusy(false); }
  }
  return (
    <Modal open={open} onClose={onClose} title="Edit case details" wide footer={<><button className="btn-secondary" onClick={onClose}>Cancel</button><button className="btn-primary" onClick={save} disabled={busy}>{busy && <Loader2 className="h-4 w-4 animate-spin" />}Save changes</button></>}>
      <div className="space-y-4">
        <div><label className="label" htmlFor="et">Title</label><input id="et" className="input" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} maxLength={200} /></div>
        <div><label className="label" htmlFor="ed">Description</label><textarea id="ed" className="input min-h-[90px]" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} maxLength={5000} /></div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div><label className="label" htmlFor="edt">Incident date</label><input id="edt" type="date" className="input" value={f.incident_date ?? ""} onChange={(e) => setF({ ...f, incident_date: e.target.value })} /></div>
          <div><label className="label" htmlFor="el">Location</label><input id="el" className="input" value={f.location ?? ""} onChange={(e) => setF({ ...f, location: e.target.value })} maxLength={200} /></div>
        </div>
        {err && <p className="text-sm text-red-300">{err}</p>}
      </div>
    </Modal>
  );
}
