import { useState } from "react";
import { BadgeCheck, CircleHelp, FileSearch, Plus, Trash2, UserRound, UsersRound } from "lucide-react";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useAsync } from "../lib/hooks";
import { useToast } from "../lib/toast";
import { PERSON_META } from "../lib/personMeta";
import { CaseScoped } from "../components/CaseScoped";
import { EmptyState, ErrorBanner, Modal, PageHeader, Spinner } from "../components/ui";
import type { Person, PersonClass } from "../lib/types";

export default function Persons() {
  return (
    <CaseScoped base="/persons" title="Persons" subtitle="Suspects, persons of interest and other people linked to a case.">
      {(caseId, picker) => <PersonsView key={caseId} caseId={caseId} picker={picker} />}
    </CaseScoped>
  );
}

function PersonsView({ caseId, picker }: { caseId: string; picker: React.ReactNode }) {
  const { canEdit } = useAuth();
  const toast = useToast();
  const { data, error, loading, reload } = useAsync(() => api.persons(caseId), [caseId]);
  const [adding, setAdding] = useState(false);
  const [del, setDel] = useState<Person | null>(null);
  const header = <PageHeader eyebrow={<span className="font-mono">{caseId}</span>} title="Persons linked to this case" subtitle="Fictional profiles. A classification records investigative status only — it never states that someone is guilty or dishonest." actions={<>{picker}{canEdit && <button className="btn-primary" onClick={() => setAdding(true)}><Plus className="h-4 w-4" />Add person</button>}</>} />;
  if (loading && !data) return <>{header}<Spinner /></>;
  if (error) return <>{header}<ErrorBanner message={error} onRetry={() => reload()} /></>;
  const persons = data ?? [];

  return (
    <div className="fade-in space-y-5">
      {header}
      <div className="flex flex-wrap gap-2">
        {(Object.keys(PERSON_META) as PersonClass[]).map((k) => (
          <span key={k} title={PERSON_META[k].help} className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold ring-1 ring-inset ${PERSON_META[k].cls}`}>{PERSON_META[k].label}<span className="font-medium opacity-80">— {PERSON_META[k].help}</span></span>
        ))}
      </div>
      {persons.length === 0 ? (
        <div className="card"><EmptyState icon={UsersRound} title="No persons recorded" text="No suspect or person of interest has been linked to this case. In the control case the statements agree and no allegation was made." action={canEdit ? <button className="btn-secondary" onClick={() => setAdding(true)}><Plus className="h-4 w-4" />Add person</button> : undefined} /></div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {persons.map((p) => {
            const m = PERSON_META[p.classification];
            return (
              <article key={p.id} className="card flex flex-col p-5">
                <div className="flex items-start gap-3">
                  <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[13px] bg-[#eef2f8] text-[#5d749e]">{p.classification === "unidentified" ? <CircleHelp className="h-5 w-5" /> : <UserRound className="h-5 w-5" />}</span>
                  <div className="min-w-0 flex-1">
                    <span className="font-mono text-[10px] text-slate-500">{p.ref} · FICTIONAL</span>
                    <h3 className="text-[16px] font-extrabold text-white">{p.name}</h3>
                    <p className="text-[12px] text-slate-400">{p.role}</p>
                  </div>
                  {canEdit && <button className="rounded-lg p-1.5 text-slate-500 hover:bg-red-400/10 hover:text-red-300" onClick={() => setDel(p)} aria-label={`Remove ${p.name}`}><Trash2 className="h-4 w-4" /></button>}
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 ring-inset ${m.cls}`}>{m.label}</span>
                  <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold ring-1 ring-inset ${p.identity === "confirmed" ? "bg-[#e2f2e9] text-[#3f7a58] ring-[#b9e2cb]" : "bg-[#fff8ef] text-[#886943] ring-[#f3d3a6]"}`}>
                    {p.identity === "confirmed" ? <><BadgeCheck className="h-3 w-3" />Identity confirmed</> : "Unverified"}
                  </span>
                  <span className="rounded-full bg-[#f1f4f8] px-2.5 py-0.5 text-[11px] font-bold text-slate-400">Status: {p.status}</span>
                </div>
                <p className="mt-3 flex-1 text-[13px] leading-6 text-slate-300">{p.description}</p>
                <div className="mt-3 border-t border-[rgba(30,41,59,.09)] pt-3">
                  <span className="eyebrow"><FileSearch className="h-3 w-3" /> EVIDENCE REFERENCES</span>
                  <div className="mt-2 flex flex-wrap gap-1.5">{p.evidence_refs.length ? p.evidence_refs.map((r) => <span key={r} className="chip">{r}</span>) : <span className="text-xs text-slate-500">None linked</span>}</div>
                </div>
              </article>
            );
          })}
        </div>
      )}
      <p className="rounded-xl bg-[#edf4ef] px-4 py-3 text-[12px] leading-6 text-[#587360]"><strong className="text-[#395641]">Important:</strong> Witness accounts that differ are leads for review, not evidence of dishonesty. Being listed here does not mean a person did anything wrong.</p>
      <AddPerson open={adding} caseId={caseId} onClose={() => setAdding(false)} onSaved={() => { setAdding(false); reload(true); toast("success", "Person added"); }} />
      <Modal open={!!del} onClose={() => setDel(null)} title="Remove person?" footer={<><button className="btn-secondary" onClick={() => setDel(null)}>Cancel</button><button className="btn-danger" onClick={async () => { try { await api.deletePerson(caseId, del!.id); setDel(null); reload(true); toast("success", "Person removed"); } catch (e) { toast("error", e instanceof Error ? e.message : "Failed"); } }}>Remove</button></>}>
        <p className="text-sm text-slate-300">Remove <b>{del?.name}</b> ({del?.ref}) from this case? Evidence is not affected.</p>
      </Modal>
    </div>
  );
}

function AddPerson({ open, caseId, onClose, onSaved }: { open: boolean; caseId: string; onClose: () => void; onSaved: () => void }) {
  const empty = { name: "", classification: "person_of_interest" as PersonClass, role: "", description: "", identity: "unverified" as const, evidence: "", status: "Open" };
  const [f, setF] = useState(empty);
  const [err, setErr] = useState<string | null>(null);
  async function save() {
    setErr(null);
    try {
      await api.addPerson(caseId, { name: f.name, classification: f.classification, role: f.role, description: f.description, identity: f.identity, status: f.status || "Open", evidence_refs: f.evidence.split(",").map((x) => x.trim()).filter(Boolean) });
      setF(empty); onSaved();
    } catch (e) { setErr(e instanceof Error ? e.message : "Could not save"); }
  }
  return (
    <Modal open={open} onClose={onClose} title="Add a person" wide footer={<><button className="btn-secondary" onClick={onClose}>Cancel</button><button className="btn-primary" onClick={save}>Save person</button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="sm:col-span-2"><label className="label" htmlFor="pn">Name or description *</label><input id="pn" className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Use fictional names only" /></div>
        <div><label className="label" htmlFor="pc">Classification</label>
          <select id="pc" className="input" value={f.classification} onChange={(e) => setF({ ...f, classification: e.target.value as PersonClass })}>{(Object.keys(PERSON_META) as PersonClass[]).map((k) => <option key={k} value={k}>{PERSON_META[k].label}</option>)}</select></div>
        <div><label className="label" htmlFor="pi">Identity</label>
          <select id="pi" className="input" value={f.identity} onChange={(e) => setF({ ...f, identity: e.target.value as "unverified" })}><option value="unverified">Unverified</option><option value="confirmed">Identity confirmed</option></select></div>
        <div className="sm:col-span-2"><label className="label" htmlFor="pr">Role / relationship to incident</label><input id="pr" className="input" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value })} /></div>
        <div className="sm:col-span-2"><label className="label" htmlFor="pd">Case-related description</label><textarea id="pd" className="input min-h-[80px]" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} placeholder="Only what the evidence supports. Mark anything unconfirmed as unverified." /></div>
        <div><label className="label" htmlFor="pe">Evidence references (comma-separated)</label><input id="pe" className="input" value={f.evidence} onChange={(e) => setF({ ...f, evidence: e.target.value })} placeholder="Witness A statement, CAM-02 clip" /></div>
        <div><label className="label" htmlFor="ps">Investigation status</label><input id="ps" className="input" value={f.status} onChange={(e) => setF({ ...f, status: e.target.value })} /></div>
      </div>
      {err && <p className="mt-3 text-sm text-red-300" role="alert">{err}</p>}
      <p className="mt-3 text-[11px] text-slate-500">{PERSON_META[f.classification].help}</p>
    </Modal>
  );
}
