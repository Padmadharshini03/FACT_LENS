"""Optional Gemini-based supplementary fact extraction.

The deterministic engine is always the source of truth for contradiction detection. When a Gemini
key is configured, the model proposes additional facts; each one is kept ONLY if its excerpt occurs
verbatim in the original statement (hallucination guard). Any API failure falls back silently to
rules-only analysis and is recorded in the analysis history.
"""
from __future__ import annotations

import json
import re

import httpx

from ..config import get_settings

PROMPT = """You extract facts from a fictional witness statement for a forensic analysis prototype.
Return ONLY a JSON array. Each item: {"category": one of [date,time,location,person,object,quantity,action],
"subject": short entity, "attribute": short attribute name, "value": the value as written,
"normalized_value": normalized value (times as HH:MM 24h, numbers as digits, lowercase text),
"excerpt": an EXACT substring copied from the statement that supports the fact}.
Never invent facts not literally present. Statement:
<<<
%s
>>>"""


class LLMError(RuntimeError):
    pass


def gemini_extract(text: str) -> list[dict]:
    s = get_settings()
    if not s.gemini_api_key:
        raise LLMError("Gemini API key not configured")
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{s.gemini_model}:generateContent"
    body = {
        "contents": [{"parts": [{"text": PROMPT % text}]}],
        "generationConfig": {"temperature": 0, "responseMimeType": "application/json"},
    }
    try:
        r = httpx.post(url, json=body, headers={"x-goog-api-key": s.gemini_api_key}, timeout=s.ai_timeout_seconds)
    except httpx.HTTPError as exc:
        raise LLMError(f"Gemini request failed: {exc.__class__.__name__}") from exc
    if r.status_code != 200:
        raise LLMError(f"Gemini returned HTTP {r.status_code}")
    try:
        raw = r.json()["candidates"][0]["content"]["parts"][0]["text"]
        raw = re.sub(r"^```(?:json)?|```$", "", raw.strip(), flags=re.M)
        items = json.loads(raw)
    except Exception as exc:
        raise LLMError("Gemini response was not valid JSON") from exc
    if not isinstance(items, list):
        raise LLMError("Gemini response was not a list")
    valid = []
    for it in items:
        if not isinstance(it, dict):
            continue
        ex = str(it.get("excerpt", "")).strip()
        if ex and ex in text and it.get("value"):
            valid.append(it)
    return valid
