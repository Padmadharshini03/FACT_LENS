import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { FolderKanban, Plus, Search, Trash2, ArrowUpRight } from "lucide-react";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useAsync } from "../lib/hooks";
import { fmtDate, STATUS_META } from "../lib/format";
import { useCase } from "../lib/CaseContext";
import { useToast } from "../lib/toast";
import { ConfirmDialog, EmptyState, ErrorBanner, PageHeader, Spinner, StatusBadge } from "../components/ui";
import type { InvestigationSummary } from "../lib/types";

export default function Investigations() {
  const { data, error, loading, reload } = useAsync(() => api.investigations(), []);
  const { canEdit } = useAuth();
  const [q, setQ] = useState("");
  const [status, setStatus] = useState("all");
  const [del, setDel] = useState<InvestigationSummary | null>(null);
  const [busy, setBusy] = useState(false);
  const { currentCase, setCurrentCase } = useCase();
  const toast = useToast();
  const nav = useNavigate();

  const rows = useMemo(() => (data ?? []).filter((i) =>
    (status === "all" || i.status === status) &&
    (!q || `${i.id} ${i.title} ${i.location ?? ""} ${i.description}`.toLowerCase().includes(q.toLowerCase()))), [data, q, status]);

  async function confirmDelete() {
    if (!del) return;
    setBusy(true);
    try {
      await api.deleteInvestigation(del.id);
      if (currentCase === del.id) setCurrentCase(null);
      toast("success", `${del.id} deleted`);
      setDel(null); reload(true);
    } catch (e) { toast("error", e instanceof Error ? e.message : "Delete failed"); }
    finally { setBusy(false); }
  }

  return (
    <div className="fade-in">
      <PageHeader eyebrow="Case management" title="Investigations" subtitle="All cases with their statements, analysis state and open findings."
        actions={canEdit ? <Link to="/investigations/new" className="btn-primary"><Plus className="h-4 w-4" />New investigation</Link> : <span className="rounded-full bg-[#eff3fa] px-3 py-1.5 text-xs font-bold text-accent-soft">Read-only reviewer</span>} />
      <div className="card">
        <div className="flex flex-col gap-3 border-b border-ink-700 p-4 sm:flex-row sm:items-center">
          <div className="relative flex-1"><Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-slate-500" /><input className="input pl-9" placeholder="Search by case ID, title or location…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search investigations" /></div>
          <select className="input sm:w-48" value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Filter by status">
            <option value="all">All statuses</option>
            {Object.entries(STATUS_META).map(([k, v]) => <option key={k} value={k}>{v.label}</option>)}
          </select>
        </div>
        {loading && !data ? <Spinner /> : error ? <div className="p-4"><ErrorBanner message={error} onRetry={() => reload()} /></div> :
          rows.length === 0 ? <EmptyState icon={FolderKanban} title={data?.length ? "No matching investigations" : "No investigations yet"} text={data?.length ? "Try a different search or filter." : "Create your first case to start analysing statements."}
            action={!data?.length && canEdit && <Link to="/investigations/new" className="btn-primary">New investigation</Link>} /> : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px]">
                <thead><tr className="border-b border-ink-700/70"><th className="th">Case</th><th className="th">Incident</th><th className="th">Status</th><th className="th text-right">Statements</th><th className="th text-right">Findings</th><th className="th text-right">Open</th><th className="th"><span className="sr-only">Actions</span></th></tr></thead>
                <tbody>
                  {rows.map((i) => (
                    <tr key={i.id} className="cursor-pointer border-b border-ink-700/40 last:border-0 hover:bg-ink-800/50" onClick={() => nav(`/investigations/${i.id}`)}>
                      <td className="td"><div className="flex items-center gap-2"><span className="font-mono text-xs text-slate-500">{i.id}</span>{i.is_sample && <span className="rounded bg-ink-700 px-1.5 py-px text-[10px] text-slate-400">sample</span>}</div><div className="font-medium text-slate-100">{i.title}</div></td>
                      <td className="td text-slate-400"><div>{fmtDate(i.incident_date)}</div><div className="text-xs text-slate-500">{i.location || "—"}</div></td>
                      <td className="td"><StatusBadge status={i.status} /></td>
                      <td className="td text-right tabular-nums text-slate-300">{i.statement_count}</td>
                      <td className="td text-right tabular-nums text-slate-300">{i.finding_count}</td>
                      <td className="td text-right tabular-nums">{i.pending_count ? <span className="text-amber-300">{i.pending_count}</span> : <span className="text-slate-500">0</span>}</td>
                      <td className="td">
                        <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
                          <Link to={`/explorer/${i.id}`} className="btn-ghost px-2 py-1.5 text-xs" title="Open in explorer"><ArrowUpRight className="h-4 w-4" /></Link>
                          {canEdit && <button className="btn-ghost px-2 py-1.5 text-red-300 hover:text-red-200" onClick={() => setDel(i)} aria-label={`Delete ${i.id}`}><Trash2 className="h-4 w-4" /></button>}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
      </div>
      <ConfirmDialog open={!!del} busy={busy} title="Delete investigation?" onCancel={() => setDel(null)} onConfirm={confirmDelete}
        message={<>This permanently deletes <b className="text-white">{del?.id} · {del?.title}</b> with its {del?.statement_count} statements, extracted facts, findings and notes. This cannot be undone.</>} />
    </div>
  );
}
