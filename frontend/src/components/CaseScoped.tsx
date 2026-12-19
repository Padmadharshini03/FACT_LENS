import { useEffect, type ReactNode } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { FolderSearch } from "lucide-react";
import { useCase } from "../lib/CaseContext";
import { CasePicker } from "./CasePicker";
import { EmptyState, PageHeader } from "./ui";

/** Resolves the case for case-scoped pages from the URL, falling back to the current case. */
export function CaseScoped({ base, title, subtitle, children }: { base: string; title: string; subtitle: string; children: (caseId: string, picker: ReactNode) => ReactNode }) {
  const { caseId } = useParams();
  const { currentCase, setCurrentCase } = useCase();
  const navigate = useNavigate();
  useEffect(() => {
    if (caseId && caseId !== currentCase) setCurrentCase(caseId);
    else if (!caseId && currentCase) navigate(`${base}/${currentCase}`, { replace: true });
  }, [caseId, currentCase, base, navigate, setCurrentCase]);
  const picker = <CasePicker value={caseId ?? null} onChange={(id) => navigate(`${base}/${id}`)} />;
  if (!caseId) {
    return (
      <>
        <PageHeader title={title} subtitle={subtitle} actions={picker} />
        <div className="card"><EmptyState icon={FolderSearch} title="Select an investigation" text="Choose a case from the selector above, or open one from the investigations list."
          action={<Link to="/investigations" className="btn-secondary">Browse investigations</Link>} /></div>
      </>
    );
  }
  return <>{children(caseId, picker)}</>;
}
