import type { Span } from "../lib/types";

/** Renders the ORIGINAL statement text with sentence- and value-level highlights. Text is never altered. */
export function HighlightedText({ text, spans, className = "" }: { text: string; spans: Span[]; className?: string }) {
  const bounds = new Set<number>([0, text.length]);
  spans.forEach((s) => { bounds.add(Math.max(0, s.start)); bounds.add(Math.min(text.length, s.end)); });
  const pts = [...bounds].sort((a, b) => a - b);
  const parts = [];
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], b = pts[i + 1];
    if (a === b) continue;
    const inSentence = spans.some((s) => s.kind === "sentence" && s.start <= a && s.end >= b);
    const inValue = spans.some((s) => s.kind === "value" && s.start <= a && s.end >= b);
    const seg = text.slice(a, b);
    if (inValue) parts.push(<mark key={a} className="mark-value">{seg}</mark>);
    else if (inSentence) parts.push(<mark key={a} className="mark-sentence">{seg}</mark>);
    else parts.push(<span key={a} className="text-slate-400">{seg}</span>);
  }
  return <p className={`whitespace-pre-wrap leading-7 ${className}`}>{parts}</p>;
}
