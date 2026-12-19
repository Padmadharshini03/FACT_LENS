export const CATEGORY_META: Record<string, { label: string; color: string; short: string }> = {
  time: { label: "Time difference", short: "Time", color: "#7f9bd3" },
  quantity: { label: "Quantity difference", short: "Quantity", color: "#e0a46a" },
  object: { label: "Object description", short: "Object", color: "#6fb59a" },
  state: { label: "Status / condition", short: "Status", color: "#d9b25e" },
  sequence: { label: "Event sequence", short: "Sequence", color: "#c98bc0" },
  date: { label: "Date difference", short: "Date", color: "#8cc49a" },
  action: { label: "Conflicting action", short: "Action", color: "#9887ef" },
  location: { label: "Location difference", short: "Location", color: "#e08a8a" },
  insufficient_context: { label: "Insufficient context", short: "Unclear", color: "#64748b" },
};
export const catMeta = (c: string) => CATEGORY_META[c] ?? { label: c, short: c, color: "#64748b" };

export const FACT_LABEL: Record<string, string> = {
  date: "Date", time: "Time", location: "Location", person: "Person / entity", object: "Object description",
  quantity: "Quantity", action: "Action / event", state: "Status",
};

export const STATUS_META: Record<string, { label: string; cls: string }> = {
  draft: { label: "Draft", cls: "bg-slate-500/10 text-slate-300 ring-slate-500/30" },
  analysed: { label: "Analysed", cls: "bg-emerald-500/10 text-emerald-300 ring-emerald-500/30" },
  in_review: { label: "Awaiting review", cls: "bg-amber-500/10 text-amber-300 ring-amber-500/30" },
  reviewed: { label: "Reviewed", cls: "bg-blue-500/10 text-blue-300 ring-blue-500/30" },
};
export const REVIEW_META: Record<string, { label: string; cls: string }> = {
  pending: { label: "Pending review", cls: "bg-slate-500/10 text-slate-300 ring-slate-500/30" },
  reviewed: { label: "Reviewed", cls: "bg-blue-500/10 text-blue-300 ring-blue-500/30" },
  resolved: { label: "Resolved", cls: "bg-emerald-500/10 text-emerald-300 ring-emerald-500/30" },
  needs_review: { label: "Further review", cls: "bg-amber-500/10 text-amber-300 ring-amber-500/30" },
};

export function fmtDate(iso: string | null | undefined, withTime = false): string {
  if (!iso) return "—";
  const d = new Date(iso.length === 10 ? iso + "T00:00:00" : iso);
  if (isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, withTime
    ? { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }
    : { day: "2-digit", month: "short", year: "numeric" });
}
export function fmtTime(t: string | null): string {
  if (!t) return "—";
  const m = /^(\d{2}):(\d{2})/.exec(t);
  if (!m) return t;
  const h = +m[1];
  return `${h % 12 || 12}:${m[2]} ${h < 12 ? "AM" : "PM"}`;
}
export function relTime(iso: string | null): string {
  if (!iso) return "";
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return fmtDate(iso);
}
const ACTION_NOUN: Record<string, string> = {
  enter: "entry", exit: "exit", leave: "departure", arrive: "arrival", carry_out: "removal", switch_off: "switch-off",
  switch_on: "switch-on", open: "opening", close: "closing", call: "call", flee: "flight", start_shift: "shift start", end_shift: "shift end",
};
export function prettyKey(k: string): string {
  const [kind, a, b] = k.split(":");
  const ev = (x?: string, y?: string) => `${y ?? ""} ${ACTION_NOUN[x ?? ""] ?? x ?? ""}`.trim();
  switch (kind) {
    case "time": return `Time of ${ev(a, b)}`;
    case "action": return `Occurrence of ${ev(a, b)}`;
    case "date": return "Incident date";
    case "colour": return `Colour of ${a}`;
    case "count": return `Number of ${a === "people" ? "people" : a + "s"}`;
    case "state": return `Status of ${a}`;
    default: return k.replace(/[:_]/g, " ");
  }
}
