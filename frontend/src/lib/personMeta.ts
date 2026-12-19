import type { PersonClass } from "./types";

export const PERSON_META: Record<PersonClass, { label: string; cls: string; help: string }> = {
  suspect: { label: "Suspect", cls: "bg-[#fff0db] text-[#886943] ring-[#f3d3a6]", help: "Under investigation for a reported act. Not a finding of guilt." },
  person_of_interest: { label: "Person of interest", cls: "bg-[#eee7f6] text-[#816a9d] ring-[#d9c3f0]", help: "May hold relevant information. No allegation is made." },
  identified_party: { label: "Identified party", cls: "bg-[#e2f2e9] text-[#3f7a58] ring-[#b9e2cb]", help: "Involved in the events; identity confirmed. Not a suspect." },
  unidentified: { label: "Unidentified", cls: "bg-[#eef1f5] text-[#5c6c83] ring-[#d3dce8]", help: "Mentioned in evidence but not identified." },
};
