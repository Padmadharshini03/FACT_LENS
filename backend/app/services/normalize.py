"""Normalization helpers: times, dates, numbers, colours and entity vocabularies.

Equivalent surface forms ("8 PM", "8:00 p.m.", "20:00") collapse to one canonical value so the
comparison engine never flags wording differences as contradictions.
"""
from __future__ import annotations

import re

NUMBER_WORDS = {
    "zero": 0, "one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6, "seven": 7,
    "eight": 8, "nine": 9, "ten": 10, "eleven": 11, "twelve": 12, "thirteen": 13, "fourteen": 14,
    "fifteen": 15, "sixteen": 16, "seventeen": 17, "eighteen": 18, "nineteen": 19, "twenty": 20,
    "a couple of": 2, "a pair of": 2, "a dozen": 12, "dozen": 12, "single": 1, "both": 2,
}
NUMBER_RE = r"(\d+|zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|a couple of|a pair of|a dozen)"

MONTHS = {
    "january": 1, "february": 2, "march": 3, "april": 4, "may": 5, "june": 6, "july": 7,
    "august": 8, "september": 9, "october": 10, "november": 11, "december": 12,
    "jan": 1, "feb": 2, "mar": 3, "apr": 4, "jun": 6, "jul": 7, "aug": 8, "sep": 9, "sept": 9,
    "oct": 10, "nov": 11, "dec": 12,
}
MONTH_RE = r"(January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\.?"

COLOURS = {
    "red", "blue", "green", "black", "white", "grey", "gray", "silver", "yellow", "orange",
    "brown", "purple", "pink", "maroon", "navy", "beige", "gold", "dark", "light",
}
COLOUR_CANON = {"gray": "grey"}

# noun -> (category, is_actor). Category is the comparison key: paraphrases share a category.
ENTITY_NOUNS: dict[str, tuple[str, bool]] = {
    "van": ("vehicle", True), "car": ("vehicle", True), "truck": ("vehicle", True), "lorry": ("vehicle", True),
    "vehicle": ("vehicle", True), "suv": ("vehicle", True), "sedan": ("vehicle", True), "motorcycle": ("motorcycle", True),
    "bike": ("motorcycle", True), "scooter": ("motorcycle", True), "bus": ("bus", True),
    "person": ("person", True), "man": ("person", True), "woman": ("person", True), "individual": ("person", True),
    "suspect": ("person", True), "stranger": ("person", True), "visitor": ("person", True),
    "technician": ("technician", True), "guard": ("guard", True), "driver": ("driver", True),
    "employee": ("employee", True), "worker": ("employee", True), "intruder": ("person", True),
    "equipment": ("equipment", False), "machine": ("equipment", False), "device": ("equipment", False),
    "panel": ("panel", False), "door": ("door", False), "window": ("window", False), "gate": ("gate", False),
    "shutter": ("door", False), "laptop": ("laptop", False), "laptops": ("laptop", False), "computer": ("computer", False),
    "box": ("box", False), "boxes": ("box", False), "bag": ("bag", False), "backpack": ("bag", False),
    "jacket": ("jacket", False), "coat": ("jacket", False), "hoodie": ("hoodie", False), "shirt": ("shirt", False),
    "cap": ("cap", False), "hat": ("hat", False), "helmet": ("helmet", False), "phone": ("phone", False),
    "alarm": ("alarm", False), "light": ("light", False), "lights": ("light", False),
}

# Plural / collective nouns used for counting -> canonical count key
COUNT_NOUNS: dict[str, str] = {
    "people": "people", "persons": "people", "person": "people", "individuals": "people", "individual": "people",
    "men": "people", "women": "people", "figures": "people", "occupants": "people", "passengers": "people",
    "laptops": "laptop", "laptop": "laptop", "computers": "computer", "computer": "computer",
    "boxes": "box", "box": "box", "bags": "bag", "bag": "bag", "vehicles": "vehicle", "cars": "vehicle",
    "vans": "vehicle", "trucks": "vehicle", "shots": "shot", "gunshots": "shot", "phones": "phone",
    "cartons": "box", "crates": "box", "guards": "guard", "workers": "employee", "employees": "employee",
    "monitors": "monitor", "devices": "equipment", "keys": "key", "items": "item",
}

LOCATION_SUFFIXES = (
    "Warehouse|Office|Area|Lab|Laboratory|Park|Street|Road|Avenue|Building|Station|Mall|Hospital|Store|"
    "Center|Centre|Hall|Plaza|Market|Bank|Hotel|School|College|Campus|Tower|Garage|Lane|Square|Depot|Factory"
)
PROPER_LOCATION_RE = re.compile(rf"\b((?:[A-Z][a-zA-Z]+\s+){{1,3}}(?:{LOCATION_SUFFIXES}))\b")
COMMON_LOCATION_RE = re.compile(
    r"\b(?:near|in|at|into|from|out of|inside|outside|by|beside|behind|towards?|through|enter(?:ed|ing|s)?|left)\s+(?:the|a|an|my|our)\s+"
    r"((?:[a-z]+\s+)?(?:area|room|gate|cabin|entrance|exit|office|warehouse|lot|building|corridor|hallway|lobby|lab|"
    r"laboratory|garage|basement|reception|car park|parking area|bay|dock|yard|street|road|kitchen|desk|depot|site|shop|store|house|apartment|park|lot|stairwell|elevator|platform))\b"
)

STOP_PREFIXES = {"At", "On", "In", "The", "A", "An", "I", "We", "Then", "When", "After", "Before", "Around", "About"}

APPROX_RE = re.compile(r"\b(around|about|approximately|approx\.?|roughly|nearly|almost|circa|~|sometime|or so)\b", re.I)
NEGATION_RE = re.compile(r"\b(not|never|no|didn't|did not|wasn't|weren't|hadn't|couldn't|n't)\b", re.I)


def parse_number(token: str) -> int | None:
    t = token.lower().strip()
    if t.isdigit():
        return int(t)
    return NUMBER_WORDS.get(t)


TIME_12H_RE = re.compile(r"\b(\d{1,2})(?:[:.](\d{2}))?\s*(a\.?\s?m\.?|p\.?\s?m\.?)(?![a-z])", re.I)
TIME_24H_RE = re.compile(r"\b([01]?\d|2[0-3]):([0-5]\d)\b(?!\s*(?:a\.?m|p\.?m))", re.I)
TIME_WORD_RE = re.compile(r"\b(noon|midday|midnight)\b", re.I)
TIME_OCLOCK_RE = re.compile(r"\b(\d{1,2}|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)\s+o'?clock\b", re.I)


def find_times(text: str) -> list[tuple[int, int, str, str]]:
    """Return (start, end, raw, HH:MM) for each time mention."""
    found: list[tuple[int, int, str, str]] = []
    taken: list[tuple[int, int]] = []

    def free(s: int, e: int) -> bool:
        return all(e <= a or s >= b for a, b in taken)

    for m in TIME_12H_RE.finditer(text):
        h = int(m.group(1)); mi = int(m.group(2) or 0)
        if not (1 <= h <= 12 and 0 <= mi < 60):
            continue
        pm = m.group(3).lower().startswith("p")
        h24 = (h % 12) + (12 if pm else 0)
        found.append((m.start(), m.end(), m.group(0), f"{h24:02d}:{mi:02d}")); taken.append((m.start(), m.end()))
    for m in TIME_24H_RE.finditer(text):
        if free(m.start(), m.end()):
            found.append((m.start(), m.end(), m.group(0), f"{int(m.group(1)):02d}:{m.group(2)}")); taken.append((m.start(), m.end()))
    for m in TIME_WORD_RE.finditer(text):
        if free(m.start(), m.end()):
            v = "00:00" if m.group(1).lower() == "midnight" else "12:00"
            found.append((m.start(), m.end(), m.group(0), v)); taken.append((m.start(), m.end()))
    for m in TIME_OCLOCK_RE.finditer(text):
        if free(m.start(), m.end()):
            n = parse_number(m.group(1)) or 0
            found.append((m.start(), m.end(), m.group(0), f"{n:02d}:00 (ambiguous am/pm)")); taken.append((m.start(), m.end()))
    return sorted(found)


DATE_DMY_RE = re.compile(rf"\b(\d{{1,2}})(?:st|nd|rd|th)?\s+(?:of\s+)?{MONTH_RE}\s*,?\s*(\d{{4}})?\b", re.I)
DATE_MDY_RE = re.compile(rf"\b{MONTH_RE}\s+(\d{{1,2}})(?:st|nd|rd|th)?\s*,?\s*(\d{{4}})?\b", re.I)
DATE_ISO_RE = re.compile(r"\b(\d{4})-(\d{2})-(\d{2})\b")
DATE_NUM_RE = re.compile(r"\b(\d{1,2})/(\d{1,2})/(\d{4})\b")  # interpreted as DD/MM/YYYY


def _fmt_date(y: str | None, mo: int, d: int) -> str:
    return f"{y}-{mo:02d}-{d:02d}" if y else f"--{mo:02d}-{d:02d}"


def find_dates(text: str) -> list[tuple[int, int, str, str]]:
    found = []
    taken: list[tuple[int, int]] = []
    for rx, kind in ((DATE_ISO_RE, "iso"), (DATE_DMY_RE, "dmy"), (DATE_MDY_RE, "mdy"), (DATE_NUM_RE, "num")):
        for m in rx.finditer(text):
            if any(not (m.end() <= a or m.start() >= b) for a, b in taken):
                continue
            try:
                if kind == "iso":
                    v = _fmt_date(m.group(1), int(m.group(2)), int(m.group(3)))
                elif kind == "dmy":
                    v = _fmt_date(m.group(3), MONTHS[m.group(2).lower().rstrip(".")], int(m.group(1)))
                elif kind == "mdy":
                    v = _fmt_date(m.group(3), MONTHS[m.group(1).lower().rstrip(".")], int(m.group(2)))
                else:
                    v = _fmt_date(m.group(3), int(m.group(2)), int(m.group(1)))
            except (KeyError, ValueError):
                continue
            found.append((m.start(), m.end(), m.group(0), v)); taken.append((m.start(), m.end()))
    return sorted(found)


def dates_compatible(a: str, b: str) -> bool:
    """'--12-18' (no year) is compatible with '2026-12-18'."""
    if a == b:
        return True
    if a.startswith("--") or b.startswith("--"):
        return a[-5:] == b[-5:]
    return False


def time_to_minutes(t: str) -> int | None:
    m = re.match(r"(\d{2}):(\d{2})", t)
    return int(m.group(1)) * 60 + int(m.group(2)) if m else None


def fmt_time_12(t: str) -> str:
    mins = time_to_minutes(t)
    if mins is None:
        return t
    h, m = divmod(mins, 60)
    suffix = "AM" if h < 12 else "PM"
    return f"{(h % 12) or 12}:{m:02d} {suffix}"


def canon_colour(c: str) -> str:
    c = c.lower()
    return COLOUR_CANON.get(c, c)


def singular(word: str) -> str:
    w = word.lower()
    if w in ENTITY_NOUNS:
        return w
    if w.endswith("es") and w[:-2] in ENTITY_NOUNS:
        return w[:-2]
    if w.endswith("s") and w[:-1] in ENTITY_NOUNS:
        return w[:-1]
    return w
