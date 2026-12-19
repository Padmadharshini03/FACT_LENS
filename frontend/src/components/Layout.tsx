import { useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import {
  Bell, ChevronsLeft, ChevronsRight, Clock3, FilePlus2, FileText, FolderKanban, GitCompareArrows, LayoutDashboard, LogOut,
  Menu, ScanText, X, FolderSearch, Clapperboard, UsersRound, Eye,
} from "lucide-react";
import { Logo } from "./Logo";
import { useCase } from "../lib/CaseContext";
import { useAuth } from "../lib/auth";
import { api } from "../lib/api";
import type { Notification } from "../lib/types";

const NAV = [
  { to: "/", label: "Overview", icon: LayoutDashboard, end: true },
  { to: "/investigations", label: "Cases", icon: FolderKanban, end: true },
  { to: "/investigations/new", label: "New investigation", icon: FilePlus2, end: true, editOnly: true },
  { to: "/evidence", label: "Evidence", icon: Clapperboard },
  { to: "/analysis", label: "Statement analysis", icon: ScanText },
  { to: "/explorer", label: "Compare", icon: GitCompareArrows },
  { to: "/timeline", label: "Timeline", icon: Clock3 },
  { to: "/persons", label: "Persons", icon: UsersRound },
  { to: "/reports", label: "Reports", icon: FileText },
];
const TINTS = ["bg-[#d8e3f3] text-[#6079a6]", "bg-[#e1f1e8] text-[#5d8d72]", "bg-[#eee7f6] text-[#816a9d]"];

export function Layout() {
  const { canEdit } = useAuth();
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem("factlens.sidebar") === "1");
  const [mobileOpen, setMobileOpen] = useState(false);
  const loc = useLocation();
  useEffect(() => setMobileOpen(false), [loc.pathname]);
  useEffect(() => localStorage.setItem("factlens.sidebar", collapsed ? "1" : "0"), [collapsed]);
  const nav = NAV.filter((n) => !n.editOnly || canEdit);

  return (
    <div className="flex min-h-screen bg-[#eef2f7]">
      {mobileOpen && <div className="fixed inset-0 z-30 bg-[rgba(31,48,74,.25)] lg:hidden" onClick={() => setMobileOpen(false)} />}
      <aside className={`fixed inset-y-0 left-0 z-40 flex flex-col border-r border-[rgba(30,41,59,.11)] bg-ink-950 transition-[width,transform] duration-200
        ${collapsed ? "lg:w-[76px]" : "lg:w-[248px]"} w-[255px] ${mobileOpen ? "translate-x-0 shadow-[10px_0_28px_rgba(31,48,74,.14)]" : "-translate-x-full"} lg:translate-x-0`}>
        <div className="flex h-[70px] items-center justify-between px-5">
          <Link to="/" aria-label="FactLens home"><Logo collapsed={collapsed && !mobileOpen} /></Link>
          <button className="rounded-md p-1 text-slate-400 hover:text-white lg:hidden" onClick={() => setMobileOpen(false)} aria-label="Close menu"><X className="h-5 w-5" /></button>
        </div>
        <nav className="flex-1 space-y-[5px] overflow-y-auto px-4 pb-4 pt-5" aria-label="Main navigation">
          {!collapsed && <div className="px-2.5 pb-2.5 text-[10px] font-extrabold tracking-[0.14em] text-[#77869c]">YOUR WORKSPACE</div>}
          {nav.map(({ to, label, icon: Icon, end }, i) => (
            <NavLink key={to} to={to} end={end} title={collapsed ? label : undefined}
              className={({ isActive }) => `flex min-h-[44px] items-center gap-3 rounded-xl border px-3 text-[13px] font-bold transition-colors ${isActive ? "border-accent/35 bg-[#fbfcfe] text-[#24334b] shadow-[0_3px_8px_rgba(40,58,86,.04)]" : "border-transparent text-[#52627b] hover:bg-paper/60"} ${collapsed ? "lg:justify-center lg:px-0" : ""}`}>
              <span className={`grid h-[26px] w-[26px] shrink-0 place-items-center rounded-lg ${TINTS[i % 3]}`}><Icon className="h-[15px] w-[15px]" /></span>
              <span className={collapsed ? "lg:hidden" : ""}>{label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="p-4 pt-0">
          {!collapsed && (
            <div className="mb-2 rounded-[14px] border border-[rgba(30,41,59,.07)] bg-paper/55 p-3 text-[11px] leading-relaxed text-[#63728a]">
              <strong className="mb-1 flex items-center text-xs text-[#34445e]"><span className="mr-1.5 inline-block h-[7px] w-[7px] rounded-full bg-[#79ac8f]" />Fictional demo workspace</strong>
              All cases, people and media are made up. Data stays in this browser.
            </div>
          )}
          <button onClick={() => setCollapsed((c) => !c)} className="hidden w-full items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-bold text-slate-500 hover:bg-paper/60 hover:text-white lg:flex" aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}>
            {collapsed ? <ChevronsRight className="h-4 w-4" /> : <><ChevronsLeft className="h-4 w-4" /> Collapse</>}
          </button>
        </div>
      </aside>

      <div className={`flex min-w-0 flex-1 flex-col bg-canvas transition-[padding] duration-200 ${collapsed ? "lg:pl-[76px]" : "lg:pl-[248px]"}`}>
        <Topbar onMenu={() => setMobileOpen(true)} />
        <main className="mx-auto w-full max-w-[1360px] flex-1 px-4 py-7 sm:px-6 lg:px-10 lg:py-8"><Outlet /></main>
      </div>
    </div>
  );
}

function Topbar({ onMenu }: { onMenu: () => void }) {
  const { currentCase } = useCase();
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [title, setTitle] = useState<string | null>(null);
  const [open, setOpen] = useState<"bell" | "user" | null>(null);
  const [items, setItems] = useState<Notification[] | null>(null);
  const [seen, setSeen] = useState(() => localStorage.getItem("factlens.notifSeen") ?? "");
  const ref = useRef<HTMLDivElement>(null);
  const loc = useLocation();

  useEffect(() => {
    if (!currentCase) { setTitle(null); return; }
    let live = true;
    api.investigation(currentCase).then((i) => live && setTitle(i.title)).catch(() => live && setTitle(null));
    return () => { live = false; };
  }, [currentCase, loc.pathname]);
  useEffect(() => { api.notifications().then(setItems).catch(() => setItems([])); }, [loc.pathname]);
  useEffect(() => {
    const h = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(null);
    document.addEventListener("mousedown", h);
    return () => document.removeEventListener("mousedown", h);
  }, []);
  const sig = items?.map((i) => i.id).join(",") ?? "";
  const unread = items && sig !== seen ? items.length : 0;

  return (
    <header className="sticky top-0 z-20 flex h-[70px] items-center gap-3 border-b border-[rgba(30,41,59,.11)] bg-[rgba(247,249,252,.94)] px-4 backdrop-blur-md sm:px-6 lg:px-10">
      <button className="grid h-10 w-10 place-items-center rounded-[11px] border border-[rgba(30,41,59,.11)] bg-paper text-slate-400 lg:hidden" onClick={onMenu} aria-label="Open menu"><Menu className="h-5 w-5" /></button>
      <div className="min-w-0 flex-1">
        {currentCase && title ? (
          <Link to={`/investigations/${currentCase}`} className="inline-flex max-w-full items-center gap-2 rounded-[11px] border border-[rgba(30,41,59,.11)] bg-paper px-3 py-2 text-xs font-bold text-[#475972] hover:bg-[#f0f4fa]">
            <FolderSearch className="h-4 w-4 shrink-0 text-accent-soft" />
            <span className="hidden shrink-0 text-slate-500 sm:inline">Current case</span>
            <span className="shrink-0 font-mono text-[11px] text-slate-300">{currentCase}</span>
            <span className="hidden min-w-0 truncate md:inline">· {title}</span>
          </Link>
        ) : <span className="hidden text-xs font-bold text-[#67768c] sm:inline">FactLens <span className="px-2 text-[#a8b2c1]">/</span> Evidence workspace</span>}
      </div>
      <span className="hidden rounded-full border border-[rgba(30,41,59,.11)] bg-paper px-3 py-2 text-[11px] font-extrabold text-[#66758b] md:inline">Demo data</span>
      <div className="relative flex items-center gap-2" ref={ref}>
        <button onClick={() => { setOpen((o) => (o === "bell" ? null : "bell")); setSeen(sig); localStorage.setItem("factlens.notifSeen", sig); }}
          className="relative grid h-10 w-10 place-items-center rounded-[11px] text-slate-400 hover:bg-[#edf2f8] hover:text-white" aria-label="Notifications">
          <Bell className="h-5 w-5" />
          {unread > 0 && <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-accent px-1 text-[10px] font-bold text-white">{unread}</span>}
        </button>
        {open === "bell" && (
          <div className="fade-in absolute right-0 top-12 w-[min(360px,calc(100vw-2rem))] overflow-hidden rounded-2xl border border-[rgba(30,41,59,.11)] bg-paper shadow-lift">
            <div className="border-b border-ink-700 px-4 py-3 text-sm font-bold text-white">Notifications</div>
            <div className="max-h-80 overflow-y-auto">
              {!items?.length && <p className="px-4 py-6 text-center text-sm text-slate-500">No notifications</p>}
              {items?.map((n) => (
                <Link key={n.id} to={n.kind === "review" ? `/explorer/${n.investigation_id}` : `/analysis/${n.investigation_id}`} onClick={() => setOpen(null)}
                  className="flex gap-3 border-b border-ink-700/60 px-4 py-3 text-sm last:border-0 hover:bg-ink-800">
                  <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${n.kind === "review" ? "bg-[#d59750]" : "bg-accent"}`} />
                  <span className="text-slate-300">{n.text}</span>
                </Link>
              ))}
            </div>
          </div>
        )}
        <button onClick={() => setOpen((o) => (o === "user" ? null : "user"))} className="flex items-center gap-2 rounded-xl py-1 pl-1 pr-2 hover:bg-[#edf2f8]" aria-label="Account menu" aria-expanded={open === "user"}>
          <span className="grid h-[34px] w-[34px] place-items-center rounded-[11px] bg-[#dae4f4] text-[11px] font-black text-[#526b9a]">{user?.initials}</span>
          <span className="hidden text-left leading-tight sm:block">
            <span className="block text-[13px] font-bold text-white">{user?.name}</span>
            <span className="block text-[11px] font-semibold text-slate-500">{user?.role === "investigator" ? "Investigator" : "Reviewer · read-only"}</span>
          </span>
        </button>
        {open === "user" && user && (
          <div className="fade-in absolute right-0 top-12 w-64 overflow-hidden rounded-2xl border border-[rgba(30,41,59,.11)] bg-paper p-2 shadow-lift">
            <div className="px-3 py-2">
              <div className="text-sm font-bold text-white">{user.name} <span className="font-medium text-slate-500">(fictional)</span></div>
              <div className="text-xs text-slate-500">{user.email}</div>
              <div className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-[#eff3fa] px-2 py-0.5 text-[11px] font-bold text-accent-soft">
                {user.role === "reviewer" && <Eye className="h-3 w-3" />}{user.title}
              </div>
            </div>
            <button onClick={() => { logout(); navigate("/login", { replace: true }); }} className="mt-1 flex w-full items-center gap-2 rounded-xl px-3 py-2.5 text-sm font-bold text-slate-300 hover:bg-ink-800">
              <LogOut className="h-4 w-4" /> Sign out
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
