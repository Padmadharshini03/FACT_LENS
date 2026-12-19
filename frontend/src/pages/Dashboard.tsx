import { Link } from "react-router-dom";
import { Bar, BarChart, CartesianGrid, Cell, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Activity, ArrowRight, FileStack, FolderKanban, GitCompareArrows, Hourglass, Plus, ScanSearch } from "lucide-react";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";
import { LogoMark } from "../components/Logo";
import { useAsync } from "../lib/hooks";
import { catMeta, fmtDate, relTime, STATUS_META } from "../lib/format";
import { Disclaimer, EmptyState, ErrorBanner, Spinner, StatCard, StatusBadge } from "../components/ui";

const tooltipStyle = {
  contentStyle: { background: "#ffffff", border: "1px solid rgba(30,41,59,.11)", borderRadius: 12, fontSize: 12, color: "#1e293b", boxShadow: "0 12px 30px rgba(50,68,98,.08)" },
  labelStyle: { color: "#607087", fontWeight: 700 }, itemStyle: { color: "#1e293b" }, cursor: { fill: "rgba(143,168,216,0.10)" },
};
const STATUS_COLORS: Record<string, string> = { draft: "#b5c2d3", analysed: "#78b493", in_review: "#e0a46a", reviewed: "#8fa8d8" };

export default function Dashboard() {
  const { data, error, loading, reload } = useAsync(() => api.dashboard(), []);
  const { user, canEdit } = useAuth();
  if (loading && !data) return <Spinner label="Loading overview…" />;
  if (error) return <ErrorBanner message={error} onRetry={() => reload()} />;
  if (!data) return null;
  const t = data.totals;
  const cats = data.category_distribution.map((c) => ({ ...c, name: catMeta(c.category).short, color: catMeta(c.category).color }));
  const statusTotal = data.status_overview.reduce((s, x) => s + x.count, 0) || 1;

  return (
    <div className="fade-in space-y-6">
      <div className="grid items-center gap-8 rounded-[24px] border border-[rgba(30,41,59,.08)] bg-gradient-to-br from-[#e5ecf5] to-[#dbe5f2] px-7 py-8 shadow-lift md:grid-cols-[minmax(0,1.35fr)_minmax(200px,.65fr)] sm:px-10">
        <div>
          <span className="eyebrow"><i className="eyebrow-dot" /> WELCOME BACK{user ? `, ${user.name.split(" ")[0].toUpperCase()}` : ""} · {user?.role === "reviewer" ? "READ-ONLY REVIEW" : "INVESTIGATOR"}</span>
          <h1 className="mt-3 max-w-[620px] text-[clamp(32px,4vw,48px)] font-extrabold leading-[1.1] tracking-[-0.065em] text-white">Every source, <em className="not-italic text-accent-strong">one clearer view.</em></h1>
          <p className="mb-5 mt-3 max-w-[610px] text-sm leading-7 text-[#5c6c83]">Choose a case, review the evidence you have, and look at possible differences — with every note connected back to its original. FactLens never decides who is right.</p>
          <div className="flex flex-wrap gap-2.5">
            <Link to="/evidence/CASE-001" className="btn-primary min-h-[46px]">{canEdit ? "Add evidence" : "Review evidence"} <ArrowRight className="h-4 w-4" /></Link>
            {canEdit && <Link to="/investigations/new" className="btn-ghost min-h-[46px]"><Plus className="h-4 w-4" />New investigation</Link>}
          </div>
        </div>
        <div className="hidden place-items-center md:grid"><LogoMark className="h-auto w-[min(180px,100%)] drop-shadow-[0_12px_15px_rgba(65,85,118,.09)]" /></div>
      </div>

      <div>
        <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
          <div><span className="eyebrow">YOUR NEXT STEPS</span><h2 className="mt-1 text-[21px] font-extrabold text-white">Three steps. No guesswork.</h2></div>
          <Link to="/timeline/CASE-001" className="btn-ghost">Open the witness timeline <ArrowRight className="h-4 w-4" /></Link>
        </div>
        <div className="grid gap-3 md:grid-cols-3">
          {[["01", "Choose a case", "Keep each event and its evidence together.", "bg-[#e4ebf5] text-[#5d749e]", "/investigations"],
            ["02", "Review what you have", "Text, audio, or video. Originals stay accessible.", "bg-[#e2f2e9] text-[#5d8b71]", "/evidence/CASE-001"],
            ["03", "Review a possible difference", "Compare the same claim, then decide yourself.", "bg-[#eee7f6] text-[#816b9c]", "/explorer/CASE-001"]].map(([n, t, d, c, to]) => (
            <Link key={n} to={to} className="flex gap-3.5 rounded-2xl border border-[rgba(30,41,59,.11)] bg-paper p-[18px] transition hover:-translate-y-px hover:shadow-card">
              <span className={`grid h-[34px] w-[34px] shrink-0 place-items-center rounded-[11px] font-mono text-xs font-bold ${c}`}>{n}</span>
              <span><strong className="mb-1 block text-sm text-white">{t}</strong><span className="text-xs leading-5 text-slate-500">{d}</span></span>
            </Link>
          ))}
        </div>
      </div>

      <div className="grid gap-3.5 lg:grid-cols-[minmax(0,1.2fr)_minmax(260px,.8fr)]">
        <Link to="/investigations/CASE-001" className="card block p-5 transition hover:shadow-lift">
          <div className="flex items-center gap-3"><span className="grid h-10 w-10 place-items-center rounded-[13px] bg-[#f8ead9] text-[#947049]"><FolderKanban className="h-5 w-5" /></span>
            <div><span className="font-mono text-[10px] text-slate-500">CASE-001 · FICTIONAL</span><strong className="block text-base text-white">Warehouse incident</strong></div></div>
          <p className="my-3.5 text-xs text-slate-500">Greenfield Warehouse · 18 Dec 2026 · 3 written statements · 1 audio account · 1 camera clip</p>
          <div className="flex items-center justify-between gap-3 border-t border-[rgba(30,41,59,.09)] pt-3.5 text-xs text-slate-500">
            <span>Possible differences in time, people count and door status</span>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#fff0db] px-2.5 py-1.5 text-[11px] font-extrabold text-[#886943]"><i className="h-[7px] w-[7px] rounded-full bg-[#d59750]" />Needs a look</span>
          </div>
        </Link>
        <div className="rounded-2xl border border-[rgba(30,41,59,.11)] bg-[#f5f1fa] p-[22px]">
          <span className="eyebrow !text-[#806d99]">A GOOD PLACE TO START</span>
          <h3 className="mb-2 mt-2.5 text-lg font-extrabold text-white">Two arrival times differ.</h3>
          <p className="mb-4 text-xs leading-6 text-[#6b6580]">Witness A says 8:00 PM. Witness B says 10:00 PM. Open both source excerpts and decide if they describe the same event.</p>
          <Link to="/explorer/CASE-001?finding=F-01" className="btn-secondary">Review this difference <ArrowRight className="h-4 w-4" /></Link>
        </div>
      </div>

      <div className="pt-2"><span className="eyebrow">ACROSS ALL CASES</span></div>

      <div className="grid grid-cols-2 gap-4 xl:grid-cols-4">
        <StatCard icon={FolderKanban} label="Investigations" value={t.investigations} hint={`${data.status_overview.find((s) => s.status === "draft")?.count ?? 0} in draft`} />
        <StatCard icon={FileStack} label="Statements analysed" value={t.statements} hint={`${t.facts} facts extracted`} tone="slate" />
        <StatCard icon={GitCompareArrows} label="Possible differences" value={t.findings} hint={`${t.pending_findings} not yet reviewed`} tone="amber" />
        <StatCard icon={Hourglass} label="Awaiting human review" value={t.awaiting_review} hint="cases with open findings" tone="emerald" />
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <section className="card card-pad xl:col-span-2">
          <div className="mb-4 flex items-center justify-between">
            <div><h2 className="text-sm font-bold text-white">Possible differences by type</h2><p className="text-xs text-slate-500">All cases · each one needs human review</p></div>
          </div>
          {cats.length === 0 ? <EmptyState icon={ScanSearch} title="No findings yet" text="Run an analysis on a case with two or more statements." /> : (
            <div style={{ height: Math.max(180, cats.length * 46) }}>
              <ResponsiveContainer>
                <BarChart data={cats} layout="vertical" margin={{ left: 8, right: 40, top: 4, bottom: 4 }} barCategoryGap={10}>
                  <CartesianGrid horizontal={false} stroke="#e3e9f1" />
                  <XAxis type="number" allowDecimals={false} tick={{ fill: "#6b7a90", fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis type="category" dataKey="name" width={80} tick={{ fill: "#3e4d64", fontSize: 12, fontWeight: 600 }} axisLine={false} tickLine={false} />
                  <Tooltip {...tooltipStyle} formatter={(v: number) => [v, "Findings"]} labelFormatter={(l) => cats.find((c) => c.name === l) ? catMeta(cats.find((c) => c.name === l)!.category).label : l} />
                  <Bar dataKey="count" radius={[0, 4, 4, 0]} maxBarSize={22}>
                    {cats.map((c) => <Cell key={c.category} fill={c.color} />)}
                    <LabelList dataKey="count" position="right" fill="#3e4d64" fontSize={12} />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="card card-pad">
          <h2 className="text-sm font-semibold text-white">Case status overview</h2>
          <p className="text-xs text-slate-500">Workflow state of every investigation</p>
          <div className="mt-5 flex h-3 gap-0.5 overflow-hidden rounded-full bg-ink-800">
            {data.status_overview.map((s) => <div key={s.status} title={`${STATUS_META[s.status]?.label}: ${s.count}`} style={{ width: `${(s.count / statusTotal) * 100}%`, background: STATUS_COLORS[s.status] }} />)}
          </div>
          <ul className="mt-5 space-y-3">
            {["draft", "analysed", "in_review", "reviewed"].map((s) => {
              const n = data.status_overview.find((x) => x.status === s)?.count ?? 0;
              return (
                <li key={s} className="flex items-center justify-between text-sm">
                  <span className="flex items-center gap-2.5 text-slate-300"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: STATUS_COLORS[s] }} />{STATUS_META[s].label}</span>
                  <span className="tabular-nums text-slate-400">{n}</span>
                </li>
              );
            })}
          </ul>
          <div className="mt-6 border-t border-ink-700 pt-4">
            <h3 className="mb-3 text-xs font-medium uppercase tracking-wide text-slate-500">Comparison confidence</h3>
            <div className="grid grid-cols-3 gap-2">
              {data.confidence_overview.map((c) => (
                <div key={c.label} className="rounded-lg border border-ink-700 bg-ink-900 px-3 py-2 text-center">
                  <div className="text-lg font-semibold tabular-nums text-white">{c.count}</div>
                  <div className="text-[11px] text-slate-500">{c.label}</div>
                </div>
              ))}
            </div>
            <p className="mt-2 text-[11px] leading-relaxed text-slate-600">Confidence reflects how likely two facts describe the same event — never the likelihood of deception.</p>
          </div>
        </section>
      </div>

      <div className="grid gap-6 xl:grid-cols-3">
        <section className="card xl:col-span-2">
          <div className="flex items-center justify-between border-b border-ink-700 px-5 py-4">
            <h2 className="text-sm font-semibold text-white">Recent investigations</h2>
            <Link to="/investigations" className="inline-flex items-center gap-1 text-xs font-medium text-accent-soft hover:text-white">All cases <ArrowRight className="h-3.5 w-3.5" /></Link>
          </div>
          {data.recent_investigations.length === 0 ? <EmptyState title="No investigations" action={canEdit ? <Link to="/investigations/new" className="btn-primary">Create one</Link> : undefined} /> : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px]">
                <thead><tr className="border-b border-ink-700/70"><th className="th">Case</th><th className="th">Status</th><th className="th text-right">Statements</th><th className="th text-right">Findings</th><th className="th">Updated</th></tr></thead>
                <tbody>
                  {data.recent_investigations.map((i) => (
                    <tr key={i.id} className="border-b border-ink-700/40 last:border-0 hover:bg-ink-800/50">
                      <td className="td"><Link to={`/investigations/${i.id}`} className="block"><span className="font-mono text-xs text-slate-500">{i.id}</span><div className="font-medium text-slate-100 hover:text-white">{i.title}</div></Link></td>
                      <td className="td"><StatusBadge status={i.status} /></td>
                      <td className="td text-right tabular-nums text-slate-300">{i.statement_count}</td>
                      <td className="td text-right tabular-nums"><Link to={`/explorer/${i.id}`} className={i.finding_count ? "font-medium text-amber-300 hover:underline" : "text-slate-500"}>{i.finding_count}</Link></td>
                      <td className="td text-xs text-slate-500">{fmtDate(i.updated_at)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>

        <section className="card">
          <div className="flex items-center gap-2 border-b border-ink-700 px-5 py-4"><Activity className="h-4 w-4 text-accent-soft" /><h2 className="text-sm font-semibold text-white">Analysis activity</h2></div>
          {data.per_case.length > 0 && (
            <div className="h-40 px-3 pt-4">
              <ResponsiveContainer>
                <BarChart data={data.per_case.slice().reverse()} margin={{ left: -20, right: 8 }}>
                  <CartesianGrid vertical={false} stroke="#e3e9f1" />
                  <XAxis dataKey="id" tick={{ fill: "#6b7a90", fontSize: 10 }} axisLine={false} tickLine={false} />
                  <YAxis allowDecimals={false} tick={{ fill: "#6b7a90", fontSize: 10 }} axisLine={false} tickLine={false} />
                  <Tooltip {...tooltipStyle} formatter={(v: number) => [v, "Findings"]} />
                  <Bar dataKey="findings" fill="#8fa8d8" radius={[4, 4, 0, 0]} maxBarSize={28} />
                </BarChart>
              </ResponsiveContainer>
              <p className="-mt-1 text-center text-[11px] text-slate-600">Potential inconsistencies per case</p>
            </div>
          )}
          <ul className="divide-y divide-ink-700/50 px-5 py-2">
            {data.recent_analyses.length === 0 && <li className="py-6 text-center text-sm text-slate-500">No analyses run yet</li>}
            {data.recent_analyses.slice(0, 5).map((h) => (
              <li key={h.id} className="py-3">
                <Link to={`/analysis/${h.investigation_id}`} className="group block">
                  <div className="flex items-center justify-between gap-2 text-sm"><span className="truncate font-medium text-slate-200 group-hover:text-white">{h.investigation_id} · {h.title}</span><span className="shrink-0 text-[11px] text-slate-500">{relTime(h.completed_at)}</span></div>
                  <div className="mt-0.5 text-xs text-slate-500">{h.statements_count} statements · {h.facts_count} facts · <span className={h.findings_count ? "text-amber-300/90" : ""}>{h.findings_count} findings</span> · {h.provider} · {h.duration_ms} ms</div>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      </div>
      <Disclaimer compact />
    </div>
  );
}
