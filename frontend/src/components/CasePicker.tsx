import { ChevronDown, FolderSearch } from "lucide-react";
import { api } from "../lib/api";
import { useAsync } from "../lib/hooks";

export function CasePicker({ value, onChange }: { value: string | null; onChange: (id: string) => void }) {
  const { data } = useAsync(() => api.investigations(), []);
  return (
    <label className="relative inline-flex min-w-0 items-center">
      <FolderSearch className="pointer-events-none absolute left-3 h-4 w-4 text-slate-500" />
      <select aria-label="Select investigation" value={value ?? ""} onChange={(e) => onChange(e.target.value)}
        className="input max-w-[min(360px,80vw)] cursor-pointer appearance-none truncate py-2 pl-9 pr-9">
        <option value="" disabled>Select an investigation…</option>
        {data?.map((i) => <option key={i.id} value={i.id}>{i.id} · {i.title}</option>)}
      </select>
      <ChevronDown className="pointer-events-none absolute right-3 h-4 w-4 text-slate-500" />
    </label>
  );
}
