import { createContext, useCallback, useContext, useState, type ReactNode } from "react";

interface Ctx { currentCase: string | null; setCurrentCase: (id: string | null) => void }
const CaseCtx = createContext<Ctx>({ currentCase: null, setCurrentCase: () => {} });
const KEY = "factlens.currentCase";

export function CaseProvider({ children }: { children: ReactNode }) {
  const [currentCase, set] = useState<string | null>(() => localStorage.getItem(KEY));
  const setCurrentCase = useCallback((id: string | null) => {
    set(id);
    if (id) localStorage.setItem(KEY, id); else localStorage.removeItem(KEY);
  }, []);
  return <CaseCtx.Provider value={{ currentCase, setCurrentCase }}>{children}</CaseCtx.Provider>;
}
export const useCase = () => useContext(CaseCtx);
