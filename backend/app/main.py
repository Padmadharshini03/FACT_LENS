"""FactLens API."""
from __future__ import annotations

import logging
import re
from collections import Counter, defaultdict
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from . import models as m
from . import serializers as ser
from .config import get_settings
from .database import Base, SessionLocal, engine, get_db
from .schemas import FindingUpdate, InvestigationIn, InvestigationUpdate, NoteIn, StatementIn
from .seed import has_any, seed_samples
from .services.analyzer import AnalysisError, recompute_status, run_analysis
from .services.documents import DocumentError, content_hash, extract_text, validate_statement
from .services.report import build_report

log = logging.getLogger("factlens")
settings = get_settings()


@asynccontextmanager
async def lifespan(_: FastAPI):
    Base.metadata.create_all(engine)
    if settings.seed_sample_data:
        with SessionLocal() as db:
            if not has_any(db):
                seed_samples(db)
    yield


app = FastAPI(title="FactLens API", version="1.0.0", lifespan=lifespan,
              description="AI-assisted forensic statement analysis — potential inconsistencies for human review.")
app.add_middleware(CORSMiddleware, allow_origins=settings.cors_origins, allow_origin_regex=r"https://.*\.vercel\.app",
                   allow_credentials=False, allow_methods=["*"], allow_headers=["*"])


@app.exception_handler(Exception)
async def unhandled(_: Request, exc: Exception):
    log.exception("Unhandled error")
    return JSONResponse(status_code=500, content={"detail": "Internal server error. Please retry."})


# ----------------------------------------------------------------------------- helpers
def _inv(db: Session, case_id: str) -> m.Investigation:
    inv = db.get(m.Investigation, case_id)
    if not inv:
        raise HTTPException(404, f"Investigation {case_id} not found")
    return inv


def _next_case_id(db: Session) -> str:
    nums = [int(x.split("-")[1]) for x in db.scalars(select(m.Investigation.id)) if re.fullmatch(r"CASE-\d+", x)]
    return f"CASE-{(max(nums) + 1) if nums else 1:03d}"


def _add_statement(db: Session, inv: m.Investigation, label: str, role: str, text: str, source: str, filename: str | None):
    try:
        text = validate_statement(text)
    except DocumentError as e:
        raise HTTPException(422, str(e))
    label = label.strip()
    if not label:
        raise HTTPException(422, "Witness label is required.")
    h = content_hash(text)
    if any(s.content_hash == h for s in inv.statements):
        raise HTTPException(409, "An identical statement already exists in this investigation.")
    w = next((w for w in inv.witnesses if w.label.lower() == label.lower()), None)
    if w and any(s.witness_id == w.id for s in inv.statements):
        raise HTTPException(409, f"{label} already has a statement. Use a different witness label.")
    if not w:
        w = m.Witness(investigation_id=inv.id, label=label, role=role.strip())
        db.add(w); db.flush()
    st = m.Statement(investigation_id=inv.id, witness_id=w.id, original_text=text, source_type=source,
                     filename=filename, content_hash=h)
    db.add(st)
    db.commit()
    db.refresh(st)
    return ser.statement(st)


def _corroborated(facts: list[m.ExtractedFact]) -> list[dict]:
    by_key: dict[str, dict[str, set]] = defaultdict(lambda: defaultdict(set))
    for f in facts:
        if f.compare_key and f.source == "rules":
            by_key[f.compare_key][f.statement_id].add(f.normalized_value)
    out = []
    for k, per in by_key.items():
        if len(per) >= 2:
            vals = set().union(*per.values())
            if len(vals) == 1:
                out.append({"key": k, "value": next(iter(vals)), "statements": len(per)})
    return out


def _gaps(inv: m.Investigation) -> list[dict]:
    present: dict[str, set] = defaultdict(set)
    for f in inv.facts:
        if f.compare_key and f.source == "rules" and not f.compare_key.startswith("action:"):
            present[f.compare_key].add(f.witness_id)
    labels = {w.id: w.label for w in inv.witnesses}
    with_st = {s.witness_id for s in inv.statements}
    out = []
    for k, ws in sorted(present.items()):
        missing = with_st - ws
        if ws and missing and len(with_st) > 1:
            out.append({"key": k, "present_in": sorted(labels[w] for w in ws), "missing_in": sorted(labels[w] for w in missing)})
    return out


# ----------------------------------------------------------------------------- system
@app.get("/api/health")
def health():
    return {"status": "ok"}


@app.get("/api/settings")
def get_app_settings():
    return {
        "ai_provider": settings.ai_provider,
        "gemini_configured": bool(settings.gemini_api_key),
        "gemini_model": settings.gemini_model,
        "active_engine": "Gemini (supplementary) + deterministic rules" if settings.llm_enabled else "Deterministic rule engine",
        "max_upload_mb": round(settings.max_upload_bytes / 1024 / 1024, 1),
        "database": "SQLite" if settings.database_url.startswith("sqlite") else "SQL",
    }


@app.post("/api/samples/reset")
def reset_samples(db: Session = Depends(get_db)):
    n = seed_samples(db, force=True)
    return {"reset": n}


@app.get("/api/dashboard")
def dashboard(db: Session = Depends(get_db)):
    invs = list(db.scalars(select(m.Investigation).order_by(m.Investigation.updated_at.desc())))
    findings = [f for i in invs for f in i.findings if f.category != "insufficient_context"]
    history = list(db.scalars(select(m.AnalysisHistory).order_by(m.AnalysisHistory.started_at.desc()).limit(50)))
    cat = Counter(f.category for f in findings)
    status = Counter(i.status for i in invs)
    review = Counter(f.review_status for f in findings)
    conf = Counter(f.confidence_label for f in findings)
    activity: dict[str, dict] = {}
    for h in history:
        d = h.started_at.strftime("%Y-%m-%d")
        a = activity.setdefault(d, {"date": d, "analyses": 0, "findings": 0, "statements": 0})
        a["analyses"] += 1; a["findings"] += h.findings_count; a["statements"] += h.statements_count
    case_titles = {i.id: i.title for i in invs}
    return {
        "totals": {
            "investigations": len(invs),
            "statements": sum(len(i.statements) for i in invs),
            "findings": len(findings),
            "awaiting_review": sum(1 for i in invs if i.status == "in_review"),
            "facts": sum(len(i.facts) for i in invs),
            "pending_findings": review.get("pending", 0) + review.get("needs_review", 0),
        },
        "category_distribution": [{"category": k, "count": v} for k, v in cat.most_common()],
        "status_overview": [{"status": k, "count": v} for k, v in status.items()],
        "review_overview": [{"status": k, "count": v} for k, v in review.items()],
        "confidence_overview": [{"label": k, "count": conf.get(k, 0)} for k in ("High", "Medium", "Low")],
        "per_case": [{"id": i.id, "title": i.title, "findings": sum(1 for f in i.findings if f.category != "insufficient_context"),
                      "statements": len(i.statements)} for i in invs],
        "activity": sorted(activity.values(), key=lambda x: x["date"]),
        "recent_investigations": [ser.investigation_summary(i) for i in invs[:6]],
        "recent_analyses": [{**ser.history(h), "investigation_id": h.investigation_id, "title": case_titles.get(h.investigation_id, "")}
                            for h in history[:8]],
    }


@app.get("/api/notifications")
def notifications(db: Session = Depends(get_db)):
    items = []
    for h in db.scalars(select(m.AnalysisHistory).order_by(m.AnalysisHistory.started_at.desc()).limit(6)):
        items.append({"id": h.id, "kind": "analysis", "investigation_id": h.investigation_id,
                      "text": f"{h.investigation_id}: {h.message}", "at": h.completed_at.isoformat() if h.completed_at else None})
    pending = db.scalars(select(m.Investigation).where(m.Investigation.status == "in_review")).all()
    for inv in pending:
        n = sum(1 for f in inv.findings if f.review_status in ("pending", "needs_review") and f.category != "insufficient_context")
        items.insert(0, {"id": f"rev-{inv.id}", "kind": "review", "investigation_id": inv.id,
                         "text": f"{inv.id} has {n} finding(s) awaiting human review", "at": None})
    return items[:10]


# ----------------------------------------------------------------------------- investigations
@app.get("/api/investigations")
def list_investigations(db: Session = Depends(get_db)):
    invs = db.scalars(select(m.Investigation).order_by(m.Investigation.created_at.desc())).all()
    return [ser.investigation_summary(i) for i in invs]


@app.post("/api/investigations", status_code=201)
def create_investigation(body: InvestigationIn, db: Session = Depends(get_db)):
    inv = m.Investigation(id=_next_case_id(db), **body.model_dump())
    db.add(inv); db.commit(); db.refresh(inv)
    return ser.investigation_summary(inv)


@app.get("/api/investigations/{case_id}")
def get_investigation(case_id: str, db: Session = Depends(get_db)):
    inv = _inv(db, case_id)
    return {**ser.investigation_summary(inv), "witnesses": [ser.witness(w) for w in inv.witnesses],
            "statements": [ser.statement(s) for s in inv.statements], "history": [ser.history(h) for h in inv.history[:10]],
            "notes": [ser.note(n) for n in inv.notes if not n.finding_id]}


@app.put("/api/investigations/{case_id}")
def update_investigation(case_id: str, body: InvestigationUpdate, db: Session = Depends(get_db)):
    inv = _inv(db, case_id)
    for k, v in body.model_dump(exclude_unset=True).items():
        if k == "title" and (v is None or not v.strip()):
            raise HTTPException(422, "Title cannot be empty")
        setattr(inv, k, v.strip() if isinstance(v, str) else v)
    db.commit(); db.refresh(inv)
    return ser.investigation_summary(inv)


@app.delete("/api/investigations/{case_id}", status_code=204)
def delete_investigation(case_id: str, db: Session = Depends(get_db)):
    db.delete(_inv(db, case_id)); db.commit()
    return Response(status_code=204)


# ----------------------------------------------------------------------------- statements
@app.post("/api/investigations/{case_id}/statements", status_code=201)
def add_statement(case_id: str, body: StatementIn, db: Session = Depends(get_db)):
    return _add_statement(db, _inv(db, case_id), body.witness_label, body.witness_role, body.text, "manual", None)


@app.post("/api/investigations/{case_id}/statements/upload", status_code=201)
async def upload_statement(case_id: str, file: UploadFile = File(...), witness_label: str = Form(...),
                           witness_role: str = Form(""), db: Session = Depends(get_db)):
    inv = _inv(db, case_id)
    data = await file.read(settings.max_upload_bytes + 1)
    if len(data) > settings.max_upload_bytes:
        raise HTTPException(413, f"File exceeds the {settings.max_upload_bytes // (1024 * 1024)} MB limit.")
    if not data:
        raise HTTPException(422, "Uploaded file is empty.")
    try:
        text, kind = extract_text(file.filename or "", data)
    except DocumentError as e:
        raise HTTPException(422, str(e))
    return _add_statement(db, inv, witness_label, witness_role, text, kind, (file.filename or "")[:255])


@app.post("/api/documents/extract")
async def preview_document(file: UploadFile = File(...)):
    data = await file.read(settings.max_upload_bytes + 1)
    if len(data) > settings.max_upload_bytes:
        raise HTTPException(413, "File too large.")
    try:
        text, kind = extract_text(file.filename or "", data)
        validate_statement(text)
    except DocumentError as e:
        raise HTTPException(422, str(e))
    return {"text": text.strip(), "source_type": kind, "filename": file.filename}


@app.delete("/api/statements/{statement_id}", status_code=204)
def delete_statement(statement_id: str, db: Session = Depends(get_db)):
    st = db.get(m.Statement, statement_id)
    if not st:
        raise HTTPException(404, "Statement not found")
    inv = st.investigation
    w = st.witness
    db.delete(st)
    db.flush()
    if not db.scalar(select(m.Statement.id).where(m.Statement.witness_id == w.id)):
        db.delete(w)
    # stale findings referencing this statement are removed; re-run analysis to refresh
    for f in list(inv.findings):
        if statement_id in (f.statement_a_id, f.statement_b_id):
            db.delete(f)
    db.commit()
    db.refresh(inv)
    recompute_status(inv); db.commit()
    return Response(status_code=204)


# ----------------------------------------------------------------------------- analysis
@app.post("/api/investigations/{case_id}/analyze")
def analyze(case_id: str, db: Session = Depends(get_db)):
    inv = _inv(db, case_id)
    try:
        h = run_analysis(db, inv)
    except AnalysisError as e:
        raise HTTPException(422, str(e))
    return ser.history(h)


@app.get("/api/investigations/{case_id}/analysis")
def analysis(case_id: str, db: Session = Depends(get_db)):
    inv = _inv(db, case_id)
    notes = defaultdict(list)
    for n in inv.notes:
        if n.finding_id:
            notes[n.finding_id].append(n)
    findings = sorted(inv.findings, key=lambda f: f.code)
    return {
        "investigation": ser.investigation_summary(inv),
        "witnesses": [ser.witness(w) for w in inv.witnesses],
        "statements": [ser.statement(s) for s in inv.statements],
        "facts": [ser.fact(f) for f in sorted(inv.facts, key=lambda f: (f.statement_id, f.char_start))],
        "events": [ser.event(e) for e in sorted(inv.events, key=lambda e: (e.statement_id, e.sequence_index))],
        "findings": [ser.finding(f, notes.get(f.id)) for f in findings],
        "corroborated": _corroborated(inv.facts),
        "gaps": _gaps(inv),
        "history": [ser.history(h) for h in inv.history[:10]],
    }


@app.get("/api/investigations/{case_id}/timeline")
def timeline(case_id: str, db: Session = Depends(get_db)):
    inv = _inv(db, case_id)
    labels = {w.id: w.label for w in inv.witnesses}
    linked: dict[str, list[str]] = defaultdict(list)
    for f in inv.findings:
        if f.category == "insufficient_context":
            continue
        for eid in f.event_ids:
            linked[eid].append(f.code)
        for fid in f.fact_ids:
            linked["fact:" + fid].append(f.code)
    fact_event = {}
    for fa in inv.facts:
        if fa.category == "time" and fa.context.get("event"):
            fact_event[(fa.statement_id, fa.context["event"], fa.normalized_value)] = fa.id
    items = []
    for e in inv.events:
        fid = fact_event.get((e.statement_id, e.event_key, e.time))
        codes = sorted(set(linked.get(e.id, []) + (linked.get("fact:" + fid, []) if fid else [])))
        items.append({**ser.event(e), "witness_label": labels.get(e.witness_id, ""), "findings": codes, "conflict": bool(codes)})
    items.sort(key=lambda x: (x["date"] or "", x["time"] or "99:99", x["sequence_index"]))
    return {"events": items, "witnesses": [ser.witness(w) for w in inv.witnesses]}


# ----------------------------------------------------------------------------- findings & notes
@app.get("/api/investigations/{case_id}/findings")
def list_findings(case_id: str, db: Session = Depends(get_db)):
    inv = _inv(db, case_id)
    return [ser.finding(f) for f in sorted(inv.findings, key=lambda f: f.code)]


@app.patch("/api/findings/{finding_id}")
def update_finding(finding_id: str, body: FindingUpdate, db: Session = Depends(get_db)):
    f = db.get(m.PotentialContradiction, finding_id)
    if not f:
        raise HTTPException(404, "Finding not found")
    f.review_status = body.review_status
    db.flush()
    inv = db.get(m.Investigation, f.investigation_id)
    db.refresh(inv)
    recompute_status(inv)
    db.commit()
    notes = db.scalars(select(m.InvestigationNote).where(m.InvestigationNote.finding_id == f.id)).all()
    return ser.finding(f, list(notes))


@app.post("/api/investigations/{case_id}/notes", status_code=201)
def add_note(case_id: str, body: NoteIn, db: Session = Depends(get_db)):
    inv = _inv(db, case_id)
    if body.finding_id and not db.get(m.PotentialContradiction, body.finding_id):
        raise HTTPException(404, "Finding not found")
    if not body.text.strip():
        raise HTTPException(422, "Note cannot be empty")
    n = m.InvestigationNote(investigation_id=inv.id, finding_id=body.finding_id, text=body.text.strip(),
                            author=body.author.strip() or "Investigator")
    db.add(n); db.commit(); db.refresh(n)
    return ser.note(n)


@app.delete("/api/notes/{note_id}", status_code=204)
def delete_note(note_id: str, db: Session = Depends(get_db)):
    n = db.get(m.InvestigationNote, note_id)
    if not n:
        raise HTTPException(404, "Note not found")
    db.delete(n); db.commit()
    return Response(status_code=204)


# ----------------------------------------------------------------------------- report
@app.get("/api/investigations/{case_id}/report.pdf")
def report(case_id: str, db: Session = Depends(get_db)):
    inv = _inv(db, case_id)
    pdf = build_report(inv)
    return Response(pdf, media_type="application/pdf",
                    headers={"Content-Disposition": f'attachment; filename="FactLens_{inv.id}_report.pdf"'})
