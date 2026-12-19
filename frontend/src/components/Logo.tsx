export function LogoMark({ className = "h-9 w-9" }: { className?: string }) {
  return <img src="/factlens-logo.svg" alt="" className={`${className} shrink-0`} draggable={false} />;
}

export function Logo({ collapsed, subtitle = true }: { collapsed?: boolean; subtitle?: boolean }) {
  return (
    <div className="flex items-center gap-2.5">
      <LogoMark />
      {!collapsed && (
        <div className="leading-tight">
          <div className="text-[18px] font-extrabold tracking-[-0.05em] text-white">FactLens</div>
          {subtitle && <div className="text-[9.5px] font-extrabold uppercase tracking-[0.14em] text-slate-500">Evidence review</div>}
        </div>
      )}
    </div>
  );
}
