/**
 * DEMO LOGIN ONLY. Credentials are public and checked in the browser so judges can sign in without setup.
 * This is not authentication: anyone can read these accounts in the page source. Do not reuse for real data.
 */
import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import type { DemoUser } from "./types";

export const DEMO_ACCOUNTS: (DemoUser & { password: string; summary: string })[] = [
  { email: "investigator@factlens.demo", password: "Investigate@2026", name: "Maya Patel", initials: "MP", role: "investigator", title: "Lead investigator",
    summary: "Full access: create and edit cases, add statements and media, run analysis, review findings, manage persons and export reports." },
  { email: "reviewer@factlens.demo", password: "Review@2026", name: "Arjun Rao", initials: "AR", role: "reviewer", title: "Evidence reviewer",
    summary: "Read-only: view cases, evidence, statements, comparisons, timelines and persons, and download PDF reports." },
];
const KEY = "factlens.session";

export function currentUser(): DemoUser | null {
  try { const raw = localStorage.getItem(KEY); return raw ? (JSON.parse(raw) as DemoUser) : null; } catch { return null; }
}

interface Ctx { user: DemoUser | null; canEdit: boolean; login: (email: string, password: string) => string | null; logout: () => void }
const AuthCtx = createContext<Ctx>({ user: null, canEdit: false, login: () => "Not ready", logout: () => {} });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<DemoUser | null>(currentUser);
  const login = useCallback((email: string, password: string) => {
    const a = DEMO_ACCOUNTS.find((x) => x.email === email.trim().toLowerCase());
    if (!a || a.password !== password) return "Email or password is incorrect. Use one of the demo accounts shown on this page.";
    const u: DemoUser = { email: a.email, name: a.name, initials: a.initials, role: a.role, title: a.title };
    localStorage.setItem(KEY, JSON.stringify(u)); setUser(u);
    return null;
  }, []);
  const logout = useCallback(() => { localStorage.removeItem(KEY); setUser(null); }, []);
  return <AuthCtx.Provider value={{ user, canEdit: user?.role === "investigator", login, logout }}>{children}</AuthCtx.Provider>;
}
export const useAuth = () => useContext(AuthCtx);
