"""Context-aware comparison engine.

Facts are compared only when they share a compare key (same attribute of the same event/entity)
AND their surrounding context is compatible. Missing information is never treated as a conflict,
and when two facts cannot be tied to the same event/entity the engine reports "insufficient
context" instead of forcing a contradiction. Confidence expresses how sure the engine is that the
two facts describe the same thing and genuinely differ — never the likelihood that anyone is lying.
"""
from __future__ import annotations

import hashlib
from dataclasses import dataclass, field
from itertools import combinations

from .extraction import EventRec, Extraction, Fact
from .normalize import dates_compatible, fmt_time_12, time_to_minutes


@dataclass
class Bundle:
    statement_id: str
    witness_id: str
    witness_label: str
    text: str
    extraction: Extraction


@dataclass
class Finding:
    id: str
    category: str
    subject: str
    attribute: str
    a: Bundle
    b: Bundle
    value_a: str
    value_b: str
    facts_a: list[Fact]
    facts_b: list[Fact]
    explanation: str
    caveat: str
    confidence: float
    events_a: list[EventRec] = field(default_factory=list)
    events_b: list[EventRec] = field(default_factory=list)

    @property
    def confidence_label(self) -> str:
        return "High" if self.confidence >= 0.75 else "Medium" if self.confidence >= 0.5 else "Low"


ENTITY_LABEL = {
    "vehicle": "vehicle", "person": "person", "jacket": "jacket", "laptop": "laptops", "people": "people",
    "door": "door", "equipment": "equipment", "panel": "equipment panel",
}
ACTION_LABEL = {
    "enter": "entry", "exit": "exit", "leave": "departure", "arrive": "arrival", "carry_out": "removal",
    "switch_off": "switch-off", "switch_on": "switch-on", "open": "opening", "close": "closing",
    "call": "call", "flee": "flight", "start_shift": "shift start", "end_shift": "shift end",
}


def _event_label(event_key: str) -> str:
    action, _, entity = event_key.partition(":")
    return f"{ENTITY_LABEL.get(entity, entity)} {ACTION_LABEL.get(action, action)}"


def _fid(case_id: str, category: str, key: str, a: Bundle, b: Bundle) -> str:
    raw = f"{case_id}|{category}|{key}|{a.statement_id}|{b.statement_id}"
    return hashlib.sha1(raw.encode()).hexdigest()[:16]


def _by_key(ex: Extraction) -> dict[str, list[Fact]]:
    out: dict[str, list[Fact]] = {}
    for f in ex.facts:
        if f.compare_key:
            out.setdefault(f.compare_key, []).append(f)
    return out


def _events_for(ex: Extraction, key: str) -> list[EventRec]:
    return [e for e in ex.events if e.event_key == key]


def _minutes_apart(a: str, b: str) -> int | None:
    ma, mb = time_to_minutes(a), time_to_minutes(b)
    return None if ma is None or mb is None else abs(ma - mb)


def _human_gap(m: int) -> str:
    h, mm = divmod(m, 60)
    if h and mm:
        return f"{h} h {mm} min"
    return f"{h} hour{'s' if h != 1 else ''}" if h else f"{mm} minutes"


def compare(case_id: str, bundles: list[Bundle]) -> list[Finding]:
    findings: list[Finding] = []
    keyed = {b.statement_id: _by_key(b.extraction) for b in bundles}

    for a, b in combinations(bundles, 2):
        ka, kb = keyed[a.statement_id], keyed[b.statement_id]
        suppressed_time_keys: set[str] = set()

        # ---------------- event sequence (runs first so it can absorb related time mismatches)
        seq_a = _timed_events(a.extraction)
        seq_b = _timed_events(b.extraction)
        common = sorted(set(seq_a) & set(seq_b))
        for k1, k2 in combinations(common, 2):
            da = time_to_minutes(seq_a[k1].time) - time_to_minutes(seq_a[k2].time)
            db = time_to_minutes(seq_b[k1].time) - time_to_minutes(seq_b[k2].time)
            if da == 0 or db == 0 or (da > 0) == (db > 0):
                continue
            first_a, second_a = (k1, k2) if da < 0 else (k2, k1)
            first_b, second_b = (k1, k2) if db < 0 else (k2, k1)
            ea1, ea2 = seq_a[first_a], seq_a[second_a]
            eb1, eb2 = seq_b[first_b], seq_b[second_b]
            suppressed_time_keys.update({f"time:{k1}", f"time:{k2}"})
            facts_a = [f for f in a.extraction.facts if f.compare_key in (f"time:{k1}", f"time:{k2}")]
            facts_b = [f for f in b.extraction.facts if f.compare_key in (f"time:{k1}", f"time:{k2}")]
            findings.append(Finding(
                id=_fid(case_id, "sequence", f"{k1}|{k2}", a, b), category="sequence",
                subject=f"{_event_label(k1)} / {_event_label(k2)}", attribute="event order",
                a=a, b=b,
                value_a=f"{ea1.description} ({fmt_time_12(ea1.time)}) → {ea2.description} ({fmt_time_12(ea2.time)})",
                value_b=f"{eb1.description} ({fmt_time_12(eb1.time)}) → {eb2.description} ({fmt_time_12(eb2.time)})",
                facts_a=facts_a, facts_b=facts_b, events_a=[ea1, ea2], events_b=[eb1, eb2],
                explanation=(
                    f"Both statements describe the same two events — {_event_label(k1)} and {_event_label(k2)} — "
                    f"but place them in opposite order. {a.witness_label} puts the {_event_label(first_a)} first; "
                    f"{b.witness_label} puts the {_event_label(first_b)} first."
                ),
                caveat="Order is derived from the times each witness stated. The engine does not judge which account is accurate.",
                confidence=0.85,
            ))

        for key in sorted(set(ka) & set(kb)):
            fa, fb = ka[key], kb[key]
            kind = key.split(":", 1)[0]
            if kind == "time" and key in suppressed_time_keys:
                continue
            f = {
                "date": _cmp_date, "time": _cmp_time, "colour": _cmp_colour, "count": _cmp_count,
                "state": _cmp_state, "action": _cmp_action,
            }.get(kind)
            if f is None:
                continue
            res = f(case_id, key, a, b, fa, fb, ka, kb)
            if res:
                findings.append(res)

    order = {"sequence": 0, "time": 1, "date": 2, "quantity": 3, "object": 4, "state": 5, "action": 6, "location": 7, "insufficient_context": 9}
    findings.sort(key=lambda x: (order.get(x.category, 8), -x.confidence))
    return findings


def _timed_events(ex: Extraction) -> dict[str, EventRec]:
    """Comparable events with a stated time, ignoring keys that occur more than once (ambiguous)."""
    counts: dict[str, int] = {}
    for e in ex.events:
        counts[e.event_key] = counts.get(e.event_key, 0) + 1
    return {
        e.event_key: e for e in ex.events
        if e.time and not e.is_self and e.entity != "unspecified" and counts[e.event_key] == 1 and "ambiguous" not in e.time
    }


def _insufficient(case_id, key, a, b, fa, fb, subject, attribute, why) -> Finding:
    return Finding(
        id=_fid(case_id, "insufficient_context", key, a, b), category="insufficient_context",
        subject=subject, attribute=attribute, a=a, b=b,
        value_a=fa[0].value, value_b=fb[0].value, facts_a=fa[:1], facts_b=fb[:1],
        explanation=f"Values differ ({fa[0].value} vs {fb[0].value}), but {why}",
        caveat="Not counted as a potential inconsistency. A reviewer should decide whether these facts are comparable.",
        confidence=0.3,
    )


def _distinct(facts: list[Fact]) -> set[str]:
    return {f.normalized_value for f in facts}


# ----------------------------------------------------------------------------- rules
def _cmp_date(case_id, key, a, b, fa, fb, ka, kb):
    va, vb = _distinct(fa), _distinct(fb)
    if len(va) > 1 or len(vb) > 1:
        return None  # several dates in a statement: cannot tell which refers to the incident
    x, y = next(iter(va)), next(iter(vb))
    if dates_compatible(x, y):
        return None
    return Finding(
        id=_fid(case_id, "date", key, a, b), category="date", subject="incident date", attribute="date",
        a=a, b=b, value_a=fa[0].value, value_b=fb[0].value, facts_a=fa[:1], facts_b=fb[:1],
        explanation=f"The statements give different dates for the incident: {fa[0].value} vs {fb[0].value}.",
        caveat="Each statement mentions a single date, so it is assumed to refer to the incident.",
        confidence=0.8,
    )


def _cmp_time(case_id, key, a, b, fa, fb, ka, kb):
    event_key = key.split(":", 1)[1]
    if len(_distinct(fa)) > 1 or len(_distinct(fb)) > 1 or len(_events_for(a.extraction, event_key)) > 1 or len(_events_for(b.extraction, event_key)) > 1:
        return None  # repeated events → ambiguous which occurrence to compare
    x, y = fa[0], fb[0]
    if "ambiguous" in x.normalized_value or "ambiguous" in y.normalized_value:
        if x.normalized_value[:5] == y.normalized_value[:5]:
            return None
        return _insufficient(case_id, key, a, b, fa, fb, _event_label(event_key), "time",
                             "at least one time lacks AM/PM, so the two cannot be reliably compared.")
    gap = _minutes_apart(x.normalized_value, y.normalized_value)
    if gap is None or gap == 0:
        return None
    approx = x.context.get("approximate") or y.context.get("approximate")
    tolerance = 30 if approx else 5
    if gap <= tolerance:
        return None
    conf = 0.88 if not approx else 0.65
    caveat = "The difference may reflect a separate occurrence or a different observation moment. Confirm both statements refer to the same event."
    entity = event_key.split(":", 1)[1]
    ca, cb = ka.get(f"colour:{entity}"), kb.get(f"colour:{entity}")
    if ca and cb and _distinct(ca) != _distinct(cb):
        conf -= 0.25
        caveat = "The descriptions of the " + entity + " also differ, so these may be different " + entity + "s. " + caveat
    ev_a = _events_for(a.extraction, event_key)
    ev_b = _events_for(b.extraction, event_key)
    return Finding(
        id=_fid(case_id, "time", key, a, b), category="time", subject=_event_label(event_key), attribute="time",
        a=a, b=b, value_a=fmt_time_12(x.normalized_value), value_b=fmt_time_12(y.normalized_value),
        facts_a=[x], facts_b=[y], events_a=ev_a, events_b=ev_b,
        explanation=(
            f"Both statements describe the {_event_label(event_key)}" + (f" (\"{ev_a[0].description}\")" if ev_a else "") + " "
            f"but state different times: {fmt_time_12(x.normalized_value)} vs {fmt_time_12(y.normalized_value)} "
            f"— {_human_gap(gap)} apart." + (" At least one time is stated as approximate." if approx else "")
        ),
        caveat=caveat, confidence=round(conf, 2),
    )


def _cmp_colour(case_id, key, a, b, fa, fb, ka, kb):
    va, vb = _distinct(fa), _distinct(fb)
    if len(va) > 1 or len(vb) > 1 or va == vb:
        return None
    entity = key.split(":", 1)[1]
    x, y = fa[0], fb[0]
    wearer = x.context.get("associated_with") or y.context.get("associated_with")
    conf = 0.78
    # Supporting context: same related event at the same time strengthens the entity match
    shared_ctx = []
    for ek in (f"enter:{wearer or entity}", f"arrive:{wearer or entity}"):
        ta, tb = ka.get(f"time:{ek}"), kb.get(f"time:{ek}")
        if ta and tb and _distinct(ta) == _distinct(tb):
            shared_ctx.append(f"both describe the {_event_label(ek)} at {fmt_time_12(ta[0].normalized_value)}")
    if shared_ctx:
        conf += 0.07
    if wearer:
        conf -= 0.18
        caveat = (f"The statements describe a {wearer} wearing a {entity}. The engine does not assume this is the same "
                  f"individual — the match is based only on shared context" + (f" ({shared_ctx[0]})." if shared_ctx else "."))
    else:
        caveat = "Colour perception can vary with lighting and distance. Confirm both statements refer to the same " + entity + "."
    return Finding(
        id=_fid(case_id, "object", key, a, b), category="object", subject=f"{entity} colour", attribute="colour",
        a=a, b=b, value_a=x.value, value_b=y.value, facts_a=[x], facts_b=[y],
        explanation=f"The {entity} is described differently: \"{x.value}\" vs \"{y.value}\"."
                    + (f" Context link: {shared_ctx[0]}." if shared_ctx else ""),
        caveat=caveat, confidence=round(conf, 2),
    )


def _ctx_compatible(ca: dict, cb: dict, field_: str) -> bool:
    x, y = ca.get(field_), cb.get(field_)
    return x is None or y is None or x == y


def _cmp_count(case_id, key, a, b, fa, fb, ka, kb):
    noun = key.split(":", 1)[1]
    noun = {"people": "people", "box": "boxes", "equipment": "equipment items"}.get(noun, noun + "s")
    if len(_distinct(fa)) > 1 or len(_distinct(fb)) > 1:
        return None
    x, y = fa[0], fb[0]
    if x.normalized_value == y.normalized_value:
        return None
    if not (_ctx_compatible(x.context, y.context, "location") and _ctx_compatible(x.context, y.context, "container")):
        where_a = x.context.get("location") or x.context.get("container")
        where_b = y.context.get("location") or y.context.get("container")
        return _insufficient(case_id, key, a, b, fa, fb, f"{noun} count", "quantity",
                             f"the counts refer to different places ({where_a} vs {where_b}), so they may describe different groups.")
    full = all(x.context.get(k) == y.context.get(k) for k in ("location", "container"))
    conf = 0.86 if full else 0.7
    loc = x.context.get("location") or y.context.get("location")
    cont = x.context.get("container") or y.context.get("container")
    where = f"near the {loc}" if loc else f"inside the {cont}" if cont else None
    return Finding(
        id=_fid(case_id, "quantity", key, a, b), category="quantity", subject=f"number of {noun}", attribute="count",
        a=a, b=b, value_a=x.normalized_value, value_b=y.normalized_value, facts_a=[x], facts_b=[y],
        explanation=(f"The statements report different numbers of {noun}" + (f" ({where})" if where else "")
                     + f": {x.normalized_value} vs {y.normalized_value}."),
        caveat="Counts may differ if the witnesses observed at different moments or from different positions.",
        confidence=conf,
    )


def _cmp_state(case_id, key, a, b, fa, fb, ka, kb):
    if len(_distinct(fa)) > 1 or len(_distinct(fb)) > 1:
        return None
    x, y = fa[0], fb[0]
    if x.normalized_value == y.normalized_value:
        return None
    entity = key.split(":", 1)[1]
    ra, rb = x.context.get("reference_event"), y.context.get("reference_event")
    pa, pb = x.context.get("phrase", ""), y.context.get("phrase", "")
    qa, qb = pa.split()[0] if len(pa.split()) > 1 else None, pb.split()[0] if len(pb.split()) > 1 else None
    if qa and qb and qa != qb:
        return _insufficient(case_id, key, a, b, fa, fb, f"{entity} status", "status",
                             f"the statements may refer to different {entity}s (\"{pa}\" vs \"{pb}\").")
    if ra and rb and ra != rb:
        return _insufficient(case_id, key, a, b, fa, fb, f"{entity} status", "status",
                             "each status is tied to a different moment, so a change over time is possible.")
    conf = 0.85 if (ra and ra == rb) else 0.68
    moment = f" at the moment of the {_event_label(ra)}" if ra and ra == rb else ""
    return Finding(
        id=_fid(case_id, "state", key, a, b), category="state", subject=f"{pa or entity} status", attribute="status",
        a=a, b=b, value_a=x.normalized_value, value_b=y.normalized_value, facts_a=[x], facts_b=[y],
        explanation=f"The statements describe the {pa or entity} as \"{x.normalized_value}\" vs \"{y.normalized_value}\"{moment}.",
        caveat="Both statements describe the same reference moment." if moment else
               "No shared reference moment was found; the status could have changed between observations.",
        confidence=conf,
    )


def _cmp_action(case_id, key, a, b, fa, fb, ka, kb):
    va, vb = _distinct(fa), _distinct(fb)
    if len(va) > 1 or len(vb) > 1 or va == vb:
        return None
    event_key = key.split(":", 1)[1]
    x, y = fa[0], fb[0]
    return Finding(
        id=_fid(case_id, "action", key, a, b), category="action", subject=_event_label(event_key), attribute="occurrence",
        a=a, b=b, value_a=f"{x.normalized_value}: {x.value}", value_b=f"{y.normalized_value}: {y.value}",
        facts_a=[x], facts_b=[y],
        explanation=f"One statement affirms the {_event_label(event_key)} while the other negates it.",
        caveat="Negation detection is rule-based; verify the wording in both excerpts.",
        confidence=0.7,
    )
