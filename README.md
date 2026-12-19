# FactLens — Multimodal Evidence Review Platform

**Hackathon MVP · all data is fictional.**

FactLens brings written statements, audio and video for an investigation case into one workspace.
It highlights *possible* differences between accounts and keeps every finding linked to its original
source. **FactLens never decides who is truthful, deceptive, guilty or responsible — people do.**

---

## Try it in 30 seconds

```bash
cd frontend
npm install
npm run dev        # http://localhost:5173
```

Sign in with a demo account (also shown on the login page):

| Role | Email | Password | Access |
|---|---|---|---|
| Investigator | `investigator@factlens.demo` | `Investigate@2026` | Full: create/edit cases, add statements & media, run analysis, set review status, notes, persons, reset demo |
| Reviewer | `reviewer@factlens.demo` | `Review@2026` | Read-only: cases, evidence, statements, comparisons, timelines, persons, PDF reports |

> **Demo login only.** Credentials are public and checked in the browser. This is not production
> authentication and must not protect real data.

### Suggested demo path (3–4 minutes)

1. **Overview** → "Two arrival times differ" → *Review this difference*.
2. **Evidence · CASE-001** → play the CAM-02 clip, click an observation to jump to that moment, read Witness D's transcript.
3. **Timeline · CASE-001** → hover the 8:00 PM dots to connect the same event across Witness A, B, C, CAM-02 and Witness D. Expand *Source*.
4. **Compare** → mark F-01 reviewed, add a note.
5. **Persons · CASE-002** → suspect vs person of interest, unverified vs confirmed identity.
6. **Reports** → download the PDF.
7. Sign out, sign in as **Reviewer** → everything is visible, nothing is editable.

---

## What is implemented

| Area | Details |
|---|---|
| Demo login & roles | Login page, two accounts, role-aware navigation and buttons, write actions blocked for the reviewer in the data layer too |
| Case management | Create, edit, delete cases; statements by typing, TXT or PDF upload (text extracted in the browser) |
| Evidence | Written statements (downloadable as PDF), CAM-02 video with timestamped observations, Witness D audio with manual transcript; upload audio/video for the current session |
| Statement comparison | Sample cases use findings precomputed by the original FastAPI rule engine; new or edited statements use a lighter rule engine that runs in the browser (times, dates, counts, colours, door/barrier states, event order) |
| Witness timeline | Every case: per-source lanes chart + vertical timeline; witness alias, evidence type, reported time vs statement recording time, approximate and device-clock markers, cross-source differences, expandable source excerpt, sorting and filters |
| Persons | Fictional suspects / persons of interest / identified parties / unidentified persons, with identity status, evidence references and investigation status |
| PDF reports | Generated in the browser (jsPDF): logo, case name & ID, date, witnesses, evidence summary, witness-reported timeline, possible differences with excerpts and caveats, review notes, persons, fictional-data notice, page numbers |
| Storage | Browser `localStorage` |

### Not implemented (future scope)

Automatic speech recognition, speaker identification, AI video analysis, real authentication,
server-side storage and multi-user collaboration. Transcripts and video observations are entered by a person.

---

## Demo media

| File | What it is |
|---|---|
| `frontend/public/demo/case-001-cam02-main-gate.mp4` | 5-second synthetic clip (generated with ffmpeg): a red delivery van passes a fictional warehouse gate. Camera clock overlay, labelled "fictional demo". |
| `frontend/public/demo/case-001-witness-d.mp3` | **Add this file.** Synthetic voice reading the script in [`docs/DEMO_AUDIO_SCRIPT.md`](docs/DEMO_AUDIO_SCRIPT.md). Until it exists the app shows "Recording not added yet" with the transcript. |
| `frontend/public/factlens-logo.svg` / `.png` | Original FactLens logo (document + verification lens). |

---

## Deploy to Vercel

The app is a static Vite build — no backend, database or environment variables.

1. Push the repository to GitHub.
2. In Vercel: **Add New → Project**, import the repo, set **Root Directory** to `frontend`.
3. Framework preset **Vite** (build `npm run build`, output `dist`) — already set in `frontend/vercel.json`.
4. Deploy. `vercel.json` rewrites app routes to `index.html` so deep links and refreshes work, while `/assets`, `/demo` and the logo are served as files.

Check locally before deploying:

```bash
cd frontend
npm run build && npm run preview   # http://localhost:4173
```

---

## Technology

React 18 · TypeScript · Vite 5 · Tailwind CSS 3 · React Router 6 · Lucide icons · Recharts ·
jsPDF + jspdf-autotable (PDF reports) · pdf.js (PDF statement text extraction) · Manrope & IBM Plex Mono.

## Project structure

```
frontend/
  public/                 logo, favicon, demo media
  src/
    demo/snapshot.json    seeded cases + findings exported from the original backend engine
    demo/extras.ts        fictional media, persons, statement recording times
    lib/api.ts            frontend-only data layer (localStorage), same API surface as before
    lib/engine.ts         in-browser rule engine for new statements
    lib/auth.tsx          demo accounts and role context
    lib/pdf.ts            PDF report generation
    pages/                Login, Overview, Cases, Evidence, Analysis, Compare, Timeline, Persons, Reports
backend/                  original FastAPI + SQLite service — kept unchanged, not needed for this MVP
docs/DEMO_AUDIO_SCRIPT.md script and transcript for the synthetic witness audio
```

The original backend is unchanged and can still be run on its own (`cd backend && pip install -r requirements.txt && uvicorn app.main:app --port 8000`),
but the frontend no longer calls it.

## Principles

- Findings are possible differences for human review, never conclusions.
- Comparison confidence describes how likely two facts describe the same thing — not the likelihood of deception.
- Witness-reported times, device clock times and reviewer observations are labelled separately and never treated as verified facts.
- A person's classification (suspect, person of interest…) records investigative status only.
- Every case, person, statement and recording in this repository is fictional.
