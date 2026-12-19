from pydantic import BaseModel, Field, field_validator

REVIEW_STATUSES = {"pending", "reviewed", "resolved", "needs_review"}


class InvestigationIn(BaseModel):
    title: str = Field(min_length=3, max_length=200)
    description: str = Field(default="", max_length=5000)
    incident_date: str | None = Field(default=None, max_length=32)
    location: str | None = Field(default=None, max_length=200)

    @field_validator("title")
    @classmethod
    def strip_title(cls, v: str) -> str:
        v = v.strip()
        if len(v) < 3:
            raise ValueError("Title must be at least 3 characters")
        return v


class InvestigationUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=3, max_length=200)
    description: str | None = Field(default=None, max_length=5000)
    incident_date: str | None = Field(default=None, max_length=32)
    location: str | None = Field(default=None, max_length=200)


class StatementIn(BaseModel):
    witness_label: str = Field(min_length=1, max_length=100)
    witness_role: str = Field(default="", max_length=100)
    text: str


class FindingUpdate(BaseModel):
    review_status: str

    @field_validator("review_status")
    @classmethod
    def valid(cls, v: str) -> str:
        if v not in REVIEW_STATUSES:
            raise ValueError(f"review_status must be one of {sorted(REVIEW_STATUSES)}")
        return v


class NoteIn(BaseModel):
    text: str = Field(min_length=1, max_length=5000)
    author: str = Field(default="Investigator", max_length=100)
    finding_id: str | None = None
