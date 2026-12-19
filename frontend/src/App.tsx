import type { ReactNode } from "react";
import { Link, Navigate, Route, Routes, useLocation } from "react-router-dom";
import { Lock } from "lucide-react";
import { Layout } from "./components/Layout";
import { EmptyState } from "./components/ui";
import { useAuth } from "./lib/auth";
import Login from "./pages/Login";
import Dashboard from "./pages/Dashboard";
import Investigations from "./pages/Investigations";
import NewInvestigation from "./pages/NewInvestigation";
import InvestigationDetail from "./pages/InvestigationDetail";
import StatementAnalysis from "./pages/StatementAnalysis";
import Explorer from "./pages/Explorer";
import Timeline from "./pages/Timeline";
import Reports from "./pages/Reports";
import Evidence from "./pages/Evidence";
import Persons from "./pages/Persons";

function RequireAuth({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const loc = useLocation();
  if (!user) return <Navigate to="/login" replace state={{ from: loc.pathname }} />;
  return <>{children}</>;
}
function InvestigatorOnly({ children }: { children: ReactNode }) {
  const { canEdit } = useAuth();
  if (canEdit) return <>{children}</>;
  return <div className="card"><EmptyState icon={Lock} title="Investigator access required" text="The reviewer account is read-only. Sign in as the investigator to create or change cases." action={<Link className="btn-secondary" to="/investigations">Back to cases</Link>} /></div>;
}

export default function App() {
  return (
    <Routes>
      <Route path="login" element={<Login />} />
      <Route element={<RequireAuth><Layout /></RequireAuth>}>
        <Route index element={<Dashboard />} />
        <Route path="investigations" element={<Investigations />} />
        <Route path="investigations/new" element={<InvestigatorOnly><NewInvestigation /></InvestigatorOnly>} />
        <Route path="investigations/:caseId" element={<InvestigationDetail />} />
        <Route path="evidence/:caseId?" element={<Evidence />} />
        <Route path="analysis/:caseId?" element={<StatementAnalysis />} />
        <Route path="explorer/:caseId?" element={<Explorer />} />
        <Route path="timeline/:caseId?" element={<Timeline />} />
        <Route path="persons/:caseId?" element={<Persons />} />
        <Route path="reports" element={<Reports />} />
        <Route path="*" element={<div className="card"><EmptyState title="Page not found" text="The page you requested does not exist." action={<Link className="btn-secondary" to="/">Back to overview</Link>} /></div>} />
      </Route>
    </Routes>
  );
}
