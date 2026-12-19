import { useRef, useState } from "react";
import { Link } from "react-router-dom";
import { AudioLines, Clapperboard, Download, FileText, Info, Lock, MessageSquarePlus, Mic, Plus, Upload, Video } from "lucide-react";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useAsync } from "../lib/hooks";
import { fmtDate } from "../lib/format";
import { useToast } from "../lib/toast";
import { downloadStatementPdf } from "../lib/pdf";
import { CaseScoped } from "../components/CaseScoped";
import { EmptyState, ErrorBanner, Spinner } from "../components/ui";
import type { EvidenceItem } from "../lib/types";

export default function Evidence() {
  return (
    <CaseScoped base="/evidence" title="Evidence" subtitle="Original statements, audio and video for each case.">
      {(caseId, picker) => <EvidenceView key={caseId} caseId={caseId} picker={picker} />}
    </CaseScoped>
  );
}

const fmtSec = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;

function EvidenceView({ caseId, picker }: { caseId: string; picker: React.ReactNode }) {
  const { canEdit } = useAuth();
  const inv = useAsync(() => api.investigation(caseId), [caseId]);
  const ev = useAsync(() => api.evidence(caseId), [caseId]);
  if ((inv.loading && !inv.data) || (ev.loading && !ev.data)) return <Spinner label="Loading evidence…" />;
  if (inv.error || ev.error) return <ErrorBanner message={inv.error ?? ev.error ?? ""} onRetry={() => { inv.reload(); ev.reload(); }} />;
  if (!inv.data || !ev.data) return null;
  const media = ev.data;

  return (
    <div className="fade-in space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <span className="eyebrow"><i className="eyebrow-dot" /> {caseId} · {inv.data.title}</span>
          <h1 className="mt-2.5 text-[clamp(28px,3vw,38px)] font-extrabold leading-tight tracking-[-0.06em] text-white">Evidence for this case</h1>
          <p className="mt-1 max-w-[650px] text-sm leading-7 text-[#65748b]">Originals stay separate from notes. Transcripts and video observations are entered by a person and shown beside the source they describe.</p>
        </div>
        {picker}
      </div>

      <div className="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,1.15fr)_minmax(300px,.85fr)]">
        <section className="min-w-0 space-y-4">
          {media.length === 0 && (
            <div className="card"><EmptyState icon={Clapperboard} title="No audio or video yet" text={canEdit ? "Add a recording with the panel on the right. Written statements are listed below." : "This case only has written statements so far."} /></div>
          )}
          {media.map((m) => <MediaCard key={m.id} item={m} caseId={caseId} canEdit={canEdit} onChange={() => ev.reload(true)} />)}

          <div className="card p-5">
            <div className="flex items-start justify-between gap-3">
              <div><span className="eyebrow">WRITTEN STATEMENTS</span><h2 className="mt-1 text-[19px] font-extrabold text-white">Original text sources</h2></div>
              <Link to={`/investigations/${caseId}`} className="btn-ghost min-h-[36px] text-xs">Manage statements</Link>
            </div>
            {inv.data.statements.length === 0 ? <p className="mt-4 text-sm text-slate-400">No statements yet.</p> : (
              <ul className="mt-4 space-y-2.5">
                {inv.data.statements.map((s) => (
                  <li key={s.id} className="flex items-center gap-3 rounded-xl border border-[rgba(30,41,59,.11)] bg-[#fbfcfe] p-3">
                    <span className="grid h-[33px] w-[33px] shrink-0 place-items-center rounded-[10px] bg-[#e5edf7] text-[#667ea9]"><FileText className="h-4 w-4" /></span>
                    <span className="min-w-0 flex-1">
                      <strong className="block text-[13px] text-white">{s.witness_label}{s.witness_role && <span className="font-semibold text-slate-500"> · {s.witness_role}</span>}</strong>
                      <small className="block truncate text-[11px] text-slate-500">Recorded {fmtDate(s.created_at, true)} · {s.source_type === "manual" ? "typed" : s.source_type.toUpperCase()} · “{s.text.slice(0, 80)}…”</small>
                    </span>
                    <button className="btn-secondary min-h-[34px] px-3 text-[11px]" onClick={() => downloadStatementPdf(caseId, inv.data!.title, s)} aria-label={`Download ${s.witness_label} statement as PDF`}><Download className="h-3.5 w-3.5" />PDF</button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        <aside className="min-w-0 space-y-4">
          {canEdit ? <AddMedia caseId={caseId} onAdded={() => ev.reload(true)} /> : (
            <div className="card p-5">
              <span className="eyebrow"><Lock className="h-3 w-3" /> READ-ONLY</span>
              <h2 className="mt-1 text-[19px] font-extrabold text-white">Reviewer view</h2>
              <p className="mt-2 text-[13px] leading-6 text-slate-400">You can play every recording, read transcripts and observations, and download statements. Adding evidence is limited to the investigator account.</p>
            </div>
          )}
          <div className="flex gap-2.5 rounded-xl bg-[#f8f1e5] p-3.5 text-[12px] leading-6 text-[#786b55]">
            <Info className="mt-1 h-4 w-4 shrink-0" />
            <span><b className="text-[#574b3a]">Separate, not blended.</b> A transcript line or video note is an observation. A video frame can show a vehicle, but not prove when it arrived, who was driving, or what happened outside the frame. A person still checks it against the original.</span>
          </div>
        </aside>
      </div>
    </div>
  );
}

function MediaCard({ item, caseId, canEdit, onChange }: { item: EvidenceItem; caseId: string; canEdit: boolean; onChange: () => void }) {
  const toast = useToast();
  const ref = useRef<HTMLVideoElement & HTMLAudioElement>(null);
  const [t, setT] = useState(0);
  const [missing, setMissing] = useState(false);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const seek = (s: number) => { if (ref.current) { ref.current.currentTime = s; void ref.current.play().catch(() => {}); } };
  const Icon = item.kind === "video" ? Video : Mic;
  const isAudio = item.kind === "audio";

  async function add() {
    if (!note.trim()) return;
    setBusy(true);
    try {
      if (isAudio) await api.addTranscriptLine(caseId, item.id, { t, speaker: item.source_label.split("·")[0].trim(), text: note });
      else await api.addObservation(caseId, item.id, { t, note });
      setNote(""); onChange(); toast("success", isAudio ? "Transcript line added" : "Observation added");
    } catch (e) { toast("error", e instanceof Error ? e.message : "Could not save"); } finally { setBusy(false); }
  }

  return (
    <article className="card overflow-hidden">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[rgba(30,41,59,.09)] px-5 py-4">
        <div className="flex items-center gap-3">
          <span className={`grid h-10 w-10 place-items-center rounded-[13px] ${isAudio ? "bg-[#e4f3eb] text-[#5e9276]" : "bg-[#eee8f5] text-[#856fa1]"}`}><Icon className="h-5 w-5" /></span>
          <div><span className="font-mono text-[10px] text-slate-500">{item.id}{item.fictional && " · FICTIONAL"}</span><strong className="block text-[15px] text-white">{item.title}</strong></div>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <span className="chip max-w-full truncate">{item.source_label}</span>
          {item.recorded_at && <span className="chip">{isAudio ? "recorded" : "camera clock"} {fmtDate(item.recorded_at, true)}</span>}
          {item.session_only && <span className="chip">this session only</span>}
          {item.fictional && <span className="demo-tag">Demo</span>}
        </div>
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,.9fr)]">
        <div className="p-5">
          {missing ? (
            <div className="grid min-h-[150px] place-content-center justify-items-center gap-2 rounded-[14px] bg-[#edf2f8] p-5 text-center text-[#687991]">
              <span className="grid h-11 w-11 place-items-center rounded-[14px] bg-paper text-[#6680ad]"><AudioLines className="h-5 w-5" /></span>
              <strong className="text-[13px] text-[#42536d]">Recording not added yet</strong>
              <span className="max-w-[320px] text-[11px]">Place the synthetic audio at <code className="font-mono">public{item.src}</code>. The manual transcript is shown alongside.</span>
            </div>
          ) : isAudio ? (
            <div className="rounded-[14px] bg-[#edf2f8] p-4">
              <audio ref={ref} src={item.src ?? undefined} controls preload="metadata" className="w-full" onTimeUpdate={(e) => setT(e.currentTarget.currentTime)} onError={() => setMissing(true)} aria-label={item.title} />
            </div>
          ) : (
            <video ref={ref} src={item.src ?? undefined} controls preload="metadata" playsInline className="aspect-video w-full rounded-[14px] bg-[#1e293b] object-contain"
              onTimeUpdate={(e) => setT(e.currentTarget.currentTime)} onError={() => setMissing(true)} aria-label={item.title} />
          )}
          <p className="mt-3 text-[12px] leading-6 text-slate-400">{item.description}</p>
          {item.reported && <p className="mt-2 rounded-lg bg-[#fff8ef] px-3 py-2 text-[12px] text-[#766b5a]"><b className="text-[#574b3a]">Witness-reported time:</b> “{item.reported.text}” → shown on the timeline as about {item.reported.time.replace(/^(\d\d)/, (h) => String(+h % 12 || 12))} PM.</p>}
        </div>
        <div className="border-t border-[rgba(30,41,59,.09)] p-5 lg:border-l lg:border-t-0">
          <span className="eyebrow">{isAudio ? "MANUAL TRANSCRIPT" : "TIMESTAMPED OBSERVATIONS"}</span>
          <ol className="mt-3 space-y-1.5">
            {(isAudio ? item.transcript ?? [] : item.observations).map((x, i) => {
              const start = x.t; const next = (isAudio ? item.transcript ?? [] : item.observations)[i + 1]?.t ?? Infinity;
              const active = t >= start && t < next && t > 0;
              return (
                <li key={i}>
                  <button onClick={() => seek(start)} disabled={missing} className={`flex w-full gap-2.5 rounded-lg px-2 py-1.5 text-left text-[12px] leading-5 transition ${active ? "bg-[#eff3fa] ring-1 ring-accent/40" : "hover:bg-[#f3f6fb]"} disabled:cursor-default`}>
                    <span className="shrink-0 font-mono text-[10px] font-semibold text-accent-soft">{fmtSec(start)}{"clock" in x && x.clock ? ` · ${x.clock}` : ""}</span>
                    <span className="text-slate-300">{"text" in x ? x.text : x.note}</span>
                  </button>
                </li>
              );
            })}
            {(isAudio ? !item.transcript?.length : !item.observations.length) && <li className="text-[12px] text-slate-500">Nothing recorded yet.</li>}
          </ol>
          {!isAudio && item.observations.length > 0 && <p className="mt-2 text-[10px] text-slate-500">Observations by {item.observations[0].author}. Camera clock not verified.</p>}
          {canEdit && !missing && (
            <div className="mt-4 flex gap-2">
              <input className="input py-1.5 text-xs" value={note} onChange={(e) => setNote(e.target.value)} placeholder={`${isAudio ? "Transcript text" : "Observation"} at ${fmtSec(t)}`}
                onKeyDown={(e) => e.key === "Enter" && add()} aria-label={isAudio ? "Add transcript line at current time" : "Add observation at current time"} />
              <button className="btn-secondary min-h-[36px] px-3" onClick={add} disabled={busy || !note.trim()} aria-label="Add"><MessageSquarePlus className="h-4 w-4" /></button>
            </div>
          )}
        </div>
      </div>
    </article>
  );
}

function AddMedia({ caseId, onAdded }: { caseId: string; onAdded: () => void }) {
  const toast = useToast();
  const [kind, setKind] = useState<"statement" | "audio" | "video">("video");
  const [label, setLabel] = useState("");
  const [drag, setDrag] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  async function take(f?: File) {
    if (!f) return;
    try { await api.addMedia(caseId, f, label); toast("success", `${f.name} added for this session`); setLabel(""); onAdded(); }
    catch (e) { toast("error", e instanceof Error ? e.message : "Could not add file"); }
  }
  const types = [
    { k: "statement" as const, icon: FileText, t: "Written statement", s: "TXT, PDF, or paste text", c: "bg-[#e4ebf5] text-[#637ba7]" },
    { k: "audio" as const, icon: Mic, t: "Audio recording", s: "MP3, WAV, M4A · add transcript notes", c: "bg-[#e4f3eb] text-[#5e9276]" },
    { k: "video" as const, icon: Video, t: "Video clip", s: "MP4, WebM · add timestamped notes", c: "bg-[#eee8f5] text-[#856fa1]" },
  ];
  return (
    <section className="card p-5">
      <span className="eyebrow">ADD EVIDENCE</span>
      <h2 className="mt-1 text-[19px] font-extrabold text-white">What would you like to add?</h2>
      <div className="my-4 grid grid-cols-3 gap-2">
        {types.map(({ k, icon: I, t, s, c }) => (
          <button key={k} onClick={() => setKind(k)} className={`min-h-[94px] rounded-[13px] border p-2.5 text-left text-[#4c5d76] ${kind === k ? "border-accent bg-[#eff3fa] shadow-[0_0_0_3px_rgba(143,168,216,.12)]" : "border-[rgba(30,41,59,.11)] bg-[#fbfcfe]"}`} aria-pressed={kind === k}>
            <span className={`mb-2 grid h-[29px] w-[29px] place-items-center rounded-[9px] ${c}`}><I className="h-3.5 w-3.5" /></span>
            <strong className="block text-xs">{t}</strong><small className="mt-1 block text-[10px] leading-snug text-slate-500">{s}</small>
          </button>
        ))}
      </div>
      {kind === "statement" ? (
        <div className="grid min-h-[150px] place-content-center justify-items-center rounded-2xl border-[1.5px] border-dashed border-[#a6b5cb] bg-[#f8fafc] p-5 text-center">
          <strong className="text-sm text-white">Statements are added on the case page</strong>
          <span className="mt-1 text-[11px] text-slate-500">Type, paste, or upload TXT/PDF, then re-run analysis.</span>
          <Link to={`/investigations/${caseId}`} className="btn-secondary mt-3"><Plus className="h-4 w-4" />Add a statement</Link>
        </div>
      ) : (
        <>
          <label className="label" htmlFor="srcl">Witness or source label</label>
          <input id="srcl" className="input mb-3" value={label} onChange={(e) => setLabel(e.target.value)} placeholder={kind === "audio" ? "e.g. Witness E" : "e.g. CAM-03 loading bay"} />
          <div onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={(e) => { e.preventDefault(); setDrag(false); take(e.dataTransfer.files[0]); }}
            className={`grid min-h-[160px] place-content-center justify-items-center rounded-2xl border-[1.5px] border-dashed p-5 text-center ${drag ? "border-accent bg-[#eff3fa]" : "border-[#a6b5cb] bg-[#f8fafc]"}`}>
            <span className="mb-2.5 grid h-[43px] w-[43px] place-items-center rounded-[14px] bg-[#e3ebf6] text-[#5e78a5]"><Upload className="h-5 w-5" /></span>
            <strong className="text-sm text-white">Drop a {kind} file here</strong>
            <span className="mt-1 max-w-[280px] text-[11px] text-slate-500">Nothing is sent to a server. Uploaded media plays in this session only; add {kind === "audio" ? "transcript lines" : "observations"} while it plays.</span>
            <button className="btn-secondary mt-3" onClick={() => input.current?.click()}>Choose a file</button>
            <input ref={input} type="file" accept={kind === "audio" ? "audio/*" : "video/*"} className="hidden" onChange={(e) => { take(e.target.files?.[0]); e.target.value = ""; }} />
          </div>
        </>
      )}
    </section>
  );
}
