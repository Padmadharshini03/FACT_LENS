/** Fictional demo media, persons and timestamps layered on top of the seeded sample cases. All names are invented. */
import type { EvidenceItem, Person } from "../lib/types";

/** When each sample statement was recorded (not when the event happened). */
export const RECORDED_AT: Record<string, string[]> = {
  "CASE-001": ["2026-12-19T09:10:00", "2026-12-19T09:45:00", "2026-12-19T10:20:00"],
  "CASE-002": ["2026-12-18T10:00:00", "2026-12-18T10:30:00", "2026-12-18T11:05:00"],
  "CASE-003": ["2026-12-17T09:15:00", "2026-12-17T09:40:00", "2026-12-17T10:05:00"],
  "CASE-004": ["2026-12-16T09:00:00", "2026-12-16T09:35:00"],
};
export const CASE_CREATED: Record<string, string> = {
  "CASE-001": "2026-12-19T08:30:00", "CASE-002": "2026-12-18T09:30:00", "CASE-003": "2026-12-17T08:45:00", "CASE-004": "2026-12-16T08:30:00",
};

export const WITNESS_D_TRANSCRIPT = [
  { t: 0, speaker: "Witness D", text: "I work as a night cleaner at Greenfield Warehouse." },
  { t: 4, speaker: "Witness D", text: "On the eighteenth of December, I saw the red delivery van come through the main gate at around half past eight in the evening." },
  { t: 12, speaker: "Witness D", text: "The warehouse door was open when it arrived, and there were three people near the loading area." },
  { t: 19, speaker: "Witness D", text: "I went back inside at about nine o'clock." },
];

export const DEMO_EVIDENCE: EvidenceItem[] = [
  {
    id: "EV-001-V1", case_id: "CASE-001", kind: "video", title: "CAM-02 · Main gate camera clip", source_label: "CAM-02 (fictional camera)",
    src: "/demo/case-001-cam02-main-gate.mp4", mime: "video/mp4", recorded_at: "2026-12-18T20:01:12", duration_s: 5, fictional: true, session_only: false,
    description: "5-second synthetic clip of the warehouse main gate in the evening. A red delivery van enters from the left. Camera clock shown on the overlay; the clock has not been checked against a reference time.",
    added_by: "Demo data", added_at: "2026-12-19T11:00:00",
    observations: [
      { id: "OB-1", t: 0.5, clock: "20:01:12", note: "Main gate visible, barrier open. No vehicle in frame yet.", author: "Maya Patel (fictional)" },
      { id: "OB-2", t: 1.8, clock: "20:01:14", note: "Red delivery van enters the frame from the left, moving towards the gate.", author: "Maya Patel (fictional)" },
      { id: "OB-3", t: 3.6, clock: "20:01:15", note: "Van passes through the main gate. Number plate not readable.", author: "Maya Patel (fictional)", event_key: "enter:vehicle" },
      { id: "OB-4", t: 4.6, clock: "20:01:16", note: "Loading area and warehouse door are outside the frame — people count and door status cannot be seen.", author: "Maya Patel (fictional)" },
    ],
  },
  {
    id: "EV-001-A1", case_id: "CASE-001", kind: "audio", title: "Witness D · recorded verbal account", source_label: "Witness D · Night cleaner (fictional)",
    src: "/demo/case-001-witness-d.mp3", mime: "audio/mpeg", recorded_at: "2026-12-19T11:30:00", duration_s: 24, fictional: true, session_only: false,
    description: "Short synthetic-voice recording of a fictional witness. The transcript below was entered manually and is shown separately from the original audio.",
    added_by: "Demo data", added_at: "2026-12-19T11:35:00",
    transcript: WITNESS_D_TRANSCRIPT,
    reported: { time: "20:30", approx: true, text: "around half past eight in the evening", event_key: "enter:vehicle", description: "red delivery van came through the main gate" },
    observations: [],
  },
];

export const DEMO_PERSONS: Person[] = [
  {
    id: "P-001-01", case_id: "CASE-001", ref: "POI-001-01", name: "Daniel Mercer", classification: "person_of_interest",
    role: "Listed driver of the red delivery van on the delivery roster",
    description: "All three written statements and the CAM-02 clip mention a red delivery van. The driver's identity is taken from a delivery roster and has not been confirmed.",
    identity: "unverified", evidence_refs: ["Witness A statement", "Witness B statement", "Witness C statement", "CAM-02 clip"], status: "To be interviewed",
  },
  {
    id: "P-001-02", case_id: "CASE-001", ref: "UNK-001-02", name: "Unidentified people near the loading area", classification: "unidentified",
    role: "People reported near the loading area",
    description: "Witnesses report three (A, C, D) or five (B) people. The CAM-02 clip does not show the loading area. No one has been identified.",
    identity: "unverified", evidence_refs: ["Witness A statement", "Witness B statement", "Witness C statement", "Witness D audio"], status: "Identity unknown",
  },
  {
    id: "P-002-01", case_id: "CASE-002", ref: "SUS-002-01", name: "Unidentified person in jacket", classification: "suspect",
    role: "Person reported carrying laptops out of the storage room",
    description: "Reported jacket colour differs between accounts (black: Witness A and C; white: Witness B). Number of laptops also differs. Being a suspect is not a finding of responsibility.",
    identity: "unverified", evidence_refs: ["Witness A statement", "Witness B statement", "Witness C statement"], status: "Open — identity not established",
  },
  {
    id: "P-002-02", case_id: "CASE-002", ref: "POI-002-02", name: "Tom Walsh", classification: "person_of_interest",
    role: "Contract IT technician with storage-room key access",
    description: "Named on the fictional key-access list for the storage room. No witness has named him. Included only because of access, which has not been checked.",
    identity: "confirmed", evidence_refs: ["Key-access list (not uploaded)"], status: "Access to be checked",
  },
  {
    id: "P-004-01", case_id: "CASE-004", ref: "IDP-004-01", name: "Dr. Elena Varga", classification: "identified_party",
    role: "Laboratory technician who opened the equipment panel",
    description: "Both statements say the technician opened the equipment panel; they disagree on whether this happened before or after the switch-off. Identity confirmed from the fictional shift roster.",
    identity: "confirmed", evidence_refs: ["Witness A statement", "Witness B statement"], status: "Clarify order of events",
  },
];
