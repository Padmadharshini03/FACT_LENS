"""Model → JSON dict conversion."""
from __future__ import annotations

from . import models as m


def _dt(v):
    if not v:
        return None
    s = v.isoformat()
    return s if v.tzinfo else s + "Z"  # SQLite drops tzinfo; values are stored in UTC


def investigation_summary(inv: m.Investigation) -> dict:
    real = [f for f in inv.findings if f.category != "insufficient_context"]
    return {
        "id": inv.id, "title": inv.title, "description": inv.description, "incident_date": inv.incident_date,
        "location": inv.location, "status": inv.status, "is_sample": inv.is_sample,
        "created_at": _dt(inv.created_at), "updated_at": _dt(inv.updated_at),
        "statement_count": len(inv.statements), "witness_count": len(inv.witnesses),
        "finding_count": len(real), "pending_count": sum(1 for f in real if f.review_status in ("pending", "needs_review")),
        "last_analysis": _dt(inv.history[0].completed_at) if inv.history else None,
    }


def witness(w: m.Witness) -> dict:
    return {"id": w.id, "label": w.label, "role": w.role}


def statement(s: m.Statement) -> dict:
    return {
        "id": s.id, "witness_id": s.witness_id, "witness_label": s.witness.label, "witness_role": s.witness.role,
        "text": s.original_text, "source_type": s.source_type, "filename": s.filename,
        "char_count": len(s.original_text), "created_at": _dt(s.created_at),
    }


def fact(f: m.ExtractedFact) -> dict:
    return {
        "id": f.id, "statement_id": f.statement_id, "witness_id": f.witness_id, "category": f.category,
        "subject": f.subject, "attribute": f.attribute, "value": f.value, "normalized_value": f.normalized_value,
        "compare_key": f.compare_key, "context": f.context, "excerpt": f.excerpt, "sentence_index": f.sentence_index,
        "char_start": f.char_start, "char_end": f.char_end, "confidence": f.confidence, "source": f.source,
    }


def event(e: m.Event) -> dict:
    return {
        "id": e.id, "statement_id": e.statement_id, "witness_id": e.witness_id, "action": e.action, "entity": e.entity,
        "event_key": e.event_key, "description": e.description, "time": e.time, "date": e.date, "location": e.location,
        "sequence_index": e.sequence_index, "is_self": e.is_self, "negated": e.negated, "excerpt": e.excerpt,
        "char_start": e.char_start, "char_end": e.char_end,
    }


def finding(f: m.PotentialContradiction, notes: list[m.InvestigationNote] | None = None) -> dict:
    return {
        "id": f.id, "code": f.code, "investigation_id": f.investigation_id, "category": f.category, "subject": f.subject,
        "attribute": f.attribute, "witness_a_id": f.witness_a_id, "witness_b_id": f.witness_b_id,
        "statement_a_id": f.statement_a_id, "statement_b_id": f.statement_b_id, "value_a": f.value_a, "value_b": f.value_b,
        "excerpt_a": f.excerpt_a, "excerpt_b": f.excerpt_b, "spans_a": f.spans_a, "spans_b": f.spans_b,
        "fact_ids": f.fact_ids, "event_ids": f.event_ids, "explanation": f.explanation, "caveat": f.caveat,
        "confidence": f.confidence, "confidence_label": f.confidence_label, "review_status": f.review_status,
        "notes": [note(n) for n in (notes or [])],
    }


def note(n: m.InvestigationNote) -> dict:
    return {"id": n.id, "finding_id": n.finding_id, "author": n.author, "text": n.text, "created_at": _dt(n.created_at)}


def history(h: m.AnalysisHistory) -> dict:
    return {
        "id": h.id, "started_at": _dt(h.started_at), "completed_at": _dt(h.completed_at), "duration_ms": h.duration_ms,
        "provider": h.provider, "status": h.status, "statements_count": h.statements_count, "facts_count": h.facts_count,
        "events_count": h.events_count, "findings_count": h.findings_count, "message": h.message,
    }
