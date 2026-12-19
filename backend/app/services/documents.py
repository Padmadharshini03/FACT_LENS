"""Document intake: TXT/PDF text extraction and validation. Returns text exactly as extracted."""
from __future__ import annotations

import hashlib
import io
import re

from pypdf import PdfReader

MIN_CHARS = 20
MAX_CHARS = 50_000


class DocumentError(ValueError):
    pass


def extract_text(filename: str, data: bytes) -> tuple[str, str]:
    name = (filename or "").lower()
    if name.endswith(".txt"):
        for enc in ("utf-8-sig", "utf-16", "latin-1"):
            try:
                return data.decode(enc), "txt"
            except UnicodeDecodeError:
                continue
        raise DocumentError("Could not decode the text file. Please save it as UTF-8.")
    if name.endswith(".pdf"):
        if not data.startswith(b"%PDF"):
            raise DocumentError("The file does not look like a valid PDF.")
        try:
            reader = PdfReader(io.BytesIO(data))
            if reader.is_encrypted:
                raise DocumentError("Encrypted PDFs are not supported.")
            text = "\n".join((p.extract_text() or "") for p in reader.pages)
        except DocumentError:
            raise
        except Exception as exc:  # pypdf raises many types
            raise DocumentError(f"Could not read PDF: {exc}") from exc
        # join hard-wrapped lines inside paragraphs, keep paragraph breaks
        text = re.sub(r"(?<![.\n])\n(?!\n)", " ", text)
        if not text.strip():
            raise DocumentError("No extractable text found in the PDF (scanned images are not supported in this prototype).")
        return text, "pdf"
    raise DocumentError("Unsupported file type. Upload a .txt or .pdf file.")


def validate_statement(text: str) -> str:
    """Validate without altering content (only outer whitespace is trimmed)."""
    if text is None or not text.strip():
        raise DocumentError("Statement is empty.")
    cleaned = text.strip()
    if len(cleaned) < MIN_CHARS:
        raise DocumentError(f"Statement is too short (minimum {MIN_CHARS} characters).")
    if len(cleaned) > MAX_CHARS:
        raise DocumentError(f"Statement is too long (maximum {MAX_CHARS:,} characters).")
    if not re.search(r"[A-Za-z]{3,}", cleaned):
        raise DocumentError("Statement does not contain readable text.")
    return cleaned


def content_hash(text: str) -> str:
    norm = re.sub(r"\s+", " ", text.strip().lower())
    return hashlib.sha256(norm.encode()).hexdigest()
