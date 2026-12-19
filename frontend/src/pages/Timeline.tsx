import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowDownUp, ChevronDown, Clock3, FileText, GitCompareArrows, Mic, TriangleAlert, Video } from "lucide-react";
import { api } from "../lib/api";
import { useAsync } from "../lib/hooks";
import { fmtDate, fmtTime } from "../lib/format";
import { CaseScoped } from "../components/CaseScoped";
import { EmptyState, ErrorBanner, PageHeader, Spinner } from "../components/ui";
import type { EvidenceItem, InvestigationDetail, TimelineEvent } from "../lib/types";

export default function Timeline() {
  return (
    <CaseScoped base="/timeline" title="Investigation timeline" subtitle="Witness-reported times from every source, in order.">
      {(caseId, picker) => <TimelineView key={caseId} caseId={caseId} picker={picker} />}
    </CaseScoped>
  );
}

type Source = "statement" | "audio" | "video";
type Basis = "reported" | "approx" | "device" | "none";
interface Entry {
  id: string; time: string | null; source: Source; basis: Basis; who: string; description: string; excerpt: string; highlight?: string;
  recorded: string | null; eventKey: string | null; findings: string[]; self: boolean; link: string;
}
const COLORS = ["#8fa8d8", "#78b493", "#b79ad8", "#e0a46a", "#e08a8a", "#6fb5c4", "#9aa5b8"];
const BASIS: Record<Basis, string> = { reported: "Witness-reported time", approx: "Approximate (witness-reported)", device: "Device clock · unverified", none: "No time stated" };
const SRC_ICON = { statement: FileText, audio: Mic, video: Video };
const mins = (t: string) => +t.slice(0, 2) * 60 + +t.slice(3, 5);

function build(events: TimelineEvent[], inv: InvestigationDetail, evidence: EvidenceItem[], caseId: string): Entry[] {
  const st = new Map(inv.statements.map((s) => [s.id, s]));
  const out: Entry[] = events.map((e) => {
    const s = st.get(e.statement_id);
    const sent = s?.text.slice(0, e.char_end + 200) ?? e.excerpt;
    return {
      id: e.id, time: e.time, source: "statement", basis: e.time ? "reported" : "none", who: e.witness_label, description: e.is_self ? `${e.description.replace(/^Witness/, e.witness_label)} · own action, not compared` : e.description,
      excerpt: e.excerpt || sent, highlight: e.time ? fmtTime(e.time).replace(":00", "") : undefined, recorded: s?.created_at ?? null, eventKey: e.is_self ? null : e.event_key,
      findings: e.findings, self: e.is_self, link: `/explorer/${caseId}`,
    };
  });
  for (const ev of evidence) {
    const who = ev.source_label.split("·")[0].split("(")[0].trim();
    for (const o of ev.observations) if (o.clock) out.push({
      id: `${ev.id}-${o.id}`, time: o.clock.slice(0, 5), source: ev.kind === "audio" ? "audio" : "video", basis: "device", who, description: o.note, excerpt: `Reviewer observation at ${o.t.toFixed(1)}s of ${ev.title} — ${o.author}`,
      recorded: ev.recorded_at, eventKey: o.event_key ?? null, findings: [], self: false, link: `/evidence/${caseId}`,
    });
    if (ev.reported) out.push({
      id: `${ev.id}-reported`, time: ev.reported.time, source: "audio", basis: ev.reported.approx ? "approx" : "reported", who, description: ev.reported.description ?? ev.title,
      excerpt: ev.transcript?.find((l) => l.text.includes(ev.reported!.text.split(" ")[0]))?.text ?? ev.reported.text, highlight: ev.reported.text,
      recorded: ev.recorded_at, eventKey: ev.reported.event_key ?? null, findings: [], self: false, link: `/evidence/${caseId}`,
    });
  }
  return out;
}

function TimelineView({ caseId, picker }: { caseId: string; picker: React.ReactNode }) {
  const { data, error, loading, reload } = useAsync(() => Promise.all([api.timeline(caseId), api.investigation(caseId), api.evidence(caseId)]), [caseId]);
  const [hidden, setHidden] = useState<Set<string>>(new Set());
  const [src, setSrc] = useState<"all" | Source>("all");
  const [diffOnly, setDiffOnly] = useState(false);
  const [desc, setDesc] = useState(false);
  const [hover, setHover] = useState<string | null>(null);

  const all = useMemo(() => (data ? build(data[0].events, data[1], data[2], caseId) : []), [data, caseId]);
  const whoList = useMemo(() => { const order = (data?.[1].witnesses ?? []).map((w) => w.label); return [...new Set([...order.filter((w) => all.some((e) => e.who === w)), ...all.map((e) => e.who)])]; }, [all, data]);
  const color = (w: string) => COLORS[whoList.indexOf(w) % COLORS.length];
  // reported times per shared event, used to show differences across sources (including media, which the statement engine does not compare)
  const keyTimes = useMemo(() => {
    const m = new Map<string, Entry[]>();
    all.filter((e) => e.eventKey && e.time).forEach((e) => m.set(e.eventKey!, [...(m.get(e.eventKey!) ?? []), e]));
    return m;
  }, [all]);
  const others = (e: Entry) => (e.eventKey && e.time ? (keyTimes.get(e.eventKey) ?? []).filter((o) => o.id !== e.id && o.who !== e.who) : []);
  // tolerance: approximate accounts ±30 min, unverified device clocks ±10 min, stated times exact
  const differs = (e: Entry) => others(e).filter((o) => { const d = Math.abs(mins(o.time!) - mins(e.time!)); return d > ((o.basis === "approx" || e.basis === "approx") ? 30 : (o.basis === "device" || e.basis === "device") ? 10 : 0); });
  const flagged = (e: Entry) => e.findings.length > 0 || differs(e).length > 0;

  const list = all.filter((e) => !hidden.has(e.who) && (src === "all" || e.source === src) && (!diffOnly || flagged(e)));
  const slots = useMemo(() => {
    const m = new Map<string, Entry[]>();
    list.forEach((e) => m.set(e.time ?? "~", [...(m.get(e.time ?? "~") ?? []), e]));
    const s = [...m.entries()].sort(([a], [b]) => (a === "~" ? 1 : b === "~" ? -1 : a.localeCompare(b)));
    if (desc) { const untimed = s.filter(([k]) => k === "~"); return [...s.filter(([k]) => k !== "~").reverse(), ...untimed]; }
    return s;
  }, [list, desc]);

  const header = <PageHeader eyebrow={<span className="font-mono">{caseId}</span>} title="Witness timeline" subtitle="Every time on this page is what a source reported — not a verified fact. Statement recording times are shown separately." actions={picker} />;
  if (loading && !data) return <>{header}<Spinner label="Building timeline…" /></>;
  if (error) return <>{header}<ErrorBanner message={error} onRetry={() => reload()} /></>;
  if (!data) return null;
  if (!all.length) return <>{header}<div className="card"><EmptyState icon={Clock3} title="No events yet" text="Add statements that describe what happened and when (for example “At 8 PM the van entered the gate”), then run analysis." action={<Link className="btn-primary" to={`/investigations/${caseId}`}>Open investigation</Link>} /></div></>;

  const timed = all.filter((e) => e.time);
  const nDiff = new Set(all.filter(flagged).map((e) => e.eventKey ?? e.id)).size;

  return (
    <div className="fade-in space-y-5">
      {header}

      {timed.length > 0 && <Lanes entries={timed.filter((e) => !hidden.has(e.who))} whoList={whoList.filter((w) => !hidden.has(w))} color={color} hover={hover} setHover={setHover} flagged={flagged} />}

      <div className="card flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-[10px] font-extrabold uppercase tracking-[0.14em] text-slate-500">Sources</span>
          {whoList.map((w) => {
            const on = !hidden.has(w);
            return <button key={w} aria-pressed={on} onClick={() => setHidden((h) => { const n = new Set(h); on ? n.add(w) : n.delete(w); return n; })}
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-bold ring-1 ring-inset ${on ? "bg-paper text-slate-200 ring-[rgba(30,41,59,.14)]" : "text-slate-600 ring-ink-600 line-through"}`}>
              <span className="h-2 w-2 rounded-full" style={{ background: color(w) }} />{w}</button>;
          })}
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <select className="input w-auto py-1.5 text-xs" value={src} onChange={(e) => setSrc(e.target.value as typeof src)} aria-label="Evidence type">
            <option value="all">All evidence types</option><option value="statement">Written statements</option><option value="audio">Audio</option><option value="video">Video</option>
          </select>
          <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-400"><input type="checkbox" className="accent-[#8fa8d8]" checked={diffOnly} onChange={(e) => setDiffOnly(e.target.checked)} />Differences only</label>
          <button className="btn-secondary min-h-[34px] px-3 text-xs" onClick={() => setDesc((d) => !d)}><ArrowDownUp className="h-3.5 w-3.5" />{desc ? "Latest first" : "Earliest first"}</button>
        </div>
      </div>

      <div className="flex flex-wrap gap-x-5 gap-y-2 text-[11px] font-semibold text-slate-500">
        <span>{all.length} entries · {whoList.length} sources</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full border-2 border-[#d59750] bg-[#fff0db]" />{nDiff} event{nDiff === 1 ? "" : "s"} with differing accounts</span>
        <span className="inline-flex items-center gap-1.5"><FileText className="h-3 w-3" />statement</span><span className="inline-flex items-center gap-1.5"><Mic className="h-3 w-3" />audio</span><span className="inline-flex items-center gap-1.5"><Video className="h-3 w-3" />video</span>
      </div>

      {list.length === 0 ? <div className="card"><EmptyState title="No entries match the filters" /></div> : (
        <ol className="relative">
          {slots.map(([k, entries]) => {
            const conflict = entries.some(flagged);
            return (
              <li key={k} className="relative grid grid-cols-[72px_1fr] gap-4 pb-5 sm:grid-cols-[110px_1fr]">
                <div className="pt-3 text-right">
                  <div className="font-mono text-[15px] font-semibold text-white">{k === "~" ? "—" : fmtTime(k)}</div>
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">{k === "~" ? "time not stated" : entries.every((e) => e.basis === "device") ? "device clock" : "reported"}</div>
                </div>
                <div className="relative border-l-2 border-[#d6dfeb] pl-5">
                  <span className={`absolute -left-[8px] top-4 h-3.5 w-3.5 rounded-full border-[3px] ${conflict ? "border-[#d59750] bg-[#fff0db]" : "border-accent bg-paper"}`} />
                  <div className="grid gap-2.5 xl:grid-cols-2">
                    {entries.map((e) => <Card key={e.id} e={e} color={color(e.who)} differs={differs(e)} agrees={others(e).filter((o) => !differs(e).includes(o))} hover={hover} setHover={setHover} />)}
                  </div>
                </div>
              </li>
            );
          })}
        </ol>
      )}
      <p className="rounded-xl bg-[#edf4ef] px-4 py-3 text-[12px] leading-6 text-[#587360]"><strong className="text-[#395641]">How to read this:</strong> a difference means sources disagree, not that anyone is wrong or lying. A camera clock can be off; a witness may describe a different moment. Open the source and decide.</p>
    </div>
  );
}

function Card({ e, color, differs, agrees, hover, setHover }: { e: Entry; color: string; differs: Entry[]; agrees: Entry[]; hover: string | null; setHover: (k: string | null) => void }) {
  const [open, setOpen] = useState(false);
  const Icon = SRC_ICON[e.source];
  const related = hover && e.eventKey === hover;
  const flagged = e.findings.length > 0 || differs.length > 0;
  return (
    <article onMouseEnter={() => e.eventKey && setHover(e.eventKey)} onMouseLeave={() => setHover(null)}
      className={`rounded-2xl border bg-paper p-3.5 shadow-card transition ${flagged ? "border-[rgba(253,186,116,.55)]" : "border-[rgba(30,41,59,.09)]"} ${related ? "ring-2 ring-accent/50" : ""}`}>
      <div className="flex items-start gap-2.5">
        <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-[10px]" style={{ background: color + "33", color: "#3e4d64" }}><Icon className="h-4 w-4" /></span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-extrabold text-[#24334b]" style={{ background: color + "40" }}>{e.who}</span>
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">{BASIS[e.basis]}</span>
          </div>
          <div className="mt-1 text-[13.5px] font-bold leading-snug text-white">{e.description}</div>
        </div>
        {flagged && <TriangleAlert className="h-4 w-4 shrink-0 text-[#d59750]" aria-label="Accounts differ" />}
      </div>
      {differs.length > 0 && (
        <p className="mt-2 rounded-lg bg-[#fff8ef] px-2.5 py-1.5 text-[11.5px] leading-5 text-[#766b5a]">
          Reported differently by {differs.map((o, i) => <span key={o.id}>{i > 0 && ", "}<b className="text-[#574b3a]">{o.who}</b> ({o.basis === "approx" ? "about " : ""}{fmtTime(o.time)})</span>)}
        </p>
      )}
      {agrees.length > 0 && differs.length === 0 && (
        <p className="mt-2 rounded-lg bg-[#edf4ef] px-2.5 py-1.5 text-[11.5px] leading-5 text-[#587360]">Consistent with {agrees.map((o) => o.who).join(", ")}</p>
      )}
      <div className="mt-2 flex flex-wrap items-center gap-1.5">
        {e.findings.map((c) => <Link key={c} to={`${e.link}?finding=${c}`} className="inline-flex items-center gap-1 rounded-md bg-[#fff0db] px-1.5 py-0.5 font-mono text-[10px] font-semibold text-[#886943] hover:bg-[#ffe6c9]"><GitCompareArrows className="h-3 w-3" />{c}</Link>)}
        <button onClick={() => setOpen((o) => !o)} className="ml-auto inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-bold text-accent-soft hover:bg-[#edf2f8]" aria-expanded={open}>
          Source <ChevronDown className={`h-3 w-3 transition ${open ? "rotate-180" : ""}`} />
        </button>
      </div>
      {open && (
        <div className="mt-2 space-y-1.5 border-t border-[rgba(30,41,59,.08)] pt-2 text-[12px]">
          <p className="italic leading-5 text-slate-300">“{e.excerpt}”</p>
          <p className="text-[11px] text-slate-500">{e.source === "statement" ? "Statement recorded" : e.basis === "device" ? "Clip camera clock" : "Recording made"}: {fmtDate(e.recorded, true)}{e.time && <> · event time reported: {fmtTime(e.time)}</>}</p>
          <Link to={e.link} className="inline-block text-[11px] font-bold text-accent-soft hover:underline">{e.source === "statement" ? "Compare statements →" : "Open original media →"}</Link>
        </div>
      )}
    </article>
  );
}

function Lanes({ entries, whoList, color, hover, setHover, flagged }: { entries: Entry[]; whoList: string[]; color: (w: string) => string; hover: string | null; setHover: (k: string | null) => void; flagged: (e: Entry) => boolean }) {
  const ts = entries.map((e) => mins(e.time!));
  const lo = Math.floor((Math.min(...ts) - 30) / 30) * 30, hi = Math.ceil((Math.max(...ts) + 30) / 30) * 30;
  const x = (t: string) => ((mins(t) - lo) / (hi - lo)) * 100;
  const row = 40; const H = whoList.length * row;
  const ticks: number[] = []; const span = hi - lo; const step = span > 360 ? 120 : span > 150 ? 60 : 30;
  for (let t = Math.ceil(lo / step) * step; t <= hi; t += step) ticks.push(t);
  const keys = [...new Set(entries.filter((e) => e.eventKey).map((e) => e.eventKey!))];
  return (
    <section className="card p-5">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
        <div><span className="eyebrow"><i className="eyebrow-dot" /> AT A GLANCE</span><h2 className="mt-1 text-[17px] font-extrabold text-white">Who reported what, when</h2></div>
        <span className="text-[11px] text-slate-500">Hover a dot to connect the same event across sources</span>
      </div>
      <div className="overflow-x-auto overflow-y-hidden pl-2 pr-8">
        <div className="grid min-w-[560px] grid-cols-[110px_1fr]">
          <div>{whoList.map((w) => <div key={w} className="flex items-center gap-1.5 truncate pr-2 text-[11.5px] font-bold text-slate-300" style={{ height: row }}><span className="h-2 w-2 shrink-0 rounded-full" style={{ background: color(w) }} />{w}</div>)}</div>
          <div className="relative" style={{ height: H + 22 }}>
            {ticks.map((t) => <div key={t} className="absolute top-0 border-l border-dashed border-[#e3e9f1]" style={{ left: `${((t - lo) / (hi - lo)) * 100}%`, height: H }}>
              <span className="absolute left-0 -translate-x-1/2 font-mono text-[10px] text-slate-500" style={{ top: H + 4 }}>{fmtTime(`${String(Math.floor(t / 60) % 24).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`)}</span></div>)}
            {whoList.map((w, i) => <div key={w} className="absolute left-0 right-0 border-t border-[#eef2f7]" style={{ top: i * row + row / 2 }} />)}
            <svg className="pointer-events-none absolute inset-0" width="100%" height={H} preserveAspectRatio="none" viewBox={`0 0 100 ${H}`}>
              {keys.map((k) => {
                const pts = entries.filter((e) => e.eventKey === k).map((e) => ({ x: x(e.time!), y: whoList.indexOf(e.who) * row + row / 2 })).sort((a, b) => a.y - b.y);
                if (pts.length < 2) return null;
                return <polyline key={k} points={pts.map((p) => `${p.x},${p.y}`).join(" ")} fill="none" vectorEffect="non-scaling-stroke" stroke={hover === k ? "#667fae" : "#c6d2e3"} strokeWidth={hover === k ? 2 : 1.25} strokeDasharray="4 3" />;
              })}
            </svg>
            {entries.map((e) => (
              <button key={e.id} onMouseEnter={() => setHover(e.eventKey)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(e.eventKey)} onBlur={() => setHover(null)}
                title={`${e.who} · ${fmtTime(e.time)} · ${e.description}`} aria-label={`${e.who}, ${fmtTime(e.time)}, ${e.description}`}
                className={`absolute -translate-x-1/2 -translate-y-1/2 border-2 transition ${e.basis === "device" ? "h-3 w-3 rotate-45 rounded-[2px]" : e.basis === "approx" ? "h-3.5 w-3.5 rounded-full border-dashed" : "h-3.5 w-3.5 rounded-full"} ${hover && hover === e.eventKey ? "scale-125" : ""}`}
                style={{ left: `${x(e.time!)}%`, top: whoList.indexOf(e.who) * row + row / 2, background: flagged(e) ? "#fff0db" : "#fff", borderColor: flagged(e) ? "#d59750" : color(e.who) }} />
            ))}
          </div>
        </div>
      </div>
      <div className="mt-2 flex flex-wrap gap-4 text-[10.5px] font-semibold text-slate-500">
        <span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded-full border-2 border-accent bg-paper" />reported time</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded-full border-2 border-dashed border-accent bg-paper" />approximate</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-2.5 rotate-45 rounded-[2px] border-2 border-accent bg-paper" />device clock (unverified)</span>
        <span className="inline-flex items-center gap-1.5"><span className="h-3 w-3 rounded-full border-2 border-[#d59750] bg-[#fff0db]" />accounts differ</span>
      </div>
    </section>
  );
}
