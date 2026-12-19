"""SQLAlchemy models. Original statements are stored separately from all derived data."""
import uuid
from datetime import datetime, timezone

from sqlalchemy import JSON, DateTime, Float, ForeignKey, Integer, String, Text, Boolean
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .database import Base


def _uuid() -> str:
    return uuid.uuid4().hex[:12]


def _now() -> datetime:
    return datetime.now(timezone.utc)


class Investigation(Base):
    __tablename__ = "investigations"
    id: Mapped[str] = mapped_column(String(32), primary_key=True)
    title: Mapped[str] = mapped_column(String(200))
    description: Mapped[str] = mapped_column(Text, default="")
    incident_date: Mapped[str | None] = mapped_column(String(32), nullable=True)
    location: Mapped[str | None] = mapped_column(String(200), nullable=True)
    status: Mapped[str] = mapped_column(String(32), default="draft")  # draft | analysed | in_review | reviewed
    is_sample: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now, onupdate=_now)

    witnesses: Mapped[list["Witness"]] = relationship(back_populates="investigation", cascade="all, delete-orphan", order_by="Witness.created_at")
    statements: Mapped[list["Statement"]] = relationship(back_populates="investigation", cascade="all, delete-orphan", order_by="Statement.created_at")
    facts: Mapped[list["ExtractedFact"]] = relationship(cascade="all, delete-orphan")
    events: Mapped[list["Event"]] = relationship(cascade="all, delete-orphan")
    findings: Mapped[list["PotentialContradiction"]] = relationship(cascade="all, delete-orphan")
    notes: Mapped[list["InvestigationNote"]] = relationship(cascade="all, delete-orphan")
    history: Mapped[list["AnalysisHistory"]] = relationship(cascade="all, delete-orphan", order_by="AnalysisHistory.started_at.desc()")


class Witness(Base):
    __tablename__ = "witnesses"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    investigation_id: Mapped[str] = mapped_column(ForeignKey("investigations.id", ondelete="CASCADE"), index=True)
    label: Mapped[str] = mapped_column(String(100))
    role: Mapped[str] = mapped_column(String(100), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    investigation: Mapped[Investigation] = relationship(back_populates="witnesses")


class Statement(Base):
    __tablename__ = "statements"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    investigation_id: Mapped[str] = mapped_column(ForeignKey("investigations.id", ondelete="CASCADE"), index=True)
    witness_id: Mapped[str] = mapped_column(ForeignKey("witnesses.id", ondelete="CASCADE"), index=True)
    original_text: Mapped[str] = mapped_column(Text)  # never modified after creation
    source_type: Mapped[str] = mapped_column(String(16), default="manual")  # manual | txt | pdf
    filename: Mapped[str | None] = mapped_column(String(255), nullable=True)
    content_hash: Mapped[str] = mapped_column(String(64), index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    investigation: Mapped[Investigation] = relationship(back_populates="statements")
    witness: Mapped[Witness] = relationship()


class ExtractedFact(Base):
    __tablename__ = "extracted_facts"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    investigation_id: Mapped[str] = mapped_column(ForeignKey("investigations.id", ondelete="CASCADE"), index=True)
    statement_id: Mapped[str] = mapped_column(ForeignKey("statements.id", ondelete="CASCADE"), index=True)
    witness_id: Mapped[str] = mapped_column(String(32))
    category: Mapped[str] = mapped_column(String(32))  # date|time|location|quantity|object|state|action|person
    subject: Mapped[str] = mapped_column(String(200), default="")
    attribute: Mapped[str] = mapped_column(String(100))
    value: Mapped[str] = mapped_column(String(300))
    normalized_value: Mapped[str] = mapped_column(String(300))
    compare_key: Mapped[str | None] = mapped_column(String(200), nullable=True)
    context: Mapped[dict] = mapped_column(JSON, default=dict)
    excerpt: Mapped[str] = mapped_column(Text)
    sentence_index: Mapped[int] = mapped_column(Integer)
    char_start: Mapped[int] = mapped_column(Integer)
    char_end: Mapped[int] = mapped_column(Integer)
    confidence: Mapped[float] = mapped_column(Float, default=0.9)
    source: Mapped[str] = mapped_column(String(16), default="rules")  # rules | gemini


class Event(Base):
    __tablename__ = "events"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    investigation_id: Mapped[str] = mapped_column(ForeignKey("investigations.id", ondelete="CASCADE"), index=True)
    statement_id: Mapped[str] = mapped_column(ForeignKey("statements.id", ondelete="CASCADE"), index=True)
    witness_id: Mapped[str] = mapped_column(String(32))
    action: Mapped[str] = mapped_column(String(50))
    entity: Mapped[str] = mapped_column(String(100))
    event_key: Mapped[str] = mapped_column(String(150))
    description: Mapped[str] = mapped_column(String(300))
    time: Mapped[str | None] = mapped_column(String(8), nullable=True)
    date: Mapped[str | None] = mapped_column(String(16), nullable=True)
    location: Mapped[str | None] = mapped_column(String(200), nullable=True)
    sequence_index: Mapped[int] = mapped_column(Integer)
    is_self: Mapped[bool] = mapped_column(Boolean, default=False)
    negated: Mapped[bool] = mapped_column(Boolean, default=False)
    excerpt: Mapped[str] = mapped_column(Text)
    char_start: Mapped[int] = mapped_column(Integer)
    char_end: Mapped[int] = mapped_column(Integer)


class PotentialContradiction(Base):
    __tablename__ = "potential_contradictions"
    id: Mapped[str] = mapped_column(String(64), primary_key=True)  # deterministic -> review state survives re-analysis
    investigation_id: Mapped[str] = mapped_column(ForeignKey("investigations.id", ondelete="CASCADE"), index=True)
    code: Mapped[str] = mapped_column(String(16))  # human friendly F-01
    category: Mapped[str] = mapped_column(String(32))  # time|date|location|quantity|object|state|sequence|action|insufficient_context
    subject: Mapped[str] = mapped_column(String(200))
    attribute: Mapped[str] = mapped_column(String(100))
    witness_a_id: Mapped[str] = mapped_column(String(32))
    witness_b_id: Mapped[str] = mapped_column(String(32))
    statement_a_id: Mapped[str] = mapped_column(String(32))
    statement_b_id: Mapped[str] = mapped_column(String(32))
    value_a: Mapped[str] = mapped_column(String(300))
    value_b: Mapped[str] = mapped_column(String(300))
    excerpt_a: Mapped[str] = mapped_column(Text)
    excerpt_b: Mapped[str] = mapped_column(Text)
    spans_a: Mapped[list] = mapped_column(JSON, default=list)
    spans_b: Mapped[list] = mapped_column(JSON, default=list)
    fact_ids: Mapped[list] = mapped_column(JSON, default=list)
    event_ids: Mapped[list] = mapped_column(JSON, default=list)
    explanation: Mapped[str] = mapped_column(Text)
    caveat: Mapped[str] = mapped_column(Text, default="")
    confidence: Mapped[float] = mapped_column(Float)
    confidence_label: Mapped[str] = mapped_column(String(16))
    review_status: Mapped[str] = mapped_column(String(32), default="pending")  # pending|reviewed|resolved|needs_review
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)


class InvestigationNote(Base):
    __tablename__ = "investigation_notes"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    investigation_id: Mapped[str] = mapped_column(ForeignKey("investigations.id", ondelete="CASCADE"), index=True)
    finding_id: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)
    author: Mapped[str] = mapped_column(String(100), default="Investigator")
    text: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)


class AnalysisHistory(Base):
    __tablename__ = "analysis_history"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    investigation_id: Mapped[str] = mapped_column(ForeignKey("investigations.id", ondelete="CASCADE"), index=True)
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    completed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    duration_ms: Mapped[int] = mapped_column(Integer, default=0)
    provider: Mapped[str] = mapped_column(String(32), default="rules")
    status: Mapped[str] = mapped_column(String(16), default="running")  # running|completed|failed
    statements_count: Mapped[int] = mapped_column(Integer, default=0)
    facts_count: Mapped[int] = mapped_column(Integer, default=0)
    events_count: Mapped[int] = mapped_column(Integer, default=0)
    findings_count: Mapped[int] = mapped_column(Integer, default=0)
    message: Mapped[str] = mapped_column(Text, default="")
