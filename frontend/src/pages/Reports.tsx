import { useState } from "react";
import { Link } from "react-router-dom";
import { Download, FileText, Loader2, CheckCircle2 } from "lucide-react";
import { api } from "../lib/api";
import { useAsync } from "../lib/hooks";
import { useToast } from "../lib/toast";
import { useAuth } from "../lib/auth";
import { downloadCaseReport } from "../lib/pdf";
import { fmtDate } from "../lib/format";
import { Disclaimer, EmptyState, ErrorBanner, PageHeader, Spinner, StatusBadge } from "../components/ui";

export default function Reports() {
  const { data, error, loading, reload } = useAsync(() => api.investigations(), []);
  const [busy, setBusy] = useState<string | null>(null);
  const toast = useToast();
  const { user, canEdit } = useAuth();

  async function download(id: string) {
    setBusy(id);
    try {
      await downloadCaseReport(id, user ? `${user.name} (${user.title}, fictional)` : "FactLens demo");
      toast("success", `Report for ${id} downloaded`);
    } catch (e) { toast("error", e instanceof Error ? e.message : "Download failed"); }
    finally { setBusy(null); }
  }

  return (
    <div className="fade-in space-y-6">
      <PageHeader eyebrow="Reporting" title="Investigation reports" subtitle="PDF reports are generated in your browser with the FactLens logo, case details, evidence, witness-reported timeline, possible differences, persons and source excerpts." />
      <div className="grid gap-6 xl:grid-cols-3">
        <section className="card xl:col-span-2">
          {loading && !data ? <Spinner /> : error ? <div className="p-4"><ErrorBanner message={error} onRetry={() => reload()} /></div> :
            !data?.length ? <EmptyState icon={FileText} title="No investigations" action={canEdit ? <Link to="/investigations/new" className="btn-primary">Create investigation</Link> : undefined} /> : (
              <ul className="divide-y divide-ink-700/60">
                {data.map((i) => (
                  <li key={i.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-ink-700"><FileText className="h-5 w-5 text-slate-300" /></div>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2"><span className="font-mono text-xs text-slate-500">{i.id}</span><StatusBadge status={i.status} /></div>
                      <div className="truncate font-medium text-slate-100">{i.title}</div>
                      <div className="text-xs text-slate-500">{i.statement_count} statements · {i.finding_count} possible differences · {i.finding_count - i.pending_count} reviewed · last analysis {fmtDate(i.last_analysis, true)}</div>
                    </div>
                    <button className="btn-secondary shrink-0" onClick={() => download(i.id)} disabled={busy === i.id}>{busy === i.id ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}Download PDF</button>
                  </li>
                ))}
              </ul>
            )}
        </section>
        <aside className="card card-pad space-y-4">
          <h2 className="text-sm font-semibold text-white">Report contents</h2>
          <ul className="space-y-2 text-sm text-slate-300">
            {["FactLens logo, case name, case ID and generation date", "Witness aliases with statement recording times", "Evidence summary: statements, audio and video with observations", "Timeline of witness-reported times (not verified facts)", "Possible differences with source excerpts and caveats", "Review status and reviewer notes", "Persons linked to the case and their status", "Fictional-data notice, page numbers, original statements appendix"].map((x) => (
              <li key={x} className="flex gap-2"><CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />{x}</li>
            ))}
          </ul>
          <Disclaimer compact />
        </aside>
      </div>
    </div>
  );
}
