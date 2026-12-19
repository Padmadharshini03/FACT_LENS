"""Deterministic NLP fact extraction.

Every fact carries the exact sentence it came from plus character offsets into the ORIGINAL text.
Nothing is inferred that is not literally present in the statement.
"""
from __future__ import annotations

import re
from dataclasses import dataclass, field

from .normalize import (
    APPROX_RE, COLOURS, COMMON_LOCATION_RE, COUNT_NOUNS, ENTITY_NOUNS, NEGATION_RE, NUMBER_RE,
    PROPER_LOCATION_RE, STOP_PREFIXES, canon_colour, find_dates, find_times, fmt_time_12, parse_number, singular,
)


@dataclass
class Sentence:
    index: int
    text: str
    start: int
    end: int


@dataclass
class Fact:
    category: str
    attribute: str
    subject: str
    value: str
    normalized_value: str
    compare_key: str | None
    sentence: Sentence
    span: tuple[int, int]  # absolute offsets of the specific value mention
    context: dict = field(default_factory=dict)
    confidence: float = 0.9
    source: str = "rules"

    @property
    def excerpt(self) -> str:
        return self.sentence.text


@dataclass
class EventRec:
    action: str
    entity: str
    entity_phrase: str
    event_key: str
    description: str
    sentence: Sentence
    span: tuple[int, int]
    is_self: bool = False
    negated: bool = False
    time: str | None = None
    time_approx: bool = False
    time_span: tuple[int, int] | None = None
    date: str | None = None
    location: str | None = None
    sequence_index: int = 0


@dataclass
class Extraction:
    sentences: list[Sentence]
    facts: list[Fact]
    events: list[EventRec]


# ----------------------------------------------------------------------------- sentences
_ABBREV = {"mr", "mrs", "ms", "dr", "st", "no", "vs", "approx", "e.g", "i.e"}


def split_sentences(text: str) -> list[Sentence]:
    sentences: list[Sentence] = []
    start = 0
    for m in re.finditer(r"[.!?]+[\"')\]]*(\s+|$)", text):
        end = m.end()
        prev_word = re.findall(r"([A-Za-z.]+)$", text[start:m.start()])
        nxt = text[end:end + 1]
        if prev_word and prev_word[0].lower().rstrip(".") in _ABBREV:
            continue
        if nxt and not (nxt.isupper() or nxt.isdigit() or nxt in "\"'("):
            continue
        _push(sentences, text, start, end)
        start = end
    if start < len(text):
        _push(sentences, text, start, len(text))
    return sentences


def _push(out: list[Sentence], text: str, s: int, e: int) -> None:
    raw = text[s:e]
    lead = len(raw) - len(raw.lstrip())
    seg = raw.strip()
    if seg:
        out.append(Sentence(len(out), seg, s + lead, s + lead + len(seg)))


# ----------------------------------------------------------------------------- tokens
_TOKEN_RE = re.compile(r"[A-Za-z][A-Za-z'\-]*|\d+(?::\d+)?|[,;:]")
_BOUNDARY = {
    ",", ";", ":", "at", "to", "from", "out", "of", "into", "in", "on", "near", "when", "while", "and", "but",
    "after", "before", "then", "with", "by", "through", "inside", "outside", "that", "which", "who", "toward", "towards",
}
_DETERMINERS = {"the", "a", "an", "this", "that", "my", "his", "her", "their", "our", "its", "some", "same"}
_BE = {"was", "were", "is", "are", "being", "been", "got", "be"}
_PRONOUN_SELF = {"i", "we"}
_PRONOUN_OTHER = {"he", "she", "they", "someone", "somebody"}


def _tokens(s: str) -> list[tuple[str, int, int]]:
    return [(m.group(0), m.start(), m.end()) for m in _TOKEN_RE.finditer(s)]


def _noun_phrase(tokens: list[tuple[str, int, int]], head_idx: int) -> str:
    """Head noun plus preceding modifiers (colours/adjectives), stopping at determiners/numbers."""
    words = [tokens[head_idx][0]]
    j = head_idx - 1
    while j >= 0 and len(words) < 4:
        w = tokens[j][0]
        lw = w.lower()
        if lw in _DETERMINERS or lw in _BOUNDARY or lw in _BE or parse_number(lw) is not None or lw in {"saw", "noticed", "observed", "wearing"}:
            break
        if lw in _PRONOUN_SELF or lw in _PRONOUN_OTHER or not w.isalpha():
            break
        words.insert(0, lw)
        j -= 1
    return " ".join(words).lower()


# ----------------------------------------------------------------------------- actions
# (canonical action, regex, role used for the event key, past-tense label)
ACTIONS: list[tuple[str, re.Pattern, str, str]] = [
    ("switch_off", re.compile(r"\b(switched|switching|turned|turning|powered|powering|shut|shutting)\s+(?:(?:it|the\s+\w+)\s+)?(off|down)\b", re.I), "object", "switched off"),
    ("switch_on", re.compile(r"\b(switched|switching|turned|turning|powered|powering)\s+(?:(?:it|the\s+\w+)\s+)?on\b", re.I), "object", "switched on"),
    ("start_shift", re.compile(r"\b(started|began|start|begin)\s+(?:my|his|her|their|the)\s+shift\b", re.I), "subject", "started shift"),
    ("end_shift", re.compile(r"\b(completed|finished|ended|complete|finish|end)\s+(?:my|his|her|their|the)\s+shift\b", re.I), "subject", "completed shift"),
    ("enter", re.compile(r"\b(enter|enters|entered|entering|drove into|came into|walked into|pulled into|came in)\b", re.I), "subject", "entered"),
    ("exit", re.compile(r"\b(exit|exits|exited|exiting|drove out|drove away|walked out|drove off)\b", re.I), "subject", "exited"),
    ("leave", re.compile(r"\b(left|leaves|leaving|departed|leave)\b(?!\s+(?:side|hand|corner))", re.I), "subject", "left"),
    ("arrive", re.compile(r"\b(arrive|arrived|arrives|arriving)\b", re.I), "subject", "arrived"),
    ("carry_out", re.compile(r"\b(carried|carrying|carries|carry|removed|removing|stole|stolen|took|taken)\b", re.I), "object", "carried out"),
    ("open", re.compile(r"\b(opened|opening|opens|open)\b", re.I), "object", "opened"),
    ("close", re.compile(r"\b(closed|closing|closes|close)\b(?!\s+to\b)", re.I), "object", "closed"),
    ("call", re.compile(r"\b(called|phoned|rang)\b(?!\s+(?:out|it))", re.I), "subject", "called"),
    ("flee", re.compile(r"\b(fled|ran away|ran off)\b", re.I), "subject", "fled"),
]
_STATE_ADJ = {"open", "closed"}


def _find_entity_backward(tokens, end_idx: int, actors_only: bool) -> int | None:
    for j in range(end_idx, -1, -1):
        w = singular(tokens[j][0])
        if w in ENTITY_NOUNS and (not actors_only or ENTITY_NOUNS[w][1]):
            return j
    return None


def _phrase_back(tokens, end_idx: int) -> int | None:
    """Last entity noun in the noun phrase immediately before end_idx (stops at boundaries)."""
    best = None
    j = end_idx
    while j >= 0:
        lw = tokens[j][0].lower()
        if lw in _BOUNDARY:
            break
        if singular(lw) in ENTITY_NOUNS and best is None:
            best = j
        j -= 1
    return best


def _phrase_forward(tokens, start_idx: int) -> int | None:
    best = None
    j = start_idx
    while j < len(tokens):
        lw = tokens[j][0].lower()
        if lw in _BOUNDARY and best is not None:
            break
        if lw in _BOUNDARY and j > start_idx + 1:
            break
        if singular(lw) in ENTITY_NOUNS:
            best = j
        j += 1
    return best


def _extract_events(sent: Sentence) -> list[EventRec]:
    tokens = _tokens(sent.text)
    events: list[EventRec] = []
    taken: list[tuple[int, int]] = []
    for action, rx, role, label in ACTIONS:
        for m in rx.finditer(sent.text):
            if any(not (m.end() <= a or m.start() >= b) for a, b in taken):
                continue
            vi = next((i for i, t in enumerate(tokens) if t[1] >= m.start()), None)
            if vi is None:
                continue
            prev = tokens[vi - 1][0].lower() if vi > 0 else ""
            prev2 = tokens[vi - 2][0].lower() if vi > 1 else ""
            verb = m.group(1).lower()
            # "was open"/"was closed" describes a state, not an action
            if action in ("open", "close") and verb in _STATE_ADJ and (prev in _BE | {"remained", "stayed", "still", "wide"} or prev2 in _BE):
                continue
            if action == "open" and verb == "open" and prev not in {"to", "did", "not", "could", "would", "will", "please"}:
                continue
            passive = prev in _BE or prev2 in _BE and prev in {"already", "then", "just"}
            vend = next((i for i, t in enumerate(tokens) if t[1] >= m.end()), len(tokens))

            ent_idx = None
            is_self = False
            if role == "subject":
                ent_idx = _find_entity_backward(tokens, vi - 1, actors_only=True)
                # A first-person pronoun closer to the verb than any actor means the witness is the actor
                pron = next((j for j in range(vi - 1, -1, -1) if tokens[j][0].lower() in _PRONOUN_SELF | _PRONOUN_OTHER), None)
                if pron is not None and (ent_idx is None or pron > ent_idx):
                    if tokens[pron][0].lower() in _PRONOUN_SELF:
                        is_self = True
                    ent_idx = None
            else:
                if passive:
                    be_idx = vi - 1 if prev in _BE else vi - 2
                    ent_idx = _phrase_back(tokens, be_idx - 1)
                else:
                    # object may sit inside the match ("switched the equipment off") or after it
                    inner = [i for i in range(vi, vend) if singular(tokens[i][0]) in ENTITY_NOUNS]
                    ent_idx = inner[-1] if inner else _phrase_forward(tokens, vend)

            if is_self:
                entity, phrase = "self", "witness (self)"
            elif ent_idx is not None:
                entity = ENTITY_NOUNS[singular(tokens[ent_idx][0])][0]
                phrase = _noun_phrase(tokens, ent_idx)
            else:
                entity, phrase = "unspecified", "unspecified actor"

            lookback = " ".join(t[0] for t in tokens[max(0, vi - 4):vi])
            negated = bool(NEGATION_RE.search(lookback))
            loc = _first_location(sent.text, after=m.start() if role == "subject" else 0)
            desc = f"{phrase} {label}"
            if loc and action in ("enter", "exit", "leave", "arrive", "carry_out"):
                desc += f" ({loc})"
            if is_self:
                desc = f"Witness {label}" + (f" ({loc})" if loc else "")
            key = f"self:{action}" if is_self else f"{action}:{entity}"
            taken.append((m.start(), m.end()))
            events.append(EventRec(
                action=action, entity=entity, entity_phrase=phrase, event_key=key, description=desc,
                sentence=sent, span=(sent.start + m.start(), sent.start + m.end()), is_self=is_self,
                negated=negated, location=loc,
            ))
    events.sort(key=lambda e: e.span[0])
    return events


def _first_location(text: str, after: int = 0) -> str | None:
    cands = []
    for m in PROPER_LOCATION_RE.finditer(text):
        name = m.group(1)
        words = name.split()
        while words and words[0] in STOP_PREFIXES:
            words = words[1:]
        if len(words) >= 2:
            cands.append((m.start(), " ".join(words)))
    for m in COMMON_LOCATION_RE.finditer(text):
        cands.append((m.start(1), m.group(1).lower()))
    if not cands:
        return None
    cands.sort()
    later = [c for c in cands if c[0] >= after]
    return (later or cands)[0][1]


# ----------------------------------------------------------------------------- main
_STATE_RE = re.compile(
    r"\b((?:[a-z]+\s+)?(door|doors|gate|window|panel|shutter|lock|alarm|lights?))\s+(?:was|were|is|are|remained|stayed)\s+"
    r"(?:still\s+|already\s+|fully\s+|wide\s+|partly\s+|partially\s+)?(open|closed|shut|locked|unlocked|ajar|on|off|ringing|silent)\b",
    re.I,
)
_STATE_CANON = {"shut": "closed", "ajar": "open (ajar)"}
_QTY_RE = re.compile(rf"(?<![:\d]){NUMBER_RE}\s+(?:([a-z]+)\s+)?([a-z]+)\b", re.I)
_REF_EVENT_RE = re.compile(r"\b(?:when|as|after|before|while)\s+the\s+([a-z]+(?:\s+[a-z]+)?)\s+(arrived|entered|left|came|drove|was)\b", re.I)


def extract_statement(text: str) -> Extraction:
    sentences = split_sentences(text)
    facts: list[Fact] = []
    events: list[EventRec] = []
    statement_dates: list[str] = []

    for sent in sentences:
        s = sent.text
        abs_ = lambda a, b: (sent.start + a, sent.start + b)  # noqa: E731
        tokens = _tokens(s)

        # Dates
        for a, b, raw, norm in find_dates(s):
            statement_dates.append(norm)
            facts.append(Fact("date", "date", "incident", raw, norm, "date:incident", sent, abs_(a, b)))

        # Events / actions
        sent_events = _extract_events(sent)
        times = find_times(s)
        approx = bool(APPROX_RE.search(s))
        # attach each time to the closest event in the sentence
        for a, b, raw, norm in times:
            target = None
            if sent_events:
                target = min(sent_events, key=lambda e: abs((e.span[0] - sent.start) - a))
                if target.time is None:
                    target.time, target.time_span, target.time_approx = norm, abs_(a, b), approx
            key = None
            subject = "statement"
            ctx: dict = {"approximate": approx}
            if target is not None:
                subject = target.description
                ctx["event"] = target.event_key
                if not target.is_self and target.entity != "unspecified":
                    key = f"time:{target.event_key}"
            facts.append(Fact("time", "time", subject, raw, norm, key, sent, abs_(a, b), ctx,
                              confidence=0.95 if not approx else 0.7))
        for ev in sent_events:
            if statement_dates:
                ev.date = statement_dates[-1]
            facts.append(Fact(
                "action", "action", ev.entity_phrase, ev.description,
                "negated" if ev.negated else "affirmed",
                None if ev.is_self or ev.entity == "unspecified" else f"action:{ev.event_key}",
                sent, ev.span, {"event": ev.event_key, "action": ev.action, "self": ev.is_self},
                confidence=0.85,
            ))
        events.extend(sent_events)

        # Locations
        seen_loc = set()
        for m in PROPER_LOCATION_RE.finditer(s):
            words = m.group(1).split()
            off = 0
            while words and words[0] in STOP_PREFIXES:
                off += len(words[0]) + 1
                words = words[1:]
            if len(words) < 2:
                continue
            name = " ".join(words)
            seen_loc.add(name.lower())
            facts.append(Fact("location", "location", "named place", name, name.lower(), None, sent,
                              abs_(m.start(1) + off, m.end(1)), {"proper": True}))
        for m in COMMON_LOCATION_RE.finditer(s):
            name = m.group(1).lower()
            if name in seen_loc:
                continue
            seen_loc.add(name)
            facts.append(Fact("location", "location", "place", m.group(1), name, None, sent, abs_(m.start(1), m.end(1)),
                              {"proper": False}, confidence=0.8))

        # Object descriptions (colours)
        for i, (w, a, b) in enumerate(tokens):
            lw = w.lower()
            if lw not in COLOURS or lw in {"dark", "light"}:
                continue  # "dark"/"light" are only used as modifiers of a base colour
            colour = lw
            start_tok = i
            if i > 0 and tokens[i - 1][0].lower() in {"dark", "light"}:
                colour = f"{tokens[i - 1][0].lower()} {lw}"
                start_tok = i - 1
            for j in range(i + 1, min(i + 4, len(tokens))):
                nw = singular(tokens[j][0])
                if tokens[j][0].lower() in _BOUNDARY:
                    break
                if nw in ENTITY_NOUNS:
                    cat, is_actor = ENTITY_NOUNS[nw]
                    phrase = " ".join(t[0].lower() for t in tokens[start_tok:j + 1])
                    ctx: dict = {"noun": nw}
                    conf = 0.9
                    if not is_actor:
                        wearer = _find_entity_backward(tokens, start_tok - 1, actors_only=True)
                        if wearer is not None:
                            ctx["associated_with"] = ENTITY_NOUNS[singular(tokens[wearer][0])][0]
                    facts.append(Fact("object", "colour", cat, phrase, canon_colour(colour), f"colour:{cat}", sent,
                                      abs_(tokens[start_tok][1], tokens[j][2]), ctx, confidence=conf))
                    break

        # Quantities
        for m in _QTY_RE.finditer(s):
            num = parse_number(m.group(1))
            noun = (m.group(3) or "").lower()
            if num is None:
                continue
            if noun not in COUNT_NOUNS:
                if m.group(2) and m.group(2).lower() in COUNT_NOUNS:
                    noun = m.group(2).lower()
                else:
                    continue
            key = COUNT_NOUNS[noun]
            q_end = m.end(3) if noun == (m.group(3) or "").lower() else m.end(2)
            ctx = {}
            loc = _first_location(s, after=m.end())
            if loc:
                ctx["location"] = loc
            container = None
            for (w, a, b) in tokens:
                nw = singular(w)
                if a < m.start() or a > m.end():
                    if nw in ENTITY_NOUNS and ENTITY_NOUNS[nw][0] == "vehicle" and key != "vehicle":
                        container = "vehicle"
            if container and re.search(r"\b(inside|in|contained|within|aboard)\b", s, re.I):
                ctx["container"] = container
            facts.append(Fact("quantity", "count", key, s[m.start():q_end], str(num), f"count:{key}", sent,
                              abs_(m.start(), q_end), ctx, confidence=0.9))

        # States (door open/closed...)
        for m in _STATE_RE.finditer(s):
            ent_word = m.group(2).lower().rstrip("s") if m.group(2).lower() != "lights" else "light"
            cat = ENTITY_NOUNS.get(ent_word, (ent_word, False))[0]
            state = _STATE_CANON.get(m.group(3).lower(), m.group(3).lower())
            ctx = {"phrase": m.group(1).lower()}
            ref = _REF_EVENT_RE.search(s, m.end())
            if ref:
                ref_noun = singular(ref.group(1).split()[-1])
                ref_cat = ENTITY_NOUNS.get(ref_noun, (ref_noun, True))[0]
                verb = ref.group(2).lower()
                ref_action = {"arrived": "arrive", "entered": "enter", "left": "leave", "came": "arrive", "drove": "arrive", "was": "arrive"}[verb]
                ctx["reference_event"] = f"{ref_action}:{ref_cat}"
                ctx["reference_text"] = ref.group(0)
            facts.append(Fact("state", "status", cat, m.group(0), state, f"state:{cat}", sent,
                              abs_(m.start(), m.end()), ctx, confidence=0.9))

        # People / entities mentioned
        for i, (w, a, b) in enumerate(tokens):
            nw = singular(w)
            if nw in ENTITY_NOUNS and ENTITY_NOUNS[nw][1] and ENTITY_NOUNS[nw][0] not in ("vehicle", "motorcycle", "bus"):
                phrase = _noun_phrase(tokens, i)
                facts.append(Fact("person", "entity", ENTITY_NOUNS[nw][0], phrase, phrase, None, sent, abs_(a, b),
                                  confidence=0.8))

    for idx, ev in enumerate(events):
        ev.sequence_index = idx
        if ev.date is None and statement_dates:
            ev.date = statement_dates[0]
    return Extraction(sentences, facts, events)


def describe_time(t: str | None) -> str:
    return fmt_time_12(t) if t else "time not stated"
