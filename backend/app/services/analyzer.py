"""Pipeline orchestration: extraction → normalization → comparison → persistence."""
from __future__ import annotations

import time
from datetime import datetime, timezone

from sqlalchemy import delete
from sqlalchemy.orm import Session

from .. import models as m
from ..config import get_settings
from .comparison import Bundle, compare
from .extraction import extract_statement, split_sentences
from .llm import LLMError, gemini_extract


class AnalysisError(ValueError):
    pass


def recompute_status(inv: m.Investigation) -> None:
    if not inv.history:
        inv.status = "draft"
        return
    real = [f for f in inv.findings if f.category != "insufficient_context"]
    if not real:
        inv.status = "analysed"
    elif all(f.review_status in ("reviewed", "resolved") for f in real):
        inv.status = "reviewed"
    else:
        inv.status = "in_review"


def run_analysis(db: Session, inv: m.Investigation) -> m.AnalysisHistory:
    settings = get_settings()
    statements = list(inv.statements)
    if not statements:
        raise AnalysisError("Add at least one statement before running analysis.")

    t0 = time.perf_counter()
    hist = m.AnalysisHistory(investigation_id=inv.id, statements_count=len(statements),
                             provider="gemini+rules" if settings.llm_enabled else "rules")
    db.add(hist)

    previous_status = {f.id: f.review_status for f in inv.findings}
    for model in (m.ExtractedFact, m.Event, m.PotentialContradiction):
        db.execute(delete(model).where(model.investigation_id == inv.id))
    db.flush()
    db.expire(inv, ["facts", "events", "findings"])

    bundles: list[Bundle] = []
    fact_ids: dict[int, str] = {}
    event_ids: dict[int, str] = {}
    n_facts = n_events = 0
    messages: list[str] = []

    for st in statements:
        ex = extract_statement(st.original_text)
        bundles.append(Bundle(st.id, st.witness_id, st.witness.label, st.original_text, ex))
        for f in ex.facts:
            row = m.ExtractedFact(
                investigation_id=inv.id, statement_id=st.id, witness_id=st.witness_id, category=f.category,
                subject=f.subject, attribute=f.attribute, value=f.value, normalized_value=f.normalized_value,
                compare_key=f.compare_key, context=f.context, excerpt=f.excerpt, sentence_index=f.sentence.index,
                char_start=f.span[0], char_end=f.span[1], confidence=f.confidence, source="rules",
            )
            db.add(row); db.flush()
            fact_ids[id(f)] = row.id
            n_facts += 1
        for e in ex.events:
            row = m.Event(
                investigation_id=inv.id, statement_id=st.id, witness_id=st.witness_id, action=e.action, entity=e.entity,
                event_key=e.event_key, description=e.description, time=e.time, date=e.date, location=e.location,
                sequence_index=e.sequence_index, is_self=e.is_self, negated=e.negated, excerpt=e.sentence.text,
                char_start=e.span[0], char_end=e.span[1],
            )
            db.add(row); db.flush()
            event_ids[id(e)] = row.id
            n_events += 1

        if settings.llm_enabled:
            try:
                sents = split_sentences(st.original_text)
                existing = {(f.category, f.normalized_value) for f in ex.facts}
                for it in gemini_extract(st.original_text):
                    cat = str(it.get("category", "other"))[:32]
                    norm = str(it.get("normalized_value") or it.get("value"))[:300]
                    if (cat, norm) in existing:
                        continue
                    exc = str(it["excerpt"])
                    pos = st.original_text.find(exc)
                    sent = next((s for s in sents if s.start <= pos < s.end), sents[0] if sents else None)
                    db.add(m.ExtractedFact(
                        investigation_id=inv.id, statement_id=st.id, witness_id=st.witness_id, category=cat,
                        subject=str(it.get("subject", ""))[:200], attribute=str(it.get("attribute", cat))[:100],
                        value=str(it["value"])[:300], normalized_value=norm, compare_key=None,
                        context={"supplementary": True}, excerpt=sent.text if sent else exc,
                        sentence_index=sent.index if sent else 0, char_start=pos, char_end=pos + len(exc),
                        confidence=0.6, source="gemini",
                    ))
                    n_facts += 1
            except LLMError as exc:
                messages.append(f"AI extraction unavailable for {st.witness.label} ({exc}); rule-based engine used.")
                hist.provider = "rules (AI fallback)"

    findings = compare(inv.id, bundles)
    real = 0
    for i, f in enumerate(findings, 1):
        spans_a = [{"start": x.sentence.start, "end": x.sentence.end, "kind": "sentence"} for x in f.facts_a] + \
                  [{"start": x.span[0], "end": x.span[1], "kind": "value"} for x in f.facts_a]
        spans_b = [{"start": x.sentence.start, "end": x.sentence.end, "kind": "sentence"} for x in f.facts_b] + \
                  [{"start": x.span[0], "end": x.span[1], "kind": "value"} for x in f.facts_b]
        for e in f.events_a:
            spans_a.append({"start": e.sentence.start, "end": e.sentence.end, "kind": "sentence"})
        for e in f.events_b:
            spans_b.append({"start": e.sentence.start, "end": e.sentence.end, "kind": "sentence"})
        ex_a = " … ".join(dict.fromkeys([x.excerpt for x in f.facts_a] + [e.sentence.text for e in f.events_a]))
        ex_b = " … ".join(dict.fromkeys([x.excerpt for x in f.facts_b] + [e.sentence.text for e in f.events_b]))
        if f.category != "insufficient_context":
            real += 1
        db.add(m.PotentialContradiction(
            id=f.id, investigation_id=inv.id, code=f"F-{i:02d}", category=f.category, subject=f.subject,
            attribute=f.attribute, witness_a_id=f.a.witness_id, witness_b_id=f.b.witness_id,
            statement_a_id=f.a.statement_id, statement_b_id=f.b.statement_id, value_a=f.value_a, value_b=f.value_b,
            excerpt_a=ex_a, excerpt_b=ex_b, spans_a=spans_a, spans_b=spans_b,
            fact_ids=[fact_ids[id(x)] for x in f.facts_a + f.facts_b if id(x) in fact_ids],
            event_ids=[event_ids[id(e)] for e in f.events_a + f.events_b if id(e) in event_ids],
            explanation=f.explanation, caveat=f.caveat, confidence=f.confidence, confidence_label=f.confidence_label,
            review_status=previous_status.get(f.id, "pending"),
        ))

    hist.facts_count, hist.events_count, hist.findings_count = n_facts, n_events, real
    hist.status = "completed"
    hist.completed_at = datetime.now(timezone.utc)
    hist.duration_ms = int((time.perf_counter() - t0) * 1000)
    if len(statements) < 2:
        messages.append("Only one statement: facts extracted, but at least two are needed for comparison.")
    hist.message = " ".join(messages) or f"Analysis completed: {real} potential inconsistencies across {len(statements)} statements."
    db.flush()
    db.refresh(inv)
    recompute_status(inv)
    db.commit()
    return hist
