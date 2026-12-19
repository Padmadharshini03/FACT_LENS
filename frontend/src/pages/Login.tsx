import { useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { ArrowRight, Eye, KeyRound, ShieldAlert, UserRoundSearch } from "lucide-react";
import { DEMO_ACCOUNTS, useAuth } from "../lib/auth";
import { LogoMark } from "../components/Logo";

export default function Login() {
  const { user, login } = useAuth();
  const navigate = useNavigate();
  const from = (useLocation().state as { from?: string } | null)?.from ?? "/";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState<string | null>(null);
  if (user) return <Navigate to={from} replace />;

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    const m = login(email, password);
    if (m) setErr(m); else navigate(from, { replace: true });
  };
  const use = (i: number) => { setEmail(DEMO_ACCOUNTS[i].email); setPassword(DEMO_ACCOUNTS[i].password); setErr(null); };

  return (
    <div className="min-h-screen bg-[#eef2f7] px-4 py-8 sm:py-14">
      <div className="mx-auto grid max-w-[1080px] gap-5 lg:grid-cols-[1.1fr_.9fr]">
        <section className="flex flex-col justify-between rounded-[24px] border border-[rgba(30,41,59,.08)] bg-gradient-to-br from-[#e5ecf5] to-[#dbe5f2] p-8 shadow-lift sm:p-10">
          <div>
            <div className="flex items-center gap-3"><LogoMark className="h-12 w-12" /><span className="text-2xl font-extrabold tracking-[-0.05em] text-white">FactLens</span></div>
            <span className="eyebrow mt-10"><i className="eyebrow-dot" /> MULTIMODAL EVIDENCE REVIEW</span>
            <h1 className="mt-3 max-w-[480px] text-[clamp(30px,4vw,44px)] font-extrabold leading-[1.1] tracking-[-0.06em] text-white">
              Every source, <em className="not-italic text-accent-strong">one clearer view.</em>
            </h1>
            <p className="mt-4 max-w-[470px] text-sm leading-7 text-[#5c6c83]">
              Organise written statements, audio and video by case, compare what witnesses say, and keep every finding linked to its original source.
              FactLens highlights possible differences — people make the decisions.
            </p>
          </div>
          <div className="mt-10 grid gap-2.5 sm:grid-cols-3">
            {[["01", "Choose a case"], ["02", "Review sources"], ["03", "Compare & decide"]].map(([n, t]) => (
              <div key={n} className="rounded-2xl bg-paper/70 p-3.5">
                <span className="font-mono text-[11px] font-bold text-accent-soft">{n}</span>
                <div className="mt-1 text-[13px] font-bold text-white">{t}</div>
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-[24px] border border-[rgba(30,41,59,.08)] bg-paper p-7 shadow-lift sm:p-9">
          <span className="eyebrow">DEMO SIGN-IN</span>
          <h2 className="mt-2 text-[26px] font-extrabold text-white">Welcome to FactLens</h2>
          <p className="mt-1 text-[13px] text-slate-400">Pick a demo account below or type the credentials.</p>

          <div className="mt-5 grid gap-2.5">
            {DEMO_ACCOUNTS.map((a, i) => (
              <button key={a.email} type="button" onClick={() => use(i)}
                className={`group flex items-start gap-3 rounded-2xl border p-3.5 text-left transition ${email === a.email ? "border-accent bg-[#eff3fa] shadow-[0_0_0_3px_rgba(143,168,216,.15)]" : "border-[rgba(30,41,59,.11)] bg-[#fbfcfe] hover:bg-[#f3f6fb]"}`}>
                <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${i === 0 ? "bg-[#d8e3f3] text-[#6079a6]" : "bg-[#eee7f6] text-[#816a9d]"}`}>
                  {i === 0 ? <UserRoundSearch className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex flex-wrap items-center gap-x-2 text-[13px] font-extrabold text-white">{a.role === "investigator" ? "Investigator" : "Reviewer"}<span className="font-semibold text-slate-500">· {a.name} (fictional)</span></span>
                  <span className="mt-1 block font-mono text-[11px] text-slate-300">{a.email}</span>
                  <span className="block font-mono text-[11px] text-slate-300">password: {a.password}</span>
                  <span className="mt-1.5 block text-[11px] leading-5 text-slate-500">{a.summary}</span>
                </span>
              </button>
            ))}
          </div>

          <form onSubmit={submit} className="mt-5 space-y-3.5" noValidate>
            <div><label className="label" htmlFor="email">Email</label><input id="email" className="input" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="investigator@factlens.demo" /></div>
            <div><label className="label" htmlFor="pw">Password</label><input id="pw" className="input" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} /></div>
            {err && <p className="rounded-xl bg-red-400/10 px-3 py-2 text-[13px] font-semibold text-red-200" role="alert">{err}</p>}
            <button className="btn-primary w-full min-h-[46px]" type="submit"><KeyRound className="h-4 w-4" />Sign in <ArrowRight className="h-4 w-4" /></button>
          </form>
          <p className="mt-4 flex gap-2 rounded-xl bg-[#f8f1e5] p-3 text-[11px] leading-5 text-[#786b55]">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <span><b className="text-[#574b3a]">Demonstration login only.</b> Credentials are public and checked in the browser. This is not production authentication — do not enter real data.</span>
          </p>
        </section>
      </div>
    </div>
  );
}
