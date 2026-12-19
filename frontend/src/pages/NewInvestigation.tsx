import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { FileText, Loader2, Trash2, Sparkles } from "lucide-react";
import { api } from "../lib/api";
import { useCase } from "../lib/CaseContext";
import { useToast } from "../lib/toast";
import { PageHeader } from "../components/ui";
import { StatementForm, nextWitnessLabel, type StatementDraft } from "../components/StatementForm";

export default function NewInvestigation() {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [date, setDate] = useState("");
  const [location, setLocation] = useState("");
  const [drafts, setDrafts] = useState<StatementDraft[]>([]);
  const [formKey, setFormKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const nav = useNavigate();
  const { setCurrentCase } = useCase();
  const toast = useToast();

  function addDraft(d: StatementDraft) {
    setErr(null);
    if (drafts.some((x) => x.label.toLowerCase() === d.label.toLowerCase())) return setErr(`${d.label} already has a statement in this draft.`);
    if (drafts.some((x) => x.text.trim().replace(/\s+/g, " ").toLowerCase() === d.text.trim().replace(/\s+/g, " ").toLowerCase())) return setErr("This statement duplicates one already added.");
    setDrafts((x) => [...x, d]); setFormKey((k) => k + 1);
  }

  async function create(analyze: boolean) {
    setErr(null);
    if (title.trim().length < 3) return setErr("Case title must be at least 3 characters.");
    setBusy(true);
    try {
      setProgress("Creating investigation…");
      const inv = await api.createInvestigation({ title: title.trim(), description: description.trim(), incident_date: date || null, location: location.trim() || null });
      const failed: string[] = [];
      for (const [i, d] of drafts.entries()) {
        setProgress(`Saving statement ${i + 1} of ${drafts.length}…`);
        try {
          if (d.file) await api.uploadStatement(inv.id, d.file, d.label, d.role);
          else await api.addStatement(inv.id, { witness_label: d.label, witness_role: d.role, text: d.text });
        } catch (e) { failed.push(`${d.label}: ${e instanceof Error ? e.message : "failed"}`); }
      }
      if (analyze && drafts.length - failed.length > 0) {
        setProgress("Extracting facts and comparing statements…");
        await api.analyze(inv.id);
      }
      setCurrentCase(inv.id);
      if (failed.length) toast("error", `Some statements were not saved — ${failed.join("; ")}`);
      else toast("success", `${inv.id} created${analyze && drafts.length ? " and analysed" : ""}`);
      nav(analyze && drafts.length >= 2 && !failed.length ? `/explorer/${inv.id}` : `/investigations/${inv.id}`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Could not create investigation");
    } finally { setBusy(false); setProgress(""); }
  }

  return (
    <div className="fade-in">
      <PageHeader eyebrow="New case" title="New investigation" subtitle="Enter case details and add two or more witness statements to compare. Use fictional data only." />
      <div className="grid gap-6 xl:grid-cols-5">
        <section className="card card-pad space-y-4 xl:col-span-2">
          <h2 className="text-sm font-semibold text-white">Case details</h2>
          <div><label className="label" htmlFor="t">Case title *</label><input id="t" className="input" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Depot break-in" maxLength={200} /></div>
          <div><label className="label" htmlFor="d">Description</label><textarea id="d" className="input min-h-[96px]" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="Brief, neutral summary of the incident" maxLength={5000} /></div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div><label className="label" htmlFor="dt">Incident date</label><input id="dt" type="date" className="input" value={date} onChange={(e) => setDate(e.target.value)} /></div>
            <div><label className="label" htmlFor="l">Incident location</label><input id="l" className="input" value={location} onChange={(e) => setLocation(e.target.value)} placeholder="e.g. Harbour Depot" maxLength={200} /></div>
          </div>
          <div className="border-t border-ink-700 pt-4">
            <h3 className="mb-2 text-xs font-medium uppercase tracking-wide text-slate-500">Statements queued ({drafts.length})</h3>
            {drafts.length === 0 && <p className="text-sm text-slate-500">No statements yet — add them on the right.</p>}
            <ul className="space-y-2">
              {drafts.map((d, i) => (
                <li key={i} className="flex items-start gap-3 rounded-lg border border-ink-700 bg-ink-900 p-3">
                  <FileText className="mt-0.5 h-4 w-4 shrink-0 text-slate-500" />
                  <div className="min-w-0 flex-1"><div className="text-sm font-medium text-slate-200">{d.label}{d.role && <span className="text-slate-500"> · {d.role}</span>} <span className="ml-1 rounded bg-ink-700 px-1.5 py-px text-[10px] uppercase text-slate-400">{d.source}</span></div><p className="line-clamp-2 text-xs text-slate-500">{d.text}</p></div>
                  <button onClick={() => setDrafts((x) => x.filter((_, j) => j !== i))} className="text-slate-500 hover:text-red-300" aria-label={`Remove ${d.label}`}><Trash2 className="h-4 w-4" /></button>
                </li>
              ))}
            </ul>
          </div>
          {err && <p className="text-sm text-red-300" role="alert">{err}</p>}
          <div className="flex flex-col gap-2 sm:flex-row">
            <button className="btn-primary flex-1" disabled={busy} onClick={() => create(true)}>{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}{drafts.length ? "Create & analyse" : "Create investigation"}</button>
            {drafts.length > 0 && <button className="btn-secondary" disabled={busy} onClick={() => create(false)}>Create without analysis</button>}
          </div>
          {progress && <p className="text-xs text-slate-400" role="status">{progress}</p>}
        </section>
        <section className="card card-pad xl:col-span-3">
          <h2 className="mb-4 text-sm font-semibold text-white">Add witness statement</h2>
          <StatementForm key={formKey} defaultLabel={nextWitnessLabel(drafts.map((d) => d.label))} onSubmit={addDraft} submitLabel="Add to case" />
        </section>
      </div>
    </div>
  );
}
