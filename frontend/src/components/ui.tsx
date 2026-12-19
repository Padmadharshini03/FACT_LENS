import { AlertTriangle, Inbox, Loader2, X, type LucideIcon } from "lucide-react";
import { useEffect, type ReactNode } from "react";
import { catMeta, REVIEW_META, STATUS_META } from "../lib/format";

export function PageHeader({ title, subtitle, actions, eyebrow }: { title: string; subtitle?: ReactNode; actions?: ReactNode; eyebrow?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
      <div className="min-w-0">
        {eyebrow && <div className="mb-1 text-xs font-medium uppercase tracking-wider text-accent-soft">{eyebrow}</div>}
        <h1 className="text-xl font-semibold tracking-tight text-white sm:text-2xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-slate-400">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Spinner({ label = "Loading…", className = "" }: { label?: string; className?: string }) {
  return (
    <div className={`flex items-center justify-center gap-3 py-16 text-sm text-slate-400 ${className}`} role="status">
      <Loader2 className="h-5 w-5 animate-spin text-accent" /> {label}
    </div>
  );
}

export function ErrorBanner({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="flex items-start gap-3 rounded-lg border border-red-500/30 bg-red-500/5 px-4 py-3 text-sm text-red-200" role="alert">
      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
      <span className="flex-1">{message}</span>
      {onRetry && <button onClick={onRetry} className="text-xs font-medium text-red-200 underline underline-offset-2 hover:text-white">Retry</button>}
    </div>
  );
}

export function EmptyState({ icon: Icon = Inbox, title, text, action }: { icon?: LucideIcon; title: string; text?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
      <div className="mb-4 rounded-xl border border-ink-600 bg-ink-800 p-3"><Icon className="h-6 w-6 text-slate-400" /></div>
      <h3 className="text-sm font-semibold text-white">{title}</h3>
      {text && <p className="mt-1 max-w-sm text-sm text-slate-400">{text}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Pill({ children, cls }: { children: ReactNode; cls: string }) {
  return <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium ring-1 ring-inset ${cls}`}>{children}</span>;
}
export const StatusBadge = ({ status }: { status: string }) => {
  const m = STATUS_META[status] ?? STATUS_META.draft;
  return <Pill cls={m.cls}>{m.label}</Pill>;
};
export const ReviewBadge = ({ status }: { status: string }) => {
  const m = REVIEW_META[status] ?? REVIEW_META.pending;
  return <Pill cls={m.cls}>{m.label}</Pill>;
};
export function CategoryBadge({ category }: { category: string }) {
  const m = catMeta(category);
  return (
    <span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-ink-600 bg-ink-800 px-2 py-0.5 text-[11px] font-medium text-slate-200">
      <span className="h-2 w-2 rounded-full" style={{ background: m.color }} />{m.label}
    </span>
  );
}
export function ConfidenceMeter({ label, value }: { label: string; value: number }) {
  const bars = label === "High" ? 3 : label === "Medium" ? 2 : 1;
  return (
    <span className="inline-flex items-center gap-2 text-xs text-slate-300" title={`Comparison confidence ${value.toFixed(2)} — how strongly the engine believes both facts describe the same thing and differ. Not a probability of deception.`}>
      <span className="flex items-end gap-0.5" aria-hidden>
        {[1, 2, 3].map((i) => <span key={i} className={`w-1 rounded-sm ${i <= bars ? "bg-accent-soft" : "bg-ink-600"}`} style={{ height: 4 + i * 3 }} />)}
      </span>
      {label}
    </span>
  );
}

export function StatCard({ icon: Icon, label, value, hint, tone = "blue" }: { icon: LucideIcon; label: string; value: ReactNode; hint?: ReactNode; tone?: "blue" | "amber" | "emerald" | "slate" }) {
  const tones = { blue: "text-blue-300 bg-blue-500/10", amber: "text-amber-300 bg-amber-500/10", emerald: "text-emerald-300 bg-emerald-500/10", slate: "text-slate-300 bg-slate-500/10" };
  return (
    <div className="card card-pad">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium uppercase tracking-wide text-slate-400">{label}</span>
        <span className={`rounded-lg p-1.5 ${tones[tone]}`}><Icon className="h-4 w-4" /></span>
      </div>
      <div className="mt-3 text-3xl font-semibold tabular-nums tracking-tight text-white">{value}</div>
      {hint && <div className="mt-1 text-xs text-slate-500">{hint}</div>}
    </div>
  );
}

export function Modal({ open, onClose, title, children, footer, wide }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode; wide?: boolean }) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 p-0 backdrop-blur-sm sm:items-center sm:p-4" onMouseDown={onClose}>
      <div role="dialog" aria-modal="true" aria-label={title} className={`fade-in max-h-[92vh] w-full overflow-y-auto rounded-t-2xl border border-ink-600 bg-ink-850 shadow-2xl sm:rounded-2xl ${wide ? "sm:max-w-2xl" : "sm:max-w-md"}`} onMouseDown={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-ink-700 px-5 py-4">
          <h2 className="text-base font-semibold text-white">{title}</h2>
          <button onClick={onClose} aria-label="Close" className="rounded-md p-1 text-slate-400 hover:bg-ink-700 hover:text-white"><X className="h-4 w-4" /></button>
        </div>
        <div className="px-5 py-4">{children}</div>
        {footer && <div className="flex justify-end gap-2 border-t border-ink-700 px-5 py-3">{footer}</div>}
      </div>
    </div>
  );
}

export function ConfirmDialog({ open, title, message, confirmLabel = "Delete", onConfirm, onCancel, busy }: { open: boolean; title: string; message: ReactNode; confirmLabel?: string; onConfirm: () => void; onCancel: () => void; busy?: boolean }) {
  return (
    <Modal open={open} onClose={onCancel} title={title}
      footer={<><button className="btn-secondary" onClick={onCancel} disabled={busy}>Cancel</button>
        <button className="btn bg-red-600 text-white hover:bg-red-500" onClick={onConfirm} disabled={busy}>{busy && <Loader2 className="h-4 w-4 animate-spin" />}{confirmLabel}</button></>}>
      <p className="text-sm text-slate-300">{message}</p>
    </Modal>
  );
}

export function Disclaimer({ compact }: { compact?: boolean }) {
  return (
    <div className={`flex items-start gap-2.5 rounded-lg border border-amber-500/20 bg-amber-500/5 text-amber-100/90 ${compact ? "px-3 py-2 text-xs" : "px-4 py-3 text-sm"}`}>
      <AlertTriangle className={`${compact ? "h-3.5 w-3.5" : "h-4 w-4"} mt-0.5 shrink-0 text-amber-400`} />
      <span>Automated findings are preliminary analytical observations. They are not proof of wrongdoing and must be independently reviewed.</span>
    </div>
  );
}
