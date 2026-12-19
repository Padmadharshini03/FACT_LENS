from sqlalchemy import select
from sqlalchemy.orm import Session

from . import models as m
from .sample_data import SAMPLE_CASES
from .services.analyzer import run_analysis
from .services.documents import content_hash


def seed_samples(db: Session, force: bool = False) -> int:
    created = 0
    for case in SAMPLE_CASES:
        existing = db.get(m.Investigation, case["id"])
        if existing and not force:
            continue
        if existing:
            db.delete(existing)
            db.flush()
        inv = m.Investigation(id=case["id"], title=case["title"], description=case["description"],
                              incident_date=case["incident_date"], location=case["location"], is_sample=True)
        db.add(inv)
        for label, role, text in case["statements"]:
            w = m.Witness(investigation=inv, label=label, role=role)
            db.add(w); db.flush()
            db.add(m.Statement(investigation=inv, witness=w, original_text=text, source_type="manual", content_hash=content_hash(text)))
        db.flush()
        db.refresh(inv)
        run_analysis(db, inv)
        created += 1
    db.commit()
    return created


def has_any(db: Session) -> bool:
    return db.scalar(select(m.Investigation.id).limit(1)) is not None
