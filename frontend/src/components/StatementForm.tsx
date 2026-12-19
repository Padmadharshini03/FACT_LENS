import { useRef, useState } from "react";
import { FileUp, Keyboard, Loader2, FileText } from "lucide-react";
import { api } from "../lib/api";

export interface StatementDraft { label: string; role: string; text: string; file: File | null; source: "manual" | "txt" | "pdf" }

export function StatementForm({ defaultLabel, onSubmit, submitLabel = "Add statement", busy, maxMb = 5 }: {
  defaultLabel: string; onSubmit: (d: StatementDraft) => void | Promise<void>; submitLabel?: string; busy?: boolean; maxMb?: number;
}) {
  const [mode, setMode] = useState<"manual" | "upload">("manual");
  const [label, setLabel] = useState(defaultLabel);
  const [role, setRole] = useState("");
  const [text, setText] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<{ text: string; source: "txt" | "pdf" } | null>(null);
  const [extracting, setExtracting] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  async function pick(f: File | undefined) {
    setErr(null); setPreview(null); setFile(null);
    if (!f) return;
    const ext = f.name.toLowerCase().split(".").pop();
    if (ext !== "txt" && ext !== "pdf") return setErr("Only .txt and .pdf files are supported.");
    if (f.size > maxMb * 1024 * 1024) return setErr(`File exceeds ${maxMb} MB.`);
    if (f.size === 0) return setErr("The file is empty.");
    setExtracting(true);
    try {
      const r = await api.previewDocument(f);
      setFile(f); setPreview({ text: r.text, source: r.source_type as "txt" | "pdf" });
    } catch (e) { setErr(e instanceof Error ? e.message : "Could not read file"); }
    finally { setExtracting(false); }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    if (!label.trim()) return setErr("Witness label is required.");
    if (mode === "manual") {
      if (!text.trim()) return setErr("Statement text is empty.");
      if (text.trim().length < 20) return setErr("Statement is too short (minimum 20 characters).");
      await onSubmit({ label: label.trim(), role: role.trim(), text, file: null, source: "manual" });
    } else {
      if (!file || !preview) return setErr("Choose a .txt or .pdf file first.");
      await onSubmit({ label: label.trim(), role: role.trim(), text: preview.text, file, source: preview.source });
    }
  }

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-2">
        <div><label className="label" htmlFor="wl">Witness label</label><input id="wl" className="input" value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Witness A" maxLength={100} /></div>
        <div><label className="label" htmlFor="wr">Role (optional)</label><input id="wr" className="input" value={role} onChange={(e) => setRole(e.target.value)} placeholder="e.g. Security guard" maxLength={100} /></div>
      </div>
      <div className="inline-flex rounded-lg border border-ink-600 bg-ink-900 p-0.5 text-sm" role="tablist">
        {([["manual", "Type / paste", Keyboard], ["upload", "Upload TXT / PDF", FileUp]] as const).map(([k, l, I]) => (
          <button type="button" role="tab" aria-selected={mode === k} key={k} onClick={() => { setMode(k); setErr(null); }}
            className={`inline-flex items-center gap-2 rounded-md px-3 py-1.5 font-medium ${mode === k ? "bg-ink-700 text-white" : "text-slate-400 hover:text-slate-200"}`}><I className="h-4 w-4" />{l}</button>
        ))}
      </div>
      {mode === "manual" ? (
        <div>
          <label className="label" htmlFor="st">Statement text</label>
          <textarea id="st" className="input min-h-[160px] font-[inherit] leading-relaxed" value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste the witness statement exactly as recorded…" maxLength={50000} />
          <div className="mt-1 text-right text-[11px] text-slate-500">{text.trim().length.toLocaleString()} characters · original text is preserved verbatim</div>
        </div>
      ) : (
        <div>
          <input ref={inputRef} type="file" accept=".txt,.pdf,text/plain,application/pdf" className="hidden" onChange={(e) => pick(e.target.files?.[0])} />
          <button type="button" onClick={() => inputRef.current?.click()} onDragOver={(e) => e.preventDefault()} onDrop={(e) => { e.preventDefault(); pick(e.dataTransfer.files?.[0]); }}
            className="flex w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-ink-500 bg-ink-900 px-4 py-8 text-sm text-slate-400 hover:border-accent/60 hover:text-slate-200">
            {extracting ? <Loader2 className="h-6 w-6 animate-spin text-accent" /> : <FileUp className="h-6 w-6" />}
            {extracting ? "Extracting text…" : file ? <span className="inline-flex items-center gap-2 text-slate-200"><FileText className="h-4 w-4" />{file.name}</span> : <span>Click or drop a <b>.txt</b> or <b>.pdf</b> file (max {maxMb} MB)</span>}
          </button>
          {preview && (
            <div className="mt-3">
              <div className="label">Extracted text preview</div>
              <div className="max-h-40 overflow-y-auto whitespace-pre-wrap rounded-lg border border-ink-700 bg-ink-900 p-3 text-sm leading-relaxed text-slate-300">{preview.text}</div>
            </div>
          )}
        </div>
      )}
      {err && <p className="text-sm text-red-300" role="alert">{err}</p>}
      <div className="flex justify-end"><button className="btn-primary" disabled={busy || extracting}>{busy && <Loader2 className="h-4 w-4 animate-spin" />}{submitLabel}</button></div>
    </form>
  );
}

export function nextWitnessLabel(existing: string[]): string {
  for (let i = 0; i < 26; i++) {
    const l = `Witness ${String.fromCharCode(65 + i)}`;
    if (!existing.some((e) => e.toLowerCase() === l.toLowerCase())) return l;
  }
  return `Witness ${existing.length + 1}`;
}
